'use client';

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { openOverlayFocus } from '@/lib/useModalDialog';
import styles from './Header.module.css';

/** Header overlay panel (settings, menu search): focus trap, Escape and backdrop close. */
export function ModalShell({ title, subtitle, aside, onClose, children, bodyRef }: {
  title: string;
  subtitle: string;
  aside?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Lets menus inside the panel portal into it so the focus trap keeps them reachable. */
  bodyRef?: RefObject<HTMLDivElement | null>;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    return openOverlayFocus(panel, { initialFocus: '[data-autofocus]', onEscape: () => onCloseRef.current() });
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal((
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="배경을 눌러 패널 닫기" onClick={onClose} className={styles.backdrop} tabIndex={-1} />
      <section ref={panelRef} className={styles.panel}>
        <div className={styles.panelHeading}>
          <div className={styles.panelHeadingText}>
            <p className={styles.panelEyebrow}>{subtitle}</p>
            <h3 id={titleId} className={styles.panelTitle}>{title}</h3>
          </div>
          {aside}
          <button type="button" aria-label="패널 닫기" onClick={onClose} className={styles.panelClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div ref={bodyRef} className={styles.panelBody}>{children}</div>
      </section>
    </div>
  ), document.body);
}
