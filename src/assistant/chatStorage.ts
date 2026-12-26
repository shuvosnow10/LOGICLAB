export const ASSISTANT_STORAGE_KEY = 'logiclab_assistant_history_v1';
export const MAX_HISTORY_MESSAGES = 30;
export const MAX_CHAT_INPUT_CHARS = 2000;

export interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export type AssistantErrorKind =
  | 'NOT_CONFIGURED'
  | 'ENDPOINT_NOT_FOUND'
  | 'OFFLINE'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'BLOCKED_CONTENT'
  | 'ABORTED'
  | 'UNKNOWN';

export interface AssistantUiError {
  kind: AssistantErrorKind;
  message: string;
  retryable: boolean;
}

export const QUICK_ACTION_CHIPS: ReadonlyArray<{
  id: string;
  label: string;
  prompt: string;
}> = [
  {
    id: 'explain-circuit',
    label: 'Explain this circuit',
    prompt: 'Explain how this circuit is wired and what it does right now.',
  },
  {
    id: 'led-not-lighting',
    label: "Why isn't my LED lighting?",
    prompt:
      "Why isn't my LED lighting? Check power, ground, switch inputs, and connections in my circuit.",
  },
  {
    id: 'check-wiring',
    label: 'Check my wiring',
    prompt:
      'Please check my wiring for missing power, floating inputs, conflicts, or pin mismatches.',
  },
  {
    id: 'explain-selected-ic',
    label: 'Explain the selected IC',
    prompt:
      'Explain the selected IC on my breadboard, including its pinout, power pins, and truth table.',
  },
];

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function trimHistoryToCap(
  messages: AssistantMessage[],
  cap = MAX_HISTORY_MESSAGES
): AssistantMessage[] {
  if (messages.length <= cap) return messages;
  return messages.slice(-cap);
}

export function loadChatHistory(storage?: StorageLike | null): AssistantMessage[] {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return [];
  try {
    const raw = store.getItem(ASSISTANT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: AssistantMessage[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'object' &&
        item !== null &&
        (item as { role?: unknown }).role &&
        ((item as { role?: unknown }).role === 'user' ||
          (item as { role?: unknown }).role === 'model') &&
        typeof (item as { text?: unknown }).text === 'string'
      ) {
        valid.push({
          id:
            typeof (item as { id?: unknown }).id === 'string'
              ? (item as { id: string }).id
              : `msg-${valid.length}`,
          role: (item as { role: 'user' | 'model' }).role,
          text: (item as { text: string }).text,
          createdAt:
            typeof (item as { createdAt?: unknown }).createdAt === 'string'
              ? (item as { createdAt: string }).createdAt
              : '',
        });
      }
    }
    return trimHistoryToCap(valid);
  } catch {
    return [];
  }
}

export function saveChatHistory(
  messages: AssistantMessage[],
  storage?: StorageLike | null
): AssistantMessage[] {
  const trimmed = trimHistoryToCap(messages).map((m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    createdAt: m.createdAt,
  }));
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return trimmed;
  try {
    store.setItem(ASSISTANT_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}

export function clearChatHistory(storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.removeItem(ASSISTANT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface TargetLike {
  dataset?: Record<string, string | undefined>;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

/**
 * Returns true if focus / event target is anywhere inside the Assistant panel.
 * While true, all global workspace hotkeys (V, W, M, H, F, E, Delete, Ctrl+Z, etc.) are ignored.
 */
export function isAssistantPanelTarget(
  target: TargetLike | EventTarget | null | undefined
): boolean {
  if (!target || typeof target !== 'object') return false;
  const t = target as TargetLike;
  if (t.dataset?.assistantPanel === 'true') return true;
  if (t.getAttribute?.('data-assistant-panel') === 'true') return true;
  if (typeof t.closest === 'function' && t.closest('[data-assistant-panel="true"]')) {
    return true;
  }
  return false;
}

/**
 * Safe link validator: allows only http: and https: URLs.
 */
export function sanitizeMarkdownHref(href: string | undefined): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, 'https://logiclab.invalid');
    if (trimmed.startsWith('//')) return null;
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? parsed.href
        : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function mapAssistantHttpError(
  status: number,
  bodyText: string,
  contentType: string
): AssistantUiError {
  const ct = contentType.toLowerCase();
  if (status === 404 || ct.includes('text/html')) {
    return {
      kind: 'ENDPOINT_NOT_FOUND',
      message: 'The assistant is available on the deployed site, not in this preview.',
      retryable: true,
    };
  }

  let code = '';
  let serverMsg = '';
  try {
    const parsed = JSON.parse(bodyText) as { code?: unknown; error?: unknown };
    if (typeof parsed.code === 'string') code = parsed.code;
    if (typeof parsed.error === 'string') serverMsg = parsed.error;
  } catch {
    // Non-JSON response body
  }

  if (status === 503 || code === 'NOT_CONFIGURED' || code === 'ASSISTANT_DISABLED') {
    return {
      kind: 'NOT_CONFIGURED',
      message: serverMsg || 'Assistant is not configured on this server yet.',
      retryable: true,
    };
  }

  if (status === 429 || code === 'RATE_LIMITED') {
    return {
      kind: 'RATE_LIMITED',
      message:
        serverMsg ||
        'Too many requests right now. Please wait a few minutes and try again.',
      retryable: true,
    };
  }

  if (status === 504 || code === 'TIMEOUT') {
    return {
      kind: 'TIMEOUT',
      message: serverMsg || 'The request timed out. Please try again.',
      retryable: true,
    };
  }

  if (code === 'BLOCKED_CONTENT') {
    return {
      kind: 'BLOCKED_CONTENT',
      message:
        serverMsg ||
        'That response was blocked by safety filters. Try rephrasing your question.',
      retryable: true,
    };
  }

  return {
    kind: 'UNKNOWN',
    message: serverMsg || 'Could not reach the assistant right now. Please try again.',
    retryable: true,
  };
}
