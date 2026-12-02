'use client';

import { useEffect, useRef } from 'react';

type ModalOptions = {
  initialFocus?: string;
  lockScroll?: boolean;
  restoreFocusPreventScroll?: boolean;
};

/** Shared native-dialog lifecycle, also exercised directly by the focus/cleanup tests. */
export function openModalDialog(dialog: HTMLDialogElement, { initialFocus, lockScroll = true, restoreFocusPreventScroll = false }: ModalOptions = {}) {
  const previousFocus = document.activeElement;
  const previousOverflow = document.body.style.overflow;
  if (lockScroll) document.body.style.overflow = 'hidden';
  if (!dialog.open) dialog.showModal();
  if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus({ preventScroll: true });

  const keepFocusInside = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
      .filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement as HTMLElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  dialog.addEventListener('keydown', keepFocusInside);
  return () => {
    dialog.removeEventListener('keydown', keepFocusInside);
    if (dialog.open) dialog.close();
    if (lockScroll) document.body.style.overflow = previousOverflow;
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
