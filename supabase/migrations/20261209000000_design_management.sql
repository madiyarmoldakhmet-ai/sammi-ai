-- Stage 8: design management. Additive only: no existing column, policy or grant is changed or dropped.
--   1. designs.revision: a counter the SERVER raises on every update. The editor sends the revision it last saw, so a stale
--      tab or window cannot silently overwrite a newer save (see designApi.updateDesign).
--   2. A per-user cap of 200 designs (insert trigger, so a bulk insert cannot exceed it).
--   3. designs_using_asset(): which of MY designs use an uploaded image (RLS applies, so only the caller's own designs).

-- 1. revision ------------------------------------------------------------------------------------------------------
alter table public.designs add column revision integer not null default 1 check (revision >= 1);

create function public.designs_bump_revision() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;

create trigger designs_bump_revision before update on public.designs
  for each row execute function public.designs_bump_revision();
-- `revision` is NOT in any column grant: clients can read it (table-level select) but can never set it.

-- 2. cap per user --------------------------------------------------------------------------------------------------
-- A trigger (not a policy): a trigger sees the rows an earlier row of the SAME statement inserted, so one bulk insert
-- cannot get past the cap. It runs with the caller's rights, so it counts only the caller's own (RLS-visible) designs.
create function public.designs_enforce_limit() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.designs d where d.owner_id = new.owner_id) >= 200 then
    raise exception 'design limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger designs_enforce_limit before insert on public.designs
  for each row execute function public.designs_enforce_limit();

-- 3. which designs use an image ------------------------------------------------------------------------------------
create function public.designs_using_asset(p_asset uuid) returns table (id uuid, title text)
language sql
stable
security invoker
set search_path = ''
as $$
  select d.id, d.title
  from public.designs d
  where d.spec::text ilike '%' || p_asset::text || '%'
  order by d.updated_at desc
  limit 50
$$;
revoke all on function public.designs_using_asset(uuid) from public, anon;
grant execute on function public.designs_using_asset(uuid) to authenticated;
