'use client';

import { useState, type ReactNode } from 'react';
import { useModalDialog } from '@/lib/useModalDialog';

type Props = {
  titleId: string;
  title: string;
  description: ReactNode;
  /** Links the description for assistive technology when the caller needs a stable ID. */
  descriptionId?: string;
  confirmLabel?: string;
  dismissOnBackdrop?: boolean;
  classNames: { dialog: string; actions: string; cancel: string; confirm: string; error: string };
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ titleId, title, description, descriptionId, confirmLabel = '초기화', dismissOnBackdrop = false, classNames, onConfirm, onClose }: Props) {
  const dialogRef = useModalDialog();
  const [error, setError] = useState('');
  const confirm = () => {
    try { onConfirm(); onClose(); }
    catch { setError('변경 내용을 저장하지 못했습니다. 다시 시도해주세요.'); }
  };
  return (
    <dialog ref={dialogRef} className={classNames.dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (dismissOnBackdrop && event.target === event.currentTarget) onClose(); }}>
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{description}</p>
      {error ? <p className={classNames.error} role="alert">{error}</p> : null}
      <div className={classNames.actions}>
        <button type="button" className={classNames.cancel} onClick={onClose} autoFocus>취소</button>
        <button type="button" className={classNames.confirm} onClick={confirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
