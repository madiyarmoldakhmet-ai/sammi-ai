import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { listMyOrganizations } from '@/features/business/applicationApi';
import { ORG_TYPE_LABELS } from '@/features/business/applicationSchemas';
import { Field, Notice, PrimaryButton, StatusBadge, TextareaField } from '@/shared/ui/ui';
import { EmptyState, Loading, MarketShell, ProductImage, ghostButton } from './components';
import { useCurrency } from './hooks';
import { formatPrice } from './money';
import { fetchShopProfile, listShopProducts, updateShopProfile, type ShopProfile } from './sellerApi';
import { validateShopForm, type ShopForm } from './sellerLogic';

const STATUS_TONE = { active: 'approved', draft: 'pending', archived: 'rejected' } as const;
const STATUS_LABEL = { active: 'Published', draft: 'Draft', archived: 'Archived' } as const;

function ShopProfileForm({ profile, canEdit }: { profile: ShopProfile; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ShopForm | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ShopForm, string>>>({});
  const current: ShopForm = form ?? { name: profile.name, description: profile.description ?? '', website: profile.website ?? '', contactEmail: profile.contact_email ?? '' };
  const save = useMutation({
    mutationFn: (value: { name: string; description: string | null; website: string | null; contactEmail: string | null }) => updateShopProfile(profile.id, value),
    onSuccess: async () => {
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ['seller-profile', profile.id] });
      await queryClient.invalidateQueries({ queryKey: ['my-organizations'] });
      await queryClient.invalidateQueries({ queryKey: ['mk-shop'] });
    },
  });
  const set = (patch: Partial<ShopForm>) => setForm({ ...current, ...patch });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateShopForm(current);
    if (!check.ok) { setErrors(check.errors); return; }
    setErrors({});
    save.mutate(check.value);
  };
  return (
    <form onSubmit={onSubmit} className="space-y-4 border border-gray-200 p-5" aria-labelledby="shop-profile-h" noValidate>
      <h2 id="shop-profile-h" className="text-sm font-semibold">Shop profile</h2>
      <p className="text-sm text-gray-600">Public page: <Link className="underline underline-offset-4" to={`/buy/shops/${profile.slug}`}>/buy/shops/{profile.slug}</Link></p>
      <Field label="Shop name" id="shop-name" value={current.name} error={errors.name} disabled={!canEdit} onChange={(e) => set({ name: e.target.value })} />
      <TextareaField label="About the shop" id="shop-desc" value={current.description} error={errors.description} disabled={!canEdit} onChange={(e) => set({ description: e.target.value })} />
      <Field label="Website" id="shop-web" inputMode="url" value={current.website} error={errors.website} disabled={!canEdit} onChange={(e) => set({ website: e.target.value })} />
      <Field label="Contact email (private)" id="shop-mail" inputMode="email" value={current.contactEmail} error={errors.contactEmail} disabled={!canEdit} onChange={(e) => set({ contactEmail: e.target.value })} />
      {save.isError ? <Notice kind="error">{save.error.message}</Notice> : null}
      {save.isSuccess ? <Notice kind="success">Saved.</Notice> : null}
      {canEdit ? <PrimaryButton type="submit" disabled={save.isPending || form === null}>{save.isPending ? 'Saving…' : 'Save shop profile'}</PrimaryButton> : <p className="text-sm text-gray-600">Only owners and managers can edit the shop profile.</p>}
    </form>
  );
}

export function SellerPage() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const currency = useCurrency();
  const orgs = useQuery({ queryKey: ['my-organizations', userId], queryFn: () => listMyOrganizations(userId), enabled: userId !== '' });
  const [chosen, setChosen] = useState<string | null>(null);

  const active = (orgs.data ?? []).filter((o) => o.status === 'active');
  const shop = active.find((o) => o.id === chosen) ?? active[0] ?? null;
  const canManage = shop !== null && (shop.role === 'owner' || shop.role === 'manager');
  const profile = useQuery({ queryKey: ['seller-profile', shop?.id], queryFn: () => fetchShopProfile(shop?.id ?? ''), enabled: shop !== null });
  const products = useQuery({ queryKey: ['seller-products', shop?.id], queryFn: () => listShopProducts(shop?.id ?? ''), enabled: shop !== null });
  const money = currency.data ?? 'USD';

  if (orgs.isPending) return <MarketShell title="Sell"><Loading /></MarketShell>;
  if (orgs.isError) return <MarketShell title="Sell"><Notice kind="error">{orgs.error.message}</Notice></MarketShell>;
  if (shop === null) {
    const suspended = orgs.data.length > 0;
    return (
      <MarketShell title="Sell" intro="Sell ready-made clothing on SAMMI AI.">
        <EmptyState title={suspended ? 'Your shop is suspended.' : 'You do not have a shop yet.'}>
          {suspended ? 'Suspended shops cannot list or edit products. Contact support.' : <>Selling is open to approved business accounts. <Link className="underline underline-offset-4" to="/business">Apply for a business account</Link>.</>}
        </EmptyState>
      </MarketShell>
    );
  }

  return (
    <MarketShell
      title="Sell"
      intro="Manage your shop and your catalog."
      actions={canManage ? <Link to={`/seller/products/new?shop=${shop.id}`} className="bg-ink px-6 py-3 text-paper transition-colors hover:bg-brand-600">New product</Link> : undefined}
    >
      {active.length > 1 ? (
        <label className="flex items-center gap-3 text-sm">
          Shop
          <select value={shop.id} onChange={(e) => setChosen(e.target.value)} className="border border-gray-200 bg-paper px-3 py-2">
            {active.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      ) : null}
      <p className="text-sm text-gray-600">{shop.name} · {ORG_TYPE_LABELS[shop.orgType]} · your role: {shop.role}</p>
      {!canManage ? <Notice kind="info">You can view this shop’s products. Only owners and managers can add or edit them.</Notice> : null}

      <section aria-labelledby="seller-products-h" className="space-y-4">
        <h2 id="seller-products-h" className="text-sm font-semibold">Products</h2>
        {products.isPending ? <Loading>Loading products…</Loading> : products.isError ? (
          <div className="space-y-3">
            <Notice kind="error">{products.error.message}</Notice>
            <button type="button" className={ghostButton} onClick={() => void products.refetch()}>Try again</button>
          </div>
        ) : products.data.length === 0 ? (
          <EmptyState title="You have not added any products yet.">{canManage ? 'Add a product, then give it variants and photos and publish it.' : null}</EmptyState>
        ) : (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {products.data.map((p) => (
              <li key={p.id} className="flex items-center gap-4 py-4">
                <div className="h-16 w-14 shrink-0 overflow-hidden bg-gray-100"><ProductImage path={p.thumbPath} alt={p.title} className="h-full w-full" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.title}</p>
                  <p className="text-sm text-gray-600">{formatPrice(p.priceCents, money)} · {p.variantCount} {p.variantCount === 1 ? 'variant' : 'variants'} · {p.stockTotal} in stock</p>
                </div>
                <StatusBadge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusBadge>
                <Link to={`/seller/products/${p.id}`} className={ghostButton}>{canManage ? 'Edit' : 'View'}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {profile.isPending ? <Loading /> : profile.isError ? <Notice kind="error">{profile.error.message}</Notice> : profile.data ? (
        <ShopProfileForm key={profile.data.id + (profile.dataUpdatedAt ?? 0)} profile={profile.data} canEdit={canManage} />
      ) : null}
    </MarketShell>
  );
}
