-- Stage 4: company details and portfolio links for applications and organizations.
-- Separate migration so already-applied earlier migrations are never edited.

create function public.all_http_urls(urls text[]) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(bool_and(u ~* '^https?://[^\s]+$' and char_length(u) <= 300), true)
  from unnest(urls) as u;
$$;

alter table public.business_applications
  add column city text check (city is null or char_length(city) between 2 and 80),
  add column country text check (country is null or char_length(country) between 2 and 80),
  add column specialization text check (specialization is null or char_length(specialization) <= 500),
  add column portfolio_links text[] not null default '{}'
    check (cardinality(portfolio_links) <= 5 and public.all_http_urls(portfolio_links));

alter table public.organizations
  add column city text check (city is null or char_length(city) between 2 and 80),
  add column country text check (country is null or char_length(country) between 2 and 80),
  add column specialization text check (specialization is null or char_length(specialization) <= 500),
  add column portfolio_links text[] not null default '{}'
    check (cardinality(portfolio_links) <= 5 and public.all_http_urls(portfolio_links));

grant insert (city, country, specialization, portfolio_links) on public.business_applications to authenticated;
grant update (city, country, specialization, portfolio_links) on public.organizations to authenticated;

-- Same signature as before (grants are kept); now also copies the new details to the organization.
create or replace function public.review_business_application(application_id uuid, approve boolean, note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  app       public.business_applications%rowtype;
  new_org   uuid;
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

    insert into public.organizations
      (org_type, name, slug, description, contact_email, website, city, country, specialization, portfolio_links)
    values (
      app.org_type, app.business_name,
      slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
      app.description, app.contact_email, app.website,
      app.city, app.country, app.specialization, app.portfolio_links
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
