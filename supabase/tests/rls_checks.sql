-- RLS / privilege checks. Run against a LOCAL database only (it rolls back at the end):
--   npm run db:start && npm run db:reset && npm run db:test
-- Any failed check raises an exception and stops the script (psql ON_ERROR_STOP=1).
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'bob@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'admin@test.local');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c3';

do $$ begin
  if (select count(*) from public.profiles where role = 'customer') <> 2 then
    raise exception 'FAIL: signup trigger should create customer profiles';
  end if;
end $$;

-- ===== alice (customer) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: alice must see only her own profile'; end if;

  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'FAIL: role self-update was allowed';
  exception when insufficient_privilege then null; end;

  update public.profiles set display_name = 'Alice' where id = auth.uid();
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: alice could not update her display name'; end if;

  insert into public.business_applications (applicant_id, org_type, business_name, city, country, specialization, portfolio_links)
  values (auth.uid(), 'atelier', 'Alice Atelier', 'Almaty', 'Kazakhstan', 'Evening wear', array['https://example.com/portfolio']);
  if (select status from public.business_applications where applicant_id = auth.uid()) <> 'pending' then
    raise exception 'FAIL: new application must be pending';
  end if;

  begin
    insert into public.business_applications (applicant_id, org_type, business_name, portfolio_links)
    values (auth.uid(), 'brand', 'Bad Links', array['javascript:alert(1)']);
    raise exception 'FAIL: non-http portfolio link accepted';
  exception when check_violation then null; end;

  begin
    insert into public.business_applications (applicant_id, org_type, business_name, portfolio_links)
    values (auth.uid(), 'brand', 'Too Many', array['https://a.com','https://b.com','https://c.com','https://d.com','https://e.com','https://f.com']);
    raise exception 'FAIL: more than 5 portfolio links accepted';
  exception when check_violation then null; end;

  begin
    insert into public.business_applications (applicant_id, org_type, business_name, status)
    values (auth.uid(), 'brand', 'Forged', 'approved');
    raise exception 'FAIL: forged status was allowed';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.business_applications (applicant_id, org_type, business_name)
    values ('00000000-0000-0000-0000-0000000000b2', 'brand', 'Impersonation');
    raise exception 'FAIL: applying on behalf of another user was allowed';
  exception when insufficient_privilege then null; end;

  begin
    perform public.review_business_application((select id from public.business_applications limit 1), true);
    raise exception 'FAIL: non-admin could review an application';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== admin approves =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;
do $$
declare org uuid;
begin
  org := public.review_business_application((select id from public.business_applications limit 1), true, 'ok');
  if org is null then raise exception 'FAIL: approval did not return an organization'; end if;
  if (select status from public.business_applications limit 1) <> 'approved' then raise exception 'FAIL: application not marked approved'; end if;
  if (select count(*) from public.organizations
       where city = 'Almaty' and specialization = 'Evening wear' and portfolio_links = array['https://example.com/portfolio']) <> 1 then
    raise exception 'FAIL: organization did not receive the application details';
  end if;
  begin
    perform public.review_business_application((select id from public.business_applications limit 1), false);
    raise exception 'FAIL: an application was reviewed twice';
  exception when sqlstate 'AP409' then null; end;
end $$;
reset role;

-- ===== alice is now an owner =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.organization_members where role = 'owner') <> 1 then raise exception 'FAIL: alice should be an owner'; end if;
  update public.organizations set name = 'Alice Atelier Renamed';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: owner could not rename the organization'; end if;
  update public.organizations set city = 'Astana';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: owner could not update organization details'; end if;
  begin
    update public.organizations set status = 'suspended';
    raise exception 'FAIL: owner changed organization status';
  exception when insufficient_privilege then null; end;
  begin
    update public.organizations set org_type = 'brand';
    raise exception 'FAIL: owner changed organization type';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== bob (unrelated customer) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.organization_members) <> 0 then raise exception 'FAIL: bob can see foreign memberships'; end if;
  if (select count(*) from public.business_applications) <> 0 then raise exception 'FAIL: bob can see foreign applications'; end if;
  if (select count(*) from public.organizations) <> 1 then raise exception 'FAIL: active organizations should be publicly readable'; end if;
  update public.organizations set name = 'Hijacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob updated a foreign organization'; end if;
end $$;
reset role;

-- ===== designs and AI usage: alice =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  insert into public.designs (owner_id, title, template_id, spec)
  values (auth.uid(), 'Alice tee', 'tee', '{"schemaVersion":1,"templateId":"tee","base":{"color":"#FFFFFF"},"views":{}}');
  if (select count(*) from public.designs) <> 1 then raise exception 'FAIL: alice should see her design'; end if;
  update public.designs set title = 'Renamed';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: alice could not update her design'; end if;
  begin
    update public.designs set owner_id = '00000000-0000-0000-0000-0000000000b2';
    raise exception 'FAIL: owner_id was changed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.designs (owner_id, title, template_id, spec)
    values ('00000000-0000-0000-0000-0000000000b2', 'Planted', 'tee', '{"schemaVersion":1}');
    raise exception 'FAIL: design created for another user';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.designs (owner_id, title, template_id, spec) values (auth.uid(), 'Bad', 'tee', '{"schemaVersion":2}');
    raise exception 'FAIL: wrong schemaVersion accepted';
  exception when check_violation then null; end;
  begin
    insert into public.designs (owner_id, title, template_id, spec) values (auth.uid(), '', 'tee', '{"schemaVersion":1}');
    raise exception 'FAIL: empty title accepted';
  exception when check_violation then null; end;

  insert into public.ai_usage (kind) values ('suggest');
  if (select count(*) from public.ai_usage) <> 1 then raise exception 'FAIL: alice should see her AI usage row'; end if;
  begin
    insert into public.ai_usage (kind) values ('free-for-all');
    raise exception 'FAIL: unknown AI usage kind accepted';
  exception when check_violation then null; end;
  begin
    insert into public.ai_usage (kind, user_id) values ('suggest', '00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL: AI usage recorded for another user';
  exception when insufficient_privilege then null; end;

  -- Stage 7: new usage kinds, generations
  insert into public.ai_usage (kind) values ('interpret');
  insert into public.ai_usage (kind) values ('visualize');
  insert into public.ai_generations (id, design_id, brief, image_path, provider, model)
    values ('00000000-0000-0000-0000-00000000c001', null, '{"schemaVersion":1}', auth.uid()::text || '/00000000-0000-0000-0000-00000000c001.jpg', 'openai', 'gpt-image-1');
  if (select count(*) from public.ai_generations) <> 1 then raise exception 'FAIL: alice should see her generation'; end if;
  -- a generation may point at her own design
  insert into public.ai_generations (design_id, brief, image_path, provider, model)
    select id, '{"schemaVersion":1}', auth.uid()::text || '/linked.jpg', 'openai', 'gpt-image-1' from public.designs limit 1;
  if (select count(*) from public.ai_generations where design_id is not null) <> 1 then raise exception 'FAIL: alice could not link a generation to her design'; end if;
  perform set_config('test.alice_design', (select id::text from public.designs limit 1), true);
  begin
    insert into public.ai_generations (brief, image_path, provider, model) values ('{"schemaVersion":2}', auth.uid()::text || '/x.jpg', 'openai', 'm');
    raise exception 'FAIL: wrong brief schemaVersion accepted';
  exception when check_violation then null; end;
  begin
    insert into public.ai_generations (brief, image_path, provider, model) values ('{"schemaVersion":1}', '00000000-0000-0000-0000-0000000000b2/x.jpg', 'openai', 'm');
    raise exception 'FAIL: generation path in another user folder accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ai_generations (owner_id, brief, image_path, provider, model) values ('00000000-0000-0000-0000-0000000000b2', '{"schemaVersion":1}', auth.uid()::text || '/y.jpg', 'openai', 'm');
    raise exception 'FAIL: generation created for another user';
  exception when insufficient_privilege then null; end;
  begin
    update public.ai_generations set prompt = 'edited';
    raise exception 'FAIL: generation was updatable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== designs and AI usage: bob must see and change nothing of alice's =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.designs) <> 0 then raise exception 'FAIL: bob can see alice designs'; end if;
  if (select count(*) from public.ai_usage) <> 0 then raise exception 'FAIL: bob can see alice AI usage'; end if;
  if (select count(*) from public.ai_generations) <> 0 then raise exception 'FAIL: bob can see alice generations'; end if;
  begin
    insert into public.ai_generations (design_id, brief, image_path, provider, model)
      values (current_setting('test.alice_design')::uuid, '{"schemaVersion":1}', auth.uid()::text || '/z.jpg', 'openai', 'm');
    raise exception 'FAIL: bob linked a generation to alice design';
  exception when insufficient_privilege then null; end;
  delete from public.ai_generations;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob deleted a foreign generation'; end if;
  update public.designs set title = 'Hijacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob updated a foreign design'; end if;
  delete from public.designs;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob deleted a foreign design'; end if;
end $$;
reset role;

-- ===== user assets (Stage 6.2): alice =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n int;
  a uuid := gen_random_uuid();
begin
  insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
  values (a, auth.uid(), 'Logo', 'image/png', 1000, 300, 200, auth.uid()::text || '/' || a::text || '.png');
  perform set_config('test.alice_asset', a::text, true);
  if (select count(*) from public.user_assets) <> 1 then raise exception 'FAIL: alice should see her asset'; end if;

  -- the owner defaults to the caller, and the path must match owner and id
  begin
    insert into public.user_assets (id, name, mime_type, byte_size, width, height, storage_path)
    values (gen_random_uuid(), 'No path', 'image/png', 10, 1, 1, 'somewhere/else.png');
    raise exception 'FAIL: asset with a foreign path accepted';
  exception when check_violation then null; end;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    values (a, auth.uid(), 'Same id', 'image/png', 10, 1, 1, auth.uid()::text || '/' || a::text || '.png');
    raise exception 'FAIL: duplicate asset id accepted';
  exception when unique_violation then null; end;
  -- type, size and dimension limits
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, auth.uid(), 'Vector', 'image/svg+xml', 10, 1, 1, auth.uid()::text || '/' || x::text || '.svg' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: svg asset accepted';
  exception when check_violation then null; end;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, auth.uid(), 'Huge', 'image/png', 2097153, 10, 10, auth.uid()::text || '/' || x::text || '.png' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: oversized asset accepted';
  exception when check_violation then null; end;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, auth.uid(), 'Wide', 'image/png', 10, 4097, 10, auth.uid()::text || '/' || x::text || '.png' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: 4097px asset accepted';
  exception when check_violation then null; end;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, auth.uid(), '', 'image/png', 10, 10, 10, auth.uid()::text || '/' || x::text || '.png' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: nameless asset accepted';
  exception when check_violation then null; end;
  -- another user's id cannot be claimed
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, '00000000-0000-0000-0000-0000000000b2', 'Planted', 'image/png', 10, 10, 10, '00000000-0000-0000-0000-0000000000b2/' || x::text || '.png' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: asset created for another user';
  exception when insufficient_privilege then null; end;

  -- only the name can change
  update public.user_assets set name = 'Renamed' where id = a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: alice could not rename her asset'; end if;
  begin update public.user_assets set storage_path = 'x'; raise exception 'FAIL: storage_path was updatable';
  exception when insufficient_privilege then null; end;
  begin update public.user_assets set owner_id = '00000000-0000-0000-0000-0000000000b2'; raise exception 'FAIL: asset owner was changed';
  exception when insufficient_privilege then null; end;
  begin update public.user_assets set byte_size = 1; raise exception 'FAIL: byte_size was updatable';
  exception when insufficient_privilege then null; end;

  -- the 200-image limit
  with ids as (select gen_random_uuid() id from generate_series(1, 199))
  insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
  select id, auth.uid(), 'bulk', 'image/webp', 100, 10, 10, auth.uid()::text || '/' || id::text || '.webp' from ids;
  if (select count(*) from public.user_assets) <> 200 then raise exception 'FAIL: alice should have 200 assets'; end if;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    select x, auth.uid(), 'One too many', 'image/png', 10, 10, 10, auth.uid()::text || '/' || x::text || '.png' from (select gen_random_uuid() x) t;
    raise exception 'FAIL: 201st asset accepted';
  exception when insufficient_privilege then null; end;
  delete from public.user_assets where name = 'bulk';

  -- Storage: only her own folder, only "<uuid>.<png|jpg|webp>"
  insert into storage.objects (bucket_id, name) values ('user-assets', auth.uid()::text || '/' || a::text || '.png');
  if (select count(*) from storage.objects where bucket_id = 'user-assets') <> 1 then raise exception 'FAIL: alice should see her file'; end if;
  begin
    insert into storage.objects (bucket_id, name) values ('user-assets', '00000000-0000-0000-0000-0000000000b2/' || gen_random_uuid()::text || '.png');
    raise exception 'FAIL: file stored in another user folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('user-assets', auth.uid()::text || '/not-a-uuid.png');
    raise exception 'FAIL: file with a free-form name accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('user-assets', auth.uid()::text || '/' || gen_random_uuid()::text || '.svg');
    raise exception 'FAIL: svg file accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('user-assets', auth.uid()::text || '/sub/' || gen_random_uuid()::text || '.png');
    raise exception 'FAIL: nested path accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== user assets (Stage 6.2): bob must see and change nothing of alice's =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.user_assets) <> 0 then raise exception 'FAIL: bob can see alice assets'; end if;
  if (select count(*) from storage.objects where bucket_id = 'user-assets') <> 0 then raise exception 'FAIL: bob can see alice files'; end if;
  update public.user_assets set name = 'Hijacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob renamed a foreign asset'; end if;
  delete from public.user_assets;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob deleted a foreign asset'; end if;
  delete from storage.objects where bucket_id = 'user-assets';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: bob deleted a foreign file'; end if;
  begin
    insert into public.user_assets (id, owner_id, name, mime_type, byte_size, width, height, storage_path)
    values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 'Planted', 'image/png', 10, 10, 10, 'x');
    raise exception 'FAIL: bob created an asset for alice';
  exception when check_violation or insufficient_privilege then null; end;
end $$;
reset role;

-- ===== design management (Stage 8): alice =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  d uuid;
  r0 int;
  r1 int;
  asset uuid := gen_random_uuid();
begin
  select id, revision into d, r0 from public.designs order by created_at limit 1;
  if d is null then raise exception 'FAIL: alice has no design to test with'; end if;

  -- the server raises the revision on every update
  update public.designs set title = 'Revision test' where id = d;
  select revision into r1 from public.designs where id = d;
  if r1 <> r0 + 1 then raise exception 'FAIL: revision was not raised by the server (% -> %)', r0, r1; end if;
  -- a save that expects the old revision matches nothing (this is how the app detects a change made elsewhere)
  update public.designs set title = 'Stale save' where id = d and revision = r0;
  if found then raise exception 'FAIL: a stale revision still updated the design'; end if;

  -- clients can read the revision but never write it
  begin update public.designs set revision = 99 where id = d; raise exception 'FAIL: client set revision';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.designs (owner_id, title, template_id, spec, revision) values (auth.uid(), 'Rev', 'tee', '{"schemaVersion":1}', 50);
    raise exception 'FAIL: client set revision on insert';
  exception when insufficient_privilege then null; end;

  -- which of MY designs use an image
  update public.designs set spec = jsonb_build_object('schemaVersion', 1, 'ref', asset::text) where id = d;
  if (select count(*) from public.designs_using_asset(asset)) <> 1 then raise exception 'FAIL: designs_using_asset did not find the design'; end if;
  if (select count(*) from public.designs_using_asset(gen_random_uuid())) <> 0 then raise exception 'FAIL: designs_using_asset found an unrelated design'; end if;
  perform set_config('test.alice_asset_ref', asset::text, true);

  -- the cap: a bulk insert up to the limit works, one more is refused, and a single bulk insert cannot overshoot
  insert into public.designs (owner_id, title, template_id, spec)
    select auth.uid(), 'Bulk ' || g, 'tee', '{"schemaVersion":1}' from generate_series(1, 200 - (select count(*) from public.designs)::int) g;
  if (select count(*) from public.designs) <> 200 then raise exception 'FAIL: alice should have exactly 200 designs'; end if;
  begin
    insert into public.designs (owner_id, title, template_id, spec) values (auth.uid(), 'One too many', 'tee', '{"schemaVersion":1}');
    raise exception 'FAIL: 201st design accepted';
  exception when check_violation then
    -- the app (designManagement.isDesignLimitError) recognises this exact message to explain the limit to the person
    if sqlerrm <> 'design limit reached' then raise exception 'FAIL: limit error text changed: %', sqlerrm; end if;
  end;
  begin
    insert into public.designs (owner_id, title, template_id, spec)
      select auth.uid(), 'Overshoot ' || g, 'tee', '{"schemaVersion":1}' from generate_series(1, 5) g;
    raise exception 'FAIL: bulk insert got past the cap';
  exception when check_violation then null; end;
  -- deleting makes room again
  delete from public.designs where title = 'Bulk 1';
  insert into public.designs (owner_id, title, template_id, spec) values (auth.uid(), 'Fits again', 'tee', '{"schemaVersion":1}');
end $$;
reset role;

-- ===== design management (Stage 8): bob =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  -- bob cannot find alice's designs through the usage function, and her cap does not count against him
  if (select count(*) from public.designs_using_asset(current_setting('test.alice_asset_ref')::uuid)) <> 0 then raise exception 'FAIL: bob can see which designs of alice use an image'; end if;
  insert into public.designs (owner_id, title, template_id, spec) values (auth.uid(), 'Bob design', 'tee', '{"schemaVersion":1}');
  if (select count(*) from public.designs) <> 1 then raise exception 'FAIL: bob should see exactly his own design'; end if;
end $$;
reset role;

-- anon cannot run the usage function
set local role anon;
do $$
begin
  begin
    perform 1 from public.designs_using_asset(gen_random_uuid());
    raise exception 'FAIL: anon can run designs_using_asset';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== anonymous =====
set local role anon;
do $$
begin
  if (select count(*) from public.organizations) <> 1 then raise exception 'FAIL: anon should read active organizations'; end if;
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anon could read profiles';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.business_applications;
    raise exception 'FAIL: anon could read applications';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.designs;
    raise exception 'FAIL: anon could read designs';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.user_assets;
    raise exception 'FAIL: anon could read user assets';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== marketplace (Stage 9) =====
-- Placed AFTER the anonymous block above: it adds organizations, which that block counts.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d4', 'seller1@test.local'),
  ('00000000-0000-0000-0000-0000000000e5', 'seller2@test.local'),
  ('00000000-0000-0000-0000-0000000000f6', 'staff1@test.local');
insert into public.organizations (id, org_type, name, slug) values
  ('11111111-1111-4111-8111-1111111111aa', 'store', 'Shop A', 'shop-a-test'),
  ('11111111-1111-4111-8111-1111111111bb', 'brand', 'Shop B', 'shop-b-test');
insert into public.organization_members (organization_id, user_id, role) values
  ('11111111-1111-4111-8111-1111111111aa', '00000000-0000-0000-0000-0000000000d4', 'owner'),
  ('11111111-1111-4111-8111-1111111111bb', '00000000-0000-0000-0000-0000000000e5', 'owner'),
  ('11111111-1111-4111-8111-1111111111aa', '00000000-0000-0000-0000-0000000000f6', 'staff');
do $$ begin
  if (select count(*) from public.product_categories where parent_id is null) <> 5 then raise exception 'FAIL: expected 5 seeded top-level categories'; end if;
  if (select count(*) from public.product_categories where parent_id is not null) <> 13 then raise exception 'FAIL: expected 13 seeded subcategories'; end if;
  if (select currency from public.marketplace_settings) <> 'USD' then raise exception 'FAIL: default currency should be USD'; end if;
end $$;

-- ----- seller1 (owner of Shop A) -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  cat uuid := (select id from public.product_categories where slug = 't-shirts');
  orga uuid := '11111111-1111-4111-8111-1111111111aa';
  orgb uuid := '11111111-1111-4111-8111-1111111111bb';
  p1 uuid; p2 uuid; v1 uuid; i int;
begin
  insert into public.products (organization_id, category_id, title, description, price_cents) values (orga, cat, 'Test Tee', 'Soft cotton', 2500) returning id into p1;
  if (select status from public.products where id = p1) <> 'draft' then raise exception 'FAIL: new products must start as drafts'; end if;

  begin insert into public.products (organization_id, category_id, title, price_cents) values (orgb, cat, 'Hijack', 100); raise exception 'FAIL: seller added a product to ANOTHER shop';
  exception when insufficient_privilege then null; end;
  begin insert into public.products (organization_id, category_id, title, price_cents) values (orga, cat, 'Free', 0); raise exception 'FAIL: price 0 accepted';
  exception when check_violation then null; end;
  begin insert into public.products (organization_id, category_id, title, price_cents, status) values (orga, cat, 'Live at once', 100, 'active'); raise exception 'FAIL: a product was created already published';
  exception when check_violation then if sqlerrm <> 'product_incomplete' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;

  begin update public.products set status = 'active' where id = p1; raise exception 'FAIL: published without a variant';
  exception when check_violation then if sqlerrm <> 'product_needs_variant' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;
  insert into public.product_variants (product_id, size, color, stock) values (p1, 'M', 'Black', 5) returning id into v1;
  insert into public.product_variants (product_id, size, color, stock) values (p1, 'L', 'Black', 0);
  begin insert into public.product_variants (product_id, size, color, stock) values (p1, 'm', 'BLACK', 1); raise exception 'FAIL: duplicate size+colour accepted';
  exception when unique_violation then null; end;
  begin insert into public.product_variants (product_id, size, stock) values (p1, 'S', -1); raise exception 'FAIL: negative stock accepted';
  exception when check_violation then null; end;
  begin update public.products set status = 'active' where id = p1; raise exception 'FAIL: published without a photo';
  exception when check_violation then if sqlerrm <> 'product_needs_image' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;

  begin insert into public.product_images (product_id, storage_path) values (p1, orgb::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.jpg'); raise exception 'FAIL: photo path of another shop accepted';
  exception when check_violation then if sqlerrm <> 'invalid_image_path' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;
  insert into public.product_images (product_id, storage_path, sort_order) values (p1, orga::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.jpg', 0);
  for i in 1..7 loop
    insert into public.product_images (product_id, storage_path, sort_order) values (p1, orga::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.jpg', i);
  end loop;
  begin insert into public.product_images (product_id, storage_path, sort_order) values (p1, orga::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.jpg', 9); raise exception 'FAIL: a 9th photo was accepted';
  exception when check_violation then if sqlerrm <> 'image_limit' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;

  update public.products set status = 'active' where id = p1;
  begin update public.products set organization_id = orgb where id = p1; raise exception 'FAIL: product moved to another shop';
  exception when insufficient_privilege then null; end;

  insert into public.products (organization_id, category_id, title, price_cents) values (orga, cat, 'Draft Only', 900) returning id into p2;

  -- photo files: only under the own shop's folder, only png/jpg/webp
  insert into storage.objects (bucket_id, name) values ('product-images', orga::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.png');
  begin insert into storage.objects (bucket_id, name) values ('product-images', orgb::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.png'); raise exception 'FAIL: wrote a file into another shop folder';
  exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('product-images', orga::text || '/' || p1::text || '/' || gen_random_uuid()::text || '.svg'); raise exception 'FAIL: svg accepted';
  exception when insufficient_privilege then null; end;

  -- per-shop product cap (200): fill up, one more is refused, then clean up
  insert into public.products (organization_id, category_id, title, price_cents)
    select orga, cat, 'Bulk ' || g, 100 from generate_series(1, 198) g;
  begin insert into public.products (organization_id, category_id, title, price_cents) values (orga, cat, 'One too many', 100); raise exception 'FAIL: 201st product accepted';
  exception when check_violation then if sqlerrm <> 'product_limit' then raise exception 'FAIL: wrong error %', sqlerrm; end if; end;
  delete from public.products where title like 'Bulk %';

  perform set_config('test.p1', p1::text, true);
  perform set_config('test.p2', p2::text, true);
  perform set_config('test.v1', v1::text, true);
end $$;
reset role;

-- ----- staff of Shop A: sees drafts, cannot change anything -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f6","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.products where id = current_setting('test.p2')::uuid) <> 1 then raise exception 'FAIL: staff should see the shop''s drafts'; end if;
  update public.products set title = 'Staff edit' where id = current_setting('test.p2')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: staff changed a product'; end if;
  begin insert into public.product_variants (product_id, size, stock) values (current_setting('test.p1')::uuid, 'XL', 1); raise exception 'FAIL: staff added a variant';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ----- seller2 (owner of Shop B): cannot see or touch Shop A's products -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  if (select count(*) from public.products where id = current_setting('test.p2')::uuid) <> 0 then raise exception 'FAIL: another shop sees a draft'; end if;
  if (select count(*) from public.products where id = current_setting('test.p1')::uuid) <> 1 then raise exception 'FAIL: a published product should be visible to everyone'; end if;
  update public.products set price_cents = 1 where id = current_setting('test.p1')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: another shop changed a product'; end if;
  delete from public.products where id = current_setting('test.p1')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: another shop deleted a product'; end if;
  begin insert into public.product_variants (product_id, size, stock) values (current_setting('test.p1')::uuid, 'XL', 1); raise exception 'FAIL: another shop added a variant';
  exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('product-images', '11111111-1111-4111-8111-1111111111aa/' || current_setting('test.p1') || '/' || gen_random_uuid()::text || '.png'); raise exception 'FAIL: another shop wrote into this shop folder';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ----- alice (buyer): catalog, search, cart -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  p1 uuid := current_setting('test.p1')::uuid;
  p2 uuid := current_setting('test.p2')::uuid;
  v1 uuid := current_setting('test.v1')::uuid;
  cat uuid := (select id from public.product_categories where slug = 't-shirts');
  other uuid := (select id from public.product_categories where slug = 'jeans');
  n int; r record;
begin
  if (select count(*) from public.products where id = p2) <> 0 then raise exception 'FAIL: buyer sees a draft'; end if;
  if (select count(*) from public.products where id = p1) <> 1 then raise exception 'FAIL: buyer cannot see a published product'; end if;
  if (select count(*) from public.product_variants where product_id = p1) <> 2 then raise exception 'FAIL: buyer should see the variants of a published product'; end if;
  begin insert into public.products (organization_id, category_id, title, price_cents) values ('11111111-1111-4111-8111-1111111111aa', cat, 'Buyer product', 100); raise exception 'FAIL: buyer created a product';
  exception when insufficient_privilege then null; end;
  update public.products set price_cents = 1 where id = p1;
  if (select price_cents from public.products where id = p1) <> 2500 then raise exception 'FAIL: buyer changed a price'; end if;
  begin insert into public.product_categories (slug, name) values ('hacked', 'Hacked'); raise exception 'FAIL: buyer created a category';
  exception when insufficient_privilege then null; end;

  -- search
  if (select count(*) from public.marketplace_products()) <> 1 then raise exception 'FAIL: catalog should list exactly the one published product'; end if;
  if (select total_count from public.marketplace_products() limit 1) <> 1 then raise exception 'FAIL: total_count'; end if;
  if (select count(*) from public.marketplace_products(p_sizes => array['m'])) <> 1 then raise exception 'FAIL: size filter should ignore case'; end if;
  if (select count(*) from public.marketplace_products(p_sizes => array['XL'])) <> 0 then raise exception 'FAIL: size filter XL'; end if;
  if (select count(*) from public.marketplace_products(p_in_stock => true)) <> 1 then raise exception 'FAIL: in stock filter'; end if;
  if (select count(*) from public.marketplace_products(p_sizes => array['L'], p_in_stock => true)) <> 0 then raise exception 'FAIL: size L is out of stock, so size L + in stock must match nothing'; end if;
  if (select count(*) from public.marketplace_products(p_min_price => 2500)) <> 1 then raise exception 'FAIL: min price'; end if;
  if (select count(*) from public.marketplace_products(p_max_price => 2499)) <> 0 then raise exception 'FAIL: max price'; end if;
  if (select count(*) from public.marketplace_products(p_query => 'test')) <> 1 then raise exception 'FAIL: search by title'; end if;
  if (select count(*) from public.marketplace_products(p_query => 'SOFT cotton')) <> 1 then raise exception 'FAIL: search by description'; end if;
  if (select count(*) from public.marketplace_products(p_query => '%')) <> 0 then raise exception 'FAIL: % must be matched literally, not as a wildcard'; end if;
  if (select count(*) from public.marketplace_products(p_query => '_')) <> 0 then raise exception 'FAIL: _ must be matched literally, not as a wildcard'; end if;
  if (select count(*) from public.marketplace_products(p_categories => array[cat])) <> 1 then raise exception 'FAIL: category filter'; end if;
  if (select count(*) from public.marketplace_products(p_categories => array[other])) <> 0 then raise exception 'FAIL: other category'; end if;
  if (select count(*) from public.marketplace_products(p_limit => 1, p_offset => 5)) <> 0 then raise exception 'FAIL: offset beyond the end'; end if;
  if not (select 'M' = any (sizes) from public.marketplace_facets()) then raise exception 'FAIL: facets should list size M'; end if;
  if (select min_price from public.marketplace_facets()) <> 2500 then raise exception 'FAIL: facets min price'; end if;

  -- cart
  perform public.cart_set_item(v1, 2);
  select * into r from public.cart_view();
  if r.status <> 'ok' or r.unit_price_cents <> 2500 or r.quantity <> 2 or r.title <> 'Test Tee' then raise exception 'FAIL: cart line wrong: % % %', r.status, r.unit_price_cents, r.quantity; end if;
  begin perform public.cart_set_item(v1, 6); raise exception 'FAIL: more than the stock was added';
  exception when sqlstate 'MK409' then null; end;
  begin perform public.cart_set_item(v1, 21); raise exception 'FAIL: quantity 21 accepted';
  exception when sqlstate '22023' then null; end;
  begin perform public.cart_set_item(gen_random_uuid(), 1); raise exception 'FAIL: unknown variant added';
  exception when sqlstate 'MK404' then null; end;
  begin insert into public.cart_items (user_id, variant_id, quantity, price_cents_at_add, title_at_add) values (auth.uid(), v1, 1, 1, 'Forged'); raise exception 'FAIL: direct cart insert (forged price) was allowed';
  exception when insufficient_privilege then null; end;
  begin update public.cart_items set price_cents_at_add = 1; raise exception 'FAIL: direct cart update was allowed';
  exception when insufficient_privilege then null; end;
  begin delete from public.cart_items; raise exception 'FAIL: direct cart delete was allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ----- bob: has his own cart; cannot see alice's -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.cart_view()) <> 0 then raise exception 'FAIL: bob sees alice''s cart'; end if;
  if (select count(*) from public.cart_items) <> 0 then raise exception 'FAIL: bob can read alice''s cart rows'; end if;
  perform public.cart_set_item(current_setting('test.v1')::uuid, 1);
  if (select count(*) from public.cart_view()) <> 1 then raise exception 'FAIL: bob should have exactly his own line'; end if;
end $$;
reset role;

-- ----- seller1 changes the price, then the stock: alice's cart must notice, live -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
update public.products set price_cents = 3000 where id = current_setting('test.p1')::uuid;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare r record;
begin
  select * into r from public.cart_view();
  if r.status <> 'price_changed' or r.unit_price_cents <> 3000 or r.price_at_add_cents <> 2500 then raise exception 'FAIL: price change not reported: % % %', r.status, r.unit_price_cents, r.price_at_add_cents; end if;
  perform public.cart_acknowledge_prices();
  select * into r from public.cart_view();
  if r.status <> 'ok' or r.price_at_add_cents <> 3000 then raise exception 'FAIL: accepting prices did not clear the flag'; end if;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
update public.product_variants set stock = 1 where id = current_setting('test.v1')::uuid;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select status from public.cart_view()) <> 'insufficient_stock' then raise exception 'FAIL: stock below the quantity not reported'; end if;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
update public.product_variants set stock = 0 where id = current_setting('test.v1')::uuid;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select status from public.cart_view()) <> 'out_of_stock' then raise exception 'FAIL: out of stock not reported'; end if;
end $$;
reset role;

-- unpublished: the line stays but is "unavailable"; deleted variant: still listed, by its saved title
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
update public.products set status = 'draft' where id = current_setting('test.p1')::uuid;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select status from public.cart_view()) <> 'unavailable' then raise exception 'FAIL: unpublished product not reported as unavailable'; end if;
  if (select count(*) from public.marketplace_products()) <> 0 then raise exception 'FAIL: an unpublished product is still in the catalog'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
delete from public.products where id = current_setting('test.p1')::uuid;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare r record;
begin
  select * into r from public.cart_view();
  if r.status <> 'unavailable' or r.title <> 'Test Tee' or r.unit_price_cents is not null then raise exception 'FAIL: a deleted product must stay in the cart as unavailable, by its saved name'; end if;
  perform public.cart_set_item(r.variant_id, 0);
  if (select count(*) from public.cart_view()) <> 0 then raise exception 'FAIL: could not remove the unavailable line'; end if;
end $$;
reset role;

-- ----- suspended shop: nothing of it is sold, nobody of it can write -----
insert into public.products (id, organization_id, category_id, title, price_cents, status)
  values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-1111111111bb', (select id from public.product_categories where slug = 'jeans'), 'Suspended jeans', 4000, 'draft');
insert into public.product_variants (product_id, size, stock) values ('22222222-2222-4222-8222-222222222222', '32', 3);
insert into public.product_images (product_id, storage_path) values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-1111111111bb/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.jpg');
update public.products set status = 'active' where id = '22222222-2222-4222-8222-222222222222';
update public.organizations set status = 'suspended' where id = '11111111-1111-4111-8111-1111111111bb';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.marketplace_products()) <> 0 then raise exception 'FAIL: a suspended shop is still in the catalog'; end if;
  if (select count(*) from public.products where id = '22222222-2222-4222-8222-222222222222') <> 0 then raise exception 'FAIL: a suspended shop''s product is visible'; end if;
  begin perform public.cart_set_item((select id from public.product_variants where product_id = '22222222-2222-4222-8222-222222222222'), 1); raise exception 'FAIL: added an item of a suspended shop';
  exception when sqlstate 'MK404' then null; end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin update public.products set price_cents = 1 where id = '22222222-2222-4222-8222-222222222222'; if found then raise exception 'FAIL: a suspended shop edited a product'; end if;
  end;
  begin insert into public.products (organization_id, category_id, title, price_cents) values ('11111111-1111-4111-8111-1111111111bb', (select id from public.product_categories where slug = 'jeans'), 'New', 100); raise exception 'FAIL: a suspended shop added a product';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ----- admin: sees everything for moderation, sells nothing, manages categories -----
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.products where id = current_setting('test.p2')::uuid) <> 1 then raise exception 'FAIL: admin should see drafts for moderation'; end if;
  begin insert into public.products (organization_id, category_id, title, price_cents) values ('11111111-1111-4111-8111-1111111111aa', (select id from public.product_categories where slug = 'jeans'), 'Admin product', 100); raise exception 'FAIL: admin created a product in a shop';
  exception when insufficient_privilege then null; end;
  insert into public.product_categories (slug, name, sort_order) values ('test-extra', 'Extra', 99);
  begin insert into public.product_categories (parent_id, slug, name) values ((select id from public.product_categories where slug = 'jeans'), 'too-deep', 'Too deep'); raise exception 'FAIL: a third category level was accepted';
  exception when check_violation then null; end;
  update public.marketplace_settings set currency = 'EUR';
  if (select currency from public.marketplace_settings) <> 'EUR' then raise exception 'FAIL: admin could not change the currency'; end if;
end $$;
reset role;

-- ----- anonymous visitor: can browse published products, nothing else -----
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
begin
  if (select count(*) from public.product_categories) < 18 then raise exception 'FAIL: anon should read the categories'; end if;
  if (select count(*) from public.products where status <> 'active') <> 0 then raise exception 'FAIL: anon sees unpublished products'; end if;
  perform 1 from public.marketplace_products();
  perform 1 from public.marketplace_facets();
  begin perform 1 from public.cart_items; raise exception 'FAIL: anon could read carts';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.cart_view(); raise exception 'FAIL: anon could call cart_view';
  exception when insufficient_privilege then null; end;
  begin perform public.cart_set_item(gen_random_uuid(), 1); raise exception 'FAIL: anon could call cart_set_item';
  exception when insufficient_privilege then null; end;
  begin insert into public.products (organization_id, category_id, title, price_cents) values ('11111111-1111-4111-8111-1111111111aa', (select id from public.product_categories limit 1), 'Anon product', 100); raise exception 'FAIL: anon created a product';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'ALL RLS CHECKS PASSED'; end $$;
rollback;
