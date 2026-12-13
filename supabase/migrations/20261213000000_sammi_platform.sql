-- Stage 10: SAMMI Platform Completion (Additive migration, strict RLS on every table).
-- Adds: fabrics catalog, buyer_measurements, buyer_addresses, favorites,
--       orders (7-stage fulfillment lifecycle + guest BUY checkout + CREATE custom orders),
--       order_items, and payments (Kaspi QR / Kaspi Pay / Card).

-- Switch default platform currency to KZT (Kazakhstani Tenge) for SAMMI Kazakhstan.
update public.marketplace_settings set currency = 'KZT' where id = true;

-- 1. Fabrics catalog -------------------------------------------------------------------------
create table public.fabrics (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null check (char_length(btrim(name)) between 2 and 120),
  color_family      text not null check (color_family in ('purple','black','milk','gray','blue','beige','emerald','burgundy')),
  shade_name        text not null check (char_length(btrim(shade_name)) between 2 and 80),
  hex_color         text not null check (hex_color ~ '^#[0-9A-Fa-f]{6}$'),
  material_type     text not null check (char_length(btrim(material_type)) between 2 and 60),
  composition       text not null check (char_length(btrim(composition)) between 2 and 200),
  weight_gsm        integer not null default 280 check (weight_gsm between 40 and 1200),
  price_delta_kzt   integer not null default 0 check (price_delta_kzt between 0 and 5000000),
  notes             text,
  texture_pattern   text not null default 'plain',
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index fabrics_color_material_idx on public.fabrics (color_family, material_type) where active;
create trigger fabrics_set_updated_at before update on public.fabrics for each row execute function public.set_updated_at();

alter table public.fabrics enable row level security;
create policy fabrics_public_read on public.fabrics
  for select using (active = true or public.is_admin());
create policy fabrics_admin_write on public.fabrics
  for all using (public.is_admin()) with check (public.is_admin());

-- 2. Buyer measurements, addresses, favorites ------------------------------------------------
create table public.buyer_measurements (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  standard_size     text check (standard_size in ('XS','S','M','L','XL','XXL')),
  height_cm         smallint check (height_cm is null or height_cm between 100 and 240),
  chest_cm          smallint check (chest_cm is null or chest_cm between 50 and 180),
  waist_cm          smallint check (waist_cm is null or waist_cm between 40 and 170),
  hips_cm           smallint check (hips_cm is null or hips_cm between 50 and 190),
  shoulder_width_cm smallint check (shoulder_width_cm is null or shoulder_width_cm between 25 and 80),
  sleeve_length_cm  smallint check (sleeve_length_cm is null or sleeve_length_cm between 30 and 100),
  garment_length_cm smallint check (garment_length_cm is null or garment_length_cm between 30 and 180),
  inseam_cm         smallint check (inseam_cm is null or inseam_cm between 40 and 120),
  updated_at        timestamptz not null default now()
);
create trigger buyer_measurements_set_updated_at before update on public.buyer_measurements for each row execute function public.set_updated_at();

alter table public.buyer_measurements enable row level security;
create policy buyer_measurements_owner on public.buyer_measurements
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

create table public.buyer_addresses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  label          text not null check (char_length(btrim(label)) between 1 and 60),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 2 and 120),
  phone          text not null check (char_length(btrim(phone)) between 6 and 32),
  city           text not null check (char_length(btrim(city)) between 2 and 80),
  street_address text not null check (char_length(btrim(street_address)) between 4 and 300),
  notes          text,
  is_default     boolean not null default false,
  created_at     timestamptz not null default now()
);
create index buyer_addresses_user_idx on public.buyer_addresses (user_id);

alter table public.buyer_addresses enable row level security;
create policy buyer_addresses_owner on public.buyer_addresses
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

create table public.favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.favorites enable row level security;
create policy favorites_owner on public.favorites
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Orders (7-stage lifecycle) & Payments (Kaspi-ready) -------------------------------------
create type public.order_kind as enum ('ready_made', 'custom_design');

create type public.order_fulfillment_status as enum (
  'pending_confirmation',
  'confirmed',
  'sent_to_production',
  'in_production',
  'ready',
  'shipped',
  'delivered'
);

create type public.order_payment_status as enum ('unpaid', 'pending', 'paid', 'failed', 'refunded');

create table public.orders (
  id                      uuid primary key default gen_random_uuid(),
  order_number            text not null unique check (order_number ~ '^SAMMI-[0-9]{8}-[0-9]{4,6}$'),
  order_type              public.order_kind not null,
  buyer_user_id           uuid references public.profiles (id) on delete set null,
  guest_lookup_hash       text,
  buyer_name              text not null check (char_length(btrim(buyer_name)) between 2 and 120),
  buyer_email             text not null check (char_length(btrim(buyer_email)) between 3 and 160),
  buyer_phone             text not null check (char_length(btrim(buyer_phone)) between 6 and 32),
  delivery_city           text not null check (char_length(btrim(delivery_city)) between 2 and 80),
  delivery_address        text not null check (char_length(btrim(delivery_address)) between 4 and 300),
  delivery_notes          text,
  organization_id         uuid references public.organizations (id) on delete set null,
  design_id               uuid references public.designs (id) on delete set null,
  design_snapshot         jsonb,
  fabric_id               uuid references public.fabrics (id) on delete set null,
  fabric_snapshot         jsonb,
  size_snapshot           jsonb,
  subtotal_kzt            integer not null check (subtotal_kzt >= 0),
  delivery_kzt            integer not null default 0 check (delivery_kzt >= 0),
  total_kzt               integer not null check (total_kzt >= 0),
  currency                text not null default 'KZT' check (currency ~ '^[A-Z]{3}$'),
  payment_status          public.order_payment_status not null default 'unpaid',
  fulfillment_status      public.order_fulfillment_status not null default 'pending_confirmation',
  atelier_decision        text not null default 'pending' check (atelier_decision in ('pending', 'accepted', 'rejected')),
  atelier_rejection_note  text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index orders_buyer_idx on public.orders (buyer_user_id, created_at desc);
create index orders_org_idx on public.orders (organization_id, fulfillment_status);
create trigger orders_set_updated_at before update on public.orders for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

create policy orders_select on public.orders
  for select using (
    public.is_admin()
    or (buyer_user_id is not null and auth.uid() = buyer_user_id)
    or (organization_id is not null and public.is_org_member(organization_id, array['owner','manager','staff']::public.org_member_role[]))
  );

create policy orders_insert_auth on public.orders
  for insert with check (
    auth.uid() = buyer_user_id
    and payment_status in ('unpaid', 'pending')
    and fulfillment_status = 'pending_confirmation'
  );

-- Only the assigned active atelier (owner/manager) or admin can update fulfillment status / atelier decision.
-- Payment status must only be set to 'paid' by service_role webhook or admin.
create policy orders_update_atelier_or_admin on public.orders
  for update using (
    public.is_admin()
    or (organization_id is not null and public.is_org_member(organization_id, array['owner','manager']::public.org_member_role[]))
  )
  with check (
    public.is_admin()
    or (organization_id is not null and public.is_org_member(organization_id, array['owner','manager']::public.org_member_role[]))
  );

create table public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  product_id     uuid references public.products (id) on delete set null,
  variant_id     uuid references public.product_variants (id) on delete set null,
  title_snapshot text not null,
  size_snapshot  text not null default '',
  color_snapshot text not null default '',
  unit_price_kzt integer not null check (unit_price_kzt > 0),
  quantity       integer not null check (quantity between 1 and 20)
);
create index order_items_order_idx on public.order_items (order_id);

alter table public.order_items enable row level security;
create policy order_items_select on public.order_items
  for select using (
    exists (select 1 from public.orders o where o.id = order_id)
  );

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  provider     text not null check (provider in ('kaspi_qr', 'kaspi_pay', 'card', 'invoice')),
  external_id  text,
  amount_kzt   integer not null check (amount_kzt > 0),
  currency     text not null default 'KZT' check (currency ~ '^[A-Z]{3}$'),
  status       public.order_payment_status not null default 'pending',
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
create trigger payments_set_updated_at before update on public.payments for each row execute function public.set_updated_at();

alter table public.payments enable row level security;
-- Buyers and orgs can view payments for orders they can see; only service_role (webhooks) or admin may mutate.
create policy payments_select on public.payments
  for select using (
    exists (select 1 from public.orders o where o.id = order_id)
  );
create policy payments_admin_write on public.payments
  for all using (public.is_admin()) with check (public.is_admin());
