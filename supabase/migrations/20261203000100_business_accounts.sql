-- Business accounts: applications reviewed by an admin, organizations, memberships, RLS.
-- Business privileges come ONLY from an approved organization membership, never from profiles.role.

-- ---------- profile hardening ----------
alter table public.profiles
  add constraint profiles_role_customer_or_admin check (role in ('customer', 'admin')),
  add constraint profiles_display_name_len check (display_name is null or char_length(display_name) between 1 and 80);

create or replace function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 80), '')
  );
  return new;
end;
$$;

revoke all on public.profiles from anon;
revoke insert, delete, truncate, references, trigger on public.profiles from authenticated;

-- ---------- types ----------
create type public.org_type as enum ('store', 'brand', 'designer', 'atelier', 'manufacturer');
create type public.application_status as enum ('pending', 'approved', 'rejected');
create type public.member_role as enum ('owner', 'manager', 'staff');
create type public.org_status as enum ('active', 'suspended');

-- ---------- tables ----------
create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  org_type      public.org_type not null,
  name          text not null check (char_length(name) between 2 and 120),
  slug          text not null unique,
  description   text check (description is null or char_length(description) <= 2000),
  contact_email text check (contact_email is null or contact_email ~ '^[^@\s]+@[^@\s]+$'),
  website       text check (website is null or website ~* '^https?://[^\s]+$'),
  logo_url      text,
  status        public.org_status not null default 'active',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.member_role not null,
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

create table public.business_applications (
  id              uuid primary key default gen_random_uuid(),
  applicant_id    uuid not null references public.profiles (id) on delete cascade,
  org_type        public.org_type not null,
  business_name   text not null check (char_length(business_name) between 2 and 120),
  description     text check (description is null or char_length(description) <= 2000),
  contact_email   text check (contact_email is null or contact_email ~ '^[^@\s]+@[^@\s]+$'),
  contact_phone   text check (contact_phone is null or char_length(contact_phone) <= 32),
  website         text check (website is null or website ~* '^https?://[^\s]+$'),
  tax_id          text check (tax_id is null or char_length(tax_id) <= 32),
  status          public.application_status not null default 'pending',
  reviewed_by     uuid references public.profiles (id),
  reviewed_at     timestamptz,
  review_note     text check (review_note is null or char_length(review_note) <= 1000),
  organization_id uuid references public.organizations (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
-- One open application per user.
create unique index business_applications_one_pending on public.business_applications (applicant_id) where status = 'pending';

create trigger organizations_set_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger business_applications_set_updated_at before update on public.business_applications
  for each row execute function public.set_updated_at();

-- ---------- helper functions (SECURITY DEFINER avoids recursive RLS) ----------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

create function public.is_org_member(org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = (select auth.uid())
  );
$$;

create function public.is_org_manager(org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = (select auth.uid()) and role in ('owner', 'manager')
  );
$$;

-- ---------- review: the ONLY path that creates an organization ----------
create function public.review_business_application(application_id uuid, approve boolean, note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  app      public.business_applications%rowtype;
  new_org  uuid;
  slug_base text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into app from public.business_applications where id = application_id for update;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  if app.status <> 'pending' then
    raise exception 'application_already_reviewed' using errcode = 'AP409';
  end if;

  if approve then
    slug_base := trim(both '-' from lower(regexp_replace(app.business_name, '[^a-zA-Z0-9]+', '-', 'g')));
    if slug_base = '' then slug_base := 'business'; end if;

    insert into public.organizations (org_type, name, slug, description, contact_email, website)
    values (
      app.org_type, app.business_name,
      slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
      app.description, app.contact_email, app.website
    )
    returning id into new_org;

    insert into public.organization_members (organization_id, user_id, role)
    values (new_org, app.applicant_id, 'owner');

    update public.business_applications
       set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), review_note = note, organization_id = new_org
     where id = application_id;
  else
    update public.business_applications
       set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = note
     where id = application_id;
  end if;

  return new_org;
end;
$$;

revoke execute on function public.is_admin(), public.is_org_member(uuid), public.is_org_manager(uuid),
  public.review_business_application(uuid, boolean, text) from public, anon;
grant execute on function public.is_admin(), public.is_org_member(uuid), public.is_org_manager(uuid),
  public.review_business_application(uuid, boolean, text) to authenticated;

-- ---------- privileges (column-level, least privilege) ----------
revoke all on public.organizations, public.organization_members, public.business_applications from anon, authenticated;
grant select on public.organizations to anon, authenticated;
grant update (name, description, contact_email, website, logo_url) on public.organizations to authenticated;
grant select on public.organization_members to authenticated;
grant select on public.business_applications to authenticated;
grant insert (applicant_id, org_type, business_name, description, contact_email, contact_phone, website, tax_id)
  on public.business_applications to authenticated;

-- ---------- row-level security ----------
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.business_applications enable row level security;

create policy profiles_select_admin on public.profiles
  for select to authenticated using (public.is_admin());

create policy organizations_select_active on public.organizations
  for select to anon, authenticated using (status = 'active');
create policy organizations_select_member on public.organizations
  for select to authenticated using (public.is_org_member(id) or public.is_admin());
create policy organizations_update_manager on public.organizations
  for update to authenticated using (public.is_org_manager(id)) with check (public.is_org_manager(id));

create policy members_select on public.organization_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_org_member(organization_id) or public.is_admin());

create policy applications_select_own on public.business_applications
  for select to authenticated using (applicant_id = (select auth.uid()));
create policy applications_select_admin on public.business_applications
  for select to authenticated using (public.is_admin());
create policy applications_insert_own on public.business_applications
  for insert to authenticated with check (applicant_id = (select auth.uid()));
-- No insert/update/delete policies on organizations or members, and no update/delete on applications:
-- status, reviewer and organization fields can only be changed by review_business_application().
