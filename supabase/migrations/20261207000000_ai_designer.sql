-- Stage 7: AI Designer. Additive only: nothing existing is dropped or renamed.
--   1. ai_usage.kind accepts the two new request kinds ('interpret', 'visualize') besides 'suggest'.
--   2. ai_generations: one row per generated image, with the DesignBrief it came from (owner-only, like designs).
--   3. Private Storage bucket 'ai-visuals': files live under "<user id>/<generation id>.<ext>".
-- `designs` and DesignSpec v1 are NOT changed.

-- 1. usage kinds ---------------------------------------------------------------------------------------------------
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('suggest', 'interpret', 'visualize'));

-- 2. generations ---------------------------------------------------------------------------------------------------
create table public.ai_generations (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Optional link to a saved design. The design stays if the generation is deleted, and vice versa the link is cleared.
  design_id  uuid references public.designs (id) on delete set null,
  prompt     text check (prompt is null or char_length(prompt) <= 1000),
  brief      jsonb not null check (
    jsonb_typeof(brief) = 'object' and brief ->> 'schemaVersion' = '1' and octet_length(brief::text) <= 50000
  ),
  image_path text not null check (char_length(image_path) between 1 and 300),
  provider   text not null check (char_length(provider) between 1 and 40),
  model      text not null check (char_length(model) between 1 and 80),
  created_at timestamptz not null default now()
);
create index ai_generations_owner_time_idx on public.ai_generations (owner_id, created_at desc);
create index ai_generations_design_idx on public.ai_generations (design_id) where design_id is not null;

alter table public.ai_generations enable row level security;
create policy ai_generations_select_own on public.ai_generations for select to authenticated using (owner_id = (select auth.uid()));
-- A generation may only point at a design the caller owns (otherwise it would leak the existence of foreign design ids).
create policy ai_generations_insert_own on public.ai_generations for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and image_path like (select auth.uid())::text || '/%'
    and (design_id is null or exists (select 1 from public.designs d where d.id = design_id and d.owner_id = (select auth.uid())))
  );
-- The only thing that can change afterwards is the link to a design ("Open in editor" attaches the visual to the new design).
create policy ai_generations_update_own on public.ai_generations for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (design_id is null or exists (select 1 from public.designs d where d.id = design_id and d.owner_id = (select auth.uid())))
  );
create policy ai_generations_delete_own on public.ai_generations for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.ai_generations from anon, authenticated;
grant select, delete on public.ai_generations to authenticated;
grant insert (id, owner_id, design_id, prompt, brief, image_path, provider, model) on public.ai_generations to authenticated;
grant update (design_id) on public.ai_generations to authenticated;
-- Only design_id is updatable: prompt, brief and image are a record of what the model produced.

-- 3. storage -------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-visuals', 'ai-visuals', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy ai_visuals_select_own on storage.objects for select to authenticated
  using (bucket_id = 'ai-visuals' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy ai_visuals_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'ai-visuals' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy ai_visuals_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'ai-visuals' and (storage.foldername(name))[1] = (select auth.uid())::text);
