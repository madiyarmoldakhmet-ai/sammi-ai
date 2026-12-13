import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { listMyOrganizations } from '@/features/business/applicationApi';
import { Field, Notice, PrimaryButton, SelectField, StatusBadge, TextareaField } from '@/shared/ui/ui';
import { buildTree } from './categories';
import { EmptyState, Loading, MarketShell, ProductImage, ghostButton } from './components';
import { useCategories, useCurrency } from './hooks';
import { fetchProduct } from './marketplaceApi';
import { centsToInput } from './money';
import { createDraftProduct, deleteProduct, removeProductImage, saveVariants, setProductStatus, updateProduct, uploadProductImage } from './sellerApi';
import {
  IMAGE_TYPES, MAX_IMAGES, MAX_VARIANTS, diffVariants, publishBlockers, validateProductForm, validateVariants, type ProductForm, type VariantDraft,
} from './sellerLogic';

const STATUS_TONE = { active: 'approved', draft: 'pending', archived: 'rejected' } as const;
const STATUS_LABEL = { active: 'Published', draft: 'Draft', archived: 'Archived' } as const;

function withField(field: 'size' | 'color' | 'stock' | 'sku', value: string): Partial<VariantDraft> {
  const patch: Partial<VariantDraft> = {};
  patch[field] = value;
  return patch;
}

/** Is the signed-in user an owner/manager of this ACTIVE shop? (The database enforces it; this decides what the page offers.) */
function useCanManage(orgId: string | null) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const orgs = useQuery({ queryKey: ['my-organizations', userId], queryFn: () => listMyOrganizations(userId), enabled: userId !== '' });
  const org = orgs.data?.find((o) => o.id === orgId) ?? null;
  return { loading: orgs.isPending, error: orgs.isError ? orgs.error.message : null, org, canManage: org !== null && org.status === 'active' && (org.role === 'owner' || org.role === 'manager') };
}

function CategoryOptions() {
  const categories = useCategories();
  const tree = buildTree(categories.data ?? []);
  return (
    <>
      <option value="">Choose a category…</option>
      {tree.map((top) => (
        <optgroup key={top.id} label={top.name}>
          <option value={top.id}>{top.name} (general)</option>
          {top.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </optgroup>
      ))}
    </>
  );
}

function DetailsForm({ initial, submitLabel, onSubmit, pending, error, saved }: {
  initial: ProductForm; submitLabel: string; onSubmit: (form: ProductForm) => void; pending: boolean; error: string | null; saved?: boolean;
}) {
  const currency = useCurrency();
  const [form, setForm] = useState<ProductForm>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof ProductForm, string>>>({});
  const set = (patch: Partial<ProductForm>) => setForm({ ...form, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateProductForm(form);
    if (!check.ok) { setErrors(check.errors); return; }
    setErrors({});
    onSubmit(form);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Name" id="p-title" value={form.title} maxLength={120} error={errors.title} onChange={(e) => set({ title: e.target.value })} />
      <SelectField label="Category" id="p-cat" value={form.categoryId} error={errors.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
        <CategoryOptions />
      </SelectField>
      <TextareaField label="Description" id="p-desc" rows={6} value={form.description} error={errors.description} onChange={(e) => set({ description: e.target.value })} />
      <Field label={`Price (${currency.data ?? 'USD'})`} id="p-price" inputMode="decimal" value={form.price} error={errors.price} onChange={(e) => set({ price: e.target.value })} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      {saved ? <Notice kind="success">Saved.</Notice> : null}
      <PrimaryButton type="submit" disabled={pending}>{pending ? 'Saving…' : submitLabel}</PrimaryButton>
    </form>
  );
}

// ---------- new product ----------

export function SellerNewProductPage() {
  const [params] = useSearchParams();
  const orgId = params.get('shop');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { loading, error: orgError, org, canManage } = useCanManage(orgId);
  const create = useMutation({
    mutationFn: (form: ProductForm) => {
      const check = validateProductForm(form);
      if (!check.ok || orgId === null) throw new Error('Check the form and try again.');
      return createDraftProduct(orgId, check.value);
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ['seller-products'] });
      navigate(`/seller/products/${id}`, { replace: true });
    },
  });

  if (loading) return <MarketShell title="New product"><Loading /></MarketShell>;
  if (orgError) return <MarketShell title="New product"><Notice kind="error">{orgError}</Notice></MarketShell>;
  if (orgId === null || org === null || !canManage) {
    return (
      <MarketShell title="New product">
        <EmptyState title="You cannot add products here."><Link className="underline underline-offset-4" to="/seller">Back to the seller area</Link></EmptyState>
      </MarketShell>
    );
  }
  return (
    <MarketShell title="New product" intro={`For ${org.name}. It is saved as a draft; add variants and photos next, then publish.`}>
      <div className="max-w-xl">
        <DetailsForm initial={{ title: '', description: '', price: '', categoryId: '' }} submitLabel="Save draft and continue" onSubmit={(f) => create.mutate(f)} pending={create.isPending} error={create.isError ? create.error.message : null} />
      </div>
    </MarketShell>
  );
}

// ---------- edit product ----------

export function SellerEditProductPage() {
  const { productId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const product = useQuery({ queryKey: ['mk-product', productId], queryFn: () => fetchProduct(productId) });
  const orgId = product.data?.organization_id ?? null;
  const { loading, error: orgError, canManage } = useCanManage(orgId);

  const [draftRows, setDraftRows] = useState<VariantDraft[] | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['mk-product', productId] });
    await queryClient.invalidateQueries({ queryKey: ['seller-products'] });
    await queryClient.invalidateQueries({ queryKey: ['mk-products'] });
    await queryClient.invalidateQueries({ queryKey: ['mk-facets'] });
  };

  const saveDetails = useMutation({
    mutationFn: (form: ProductForm) => {
      const check = validateProductForm(form);
      if (!check.ok) throw new Error('Check the form and try again.');
      return updateProduct(productId, check.value);
    },
    onSuccess: refresh,
  });
  const status = useMutation({ mutationFn: (s: 'draft' | 'active' | 'archived') => setProductStatus(productId, s), onSuccess: refresh });
  const variants = useMutation({
    mutationFn: async () => {
      const p = product.data;
      if (!p) return;
      const check = validateVariants(draftRows ?? []);
      if (!check.ok) throw new Error(check.message);
      if (p.status === 'active' && check.rows.length === 0) throw new Error('A published product needs at least one variant. Unpublish it first to remove them all.');
      await saveVariants(productId, diffVariants(p.product_variants, check.rows));
    },
    onSuccess: async () => { setDraftRows(null); setVariantError(null); await refresh(); },
    onError: (e) => setVariantError(e instanceof Error ? e.message : 'Could not save the variants.'),
  });
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const p = product.data;
      if (!p) return;
      let count = p.product_images.length;
      for (const file of files) { await uploadProductImage(p.organization_id, p.id, file, count); count += 1; }
    },
    onSuccess: async () => { setPhotoError(null); await refresh(); },
    onError: async (e) => { setPhotoError(e instanceof Error ? e.message : 'Upload failed.'); await refresh(); },
  });
  const removePhoto = useMutation({ mutationFn: (v: { id: string; path: string }) => removeProductImage(v.id, v.path), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: () => deleteProduct(productId, (product.data?.product_images ?? []).map((i) => i.storage_path)),
    onSuccess: async () => { await refresh(); navigate('/seller', { replace: true }); },
  });

  if (product.isPending || loading) return <MarketShell title="Edit product"><Loading /></MarketShell>;
  if (product.isError) return <MarketShell title="Edit product"><Notice kind="error">{product.error.message}</Notice></MarketShell>;
  if (orgError) return <MarketShell title="Edit product"><Notice kind="error">{orgError}</Notice></MarketShell>;
  const p = product.data;
  if (p === null) {
    return <MarketShell title="Product not found"><EmptyState title="This product does not exist."><Link className="underline underline-offset-4" to="/seller">Back to the seller area</Link></EmptyState></MarketShell>;
  }
  if (!canManage) {
    return (
      <MarketShell title="Edit product">
        <EmptyState title="You cannot edit this product."><Link className="underline underline-offset-4" to="/seller">Back to the seller area</Link></EmptyState>
      </MarketShell>
    );
  }

  const rows: VariantDraft[] = draftRows ?? p.product_variants.map((v) => ({ id: v.id, size: v.size, color: v.color, stock: String(v.stock), sku: v.sku ?? '' }));
  const setRow = (i: number, patch: Partial<VariantDraft>) => setDraftRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const blockers = publishBlockers({ variantCount: p.product_variants.length, imageCount: p.product_images.length });
  const busy = status.isPending || variants.isPending || upload.isPending || removePhoto.isPending || remove.isPending;

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) upload.mutate(files);
  };

  return (
    <MarketShell title={p.title} actions={<StatusBadge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusBadge>}>
      <p className="-mt-6 text-sm"><Link className="underline underline-offset-4" to="/seller">← Seller area</Link>{p.status === 'active' ? <> · <Link className="underline underline-offset-4" to={`/buy/product/${p.id}`}>View in the catalog</Link></> : null}</p>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="sp-details-h" className="space-y-4">
          <h2 id="sp-details-h" className="text-sm font-semibold">Details</h2>
          <DetailsForm
            key={`${p.id}-${p.title}-${p.price_cents}-${p.category_id}`}
            initial={{ title: p.title, description: p.description ?? '', price: centsToInput(p.price_cents), categoryId: p.category_id }}
            submitLabel="Save details" onSubmit={(f) => saveDetails.mutate(f)} pending={saveDetails.isPending}
            error={saveDetails.isError ? saveDetails.error.message : null} saved={saveDetails.isSuccess}
          />
        </section>

        <section aria-labelledby="sp-publish-h" className="space-y-4">
          <h2 id="sp-publish-h" className="text-sm font-semibold">Publishing</h2>
          {p.status === 'active' ? (
            <p className="text-sm text-gray-600">This product is visible to everyone in the catalog.</p>
          ) : blockers.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
          ) : (
            <p className="text-sm text-gray-600">Ready to publish.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {p.status !== 'active' ? <button type="button" className={ghostButton} disabled={busy || blockers.length > 0} onClick={() => status.mutate('active')}>Publish</button> : null}
            {p.status === 'active' ? <button type="button" className={ghostButton} disabled={busy} onClick={() => status.mutate('draft')}>Unpublish (back to draft)</button> : null}
            {p.status !== 'archived' ? <button type="button" className={ghostButton} disabled={busy} onClick={() => status.mutate('archived')}>Archive</button> : null}
          </div>
          {status.isError ? <Notice kind="error">{status.error.message}</Notice> : null}
        </section>
      </div>

      <section aria-labelledby="sp-variants-h" className="space-y-4">
        <h2 id="sp-variants-h" className="text-sm font-semibold">Variants and stock</h2>
        <p className="text-sm text-gray-600">One row per size and colour. Leave size or colour empty if the product has none. Buyers see exactly this stock.</p>
        {rows.length === 0 ? <p className="text-sm text-gray-600">No variants yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead><tr className="text-gray-600"><th className="pb-2 pr-2 font-medium">Size</th><th className="pb-2 pr-2 font-medium">Colour</th><th className="pb-2 pr-2 font-medium">Stock</th><th className="pb-2 pr-2 font-medium">SKU</th><th className="pb-2"><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id ?? `new-${i}`}>
                    {(['size', 'color', 'stock', 'sku'] as const).map((f) => (
                      <td key={f} className="pb-2 pr-2">
                        <input aria-label={`${f} of variant ${i + 1}`} value={r[f]} inputMode={f === 'stock' ? 'numeric' : undefined} onChange={(e) => setRow(i, withField(f, e.target.value))} className="w-full border border-gray-200 bg-paper px-2 py-2 outline-none focus:border-ink" />
                      </td>
                    ))}
                    <td className="pb-2"><button type="button" className="text-sm underline underline-offset-4" onClick={() => setDraftRows(rows.filter((_, j) => j !== i))}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {variantError ? <Notice kind="error">{variantError}</Notice> : null}
        {p.status === 'active' && rows.length === 0 ? <Notice kind="info">Add at least one variant, or unpublish the product.</Notice> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostButton} disabled={rows.length >= MAX_VARIANTS} onClick={() => setDraftRows([...rows, { size: '', color: '', stock: '0', sku: '' }])}>Add variant</button>
          <button type="button" className={ghostButton} disabled={busy || draftRows === null} onClick={() => variants.mutate()}>{variants.isPending ? 'Saving…' : 'Save variants'}</button>
          {draftRows !== null ? <button type="button" className="text-sm underline underline-offset-4" onClick={() => { setDraftRows(null); setVariantError(null); }}>Discard changes</button> : null}
        </div>
      </section>

      <section aria-labelledby="sp-photos-h" className="space-y-4">
        <h2 id="sp-photos-h" className="text-sm font-semibold">Photos ({p.product_images.length}/{MAX_IMAGES})</h2>
        <p className="text-sm text-gray-600">PNG, JPEG or WebP, up to 3 MB each. The first photo is the cover.</p>
        {p.product_images.length === 0 ? <p className="text-sm text-gray-600">No photos yet.</p> : (
          <ul className="flex flex-wrap gap-4">
            {p.product_images.map((img, i) => (
              <li key={img.id} className="space-y-1">
                <div className="h-28 w-24 overflow-hidden bg-gray-100"><ProductImage path={img.storage_path} alt={`Photo ${i + 1}`} className="h-full w-full" /></div>
                <button type="button" className="text-sm underline underline-offset-4 disabled:no-underline disabled:opacity-40" disabled={busy || (p.status === 'active' && p.product_images.length === 1)} title={p.status === 'active' && p.product_images.length === 1 ? 'A published product needs a photo. Unpublish it first.' : undefined} onClick={() => removePhoto.mutate({ id: img.id, path: img.storage_path })}>Remove</button>
              </li>
            ))}
          </ul>
        )}
        {photoError ? <Notice kind="error">{photoError}</Notice> : null}
        {removePhoto.isError ? <Notice kind="error">{removePhoto.error.message}</Notice> : null}
        <label className={`inline-block cursor-pointer ${ghostButton} ${p.product_images.length >= MAX_IMAGES || busy ? 'pointer-events-none opacity-40' : ''}`}>
          {upload.isPending ? 'Uploading…' : 'Add photos'}
          <input type="file" multiple accept={IMAGE_TYPES.join(',')} className="sr-only" disabled={p.product_images.length >= MAX_IMAGES || busy} onChange={onFiles} />
        </label>
      </section>

      <section aria-labelledby="sp-delete-h" className="space-y-3 border-t border-gray-200 pt-6">
        <h2 id="sp-delete-h" className="text-sm font-semibold">Delete product</h2>
        <p className="text-sm text-gray-600">Deleting removes the product, its variants and photos for good. Buyers who have it in their cart will see that it is no longer available.</p>
        {remove.isError ? <Notice kind="error">{remove.error.message}</Notice> : null}
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="bg-danger px-4 py-2 text-sm text-paper disabled:opacity-50" disabled={busy} onClick={() => remove.mutate()}>{remove.isPending ? 'Deleting…' : 'Yes, delete this product'}</button>
            <button type="button" className={ghostButton} onClick={() => setConfirmDelete(false)}>Keep it</button>
          </div>
        ) : (
          <button type="button" className={ghostButton} disabled={busy} onClick={() => setConfirmDelete(true)}>Delete product…</button>
        )}
      </section>
    </MarketShell>
  );
}
