'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import styles from './CharacterEditorDialog.module.css';

export function CharacterEditorDialog({ label, title, onClose, children, testId, className }: { label: string; title?: ReactNode; onClose: () => void; children: ReactNode; testId?: string; className?: string }) {
  const dialogRef = useModalDialog();
  return <dialog ref={dialogRef} aria-label={label} className={`${styles.modal} ${className ?? ''}`} data-testid={testId} onCancel={(event) => { event.stopPropagation(); onClose(); }} onClose={(event) => event.stopPropagation()} onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}><div className={styles.modalHeader}><h3>{title ?? label}</h3><button type="button" aria-label={`${label} 닫기`} onClick={onClose}><X size={18} /></button></div>{children}</dialog>;
}
