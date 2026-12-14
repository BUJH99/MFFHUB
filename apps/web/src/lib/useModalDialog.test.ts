import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDialogBackdropClick, openModalDialog, openOverlayFocus } from './useModalDialog';

function modalFixture() {
  const doc = { activeElement: null as Control | null, body: { style: { overflow: 'auto' } } };
  class Control {
    isConnected = true;
    tabIndex = 0;
    disabled = false;
    visible = true;
    focus = vi.fn(() => { doc.activeElement = this; });
    matches() { return this.disabled; }
    getClientRects() { return this.visible ? [{}] : []; }
  }
  const trigger = new Control();
  const first = new Control();
  const hidden = new Control(); hidden.visible = false;
  const disabled = new Control(); disabled.disabled = true;
  const heading = new Control(); heading.tabIndex = -1;
  const last = new Control();
  doc.activeElement = trigger;
  const listeners = new Map<string, (event: KeyboardEvent) => void>();
  const native = {
    open: false,
    showModal: vi.fn(() => { native.open = true; }),
    close: vi.fn(() => { native.open = false; }),
    querySelector: vi.fn((selector: string) => selector === 'dialog[open]' ? null : heading),
    querySelectorAll: () => [first, hidden, disabled, heading, last],
    addEventListener: (name: string, handler: (event: KeyboardEvent) => void) => listeners.set(name, handler),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', Control);
  const key = (key: string, shiftKey = false) => {
    const event = { key, shiftKey, preventDefault: vi.fn() };
    listeners.get('keydown')?.(event as unknown as KeyboardEvent);
    return event;
  };
  return { doc, trigger, first, last, heading, native, listeners, key, dialog: native as unknown as HTMLDialogElement };
}

afterEach(() => vi.unstubAllGlobals());

describe('shared native dialog lifecycle', () => {
  it('opens once, locks scrolling, and restores focus, overflow, and listeners on cleanup', () => {
    const f = modalFixture();
    const close = openModalDialog(f.dialog);
    expect(f.native.showModal).toHaveBeenCalledOnce();
    expect(f.doc.body.style.overflow).toBe('hidden');
    f.last.focus();
    close();
    expect(f.native.close).toHaveBeenCalledOnce();
    expect(f.doc.body.style.overflow).toBe('auto');
    expect(f.doc.activeElement).toBe(f.trigger);
    expect(f.listeners.size).toBe(0);
  });

  it('cycles Tab and Shift+Tab through enabled visible controls only', () => {
    const f = modalFixture();
    const close = openModalDialog(f.dialog);
    f.last.focus();
    expect(f.key('Tab').preventDefault).toHaveBeenCalledOnce();
    expect(f.doc.activeElement).toBe(f.first);
    expect(f.key('Tab', true).preventDefault).toHaveBeenCalledOnce();
    expect(f.doc.activeElement).toBe(f.last);
    f.first.focus();
    expect(f.key('Tab').preventDefault).not.toHaveBeenCalled();
    expect(f.key('Enter').preventDefault).not.toHaveBeenCalled();
    close();
  });

  it('supports initial heading focus and Shift+Tab back into the control cycle', () => {
    const f = modalFixture();
    const close = openModalDialog(f.dialog, { initialFocus: '[data-heading]', restoreFocusPreventScroll: true });
    expect(f.doc.activeElement).toBe(f.heading);
    expect(f.heading.focus).toHaveBeenCalledWith({ preventScroll: true });
    f.key('Tab', true);
    expect(f.doc.activeElement).toBe(f.last);
    close();
    expect(f.trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('does not reopen an open dialog, change opted-out scroll state, or focus a removed trigger', () => {
    const f = modalFixture();
    f.native.open = true;
    const close = openModalDialog(f.dialog, { lockScroll: false });
    expect(f.native.showModal).not.toHaveBeenCalled();
    expect(f.doc.body.style.overflow).toBe('auto');
    f.trigger.isConnected = false;
    close();
    expect(f.trigger.focus).not.toHaveBeenCalled();
  });
});

describe('shared overlay and backdrop helpers', () => {
  function overlayFixture() {
    const f = modalFixture();
    const outside = new (f.trigger.constructor as new () => typeof f.trigger)();
    const documentListeners = new Map<string, (event: KeyboardEvent) => void>();
    Object.assign(f.doc, {
      addEventListener: (name: string, handler: (event: KeyboardEvent) => void) => documentListeners.set(name, handler),
      removeEventListener: (name: string) => documentListeners.delete(name),
    });
    const container = { ...f.native, contains: (node: unknown) => [f.first, f.last, f.heading].includes(node as typeof f.first) } as unknown as HTMLElement;
    const key = (key: string, shiftKey = false, defaultPrevented = false) => {
      const event = { key, shiftKey, defaultPrevented, preventDefault: vi.fn() };
      documentListeners.get('keydown')?.(event as unknown as KeyboardEvent);
      return event;
    };
    return { ...f, outside, container, documentListeners, key };
  }

  it('locks scroll, focuses the initial target, handles Escape once, and restores focus', () => {
    const f = overlayFixture();
    const onEscape = vi.fn();
    const close = openOverlayFocus(f.container, { onEscape, initialFocus: '[data-heading]' });
    expect(f.doc.body.style.overflow).toBe('hidden');
    expect(f.doc.activeElement).toBe(f.heading);
    expect(f.key('Escape', false, true).preventDefault).not.toHaveBeenCalled();
    expect(onEscape).not.toHaveBeenCalled();
    expect(f.key('Escape').preventDefault).toHaveBeenCalledOnce();
    expect(onEscape).toHaveBeenCalledOnce();
    close();
    expect(f.doc.body.style.overflow).toBe('auto');
    expect(f.doc.activeElement).toBe(f.trigger);
    expect(f.documentListeners.size).toBe(0);
  });

  it('leaves Escape and Tab to a confirm dialog opened inside the overlay', () => {
    const f = overlayFixture();
    const onEscape = vi.fn();
    const close = openOverlayFocus(f.container, { onEscape });
    const nested = {};
    (f.container as unknown as { querySelector: (selector: string) => unknown }).querySelector = (selector) => selector === 'dialog[open]' ? nested : null;
    expect(f.key('Escape').preventDefault).not.toHaveBeenCalled();
    expect(f.key('Tab').preventDefault).not.toHaveBeenCalled();
    expect(onEscape).not.toHaveBeenCalled();
    close();
  });

  it('pulls escaped focus back inside and falls back when the opener is gone', () => {
    const f = overlayFixture();
    const fallback = f.outside;
    const close = openOverlayFocus(f.container, { onEscape: vi.fn(), fallbackFocus: () => fallback as unknown as HTMLElement });
    expect(f.doc.activeElement).toBe(f.first);
    f.outside.focus();
    expect(f.key('Tab').preventDefault).toHaveBeenCalledOnce();
    expect(f.doc.activeElement).toBe(f.first);
    f.trigger.isConnected = false;
    close();
    expect(f.doc.activeElement).toBe(fallback);
  });

  it('treats only clicks outside the dialog box as backdrop clicks', () => {
    const box = { getBoundingClientRect: () => ({ left: 100, top: 100, right: 500, bottom: 600 }) };
    const click = (target: unknown, clientX: number, clientY: number) => isDialogBackdropClick({ target, currentTarget: box, clientX, clientY } as never);
    expect(click({}, 50, 50)).toBe(false);
    expect(click(box, 300, 300)).toBe(false);
    expect(click(box, 99, 300)).toBe(true);
    expect(click(box, 300, 601)).toBe(true);
  });
});
