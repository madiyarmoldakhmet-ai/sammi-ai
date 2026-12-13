-- Stage 6.2: user assets (uploaded images). Additive only: nothing existing is changed.
--   1. user_assets: one row per uploaded image (owner-only, like designs). The file itself lives in Storage.
--   2. Private Storage bucket 'user-assets': files live under "<user id>/<asset id>.<ext>".
-- DesignSpec v1 and `designs` are NOT changed: an image element refers to its asset through the existing `assetId` field.
-- Deleting an asset never touches designs; an element whose asset is gone is drawn as an empty frame.

-- 1. table ---------------------------------------------------------------------------------------------------------
create table public.user_assets (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  -- Raster formats only. SVG is deliberately excluded: it can carry scripts and external references.
  mime_type    text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  byte_size    integer not null check (byte_size between 1 and 2097152),
  width        integer not null check (width between 1 and 4096),
  height       integer not null check (height between 1 and 4096),
  storage_path text not null check (char_length(storage_path) between 1 and 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- The file must sit in the owner's own folder under the asset's own id, with the extension of its type.
  constraint user_assets_path_matches check (
    storage_path = owner_id::text || '/' || id::text || '.' ||
      case mime_type when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end
  )
);
create index user_assets_owner_time_idx on public.user_assets (owner_id, created_at desc);
create trigger user_assets_set_updated_at before update on public.user_assets
  for each row execute function public.set_updated_at();

alter table public.user_assets enable row level security;
create policy user_assets_select_own on public.user_assets for select to authenticated using (owner_id = (select auth.uid()));
-- At most 200 images per user (the app shows the same limit).
create policy user_assets_insert_own on public.user_assets for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select count(*) from public.user_assets a where a.owner_id = (select auth.uid())) < 200
  );
create policy user_assets_update_own on public.user_assets for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy user_assets_delete_own on public.user_assets for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.user_assets from anon, authenticated;
grant select, delete on public.user_assets to authenticated;
grant insert (id, owner_id, name, mime_type, byte_size, width, height, storage_path) on public.user_assets to authenticated;
-- Only the display name can change later: size, type and path describe the stored file.
grant update (name) on public.user_assets to authenticated;

-- 2. storage -------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-assets', 'user-assets', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy user_assets_files_select_own on storage.objects for select to authenticated
  using (bucket_id = 'user-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Only "<own id>/<uuid>.<png|jpg|webp>", and no more than 400 files per user (twice the record limit, so an interrupted
-- upload never blocks anyone, but nobody can fill the bucket with unrecorded files).
create policy user_assets_files_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'user-assets'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$')
    and (select count(*) from storage.objects o where o.bucket_id = 'user-assets' and (storage.foldername(o.name))[1] = (select auth.uid())::text) < 400
  );
create policy user_assets_files_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'user-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
