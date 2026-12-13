-- Stage 5: saved designs and AI usage tracking.

create table public.designs (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  template_id text not null check (char_length(template_id) between 1 and 60),
  spec        jsonb not null check (
    jsonb_typeof(spec) = 'object' and spec ->> 'schemaVersion' = '1' and octet_length(spec::text) <= 200000
  ),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index designs_owner_updated_idx on public.designs (owner_id, updated_at desc);
create trigger designs_set_updated_at before update on public.designs
  for each row execute function public.set_updated_at();

alter table public.designs enable row level security;
create policy designs_select_own on public.designs for select to authenticated using (owner_id = (select auth.uid()));
create policy designs_insert_own on public.designs for insert to authenticated with check (owner_id = (select auth.uid()));
create policy designs_update_own on public.designs for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy designs_delete_own on public.designs for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.designs from anon, authenticated;
grant select, delete on public.designs to authenticated;
grant insert (owner_id, title, template_id, spec) on public.designs to authenticated;
grant update (title, template_id, spec) on public.designs to authenticated;

-- One row per AI call; the API counts recent rows to enforce a per-user hourly limit.
create table public.ai_usage (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('suggest')),
  created_at timestamptz not null default now()
);
create index ai_usage_user_time_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;
create policy ai_usage_select_own on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
create policy ai_usage_insert_own on public.ai_usage for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;
grant insert (kind) on public.ai_usage to authenticated;
