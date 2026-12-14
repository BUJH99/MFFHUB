'use client';

import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react';

type ModalOptions = {
  initialFocus?: string;
  lockScroll?: boolean;
  restoreFocusPreventScroll?: boolean;
};

type TabKeyEvent = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>;

const focusableSelector = 'button, input, select, textarea, a[href], [tabindex]';

/** Enabled, visible, keyboard-reachable controls inside a dialog or overlay. */
export function getFocusableControls(container: ParentNode) {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
}

/**
 * Keep Tab and Shift+Tab cycling inside `container`. `wrapOutside` also pulls focus
 * back in when it has escaped, which only document-level overlay listeners can see.
 */
export function trapTabKey(container: HTMLElement, event: TabKeyEvent, wrapOutside = false) {
  if (event.key !== 'Tab') return;
  const controls = getFocusableControls(container);
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) return;
  const active = document.activeElement;
  const outside = wrapOutside && !container.contains(active);
  if (event.shiftKey && (active === first || outside || !controls.includes(active as HTMLElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || outside)) {
    event.preventDefault();
    first.focus();
  }
}

/** True for a click on a native dialog's backdrop rather than on its content box. */
export function isDialogBackdropClick(event: ReactMouseEvent<HTMLElement>) {
  if (event.target !== event.currentTarget) return false;
  const bounds = event.currentTarget.getBoundingClientRect();
  return event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
}

function lockBodyScroll() {
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  return () => { document.body.style.overflow = previousOverflow; };
}

/** Shared native-dialog lifecycle, also exercised directly by the focus/cleanup tests. */
export function openModalDialog(dialog: HTMLDialogElement, { initialFocus, lockScroll = true, restoreFocusPreventScroll = false }: ModalOptions = {}) {
  const previousFocus = document.activeElement;
  const unlockScroll = lockScroll ? lockBodyScroll() : undefined;
  if (!dialog.open) dialog.showModal();
  if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });

  const keepFocusInside = (event: KeyboardEvent) => trapTabKey(dialog, event);
  dialog.addEventListener('keydown', keepFocusInside);
  return () => {
    dialog.removeEventListener('keydown', keepFocusInside);
    if (dialog.open) dialog.close();
    unlockScroll?.();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: restoreFocusPreventScroll });
  };
}

export function useModalDialog({ initialFocus, lockScroll = true, restoreFocusPreventScroll = false }: ModalOptions = {}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog) return openModalDialog(dialog, { initialFocus, lockScroll, restoreFocusPreventScroll });
  }, [initialFocus, lockScroll, restoreFocusPreventScroll]);
  return dialogRef;
}

type OverlayOptions = {
  onEscape: () => void;
  /** Selector for the first focus target; falls back to the first focusable control. */
  initialFocus?: string;
  /** Used when the element that opened the overlay is gone or hidden by the time it closes. */
  fallbackFocus?: () => HTMLElement | null | undefined;
  restoreFocusPreventScroll?: boolean;
};

/**
 * Lifecycle for portal/div overlays that cannot use a native `<dialog>`: scroll lock,
 * initial focus, Escape, Tab containment, and focus restoration on cleanup.
 */
export function openOverlayFocus(container: HTMLElement, { onEscape, initialFocus, fallbackFocus, restoreFocusPreventScroll = false }: OverlayOptions) {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const unlockScroll = lockBodyScroll();
  const firstTarget = (initialFocus ? container.querySelector<HTMLElement>(initialFocus) : null) ?? getFocusableControls(container)[0];
  firstTarget?.focus();

  const handleKeyDown = (event: KeyboardEvent) => {
    // A confirm <dialog> opened from this overlay owns Escape and Tab until it closes.
    if (container.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      if (event.defaultPrevented) return;
      event.preventDefault();
      onEscape();
      return;
    }
    trapTabKey(container, event, true);
  };
  document.addEventListener('keydown', handleKeyDown);
  return () => {
    document.removeEventListener('keydown', handleKeyDown);
    unlockScroll();
    const target = previousFocus?.isConnected && previousFocus.getClientRects().length ? previousFocus : fallbackFocus?.();
    target?.focus({ preventScroll: restoreFocusPreventScroll });
  };
}
