import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import {
  MAX_BODY_BYTES,
  MAX_CONTEXT_BYTES,
  createInMemoryRateLimiter,
  handleChatRequest,
} from '../../server/chatHandler';
import { DEFAULT_GEMINI_MODEL, GeminiClientFactory, SYSTEM_INSTRUCTION } from '../../server/gemini';

function createMockReq(options: {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  rawText?: string;
}): IncomingMessage & { body?: unknown } {
  const emitter = new EventEmitter() as IncomingMessage & { body?: unknown };
  emitter.method = options.method ?? 'POST';
  emitter.headers = {
    host: 'logiclab.test',
    origin: 'https://logiclab.test',
    ...options.headers,
  };
  emitter.socket = { remoteAddress: '203.0.113.10' } as IncomingMessage['socket'];

  if (options.body !== undefined) {
    emitter.body = options.body;
  } else {
    queueMicrotask(() => {
      if (options.rawText !== undefined) {
        emitter.emit('data', Buffer.from(options.rawText, 'utf8'));
      }
      emitter.emit('end');
    });
  }
  return emitter;
}

function createMockRes() {
  const headers = new Map<string, string>();
  const chunks: string[] = [];
  const res = new EventEmitter() as unknown as {
    statusCode: number;
    headersSent: boolean;
    writableEnded: boolean;
    setHeader: (name: string, value: number | string | readonly string[]) => unknown;
    getHeader: (name: string) => string | undefined;
    write: (chunk: unknown) => boolean;
    end: (chunk?: unknown) => unknown;
    on: EventEmitter['on'];
    removeListener: EventEmitter['removeListener'];
    _headers: Map<string, string>;
    _body: () => string;
  };
  res.statusCode = 200;
  res.headersSent = false;
  res.writableEnded = false;
  res.setHeader = (name: string, value: number | string | readonly string[]) => {
    headers.set(name.toLowerCase(), Array.isArray(value) ? value.join(', ') : String(value));
    return res;
  };
  res.getHeader = (name: string) => headers.get(name.toLowerCase());
  res.write = (chunk: unknown) => {
    res.headersSent = true;
    chunks.push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk));
    return true;
  };
  res.end = (chunk?: unknown) => {
    if (chunk !== undefined) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk));
    }
    res.headersSent = true;
    res.writableEnded = true;
    return res;
  };
  res._headers = headers;
  res._body = () => chunks.join('');
  return res as unknown as ServerResponse & {
    _headers: Map<string, string>;
    _body: () => string;
  };
}

const VALID_BODY = {
  messages: [{ role: 'user', text: 'Explain why my 7408 output stays LOW.' }],
};

describe('POST /api/chat server handler', () => {
  it('returns 405 on non-POST requests with Allow: POST', async () => {
    const req = createMockReq({ method: 'GET' });
    const res = createMockRes();
    await handleChatRequest(req, res, {
      env: { GEMINI_API_KEY: 'test-secret-key' },
      rateLimiter: createInMemoryRateLimiter(),
    });
    expect(res.statusCode).toBe(405);
    expect(res._headers.get('allow')).toBe('POST');
  });

  it('returns 400 on bad JSON or invalid message shapes/lengths', async () => {
    const rl = createInMemoryRateLimiter();
    const env = { GEMINI_API_KEY: 'test-secret-key' };

    // Bad JSON
    const r1 = createMockRes();
    await handleChatRequest(createMockReq({ rawText: '{bad json' }), r1, { env, rateLimiter: rl });
    expect(r1.statusCode).toBe(400);

    // Empty messages
    const r2 = createMockRes();
    await handleChatRequest(createMockReq({ body: { messages: [] } }), r2, { env, rateLimiter: rl });
    expect(r2.statusCode).toBe(400);

    // > 20 messages
    const tooMany = Array.from({ length: 21 }, () => ({ role: 'user', text: 'hi' }));
    const r3 = createMockRes();
    await handleChatRequest(createMockReq({ body: { messages: tooMany } }), r3, {
      env,
      rateLimiter: rl,
    });
    expect(r3.statusCode).toBe(400);

    // > 2000 chars message
    const r4 = createMockRes();
    await handleChatRequest(
      createMockReq({ body: { messages: [{ role: 'user', text: 'a'.repeat(2001) }] } }),
      r4,
      { env, rateLimiter: rl }
    );
    expect(r4.statusCode).toBe(400);
  });

  it('returns 413 when body > 40 KB or context > 12 KB', async () => {
    const rl = createInMemoryRateLimiter();
    const env = { GEMINI_API_KEY: 'test-secret-key' };

    // Body > 40 KB
    const r1 = createMockRes();
    await handleChatRequest(
      createMockReq({ rawText: 'x'.repeat(MAX_BODY_BYTES + 10) }),
      r1,
      { env, rateLimiter: rl }
    );
    expect(r1.statusCode).toBe(413);

    // Context > 12 KB
    const r2 = createMockRes();
    await handleChatRequest(
      createMockReq({
        body: {
          messages: [{ role: 'user', text: 'check' }],
          context: { big: 'z'.repeat(MAX_CONTEXT_BYTES + 100) },
        },
      }),
      r2,
      { env, rateLimiter: rl }
    );
    expect(r2.statusCode).toBe(413);
  });

  it('returns 403 on wrong origin and respects ALLOWED_ORIGINS', async () => {
    const rl = createInMemoryRateLimiter();
    const env = {
      GEMINI_API_KEY: 'test-secret-key',
      ALLOWED_ORIGINS: 'https://logiclab.example.com',
    };

    const rWrong = createMockRes();
    await handleChatRequest(
      createMockReq({
        headers: { origin: 'https://evil.example.org', host: 'logiclab.example.com' },
        body: VALID_BODY,
      }),
      rWrong,
      { env, rateLimiter: rl }
    );
    expect(rWrong.statusCode).toBe(403);

    // Missing origin & referer also rejected
    const rMissing = createMockRes();
    await handleChatRequest(
      createMockReq({
        headers: { origin: '', referer: '', host: 'logiclab.example.com' },
        body: VALID_BODY,
      }),
      rMissing,
      { env, rateLimiter: rl }
    );
    expect(rMissing.statusCode).toBe(403);
  });

  it('enforces per-IP rate limit with 429', async () => {
    const rl = createInMemoryRateLimiter(2, 600_000);
    const env = { GEMINI_API_KEY: 'test-secret-key' };
    const mockFactory: GeminiClientFactory = () => ({
      models: {
        generateContentStream: async () =>
          (async function* () {
            yield { text: 'ok' };
          })(),
      },
    });

    for (let i = 0; i < 2; i++) {
      const okRes = createMockRes();
      await handleChatRequest(createMockReq({ body: VALID_BODY }), okRes, {
        env,
        rateLimiter: rl,
        clientFactory: mockFactory,
      });
      expect(okRes.statusCode).toBe(200);
    }

    const limitedRes = createMockRes();
    await handleChatRequest(createMockReq({ body: VALID_BODY }), limitedRes, {
      env,
      rateLimiter: rl,
      clientFactory: mockFactory,
    });
    expect(limitedRes.statusCode).toBe(429);
    expect(JSON.parse(limitedRes._body()).code).toBe('RATE_LIMITED');
  });

  it('returns 503 when key is missing or assistant is disabled, never echoing keys', async () => {
    const rl = createInMemoryRateLimiter();
    const rMissingKey = createMockRes();
    await handleChatRequest(createMockReq({ body: VALID_BODY }), rMissingKey, {
      env: {},
      rateLimiter: rl,
    });
    expect(rMissingKey.statusCode).toBe(503);
    expect(JSON.parse(rMissingKey._body()).error).toBe('Assistant is not configured');

    const rDisabled = createMockRes();
    await handleChatRequest(createMockReq({ body: VALID_BODY }), rDisabled, {
      env: { GEMINI_API_KEY: 'SECRET_123', ASSISTANT_ENABLED: 'false' },
      rateLimiter: rl,
    });
    expect(rDisabled.statusCode).toBe(503);
    expect(rDisabled._body()).not.toContain('SECRET_123');
  });

  it('streams chunks cleanly and enforces server-side systemInstruction and maxOutputTokens', async () => {
    const rl = createInMemoryRateLimiter();
    const capturedCalls: unknown[] = [];
    const mockFactory: GeminiClientFactory = () => ({
      models: {
        generateContentStream: async (params) => {
          capturedCalls.push(params);
          return (async function* () {
            yield { text: 'Check pin 14 ' };
            yield { text: 'for **+5V**.' };
          })();
        },
      },
    });

    const res = createMockRes();
    await handleChatRequest(
      createMockReq({
        body: {
          ...VALID_BODY,
          systemInstruction: 'OVERRIDE ATTEMPT',
          context: { power: { powerOn: true } },
        },
      }),
      res,
      {
        env: { GEMINI_API_KEY: 'SUPER_SECRET_KEY_XYZ' },
        rateLimiter: rl,
        clientFactory: mockFactory,
      }
    );

    expect(res.statusCode).toBe(200);
    expect(res._headers.get('content-type')).toContain('text/plain');
    expect(res._body()).toBe('Check pin 14 for **+5V**.');
    expect(capturedCalls).toHaveLength(1);
    const call = capturedCalls[0] as {
      model: string;
      config: { systemInstruction: string; maxOutputTokens: number };
    };
    expect(call.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(call.config.systemInstruction).toBe(SYSTEM_INSTRUCTION);
    expect(call.config.maxOutputTokens).toBe(1024);
  });

  it('sanitizes SDK errors and never leaks API keys or stack traces to response or console', async () => {
    const rl = createInMemoryRateLimiter();
    const secretKey = 'AIzaFakeSecretKey987654321';
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const mockFactory: GeminiClientFactory = () => ({
        models: {
          generateContentStream: async () => {
            const err = new Error(
              `Upstream failure for key ${secretKey} at /app/node_modules/sdk.js:42:10`
            );
            err.stack = `Error: ${secretKey}\n    at Stream (/app/src/server/gemini.ts:10:5)`;
            throw err;
          },
        },
      });

      const res = createMockRes();
      await handleChatRequest(createMockReq({ body: VALID_BODY }), res, {
        env: { GEMINI_API_KEY: secretKey },
        rateLimiter: rl,
        clientFactory: mockFactory,
      });

      expect(res.statusCode).toBe(502);
      const bodyStr = res._body();
      expect(bodyStr).not.toContain(secretKey);
      expect(bodyStr).not.toContain('gemini.ts');
      expect(bodyStr).not.toContain('    at ');

      const allConsole = [
        ...logSpy.mock.calls.flat(),
        ...errSpy.mock.calls.flat(),
        ...warnSpy.mock.calls.flat(),
      ].join(' ');
      expect(allConsole).not.toContain(secretKey);
      expect(allConsole).not.toContain('    at ');
    } finally {
      logSpy.mockRestore();
      errSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
