import { useEffect, useRef, useState, type FormEvent } from 'react';
import { STUDIO_IMAGE_MAX_BYTES, type StudioAssetChanges, type UnifiedAsset, type UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import { StudioRequestError, type StudioClient } from '@/lib/syncStudioClient';
import { messageOf } from './StudioUi';

const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const IMAGE_ACCEPT = [...imageTypes, '.png', '.jpg', '.jpeg', '.webp'].join(',');

function encodeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1]);
    reader.onerror = () => reject(new Error('이미지 파일 읽기 불가'));
    reader.readAsDataURL(file);
  });
}

/** Draft of an asset's name, category and photo. Without `asset` it is a new one, which needs all three. */
export function useAssetEditor({ client, asset, initialCategory = 'items', busy, onSaving, onSave }: {
  client: StudioClient | null; asset?: UnifiedAsset; initialCategory?: UnifiedAssetCategory; busy: boolean;
  onSaving: (value: boolean) => void; onSave: (asset: UnifiedAsset) => void;
}) {
  const [refreshed, setRefreshed] = useState<{ previous: UnifiedAsset | undefined; latest: UnifiedAsset }>();
  const base = refreshed && refreshed.previous === asset ? refreshed.latest : asset;
  const [draftTitle, setDraftTitle] = useState<string>();
  const [draftCategory, setDraftCategory] = useState<UnifiedAssetCategory>();
  const title = draftTitle ?? base?.title ?? '';
  const category = draftCategory ?? base?.category ?? initialCategory;
  const [file, setFile] = useState<File>();
  const [filePreview, setFilePreview] = useState('');
  const [resetImage, setResetImage] = useState(false);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState(false);
  const creationId = useRef<string | undefined>(undefined);
  const saving = useRef(false);

  useEffect(() => {
    if (!file) { setFilePreview(''); return; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const dirty = base ? title.trim() !== base.title || category !== base.category || Boolean(file) || resetImage : Boolean(file || draftTitle);
  const canSave = Boolean(client) && !busy && !pending && !conflict && !fileError && dirty && Boolean(title.trim()) && Boolean(base || file);

  function pickImage(next: File | undefined) {
    if (!next) return;
    if (next.size > STUDIO_IMAGE_MAX_BYTES || next.size === 0) { setFileError('8MB 이하의 이미지 파일 선택 필요'); return; }
    if (next.type && !imageTypes.includes(next.type)) { setFileError('PNG, JPEG 또는 WebP 이미지 선택 필요'); return; }
    setFile(next);
    setResetImage(false);
    setFileError('');
    if (!conflict) setError('');
    if (!base && !title.trim()) setDraftTitle(next.name.replace(/\.[^.]+$/, ''));
  }

  function discard() {
    setDraftTitle(undefined);
    setDraftCategory(undefined);
    setFile(undefined);
    setResetImage(false);
    setFileError('');
    if (!conflict) setError('');
  }

  /** After another window saved first: keep what was typed here, on top of the newest version. */
  async function refreshBase() {
    if (!client || !base || pending) return;
    try {
      setPending(true);
      const latest = await client.asset(base.id);
      setDraftTitle((value) => value?.trim() === base.title ? undefined : value);
      setDraftCategory((value) => value === base.category ? undefined : value);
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
    if (!client || !canSave || saving.current) return;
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
      const saved = base ? await client.editAsset(base.id, base.studioEdit?.version ?? null, changes)
        : await client.createAsset(creationId.current ??= crypto.randomUUID(), changes);
      discard();
      onSave(saved);
    } catch (problem) {
      setConflict(Boolean(base) && problem instanceof StudioRequestError && problem.code === 'asset-version-conflict');
      setError(messageOf(problem));
    } finally {
      saving.current = false;
      setPending(false);
      onSaving(false);
    }
  }

  return {
    title, category, filePreview, resetImage, dirty, canSave, pending, conflict, error: fileError || error, hasFile: Boolean(file),
    setTitle: (value: string) => setDraftTitle(value === base?.title ? undefined : value),
    setCategory: (value: UnifiedAssetCategory) => setDraftCategory(value === base?.category ? undefined : value),
    toggleReset: () => setResetImage((value) => !value),
    pickImage, discard, refreshBase, submit,
  };
}
