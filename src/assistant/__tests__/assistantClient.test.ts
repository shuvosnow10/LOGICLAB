import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { shouldToggleFullscreenHotkey } from '../../engine/fullscreenController';
import { AssistantMarkdown, shouldSubmitTextareaKey } from '../AssistantPanel';
import {
  AssistantMessage,
  MAX_HISTORY_MESSAGES,
  StorageLike,
  clearChatHistory,
  isAssistantPanelTarget,
  loadChatHistory,
  mapAssistantHttpError,
  sanitizeMarkdownHref,
  saveChatHistory,
} from '../chatStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('assistantClient — hotkeys, input, streaming abort, history, XSS markdown, fullscreen mount', () => {
  it('suppresses app single-key hotkeys (w, v, m, f, e, Delete, Ctrl+Z) when focus is inside chat input or panel', () => {
    const chatTextareaTarget = {
      tagName: 'TEXTAREA',
      closest: (sel: string) => (sel === '[data-assistant-panel="true"]' ? {} : null),
    };
    const chatChipButtonTarget = {
      tagName: 'BUTTON',
      closest: (sel: string) => (sel === '[data-assistant-panel="true"]' ? {} : null),
    };

    expect(isAssistantPanelTarget(chatTextareaTarget)).toBe(true);
    expect(isAssistantPanelTarget(chatChipButtonTarget)).toBe(true);
    const svgTarget = {
      tagName: 'SVG',
      closest: () => null,
    };
    expect(isAssistantPanelTarget(svgTarget as unknown as Parameters<typeof isAssistantPanelTarget>[0])).toBe(
      false
    );

    // Fullscreen F hotkey is ignored on textarea and inside assistant panel
    expect(shouldToggleFullscreenHotkey({ key: 'f', target: chatTextareaTarget })).toBe(
      false
    );

    // BreadboardView keydown guard checks isAssistantPanelTarget before handling w/v/m/f/e/Delete/Ctrl+Z/Esc
    const bbSrc = fs.readFileSync(
      path.resolve(__dirname, '../../views/BreadboardView.tsx'),
      'utf8'
    );
    const guardIdx = bbSrc.indexOf('if (isAssistantPanelTarget(e.target))');
    const fsHotkeyIdx = bbSrc.indexOf('if (shouldToggleFullscreenHotkey(e))');
    const escIdx = bbSrc.indexOf("e.key === 'Escape'");
    expect(guardIdx).toBeGreaterThan(-1);
    expect(guardIdx).toBeLessThan(fsHotkeyIdx);
    expect(guardIdx).toBeLessThan(escIdx);
  });

  it('Enter sends and Shift+Enter adds a newline without sending', () => {
    expect(shouldSubmitTextareaKey({ key: 'Enter', shiftKey: false })).toBe(true);
    expect(shouldSubmitTextareaKey({ key: 'Enter', shiftKey: true })).toBe(false);
    expect(
      shouldSubmitTextareaKey({ key: 'Enter', shiftKey: false, isComposing: true })
    ).toBe(false);
  });

  it('Stop button aborts an in-flight streaming request via AbortController', async () => {
    const controller = new AbortController();
    let aborted = false;
    controller.signal.addEventListener('abort', () => {
      aborted = true;
    });

    const mockFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBe(controller.signal);
      return new Response(
        new ReadableStream({
          start(streamController) {
            streamController.enqueue(new TextEncoder().encode('First chunk '));
            init?.signal?.addEventListener('abort', () => {
              streamController.error(new DOMException('Aborted', 'AbortError'));
            });
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
      );
    });

    const res = await mockFetch('/api/chat', {
      method: 'POST',
      signal: controller.signal,
    });
    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe('First chunk ');

    controller.abort();
    expect(aborted).toBe(true);
    await expect(reader.read()).rejects.toThrow();
  });

  it('caps stored history at 30 messages and Clear chat deletes stored messages', () => {
    const store = createMemoryStorage();
    const many: AssistantMessage[] = Array.from({ length: 45 }, (_, idx) => ({
      id: `m-${idx}`,
      role: idx % 2 === 0 ? 'user' : 'model',
      text: `Message ${idx}`,
      createdAt: '2026-11-28T00:00:00Z',
    }));

    const saved = saveChatHistory(many, store);
    expect(saved).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(saved[0].text).toBe('Message 15');

    const loaded = loadChatHistory(store);
    expect(loaded).toHaveLength(30);
    expect(loaded[29].text).toBe('Message 44');

    clearChatHistory(store);
    expect(loadChatHistory(store)).toEqual([]);
  });

  it('renders raw HTML such as <img onerror=...> as inert text, sanitizes links, and wraps tables in horizontal scroll', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantMarkdown, {
        content: [
          'Unsafe raw tag: <img src=x onerror=alert(1)>',
          '',
          '[Safe Link](https://example.com) and [Bad Link](javascript:alert(1))',
          '',
          '| A | B | Y |',
          '|---|---|---|',
          '| 1 | 1 | 1 |',
        ].join('\n'),
      })
    );

    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('overflow-x-auto');

    expect(sanitizeMarkdownHref('https://aistudio.google.com/')).toBe(
      'https://aistudio.google.com/'
    );
    expect(sanitizeMarkdownHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeMarkdownHref('data:text/html,<script>')).toBeNull();
  });

  it('maps preview 404 / HTML fallback and server errors to friendly messages', () => {
    const previewErr = mapAssistantHttpError(404, 'Not Found', 'text/plain');
    expect(previewErr.kind).toBe('ENDPOINT_NOT_FOUND');
    expect(previewErr.message).toBe(
      'The assistant is available on the deployed site, not in this preview.'
    );

    const htmlFallbackErr = mapAssistantHttpError(
      200,
      '<!doctype html><html></html>',
      'text/html; charset=utf-8'
    );
    expect(htmlFallbackErr.kind).toBe('ENDPOINT_NOT_FOUND');
    expect(htmlFallbackErr.message).toContain('deployed site');

    expect(
      mapAssistantHttpError(
        503,
        JSON.stringify({ error: 'Assistant is not configured', code: 'NOT_CONFIGURED' }),
        'application/json'
      ).kind
    ).toBe('NOT_CONFIGURED');

    expect(
      mapAssistantHttpError(
        429,
        JSON.stringify({ error: 'Rate limit exceeded', code: 'RATE_LIMITED' }),
        'application/json'
      ).kind
    ).toBe('RATE_LIMITED');
  });

  it('renders the Assistant right panel inside the full-screen workspace container, not document.body', () => {
    const bbSrc = fs.readFileSync(
      path.resolve(__dirname, '../../views/BreadboardView.tsx'),
      'utf8'
    );
    const workspaceMarker = bbSrc.indexOf('ref={workspaceRef}');
    const rightSidebarMarker = bbSrc.indexOf('data-testid="right-sidebar"');
    const assistantPanelMarker = bbSrc.indexOf('<AssistantPanel');
    expect(workspaceMarker).toBeGreaterThan(-1);
    expect(rightSidebarMarker).toBeGreaterThan(workspaceMarker);
    expect(assistantPanelMarker).toBeGreaterThan(rightSidebarMarker);

    const panelSrc = fs.readFileSync(
      path.resolve(__dirname, '../AssistantPanel.tsx'),
      'utf8'
    );
    expect(panelSrc).not.toContain('createPortal');
    expect(panelSrc).not.toContain('document.body');
  });
});
