export type FullscreenDisplayMode = 'normal' | 'native' | 'focus';

export interface FullscreenElementLike {
  requestFullscreen?: () => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
  webkitRequestFullScreen?: () => Promise<void> | void;
}

export interface FullscreenDocumentLike {
  fullscreenElement?: unknown;
  webkitFullscreenElement?: unknown;
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitCancelFullScreen?: () => Promise<void> | void;
}

export interface KeyTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
  dataset?: Record<string, string | undefined>;
}

export interface KeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  target?: KeyTargetLike | EventTarget | null;
}

export const TOAST_ENTER_FULLSCREEN = 'Press Esc to exit full screen';
export const TOAST_FOCUS_FALLBACK =
  'Full screen was blocked by the browser. Using focus mode.';

export function getActiveFullscreenElement(
  doc: FullscreenDocumentLike | null | undefined
): unknown {
  if (!doc) return null;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isNativeFullscreenSupported(
  doc: FullscreenDocumentLike | null | undefined,
  el: FullscreenElementLike | null | undefined
): boolean {
  if (!doc || !el) return false;
  if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled === false) {
    return false;
  }
  if (
    typeof el.requestFullscreen !== 'function' &&
    typeof el.webkitRequestFullscreen !== 'function' &&
    typeof el.webkitRequestFullScreen !== 'function'
  ) {
    return false;
  }
  if (
    typeof el.requestFullscreen === 'function' &&
    doc.fullscreenEnabled === false &&
    typeof el.webkitRequestFullscreen !== 'function' &&
    typeof el.webkitRequestFullScreen !== 'function'
  ) {
    return false;
  }
  return true;
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Promise<unknown>).then === 'function'
  );
}

/**
 * Attempts to enter native browser Fullscreen (standard + webkit fallback).
 * If unavailable or rejected (e.g. iframe without permission), gracefully falls back to CSS focus mode.
 */
export async function enterWorkspaceFullscreen(
  el: FullscreenElementLike | null | undefined,
  doc: FullscreenDocumentLike | null | undefined
): Promise<{ mode: Exclude<FullscreenDisplayMode, 'normal'>; toast: string }> {
  if (!isNativeFullscreenSupported(doc, el) || !el) {
    return {
      mode: 'focus',
      toast: TOAST_FOCUS_FALLBACK,
    };
  }

  try {
    const req =
      el.requestFullscreen ??
      el.webkitRequestFullscreen ??
      el.webkitRequestFullScreen;
    if (!req) {
      return { mode: 'focus', toast: TOAST_FOCUS_FALLBACK };
    }
    const result = req.call(el);
    if (isPromiseLike(result)) {
      await result;
    }
    return {
      mode: 'native',
      toast: TOAST_ENTER_FULLSCREEN,
    };
  } catch {
    return {
      mode: 'focus',
      toast: TOAST_FOCUS_FALLBACK,
    };
  }
}

/**
 * Exits native fullscreen (if active) or CSS focus mode cleanly.
 */
export async function exitWorkspaceFullscreen(
  doc: FullscreenDocumentLike | null | undefined
): Promise<{ mode: 'normal' }> {
  const activeEl = getActiveFullscreenElement(doc);
  if (activeEl && doc) {
    try {
      const exitFn =
        doc.exitFullscreen ??
        doc.webkitExitFullscreen ??
        doc.webkitCancelFullScreen;
      if (typeof exitFn === 'function') {
        const res = exitFn.call(doc);
        if (isPromiseLike(res)) {
          await res;
        }
      }
    } catch {
      // Ignore errors if the browser already exited fullscreen
    }
  }
  return { mode: 'normal' };
}

/**
 * Synchronizes React display mode whenever the browser dispatches
 * `fullscreenchange` or `webkitfullscreenchange` (e.g. Esc or browser chrome exit).
 */
export function syncFullscreenChange(
  currentMode: FullscreenDisplayMode,
  workspaceEl: FullscreenElementLike | null | undefined,
  doc: FullscreenDocumentLike | null | undefined
): FullscreenDisplayMode {
  const activeEl = getActiveFullscreenElement(doc);
  if (workspaceEl && activeEl === workspaceEl) {
    return 'native';
  }
  if (!activeEl) {
    return currentMode === 'focus' ? 'focus' : 'normal';
  }
  return currentMode;
}

/**
 * Returns true if the event target is a text field, select, contentEditable, or knob control
 * where single-letter workspace hotkeys (like `F`) must be ignored.
 */
export function isTextInputTarget(target: KeyTargetLike | EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const t = target as KeyTargetLike;
  const tag = (t.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (t.isContentEditable) return true;
  const ceAttr = t.getAttribute?.('contenteditable');
  if (ceAttr === '' || ceAttr === 'true' || ceAttr === 'plaintext-only') {
    return true;
  }
  if (t.getAttribute?.('role') === 'textbox') {
    return true;
  }
  if (typeof t.closest === 'function' && t.closest('[contenteditable="true"]')) {
    return true;
  }
  if (t.dataset?.freqKnob === '1') {
    return true;
  }
  return false;
}

export function shouldToggleFullscreenHotkey(e: KeyEventLike): boolean {
  if (isTextInputTarget(e.target)) return false;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  return e.key.toLowerCase() === 'f';
}
