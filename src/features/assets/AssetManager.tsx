import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { Notice } from '@/shared/ui/ui';
import { listDesignsUsingAsset } from '@/features/editor/persistence/designApi';
import { describeAssetUsage } from '@/features/editor/persistence/designManagement';
import { deleteUserAsset, renameUserAsset, uploadUserAsset } from './assetApi';
import { ASSET_MAX_BYTES, ASSET_MAX_PER_USER, type UserAsset } from './assets';
import { ASSET_IMAGE_KEY, USER_ASSETS_KEY } from './useUserAssets';

const btn = 'border border-gray-200 px-3 py-1.5 text-xs transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';

/** Choose one or more images from the device. Each file is checked and stored separately; one bad file never blocks the others. */
export function AssetUploader({ count }: { count: number }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<{ ok: number; errors: string[] } | null>(null);

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      if (!user) throw new Error('Sign in to upload images.');
      let ok = 0, current = count;
      const errors: string[] = [];
      for (const file of files) {
        try {
          await uploadUserAsset(file, user.id, current);
          ok++; current++;
        } catch (e) {
          errors.push(`${file.name}: ${e instanceof Error ? e.message : 'Upload failed.'}`);
        }
      }
      return { ok, errors };
    },
    onSuccess: (r) => { setReport(r); void queryClient.invalidateQueries({ queryKey: [USER_ASSETS_KEY] }); },
    onError: (e) => setReport({ ok: 0, errors: [e instanceof Error ? e.message : 'Upload failed.'] }),
  });

  return (
    <section aria-labelledby="upload-h" className="space-y-3 border border-gray-200 p-3">
      <h3 id="upload-h" className="text-sm font-semibold">Upload images</h3>
      <p className="text-xs text-gray-600">PNG, JPEG or WebP, up to {ASSET_MAX_BYTES / 1024 / 1024} MB each, {count} of {ASSET_MAX_PER_USER} used. Your images are private to your account.</p>
      <input
        ref={input} id="asset-file" type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={upload.isPending || !user}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length > 0) { setReport(null); upload.mutate(files); }
        }}
      />
      <label htmlFor="asset-file" className={`inline-block cursor-pointer border border-ink px-4 py-2 text-sm ${upload.isPending || !user ? 'pointer-events-none opacity-50' : 'hover:bg-gray-50'}`}>
        {upload.isPending ? 'Uploading…' : 'Choose images'}
      </label>
      <div aria-live="polite" className="space-y-2">
        {report && report.ok > 0 ? <Notice kind="success">{report.ok === 1 ? '1 image uploaded.' : `${report.ok} images uploaded.`}</Notice> : null}
        {report?.errors.map((m, i) => <Notice key={i} kind="error">{m}</Notice>)}
      </div>
    </section>
  );
}

/** Rename and delete for one of the user's own images. Deleting asks for a second click. */
export function AssetItemControls({ asset }: { asset: UserAsset }) {
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(asset.name);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: [USER_ASSETS_KEY] });

  const rename = useMutation({
    mutationFn: () => renameUserAsset(asset.id, name),
    onSuccess: () => { setRenaming(false); setMessage(null); void refresh(); },
    onError: (e) => setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not rename.' }),
  });
  const remove = useMutation({
    mutationFn: () => deleteUserAsset(asset),
    onSuccess: (r) => {
      queryClient.removeQueries({ queryKey: [ASSET_IMAGE_KEY, asset.id] });
      void refresh();
      if (!r.fileRemoved) setMessage({ ok: false, text: 'The image was removed from your list, but its file could not be deleted yet.' });
    },
    onError: (e) => { setConfirming(false); setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not delete.' }); },
  });
  // Before the second click, find out which saved designs use this image, so deleting it is never a silent surprise.
  const usage = useMutation({
    mutationFn: () => listDesignsUsingAsset(asset.id),
    onSuccess: () => setConfirming(true),
    onError: () => setConfirming(true),
  });
  const usageText = usage.isError ? 'Could not check which designs use this image. They may show an empty frame if you delete it.' : usage.data ? describeAssetUsage(usage.data) : null;
  const busy = rename.isPending || remove.isPending || usage.isPending;

  return (
    <div className="space-y-2">
      {renaming ? (
        <div className="flex gap-1">
          <label className="sr-only" htmlFor={`rename-${asset.id}`}>Image name</label>
          <input id={`rename-${asset.id}`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 border border-gray-200 bg-paper px-2 py-1 text-sm" />
          <button type="button" className={btn} disabled={busy} onClick={() => rename.mutate()}>Save</button>
          <button type="button" className={btn} disabled={busy} onClick={() => { setRenaming(false); setName(asset.name); setMessage(null); }}>Cancel</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">
          <button type="button" className={btn} disabled={busy} onClick={() => { setRenaming(true); setConfirming(false); }} aria-label={`Rename ${asset.name}`}>Rename</button>
          {confirming ? (
            <>
              <button type="button" className={`${btn} border-danger text-danger`} disabled={busy} onClick={() => remove.mutate()} aria-label={`Confirm deleting ${asset.name}`}>{remove.isPending ? 'Deleting…' : 'Confirm delete'}</button>
              <button type="button" className={btn} disabled={busy} onClick={() => setConfirming(false)}>Keep</button>
            </>
          ) : (
            <button type="button" className={btn} disabled={busy} onClick={() => usage.mutate()} aria-label={`Delete ${asset.name}`}>{usage.isPending ? 'Checking…' : 'Delete'}</button>
          )}
        </div>
      )}
      {confirming && !remove.isPending ? <p className="text-xs text-gray-600">{usageText ?? 'Designs that use this image will show an empty frame instead.'}</p> : null}
      {message ? <p role={message.ok ? 'status' : 'alert'} className={`text-xs ${message.ok ? '' : 'text-danger'}`}>{message.text}</p> : null}
    </div>
  );
}
