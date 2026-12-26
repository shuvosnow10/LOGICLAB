import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Bot,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssistantMessage,
  AssistantUiError,
  MAX_CHAT_INPUT_CHARS,
  QUICK_ACTION_CHIPS,
  clearChatHistory,
  loadChatHistory,
  mapAssistantHttpError,
  sanitizeMarkdownHref,
  saveChatHistory,
} from './chatStorage';
import type { CircuitSnapshot } from './buildContext';

/**
 * Remark plugin that turns any raw MDAST `html` node into plain `text`
 * so raw HTML like `<img onerror=...>` is rendered visibly as inert text
 * instead of executing or injecting HTML elements.
 */
function remarkEscapeRawHtml() {
  return (tree: unknown) => {
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      const rec = node as { type?: string; children?: unknown[] };
      if (rec.type === 'html') {
        rec.type = 'text';
        return;
      }
      if (Array.isArray(rec.children)) {
        for (const child of rec.children) walk(child);
      }
    };
    walk(tree);
  };
}

export function AssistantMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkEscapeRawHtml]}
      components={{
        a({ href, children }) {
          const safeHref = sanitizeMarkdownHref(href);
          if (!safeHref) {
            return <span className="underline decoration-dotted">{children}</span>;
          }
          return (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-600 dark:text-[#00D9FF] underline hover:opacity-80 break-all"
            >
              {children}
            </a>
          );
        },
        table({ children }) {
          return (
            <div className="overflow-x-auto max-w-full my-2 rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-[11px] font-mono tabular-nums text-left">
                {children}
              </table>
            </div>
          );
        },
        thead({ children }) {
          return (
            <thead className="bg-slate-100 dark:bg-[#0D1220] text-slate-700 dark:text-slate-300">
              {children}
            </thead>
          );
        },
        th({ children }) {
          return <th className="px-2 py-1 whitespace-nowrap font-semibold">{children}</th>;
        },
        td({ children }) {
          return (
            <td className="px-2 py-1 whitespace-nowrap border-t border-slate-200 dark:border-slate-800">
              {children}
            </td>
          );
        },
        p({ children }) {
          return <p className="mb-1.5 last:mb-0 leading-relaxed break-words">{children}</p>;
        },
        ul({ children }) {
          return <ul className="list-disc pl-4 mb-1.5 space-y-0.5">{children}</ul>;
        },
        ol({ children }) {
          return <ol className="list-decimal pl-4 mb-1.5 space-y-0.5">{children}</ol>;
        },
        code({ children, className }) {
          const isBlock = Boolean(className?.includes('language-'));
          if (isBlock) {
            return (
              <code className="block overflow-x-auto p-2 my-1.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono">
                {children}
              </code>
            );
          }
          return (
            <code className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[11px] font-mono">
              {children}
            </code>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

export interface AssistantPanelProps {
  getCircuitContext: () => CircuitSnapshot;
  onClose: () => void;
  fetcher?: typeof fetch;
}

export function shouldSubmitTextareaKey(e: {
  key: string;
  shiftKey?: boolean;
  isComposing?: boolean;
  nativeEvent?: { isComposing?: boolean };
}): boolean {
  if (e.key !== 'Enter') return false;
  if (e.shiftKey) return false;
  if (e.isComposing || e.nativeEvent?.isComposing) return false;
  return true;
}

export function AssistantPanel({
  getCircuitContext,
  onClose,
  fetcher,
}: AssistantPanelProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadChatHistory());
  const [input, setInput] = useState('');
  const [includeCircuit, setIncludeCircuit] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<AssistantUiError | null>(null);
  const [lastAttempt, setLastAttempt] = useState<{
    prompt: string;
    attachCircuit: boolean;
    historySnapshot: AssistantMessage[];
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeFetch = useMemo(
    () => fetcher ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined),
    [fetcher]
  );

  // Auto-grow textarea up to ~120px
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(120, Math.max(38, ta.scrollHeight))}px`;
  }, [input]);

  // Scroll to bottom when new messages or stream chunks arrive
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamingText, error]);

  // Abort active stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const sendPrompt = useCallback(
    async (
      rawPrompt: string,
      attachCircuit: boolean,
      options?: { isRetry?: boolean; baseHistory?: AssistantMessage[] }
    ) => {
      const trimmed = rawPrompt.trim();
      if (!trimmed || isStreaming) return;
      if (trimmed.length > MAX_CHAT_INPUT_CHARS) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setError({
          kind: 'OFFLINE',
          message: 'You appear to be offline. Reconnect and try again.',
          retryable: true,
        });
        setLastAttempt({
          prompt: trimmed,
          attachCircuit,
          historySnapshot: options?.baseHistory ?? messages,
        });
        return;
      }

      const baseHistory = options?.baseHistory ?? messages;
      const userMsg: AssistantMessage = {
        id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: trimmed,
        createdAt: new Date().toISOString(),
      };

      const nextHistory = options?.isRetry
        ? baseHistory
        : saveChatHistory([...baseHistory, userMsg]);

      if (!options?.isRetry) {
        setMessages(nextHistory);
        setInput('');
      }

      setError(null);
      setIsStreaming(true);
      setStreamingText('');
      setLastAttempt({
        prompt: trimmed,
        attachCircuit,
        historySnapshot: nextHistory,
      });

      const controller = new AbortController();
      abortRef.current = controller;

      let accumulated = '';
      try {
        if (!activeFetch) {
          throw new Error('Fetch is not available in this environment.');
        }

        const payloadMessages = nextHistory.slice(-20).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const context = attachCircuit ? getCircuitContext() : undefined;

        const res = await activeFetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: payloadMessages,
            ...(context ? { context } : {}),
          }),
          signal: controller.signal,
        });

        const contentType = res.headers.get('content-type') ?? '';

        if (!res.ok || contentType.toLowerCase().includes('text/html')) {
          const errText = await res.text().catch(() => '');
          setError(mapAssistantHttpError(res.status, errText, contentType));
          return;
        }

        if (res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const piece = decoder.decode(value, { stream: true });
              if (piece) {
                accumulated += piece;
                setStreamingText(accumulated);
              }
            }
          }
          const tail = decoder.decode();
          if (tail) {
            accumulated += tail;
            setStreamingText(accumulated);
          }
        } else {
          accumulated = await res.text();
          setStreamingText(accumulated);
        }

        const finalText = accumulated.trim();
        if (finalText) {
          const assistantMsg: AssistantMessage = {
            id: `mod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'model',
            text: finalText,
            createdAt: new Date().toISOString(),
          };
          const updated = saveChatHistory([...nextHistory, assistantMsg]);
          setMessages(updated);
          setLastAttempt(null);
        }
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError');
        if (isAbort) {
          const partial = accumulated.trim();
          if (partial) {
            const partialMsg: AssistantMessage = {
              id: `mod-${Date.now().toString(36)}`,
              role: 'model',
              text: partial,
              createdAt: new Date().toISOString(),
            };
            setMessages(saveChatHistory([...nextHistory, partialMsg]));
          }
          return;
        }
        setError({
          kind: 'OFFLINE',
          message:
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'You appear to be offline. Reconnect and try again.'
              : 'Could not reach the assistant. Check your connection and retry.',
          retryable: true,
        });
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
        setStreamingText('');
      }
    },
    [activeFetch, getCircuitContext, isStreaming, messages]
  );

  const handleClearChat = useCallback(() => {
    stopStreaming();
    clearChatHistory();
    setMessages([]);
    setStreamingText('');
    setError(null);
    setLastAttempt(null);
  }, [stopStreaming]);

  const handleRetry = useCallback(() => {
    if (!lastAttempt || isStreaming) return;
    void sendPrompt(lastAttempt.prompt, lastAttempt.attachCircuit, {
      isRetry: true,
      baseHistory: lastAttempt.historySnapshot,
    });
  }, [isStreaming, lastAttempt, sendPrompt]);

  return (
    <div
      data-testid="assistant-panel"
      data-assistant-panel="true"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col h-[calc(100%-3rem)] min-h-[420px] overflow-hidden"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="w-4 h-4 text-cyan-600 dark:text-[#00D9FF] shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            Assistant
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="assistant-clear-btn"
            onClick={handleClearChat}
            title="Clear chat history"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Clear chat
          </button>
          <button
            type="button"
            data-testid="assistant-close-btn"
            onClick={onClose}
            aria-label="Close Assistant panel"
            title="Close panel (Esc)"
            className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-cyan-500 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Include circuit toggle + Quick-action chips */}
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1220]/70 space-y-2 shrink-0">
        <label className="flex items-start justify-between gap-2 cursor-pointer select-none">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Include my circuit
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Your current circuit is sent with your question
            </div>
          </div>
          <input
            type="checkbox"
            data-testid="assistant-include-circuit"
            checked={includeCircuit}
            onChange={(e) => setIncludeCircuit(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-cyan-500 cursor-pointer shrink-0"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_ACTION_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={isStreaming}
              data-testid={`assistant-chip-${chip.id}`}
              onClick={() => void sendPrompt(chip.prompt, true)}
              className="px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#172033] text-slate-700 dark:text-slate-200 hover:border-cyan-500 disabled:opacity-50 cursor-pointer text-left"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Message List */}
      <div
        aria-live="polite"
        data-testid="assistant-messages"
        className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3 text-xs"
      >
        {messages.length === 0 && !isStreaming && !error && (
          <div className="p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              Ask LogicLab Assistant
            </div>
            <p className="leading-relaxed">
              Ask about your wiring, IC pinouts, truth tables, or why an output behaves a
              certain way. The assistant can inspect your board but never edits it.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg px-3 py-2 ${
              msg.role === 'user'
                ? 'ml-5 bg-cyan-500/12 border border-cyan-500/30 text-slate-900 dark:text-slate-100'
                : 'mr-2 bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              {msg.role === 'user' ? 'You' : 'Assistant'}
            </div>
            {msg.role === 'user' ? (
              <div className="whitespace-pre-wrap break-words leading-relaxed">
                {msg.text}
              </div>
            ) : (
              <AssistantMarkdown content={msg.text} />
            )}
          </div>
        ))}

        {isStreaming && (
          <div
            data-testid="assistant-streaming-bubble"
            className="mr-2 rounded-lg px-3 py-2 bg-slate-50 dark:bg-[#0D1220] border border-cyan-500/40 text-slate-800 dark:text-slate-200"
          >
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-cyan-600 dark:text-[#00D9FF] mb-1">
              <span>Assistant</span>
              <span data-testid="assistant-typing-indicator" className="animate-pulse">
                Typing...
              </span>
            </div>
            {streamingText ? (
              <AssistantMarkdown content={streamingText} />
            ) : (
              <span className="text-slate-400">Thinking...</span>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            data-testid="assistant-error"
            className="rounded-lg p-2.5 border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-snug">{error.message}</span>
            </div>
            {error.retryable && lastAttempt && (
              <button
                type="button"
                data-testid="assistant-retry-btn"
                onClick={handleRetry}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white/80 dark:bg-[#111827] border border-rose-500/40 hover:border-rose-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 shrink-0">
        <div className="flex items-end gap-1.5">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={MAX_CHAT_INPUT_CHARS}
            disabled={isStreaming}
            value={input}
            data-testid="assistant-input"
            aria-label="Ask LogicLab Assistant"
            placeholder="Ask about wiring, pinouts, or truth tables..."
            onChange={(e) => setInput(e.target.value.slice(0, MAX_CHAT_INPUT_CHARS))}
            onKeyDown={(e) => {
              if (shouldSubmitTextareaKey(e)) {
                e.preventDefault();
                void sendPrompt(input, includeCircuit);
              }
            }}
            className="flex-1 resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1220] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500 disabled:opacity-60"
          />
          {isStreaming ? (
            <button
              type="button"
              data-testid="assistant-stop-btn"
              onClick={stopStreaming}
              title="Stop generating"
              aria-label="Stop"
              className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-500 hover:bg-rose-500/25 cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="assistant-send-btn"
              disabled={!input.trim() || input.length > MAX_CHAT_INPUT_CHARS}
              onClick={() => void sendPrompt(input, includeCircuit)}
              title="Send message (Enter)"
              aria-label="Send"
              className="p-2 rounded-lg bg-cyan-600 dark:bg-[#00D9FF] text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
          <span>Enter to send · Shift+Enter newline</span>
          <span data-testid="assistant-char-counter">
            {input.length}/{MAX_CHAT_INPUT_CHARS}
          </span>
        </div>

        <p
          data-testid="assistant-footer"
          className="text-[10px] leading-snug text-slate-400 dark:text-slate-500 pt-0.5"
        >
          AI can make mistakes. Check pinouts against the datasheet. Your messages and
          circuit data are sent to Google&apos;s Gemini API.
        </p>
      </div>
    </div>
  );
}
