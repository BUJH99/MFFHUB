import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, ImagePlus, RotateCcw, Save, X } from 'lucide-react';
import {
  STUDIO_ASSET_TITLE_MAX_LENGTH, STUDIO_IMAGE_MAX_BYTES, type StudioAssetChanges, type UnifiedAsset, type UnifiedAssetCategory,
} from '@mff-data-hub/data/studio';
import { CATEGORY_LABELS, resolveStudioMediaUrl, studioPublicPreview, StudioRequestError, type StudioClient } from '@/lib/syncStudioClient';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import AssetThumbnail from './AssetThumbnail';
import { messageOf } from './StudioUi';
import styles from './SyncStudio.module.css';

type Props = {
  client: StudioClient;
  asset?: UnifiedAsset;
  initialCategory?: UnifiedAssetCategory;
  busy: boolean;
  docked?: boolean;
  onSaving: (value: boolean) => void;
  onSave: (asset: UnifiedAsset) => void;
  onCancel: () => void;
};

function encodeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1]);
    reader.onerror = () => reject(new Error('이미지 파일을 읽을 수 없어요.'));
    reader.readAsDataURL(file);
  });
}

export function StudioAssetEditor({ client, asset, initialCategory = 'items', busy, docked = false, onSaving, onSave, onCancel }: Props) {
  const [refreshed, setRefreshed] = useState<{ previous: UnifiedAsset | undefined; latest: UnifiedAsset }>();
  const base = refreshed?.previous === asset ? refreshed?.latest ?? asset : asset;
  const [draftTitle, setTitle] = useState<string>();
  const [draftCategory, setCategory] = useState<UnifiedAssetCategory>();
  const title = draftTitle ?? base?.title ?? '';
  const category = draftCategory ?? base?.category ?? initialCategory;
  const [file, setFile] = useState<File>();
  const [filePreview, setFilePreview] = useState('');
  const [resetImage, setResetImage] = useState(false);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const categoryLabel = useId();
  const creationId = useRef<string | undefined>(undefined);
  const saving = useRef(false);

  const focusTitle = !docked || !asset;
  useEffect(() => { if (focusTitle) titleInput.current?.focus(); }, [focusTitle]);
  useEffect(() => {
    if (!file) {
      setFilePreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const dirty = !base || title.trim() !== base.title || category !== base.category || !!file || resetImage;
  const storedImage = base && !resetImage ? base.studioEdit?.image : undefined;
  const appliedUrl = base?.appliedOverride?.entry.publicUrl ?? base?.promotedRecord?.publicUrl;
  const priorImage = base?.preferredImage?.previewUrl ?? (appliedUrl && studioPublicPreview(appliedUrl))
    ?? base?.catalogPreview?.previewUrl ?? base?.previewUrl;
  const displayUrl = file ? filePreview : resolveStudioMediaUrl(client.baseUrl, storedImage?.previewUrl ?? priorImage ?? '');

  function pickImage(next: File | undefined) {
    if (!next) return;
    if (next.size > STUDIO_IMAGE_MAX_BYTES || next.size === 0) {
      setFileError('8MB 이하의 이미지 파일을 선택해 주세요.');
      setFile(undefined);
      return;
    }
    if (next.type && !['image/png', 'image/jpeg', 'image/webp'].includes(next.type)) {
      setFileError('PNG, JPEG 또는 WebP 이미지를 선택해 주세요.');
      setFile(undefined);
      return;
    }
    setFile(next);
    setResetImage(false);
    setFileError('');
    if (!conflict) setError('');
  }

  async function refreshBase() {
    if (!base || pending) return;
    try {
      setPending(true);
      const latest = await client.asset(base.id);
      setTitle((value) => value?.trim() === base.title ? undefined : value);
      setCategory((value) => value === base.category ? undefined : value);
      if (!latest.studioEdit?.image) setResetImage(false);
      setRefreshed({ previous: asset, latest });
      setConflict(false);
      setError('');
    } catch (problem) {
      setError(messageOf(problem));
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || saving.current) return;
    saving.current = true;
    setPending(true);
    onSaving(true);
    setError('');
    try {
      const changes: StudioAssetChanges = {
        title: title.trim() === base?.title ? undefined : title.trim(),
        category: category === base?.category ? undefined : category,
        image: file ? await encodeImage(file) : resetImage ? null : undefined,
      };
      const result = base ? await client.editAsset(base.id, base.studioEdit?.version ?? null, changes)
        : await client.createAsset(creationId.current ??= crypto.randomUUID(), changes);
      setTitle(undefined);
      setCategory(undefined);
      setFile(undefined);
      setResetImage(false);
      if (fileInput.current) fileInput.current.value = '';
      onSave(result);
    } catch (problem) {
      setConflict(!!base && problem instanceof StudioRequestError && problem.code === 'asset-version-conflict');
      setError(messageOf(problem));
    } finally {
      saving.current = false;
      setPending(false);
      onSaving(false);
    }
  }

  const canSave = !busy && !pending && !conflict && !fileError && dirty && !!title.trim() && (!!base || !!file);

  return (
    <form className={styles.assetEditor} data-docked={docked || undefined} onSubmit={(event) => void submit(event)}>
      <div className={styles.assetEditorFields}>
        <label className={styles.field}><span>이름</span>
          <input ref={titleInput} data-edit-title required maxLength={STUDIO_ASSET_TITLE_MAX_LENGTH} value={title}
            onChange={(event) => setTitle(event.target.value === base?.title ? undefined : event.target.value)} disabled={pending} />
        </label>
        <label className={styles.field}><span id={categoryLabel}>분류</span>
          <span className={styles.categorySelectWrap}>
            <select className={`${styles.select} ${styles.categorySelect}`} aria-labelledby={categoryLabel} value={category} disabled={pending} onChange={(event) => {
              const next = event.target.value as UnifiedAssetCategory;
              setCategory(next === base?.category ? undefined : next);
            }}>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <ChevronDown className={styles.categorySelectChevron} size={16} aria-hidden="true" />
          </span>
        </label>
      </div>
      <div className={styles.assetEditorImage}>
        <div className={styles.assetEditorThumb}>
          {displayUrl ? <AssetThumbnail src={displayUrl} label={title || '이미지 미리보기'} backdrop="checker" />
            : <div className={styles.assetEditorPlaceholder}><ImagePlus size={24} aria-hidden="true" /></div>}
        </div>
        <div className={styles.stackSmall}>
          <label className={styles.field}>
            <span>사진 파일</span>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" disabled={pending}
              onChange={(event) => pickImage(event.target.files?.[0])} />
            <small>{resetImage ? '저장하면 원본 이미지가 표시돼요.' : 'PNG, JPEG, WebP · 최대 8MB'}</small>
          </label>
          <div className={styles.actions}>
            {(file || fileError) && <button type="button" className={styles.textButton} disabled={pending} onClick={() => {
              if (fileInput.current) fileInput.current.value = '';
              setFile(undefined);
              setFileError('');
              if (!conflict) setError('');
            }}>파일 선택 취소</button>}
            {base?.studioEdit?.image && !base.studioEdit.created && !file && <button type="button" className={styles.textButton} disabled={pending}
              onClick={() => setResetImage((value) => !value)}><RotateCcw size={14} />{resetImage ? '복원 취소' : '원본 사진으로 복원'}</button>}
          </div>
        </div>
      </div>
      {(fileError || error) && <div className={styles.notice} role="alert">{fileError || error}
        {conflict && <button type="button" className={styles.textButton} disabled={pending} onClick={() => void refreshBase()}>최신 내용 불러오기</button>}
      </div>}
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={!canSave}>
          <Save size={16} aria-hidden="true" />{pending ? '저장 중…' : base ? '변경 사항 저장' : '에셋 추가'}
        </button>
        <button type="button" className={styles.secondary} disabled={pending} onClick={onCancel}>취소</button>
      </div>
    </form>
  );
}

export function StudioAddAssetDialog(props: Omit<Props, 'asset' | 'onSaving'>) {
  const [saving, setSaving] = useState(false);
  const ref = useModalDialog({ initialFocus: '[data-edit-title]', restoreFocusPreventScroll: true });
  const close = () => { if (!saving) props.onCancel(); };
  return (
    <dialog ref={ref} className={styles.drawer} aria-labelledby="studio-add-title"
      onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (isDialogBackdropClick(event)) close(); }}>
      <header className={styles.drawerHeader}>
        <h2 id="studio-add-title" className={styles.editorHeading}><ImagePlus size={19} aria-hidden="true" />에셋 추가</h2>
        <button className={styles.iconButton} type="button" aria-label="에셋 추가 닫기" disabled={saving} onClick={close}><X size={22} /></button>
      </header>
      <div className={styles.drawerBody}><StudioAssetEditor {...props} onCancel={close} onSaving={setSaving} /></div>
    </dialog>
  );
}
