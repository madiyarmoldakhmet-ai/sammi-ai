-- Stage 9: BUY marketplace. Additive only: nothing existing is altered or dropped.
--   * Sellers are the EXISTING organizations (Stage 3). Selling rights = an approved membership with role owner/manager of an ACTIVE
--     organization. There is no second account system and no new role column.
--   * Buyers are any signed-in users (existing auth). The catalog is readable without signing in.
--   * Prices and stock are always read from the database. The client never sends a price: the cart stores only (variant, quantity);
--     the price recorded with a cart line is written by the database function, and the cart view recomputes everything live.
--   * Payment, orders and checkout are NOT part of this migration (they need an external payment provider).

-- 1. settings and categories ----------------------------------------------------------------------------------------
-- One platform currency, in minor units (cents). ASSUMPTION: USD. Change it with one UPDATE (admin) before real prices are entered.
create table public.marketplace_settings (
  id       boolean primary key default true check (id),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$')
);
insert into public.marketplace_settings default values;

create table public.product_categories (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid references public.product_categories (id) on delete restrict,
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name       text not null check (char_length(name) between 1 and 60),
  sort_order integer not null default 0
);
create index product_categories_parent_idx on public.product_categories (parent_id);

create function public.product_categories_two_levels() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (select 1 from public.product_categories c where c.id = new.parent_id and c.parent_id is not null) then
    raise exception 'category_depth' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger product_categories_two_levels before insert or update on public.product_categories
  for each row execute function public.product_categories_two_levels();

-- A starting taxonomy (not products). Admins can change it with SQL; there is no admin screen for it yet.
insert into public.product_categories (slug, name, sort_order) values
  ('tops', 'Tops', 10), ('bottoms', 'Bottoms', 20), ('outerwear', 'Outerwear', 30), ('dresses', 'Dresses', 40), ('accessories', 'Accessories', 50);
insert into public.product_categories (parent_id, slug, name, sort_order)
select p.id, v.slug, v.name, v.ord
from (values
  ('tops', 't-shirts', 'T-shirts', 10), ('tops', 'shirts', 'Shirts', 20), ('tops', 'hoodies-sweatshirts', 'Hoodies & sweatshirts', 30), ('tops', 'knitwear', 'Knitwear', 40),
  ('bottoms', 'jeans', 'Jeans', 10), ('bottoms', 'trousers', 'Trousers', 20), ('bottoms', 'skirts', 'Skirts', 30), ('bottoms', 'shorts', 'Shorts', 40),
  ('outerwear', 'jackets', 'Jackets', 10), ('outerwear', 'coats', 'Coats', 20),
  ('accessories', 'bags', 'Bags', 10), ('accessories', 'hats', 'Hats', 20), ('accessories', 'scarves', 'Scarves', 30)
) as v (parent_slug, slug, name, ord)
join public.product_categories p on p.slug = v.parent_slug;

-- 2. products, variants, images --------------------------------------------------------------------------------------
create type public.product_status as enum ('draft', 'active', 'archived');

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  category_id     uuid not null references public.product_categories (id),
  title           text not null check (char_length(btrim(title)) between 2 and 120),
  description     text check (description is null or char_length(description) <= 4000),
  price_cents     integer not null check (price_cents between 1 and 100000000),
  status          public.product_status not null default 'draft',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index products_org_idx on public.products (organization_id);
create index products_category_idx on public.products (category_id);
create index products_status_created_idx on public.products (status, created_at desc);
create index products_price_idx on public.products (price_cents);
create trigger products_set_updated_at before update on public.products for each row execute function public.set_updated_at();

-- size / color are '' when a product has no such option ("one size", single colour). One row per (size, colour) combination.
create table public.product_variants (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku        text check (sku is null or char_length(sku) between 1 and 40),
  size       text not null default '' check (char_length(size) <= 20),
  color      text not null default '' check (char_length(color) <= 30),
  stock      integer not null default 0 check (stock between 0 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index product_variants_option_uniq on public.product_variants (product_id, lower(size), lower(color));
create trigger product_variants_set_updated_at before update on public.product_variants for each row execute function public.set_updated_at();

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 1 and 200),
  alt          text check (alt is null or char_length(alt) <= 200),
  sort_order   integer not null default 0 check (sort_order between 0 and 20),
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

-- 3. cart -------------------------------------------------------------------------------------------------------------
-- No foreign key on variant_id on purpose: when a seller deletes a variant or product, the buyer's line stays and is shown as
-- "no longer available" (title_at_add) instead of disappearing silently.
create table public.cart_items (
  user_id            uuid not null references public.profiles (id) on delete cascade,
  variant_id         uuid not null,
  quantity           integer not null check (quantity between 1 and 20),
  price_cents_at_add integer not null check (price_cents_at_add >= 1),
  title_at_add       text not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, variant_id)
);

-- 4. helper functions (SECURITY DEFINER avoids recursive RLS; both only answer "may the caller do this") ---------------
create function public.is_active_org_manager(org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.role in ('owner', 'manager') and o.status = 'active'
  );
$$;

create function public.can_manage_product(prod uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.products p where p.id = prod and public.is_active_org_manager(p.organization_id));
$$;

-- 5. guards ------------------------------------------------------------------------------------------------------------
create function public.products_limit_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.products p where p.organization_id = new.organization_id) >= 200 then
    raise exception 'product_limit' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger products_limit_guard before insert on public.products for each row execute function public.products_limit_guard();

-- A product can only be published (status 'active') when it has at least one variant and one photo. New products start as drafts.
create function public.products_publish_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'active' then
    if tg_op = 'INSERT' then
      raise exception 'product_incomplete' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.product_variants v where v.product_id = new.id) then
      raise exception 'product_needs_variant' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.product_images i where i.product_id = new.id) then
      raise exception 'product_needs_image' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
create trigger products_publish_guard before insert or update on public.products for each row execute function public.products_publish_guard();

create function public.product_variants_limit_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.product_variants v where v.product_id = new.product_id) >= 30 then
    raise exception 'variant_limit' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger product_variants_limit_guard before insert on public.product_variants for each row execute function public.product_variants_limit_guard();

-- A photo must live under "<organization id>/<product id>/" (so nobody can point a product at another seller's file); max 8.
create function public.product_images_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  org uuid;
begin
  select p.organization_id into org from public.products p where p.id = new.product_id;
  if org is null then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
  if new.storage_path not like org::text || '/' || new.product_id::text || '/%' then
    raise exception 'invalid_image_path' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.product_images i where i.product_id = new.product_id) >= 8 then
    raise exception 'image_limit' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger product_images_guard before insert on public.product_images for each row execute function public.product_images_guard();

-- 6. cart functions (the ONLY way to change a cart) ---------------------------------------------------------------------
-- p_quantity 0 removes the line. The price recorded with the line is read here, never taken from the caller.
create function public.cart_set_item(p_variant uuid, p_quantity integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  v_stock integer;
  v_price integer;
  v_title text;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 20 then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;
  if p_quantity = 0 then
    delete from public.cart_items c where c.user_id = uid and c.variant_id = p_variant;
    return;
  end if;

  select pv.stock, p.price_cents, p.title
    into v_stock, v_price, v_title
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  join public.organizations o on o.id = p.organization_id
  where pv.id = p_variant and p.status = 'active' and o.status = 'active';
  if not found then
    raise exception 'product_unavailable' using errcode = 'MK404';
  end if;
  if v_stock < p_quantity then
    raise exception 'insufficient_stock' using errcode = 'MK409';
  end if;
  if not exists (select 1 from public.cart_items c where c.user_id = uid and c.variant_id = p_variant)
     and (select count(*) from public.cart_items c where c.user_id = uid) >= 50 then
    raise exception 'cart_full' using errcode = 'MK422';
  end if;

  insert into public.cart_items (user_id, variant_id, quantity, price_cents_at_add, title_at_add)
  values (uid, p_variant, p_quantity, v_price, v_title)
  on conflict (user_id, variant_id) do update set quantity = excluded.quantity, updated_at = now();
end;
$$;

-- The buyer accepts the current prices of everything in the cart.
create function public.cart_acknowledge_prices() returns void
language sql security definer set search_path = ''
as $$
  update public.cart_items c
     set price_cents_at_add = p.price_cents, updated_at = now()
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
   where c.user_id = (select auth.uid()) and pv.id = c.variant_id and p.status = 'active';
$$;

create function public.cart_clear() returns void
language sql security definer set search_path = ''
as $$
  delete from public.cart_items c where c.user_id = (select auth.uid());
$$;

-- The cart with LIVE data. Runs with the caller's rights: anything the buyer may not see (product unpublished, shop suspended,
-- row deleted) comes back as NULL and is reported as 'unavailable'. status: ok | price_changed | insufficient_stock | out_of_stock | unavailable.
create function public.cart_view() returns table (
  variant_id uuid, product_id uuid, title text, size text, color text, quantity integer,
  unit_price_cents integer, price_at_add_cents integer, stock integer, image_path text,
  organization_id uuid, org_name text, org_slug text, status text
)
language sql stable security invoker set search_path = ''
as $$
  select
    c.variant_id,
    p.id,
    coalesce(p.title, c.title_at_add),
    pv.size,
    pv.color,
    c.quantity,
    p.price_cents,
    c.price_cents_at_add,
    pv.stock,
    (select i.storage_path from public.product_images i where i.product_id = p.id order by i.sort_order, i.created_at limit 1),
    o.id,
    o.name,
    o.slug,
    case
      when p.id is null or p.status <> 'active' or o.status <> 'active' then 'unavailable'
      when pv.stock = 0 then 'out_of_stock'
      when pv.stock < c.quantity then 'insufficient_stock'
      when p.price_cents <> c.price_cents_at_add then 'price_changed'
      else 'ok'
    end
  from public.cart_items c
  left join public.product_variants pv on pv.id = c.variant_id
  left join public.products p on p.id = pv.product_id
  left join public.organizations o on o.id = p.organization_id
  where c.user_id = (select auth.uid())
  order by c.created_at, c.variant_id
$$;

-- 7. catalog search and facets (invoker: row-level security decides what is visible) ------------------------------------
create function public.marketplace_products(
  p_query text default null,
  p_categories uuid[] default null,
  p_min_price integer default null,
  p_max_price integer default null,
  p_sizes text[] default null,
  p_colors text[] default null,
  p_in_stock boolean default false,
  p_org uuid default null,
  p_sort text default 'newest',
  p_limit integer default 24,
  p_offset integer default 0
) returns table (
  id uuid, title text, description text, price_cents integer, category_id uuid, organization_id uuid, org_name text, org_slug text,
  image_path text, in_stock boolean, created_at timestamptz, total_count bigint
)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select case when p_query is null or btrim(p_query) = '' then null
                else '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' end as pattern
  ),
  base as (
    select
      p.id, p.title, p.description, p.price_cents, p.category_id, p.organization_id,
      o.name as org_name, o.slug as org_slug,
      (select i.storage_path from public.product_images i where i.product_id = p.id order by i.sort_order, i.created_at limit 1) as image_path,
      exists (select 1 from public.product_variants v where v.product_id = p.id and v.stock > 0) as in_stock,
      p.created_at
    from public.products p
    join public.organizations o on o.id = p.organization_id
    cross join q
    where p.status = 'active'
      and o.status = 'active'
      and (q.pattern is null or p.title ilike q.pattern or coalesce(p.description, '') ilike q.pattern)
      and (p_categories is null or p.category_id = any (p_categories))
      and (p_min_price is null or p.price_cents >= p_min_price)
      and (p_max_price is null or p.price_cents <= p_max_price)
      and (p_org is null or p.organization_id = p_org)
      and (
        (p_sizes is null and p_colors is null and not coalesce(p_in_stock, false))
        or exists (
          select 1 from public.product_variants v
          where v.product_id = p.id
            and (p_sizes is null or lower(v.size) = any (select lower(x) from unnest(p_sizes) as x))
            and (p_colors is null or lower(v.color) = any (select lower(x) from unnest(p_colors) as x))
            and (not coalesce(p_in_stock, false) or v.stock > 0)
        )
      )
  )
  select b.id, b.title, b.description, b.price_cents, b.category_id, b.organization_id, b.org_name, b.org_slug,
         b.image_path, b.in_stock, b.created_at, count(*) over () as total_count
  from base b
  order by
    case when p_sort = 'price_asc' then b.price_cents end asc,
    case when p_sort = 'price_desc' then b.price_cents end desc,
    b.created_at desc,
    b.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Options that actually exist in the published catalog (for the filter panel).
create function public.marketplace_facets() returns table (sizes text[], colors text[], min_price integer, max_price integer)
language sql stable security invoker set search_path = ''
as $$
  select
    coalesce((select array_agg(distinct v.size order by v.size)
              from public.product_variants v
              join public.products p on p.id = v.product_id
              join public.organizations o on o.id = p.organization_id
              where p.status = 'active' and o.status = 'active' and v.size <> ''), '{}'::text[]),
    coalesce((select array_agg(distinct v.color order by v.color)
              from public.product_variants v
              join public.products p on p.id = v.product_id
              join public.organizations o on o.id = p.organization_id
              where p.status = 'active' and o.status = 'active' and v.color <> ''), '{}'::text[]),
    (select min(p.price_cents) from public.products p join public.organizations o on o.id = p.organization_id where p.status = 'active' and o.status = 'active'),
    (select max(p.price_cents) from public.products p join public.organizations o on o.id = p.organization_id where p.status = 'active' and o.status = 'active')
$$;

revoke execute on function
  public.is_active_org_manager(uuid), public.can_manage_product(uuid),
  public.cart_set_item(uuid, integer), public.cart_acknowledge_prices(), public.cart_clear(), public.cart_view()
  from public, anon;
grant execute on function
  public.is_active_org_manager(uuid), public.can_manage_product(uuid),
  public.cart_set_item(uuid, integer), public.cart_acknowledge_prices(), public.cart_clear(), public.cart_view()
  to authenticated;
-- The catalog functions are public: they run with the caller's rights, so row-level security still decides what appears.
grant execute on function
  public.marketplace_products(text, uuid[], integer, integer, text[], text[], boolean, uuid, text, integer, integer),
  public.marketplace_facets()
  to anon, authenticated;

-- 8. privileges (column-level, least privilege) ------------------------------------------------------------------------
revoke all on public.marketplace_settings, public.product_categories, public.products, public.product_variants, public.product_images, public.cart_items
  from anon, authenticated;

grant select on public.marketplace_settings, public.product_categories, public.products, public.product_variants, public.product_images to anon, authenticated;
grant update (currency) on public.marketplace_settings to authenticated;                         -- RLS: admin only
grant insert, update, delete on public.product_categories to authenticated;                      -- RLS: admin only

grant insert (organization_id, category_id, title, description, price_cents, status) on public.products to authenticated;
grant update (category_id, title, description, price_cents, status) on public.products to authenticated;   -- organization_id can never change
grant delete on public.products to authenticated;

grant insert (product_id, sku, size, color, stock) on public.product_variants to authenticated;
grant update (sku, size, color, stock) on public.product_variants to authenticated;
grant delete on public.product_variants to authenticated;

grant insert (product_id, storage_path, alt, sort_order) on public.product_images to authenticated;
grant update (alt, sort_order) on public.product_images to authenticated;
grant delete on public.product_images to authenticated;

grant select on public.cart_items to authenticated;                                              -- writes only through cart_* functions

-- 9. row-level security ---------------------------------------------------------------------------------------------------
alter table public.marketplace_settings enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.cart_items enable row level security;

create policy settings_select on public.marketplace_settings for select to anon, authenticated using (true);
create policy settings_update_admin on public.marketplace_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy categories_select on public.product_categories for select to anon, authenticated using (true);
create policy categories_insert_admin on public.product_categories for insert to authenticated with check (public.is_admin());
create policy categories_update_admin on public.product_categories for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy categories_delete_admin on public.product_categories for delete to authenticated using (public.is_admin());

-- Everyone sees published products of active shops; a shop's members (and admins) also see its drafts and archived products.
create policy products_select_public on public.products for select to anon, authenticated
  using (status = 'active' and exists (select 1 from public.organizations o where o.id = organization_id and o.status = 'active'));
create policy products_select_member on public.products for select to authenticated
  using (public.is_org_member(organization_id) or public.is_admin());
create policy products_insert_manager on public.products for insert to authenticated with check (public.is_active_org_manager(organization_id));
create policy products_update_manager on public.products for update to authenticated
  using (public.is_active_org_manager(organization_id)) with check (public.is_active_org_manager(organization_id));
create policy products_delete_manager on public.products for delete to authenticated using (public.is_active_org_manager(organization_id));

-- Variants and images follow their product: visible when the product is visible (the subquery is itself subject to RLS).
create policy variants_select on public.product_variants for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy variants_insert_manager on public.product_variants for insert to authenticated with check (public.can_manage_product(product_id));
create policy variants_update_manager on public.product_variants for update to authenticated
  using (public.can_manage_product(product_id)) with check (public.can_manage_product(product_id));
create policy variants_delete_manager on public.product_variants for delete to authenticated using (public.can_manage_product(product_id));

create policy images_select on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy images_insert_manager on public.product_images for insert to authenticated with check (public.can_manage_product(product_id));
create policy images_update_manager on public.product_images for update to authenticated
  using (public.can_manage_product(product_id)) with check (public.can_manage_product(product_id));
create policy images_delete_manager on public.product_images for delete to authenticated using (public.can_manage_product(product_id));

create policy cart_select_own on public.cart_items for select to authenticated using (user_id = (select auth.uid()));
-- No insert/update/delete policy on cart_items: cart_set_item / cart_acknowledge_prices / cart_clear are the only way in.

-- 10. product photos (public bucket: the catalog is public; only active-shop managers can write, only under their shop's folder) --
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Path: "<organization id>/<product id>/<uuid>.<png|jpg|webp>".
create policy product_images_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and case
          when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
            then public.is_active_org_manager(split_part(name, '/', 1)::uuid)
          else false
        end
  );
create policy product_images_files_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and case
          when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
            then public.is_active_org_manager(split_part(name, '/', 1)::uuid)
          else false
        end
  );
