import { describe, expect, it, vi } from 'vitest';
import {
  FullscreenDisplayMode,
  FullscreenDocumentLike,
  FullscreenElementLike,
  TOAST_ENTER_FULLSCREEN,
  TOAST_FOCUS_FALLBACK,
  enterWorkspaceFullscreen,
  exitWorkspaceFullscreen,
  shouldToggleFullscreenHotkey,
  syncFullscreenChange,
} from '../fullscreenController';

describe('fullscreenController — Fullscreen API, webkit fallback, Esc sync & hotkey filtering', () => {
  it('enters native fullscreen using standard requestFullscreen and shows Esc toast', async () => {
    const requestFullscreen = vi.fn(async () => {});
    const el: FullscreenElementLike = { requestFullscreen };
    const doc: FullscreenDocumentLike = {
      fullscreenEnabled: true,
      fullscreenElement: null,
    };

    const res = await enterWorkspaceFullscreen(el, doc);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(res.mode).toBe('native');
    expect(res.toast).toBe(TOAST_ENTER_FULLSCREEN);
  });

  it('supports webkitRequestFullscreen fallback when standard requestFullscreen is absent', async () => {
    const webkitRequestFullscreen = vi.fn(() => {});
    const el: FullscreenElementLike = { webkitRequestFullscreen };
    const doc: FullscreenDocumentLike = {
      webkitFullscreenEnabled: true,
      webkitFullscreenElement: null,
    };

    const res = await enterWorkspaceFullscreen(el, doc);
    expect(webkitRequestFullscreen).toHaveBeenCalledTimes(1);
    expect(res.mode).toBe('native');
    expect(res.toast).toBe(TOAST_ENTER_FULLSCREEN);
  });

  it('exits native fullscreen cleanly via exitFullscreen or webkitExitFullscreen', async () => {
    const el: FullscreenElementLike = { requestFullscreen: vi.fn() };
    const exitFullscreen = vi.fn(async () => {});
    const doc: FullscreenDocumentLike = {
      fullscreenElement: el,
      exitFullscreen,
    };

    const res = await exitWorkspaceFullscreen(doc);
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(res.mode).toBe('normal');

    const webkitExitFullscreen = vi.fn(() => {});
    const webkitDoc: FullscreenDocumentLike = {
      webkitFullscreenElement: el,
      webkitExitFullscreen,
    };
    const res2 = await exitWorkspaceFullscreen(webkitDoc);
    expect(webkitExitFullscreen).toHaveBeenCalledTimes(1);
    expect(res2.mode).toBe('normal');
  });

  it('syncs state back to normal when user exits native fullscreen with Esc or browser chrome (fullscreenchange)', () => {
    const el: FullscreenElementLike = { requestFullscreen: vi.fn() };
    const doc: FullscreenDocumentLike = { fullscreenElement: el };

    // Entered native fullscreen
    let mode: FullscreenDisplayMode = syncFullscreenChange('normal', el, doc);
    expect(mode).toBe('native');

    // User hits Esc -> browser clears fullscreenElement and fires fullscreenchange
    doc.fullscreenElement = null;
    mode = syncFullscreenChange(mode, el, doc);
    expect(mode).toBe('normal');

    // Unrelated fullscreenchange while in CSS focus mode keeps focus mode intact
    expect(syncFullscreenChange('focus', el, doc)).toBe('focus');
  });

  it('falls back to CSS focus mode with explanatory toast when Fullscreen API is rejected or unavailable', async () => {
    // Case 1: browser/iframe rejects requestFullscreen promise
    const rejectedEl: FullscreenElementLike = {
      requestFullscreen: vi.fn(async () => {
        throw new DOMException('Permissions check failed', 'NotAllowedError');
      }),
    };
    const doc: FullscreenDocumentLike = {
      fullscreenEnabled: true,
      fullscreenElement: null,
    };
    const rejectedRes = await enterWorkspaceFullscreen(rejectedEl, doc);
    expect(rejectedRes.mode).toBe('focus');
    expect(rejectedRes.toast).toBe(TOAST_FOCUS_FALLBACK);

    // Case 2: API unavailable / disabled by iframe policy
    const disabledDoc: FullscreenDocumentLike = {
      fullscreenEnabled: false,
      webkitFullscreenEnabled: false,
    };
    const unavailRes = await enterWorkspaceFullscreen(
      { requestFullscreen: vi.fn() },
      disabledDoc
    );
    expect(unavailRes.mode).toBe('focus');
    expect(unavailRes.toast).toBe(TOAST_FOCUS_FALLBACK);
  });

  it('toggles on F hotkey but ignores F while typing in inputs, textareas, selects, or contentEditable', () => {
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        target: { tagName: 'DIV', isContentEditable: false },
      })
    ).toBe(true);
    expect(
      shouldToggleFullscreenHotkey({
        key: 'F',
        target: { tagName: 'BODY', isContentEditable: false },
      })
    ).toBe(true);

    // Modified shortcuts (e.g. Ctrl+F browser find) must be ignored
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        ctrlKey: true,
        target: { tagName: 'DIV' },
      })
    ).toBe(false);

    // Text fields must ignore F
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        target: { tagName: 'INPUT' },
      })
    ).toBe(false);
    expect(
      shouldToggleFullscreenHotkey({
        key: 'F',
        target: { tagName: 'TEXTAREA' },
      })
    ).toBe(false);
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        target: { tagName: 'SELECT' },
      })
    ).toBe(false);
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        target: { tagName: 'DIV', isContentEditable: true },
      })
    ).toBe(false);
    expect(
      shouldToggleFullscreenHotkey({
        key: 'f',
        target: { tagName: 'DIV', getAttribute: (n) => (n === 'role' ? 'textbox' : null) },
      })
    ).toBe(false);
  });
});
