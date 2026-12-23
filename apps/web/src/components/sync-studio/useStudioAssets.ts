import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UnifiedAsset } from '@mff-data-hub/data/studio';
import { loadStudioAssets } from '@/lib/studioAssets';
import { bundledStudioAssets, type StudioClient } from '@/lib/syncStudioClient';
import { messageOf } from './StudioUi';

/** The library both tabs share. The bundled list stays on screen until the Studio server answers. */
export function useStudioAssets(client: StudioClient | null, revision: number) {
  const [live, setLive] = useState<{ client: StudioClient; assets: UnifiedAsset[] }>();
  const [error, setError] = useState('');
  const assets: readonly UnifiedAsset[] = client && live?.client === client ? live.assets : bundledStudioAssets();

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    void loadStudioAssets(client, controller.signal).then((next) => {
      if (controller.signal.aborted) return;
      setLive({ client, assets: next });
      setError('');
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) setError(messageOf(problem));
    });
    return () => controller.abort();
  }, [client, revision]);

  /** Shows a saved change at once; the next refresh replaces it with the server's own copy. */
  const put = useCallback((updated: UnifiedAsset) => {
    setLive((current) => current && {
      ...current,
      assets: current.assets.some((asset) => asset.id === updated.id) ? current.assets.map((asset) => asset.id === updated.id ? updated : asset) : [updated, ...current.assets],
    });
  }, []);

  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  return { assets, byId, ready: !client || live?.client === client, error, put };
}
