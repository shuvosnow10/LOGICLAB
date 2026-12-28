import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ChatMessageInput, GeminiClientFactory } from './gemini.js';
import {
  GeminiProviderError,
  classifyGeminiError,
  resolveGeminiConfig,
  streamGeminiChat,
} from './gemini.js';

export const MAX_MESSAGES = 20;
export const MAX_MESSAGE_CHARS = 2000;
export const MAX_CONTEXT_BYTES = 12 * 1024;
export const MAX_BODY_BYTES = 40 * 1024;
export const REQUEST_TIMEOUT_MS = 30_000;
export const RATE_LIMIT_MAX_REQUESTS = 20;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

export interface RateLimiter {
  check(ip: string, now?: number): { allowed: boolean; retryAfterSec?: number };
  reset(): void;
}

export function createInMemoryRateLimiter(
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS
): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    check(ip: string, now = Date.now()) {
      const cutoff = now - windowMs;
      const existing = hits.get(ip) ?? [];
      const recent = existing.filter((t) => t > cutoff);

      if (recent.length >= maxRequests) {
        hits.set(ip, recent);
        const oldest = recent[0] ?? now;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        return { allowed: false, retryAfterSec };
      }

      recent.push(now);
      hits.set(ip, recent);

      if (hits.size > 1000) {
        for (const [k, list] of hits.entries()) {
          const valid = list.filter((t) => t > cutoff);
          if (valid.length === 0) hits.delete(k);
          else hits.set(k, valid);
        }
      }

      return { allowed: true };
    },
    reset() {
      hits.clear();
    },
  };
}

const defaultRateLimiter = createInMemoryRateLimiter();

export interface ChatRequestOptions {
  env?: Record<string, string | undefined>;
  rateLimiter?: RateLimiter;
  clientFactory?: GeminiClientFactory;
  timeoutMs?: number;
  now?: () => number;
}

export interface ParsedChatRequestBody {
  messages: ChatMessageInput[];
  context?: Record<string, unknown>;
}

function getHeaderString(
  headers: IncomingMessage['headers'],
  name: string
): string | undefined {
  const val = headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === 'string' ? val : undefined;
}

function sendJsonError(
  res: ServerResponse,
  status: number,
  error: string,
  code: string,
  extraHeaders?: Record<string, string>
): void {
  if (res.writableEnded || res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify({ error, code }));
}

function extractRequestOrigin(headers: IncomingMessage['headers']): string | null {
  const originHeader = getHeaderString(headers, 'origin');
  if (originHeader) {
    try {
      return new URL(originHeader).origin.toLowerCase();
    } catch {
      return null;
    }
  }
  const refererHeader = getHeaderString(headers, 'referer');
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin.toLowerCase();
    } catch {
      return null;
    }
  }
  return null;
}

export function isOriginAllowed(
  headers: IncomingMessage['headers'],
  allowedOriginsEnv?: string
): boolean {
  const requestOrigin = extractRequestOrigin(headers);
  if (!requestOrigin) return false;

  let parsedReqOrigin: URL;
  try {
    parsedReqOrigin = new URL(requestOrigin);
  } catch {
    return false;
  }

  const configured = (allowedOriginsEnv ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);

  if (configured.includes(parsedReqOrigin.origin.toLowerCase())) {
    return true;
  }

  const forwardedHost = getHeaderString(headers, 'x-forwarded-host')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const hostHeader = getHeaderString(headers, 'host')?.trim().toLowerCase();
  const expectedHost = forwardedHost || hostHeader;
  if (!expectedHost) return false;

  return parsedReqOrigin.host.toLowerCase() === expectedHost;
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = getHeaderString(req.headers, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

class BodyTooLargeError extends Error {
  constructor() {
    super('BODY_TOO_LARGE');
  }
}

async function readRawBodyWithLimit(
  req: IncomingMessage & { body?: unknown },
  maxBytes: number
): Promise<string> {
  const contentLenRaw = getHeaderString(req.headers, 'content-length');
  if (contentLenRaw) {
    const contentLen = Number(contentLenRaw);
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      throw new BodyTooLargeError();
    }
  }

  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > maxBytes) throw new BodyTooLargeError();
      return req.body.toString('utf8');
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) throw new BodyTooLargeError();
      return req.body;
    }
    if (typeof req.body === 'object') {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) throw new BodyTooLargeError();
      return serialized;
    }
  }

  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const cleanup = () => {
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
    };

    const onData = (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        settled = true;
        cleanup();
        reject(new BodyTooLargeError());
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks).toString('utf8'));
    };

    const onError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function validateChatBody(
  rawJson: string
):
  | { ok: true; data: ParsedChatRequestBody }
  | { ok: false; status: number; code: string; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Request body must be valid JSON.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Request body must be a JSON object.',
    };
  }

  const rawMessages = parsed.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Messages must be a non-empty array.',
    };
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      error: `At most ${MAX_MESSAGES} messages are allowed per request.`,
    };
  }

  const messages: ChatMessageInput[] = [];
  for (let i = 0; i < rawMessages.length; i++) {
    const item = rawMessages[i];
    if (!isPlainObject(item)) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: `Message at index ${i} must be an object.`,
      };
    }
    if (item.role !== 'user' && item.role !== 'model') {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: `Message at index ${i} must have role "user" or "model".`,
      };
    }
    if (typeof item.text !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: `Message at index ${i} must contain a text string.`,
      };
    }
    if (item.text.length > MAX_MESSAGE_CHARS) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: `Each message may be at most ${MAX_MESSAGE_CHARS} characters.`,
      };
    }
    if (item.text.trim().length === 0) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: `Message at index ${i} cannot be empty.`,
      };
    }
    messages.push({ role: item.role, text: item.text });
  }

  let context: Record<string, unknown> | undefined;
  if (parsed.context !== undefined && parsed.context !== null) {
    if (!isPlainObject(parsed.context)) {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        error: 'Context must be a JSON object when provided.',
      };
    }
    const contextBytes = Buffer.byteLength(JSON.stringify(parsed.context), 'utf8');
    if (contextBytes > MAX_CONTEXT_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'CONTEXT_TOO_LARGE',
        error: 'Circuit context exceeds the 12 KB size limit.',
      };
    }
    context = parsed.context;
  }

  return { ok: true, data: { messages, context } };
}

export async function handleChatRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  options: ChatRequestOptions = {}
): Promise<void> {
  const env = options.env ?? process.env;
  const rateLimiter = options.rateLimiter ?? defaultRateLimiter;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const nowFn = options.now ?? Date.now;

  if ((req.method ?? 'GET').toUpperCase() !== 'POST') {
    sendJsonError(res, 405, 'Method not allowed.', 'METHOD_NOT_ALLOWED', {
      Allow: 'POST',
    });
    return;
  }

  if ((env.ASSISTANT_ENABLED ?? '').trim().toLowerCase() === 'false') {
    sendJsonError(res, 503, 'Assistant is turned off', 'ASSISTANT_DISABLED');
    return;
  }

  if (!isOriginAllowed(req.headers, env.ALLOWED_ORIGINS)) {
    sendJsonError(res, 403, 'Origin not allowed.', 'FORBIDDEN_ORIGIN');
    return;
  }

  const clientIp = getClientIp(req);
  const limit = rateLimiter.check(clientIp, nowFn());
  if (!limit.allowed) {
    sendJsonError(
      res,
      429,
      'Rate limit exceeded. Please wait a few minutes and try again.',
      'RATE_LIMITED',
      { 'Retry-After': String(limit.retryAfterSec ?? 60) }
    );
    return;
  }

  let rawBody: string;
  try {
    rawBody = await readRawBodyWithLimit(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof BodyTooLargeError) {
      sendJsonError(
        res,
        413,
        'Request body exceeds the 40 KB size limit.',
        'BODY_TOO_LARGE'
      );
      return;
    }
    sendJsonError(res, 400, 'Could not read request body.', 'BAD_REQUEST');
    return;
  }

  const validated = validateChatBody(rawBody);
  if (!validated.ok) {
    sendJsonError(res, validated.status, validated.error, validated.code);
    return;
  }

  const { apiKey, model } = resolveGeminiConfig(env);
  if (!apiKey || !model) {
    sendJsonError(res, 503, 'Assistant is not configured', 'NOT_CONFIGURED');
    return;
  }

  const abortController = new AbortController();
  const timer = setTimeout(() => {
    abortController.abort();
  }, timeoutMs);

  const onClientClose = () => {
    abortController.abort();
  };
  req.on?.('close', onClientClose);
  res.on?.('close', onClientClose);

  let headersCommitted = false;

  try {
    const stream = streamGeminiChat({
      apiKey,
      model,
      messages: validated.data.messages,
      context: validated.data.context,
      signal: abortController.signal,
      clientFactory: options.clientFactory,
    });

    for await (const chunkText of stream) {
      if (abortController.signal.aborted) break;
      if (!headersCommitted) {
        headersCommitted = true;
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      }
      res.write(chunkText);
    }

    if (abortController.signal.aborted && !headersCommitted) {
      sendJsonError(
        res,
        504,
        'The assistant timed out while generating a reply. Please try again.',
        'TIMEOUT'
      );
      return;
    }

    if (!headersCommitted) {
      headersCommitted = true;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    res.end();
  } catch (err) {
    const providerErr =
      err instanceof GeminiProviderError ? err : classifyGeminiError(err);
    if (!headersCommitted) {
      sendJsonError(res, providerErr.status, providerErr.message, providerErr.code);
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    clearTimeout(timer);
    req.removeListener?.('close', onClientClose);
    res.removeListener?.('close', onClientClose);
  }
}
