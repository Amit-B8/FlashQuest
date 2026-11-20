create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  coins integer not null default 0,
  stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.flashcard_sets (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  cards jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.user_pets (
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id text not null,
  death_time bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, pet_id)
);

alter table public.profiles enable row level security;
alter table public.flashcard_sets enable row level security;
alter table public.user_pets enable row level security;

create policy "Users can manage their profile"
  on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users can manage their flashcard sets"
  on public.flashcard_sets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users can manage their pets"
  on public.user_pets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();