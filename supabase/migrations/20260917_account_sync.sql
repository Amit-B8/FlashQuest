-- Run after schema.sql on an existing FlashQuest project. Safe to rerun.
-- The old tables are retained as a backup. New clients use account_data.
begin;

create table if not exists public.account_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.account_mutations (
  user_id uuid not null references auth.users(id) on delete cascade,
  mutation_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);
alter table public.account_data enable row level security;
alter table public.account_mutations enable row level security;
drop policy if exists "Read own account data" on public.account_data;
create policy "Read own account data" on public.account_data for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Read own mutation receipts" on public.account_mutations;
create policy "Read own mutation receipts" on public.account_mutations for select to authenticated using (auth.uid() = user_id);
revoke all on public.account_data, public.account_mutations from anon, authenticated;
grant select on public.account_data, public.account_mutations to authenticated;

create or replace function public.load_account_data()
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  snapshot public.account_data;
  imported_pets jsonb := '[]'::jsonb;
  pet_row jsonb;
  pet_payload jsonb;
  pet jsonb;
  pet_key text;
  pet_deadline text;
begin
  if owner_id is null then raise exception 'Authentication required'; end if;
  select * into snapshot from public.account_data where user_id = owner_id;
  if found then return jsonb_build_object('data', snapshot.data, 'revision', snapshot.revision); end if;
  -- Older projects store the app's pet object (or list) in pet_data.
  -- Never use the row's UUID as the game's pet ID, and never silently skip a pet.
  for pet_row in select to_jsonb(p) from public.user_pets p where p.user_id = owner_id loop
    if pet_row ? 'pet_data' then
      pet_payload := pet_row->'pet_data';
    else
      pet_payload := jsonb_build_object('id', pet_row->'pet_id', 'deathTime', pet_row->'death_time');
    end if;
    if pet_payload is null or pet_payload = 'null'::jsonb then continue; end if;
    if jsonb_typeof(pet_payload) = 'object' then
      pet_payload := jsonb_build_array(pet_payload);
    elsif jsonb_typeof(pet_payload) <> 'array' then
      raise exception 'Saved pet_data must be a pet object or an array. Original records have not been changed.';
    end if;
    for pet in select value from jsonb_array_elements(pet_payload) loop
      pet_key := coalesce(pet->>'id', pet->>'pet_id');
      pet_deadline := coalesce(pet->>'deathTime', pet->>'death_time');
      if jsonb_typeof(pet) <> 'object' or pet_key is null or btrim(pet_key) = ''
        or pet_deadline is null or pet_deadline !~ '^[0-9]+$' then
        raise exception 'Saved pet_data is missing a valid id or deathTime. Original records have not been changed.';
      end if;
      if pet_deadline::numeric > 9007199254740991 then
        raise exception 'Saved pet timer is outside the supported range. Original records have not been changed.';
      end if;
      imported_pets := imported_pets || jsonb_build_array(
        pet || jsonb_build_object('id', pet_key, 'deathTime', pet_deadline::bigint)
      );
    end loop;
  end loop;
  -- Duplicate legacy rows represent the same companion; keep its latest timer.
  select coalesce(jsonb_agg(p.value order by p.value->>'id'), '[]'::jsonb) into imported_pets
  from (
    select distinct on (value->>'id') value from jsonb_array_elements(imported_pets)
    order by value->>'id', (value->>'deathTime')::bigint desc, value::text
  ) p;
  -- Import the previous cloud schema only once, preserving old records.
  -- Earlier installations used title instead of name and had no stats column.
  -- Read optional fields from the row's JSON so both schemas remain supported.
  insert into public.account_data (user_id, data)
  values (owner_id, jsonb_build_object(
    'sets', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id,
      'name', coalesce(to_jsonb(s)->>'name', to_jsonb(s)->>'title', 'Untitled set'),
      'cards', coalesce(s.cards, '[]'::jsonb)
    ) order by to_jsonb(s)->>'created_at', s.id) from public.flashcard_sets s where s.user_id = owner_id), '[]'::jsonb),
    'coins', coalesce((select p.coins from public.profiles p where p.id = owner_id), 0),
    'pets', imported_pets,
    'stats', coalesce((select nullif(to_jsonb(p)->'stats', 'null'::jsonb) from public.profiles p where p.id = owner_id), '{}'::jsonb),
    'ownedAvatars', '["default"]'::jsonb, 'currentAvatar', 'default',
    'ownedBackgrounds', '["default"]'::jsonb, 'activeBackground', 'default',
    'unlockedGames', '[]'::jsonb, 'imports', '[]'::jsonb
  )) on conflict (user_id) do nothing;
  select * into snapshot from public.account_data where user_id = owner_id;
  return jsonb_build_object('data', snapshot.data, 'revision', snapshot.revision);
end;
$$;

create or replace function public.save_account_data(expected_revision bigint, new_data jsonb, mutation uuid)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  snapshot public.account_data;
begin
  if owner_id is null then raise exception 'Authentication required'; end if;
  if mutation is null then raise exception 'Mutation ID required'; end if;
  select * into snapshot from public.account_data where user_id = owner_id for update;
  if not found then raise exception 'Load your account before saving'; end if;
  -- Receipts make retries safe even if a successful response was lost.
  if exists (select 1 from public.account_mutations where user_id = owner_id and mutation_id = mutation) then
    return jsonb_build_object('applied', true, 'data', snapshot.data, 'revision', snapshot.revision);
  end if;
  if snapshot.revision <> expected_revision then
    return jsonb_build_object('applied', false, 'data', snapshot.data, 'revision', snapshot.revision);
  end if;
  if jsonb_typeof(new_data) is distinct from 'object'
    or jsonb_typeof(new_data->'sets') is distinct from 'array'
    or jsonb_typeof(new_data->'pets') is distinct from 'array'
    or jsonb_typeof(new_data->'ownedAvatars') is distinct from 'array'
    or jsonb_typeof(new_data->'ownedBackgrounds') is distinct from 'array'
    or jsonb_typeof(new_data->'unlockedGames') is distinct from 'array'
    or jsonb_typeof(new_data->'imports') is distinct from 'array'
    or jsonb_typeof(new_data->'currentAvatar') is distinct from 'string'
    or jsonb_typeof(new_data->'activeBackground') is distinct from 'string'
    or jsonb_typeof(new_data->'coins') is distinct from 'number'
    or (new_data->>'coins') !~ '^[0-9]+$'
    or (new_data->>'coins')::numeric > 9007199254740991
  then raise exception 'Invalid account data'; end if;
  update public.account_data set data = new_data, revision = revision + 1, updated_at = now()
    where user_id = owner_id returning * into snapshot;
  insert into public.account_mutations (user_id, mutation_id) values (owner_id, mutation);
  return jsonb_build_object('applied', true, 'data', snapshot.data, 'revision', snapshot.revision);
end;
$$;
revoke all on function public.load_account_data() from public, anon;
revoke all on function public.save_account_data(bigint, jsonb, uuid) from public, anon;
grant execute on function public.load_account_data() to authenticated;
grant execute on function public.save_account_data(bigint, jsonb, uuid) to authenticated;
commit;
