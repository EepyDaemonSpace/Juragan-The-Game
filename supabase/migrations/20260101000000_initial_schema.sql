-- ============================================================================
-- Warung Mimpi — initial schema
-- Spec: blueprint/08_BACKEND.md §3 §4
-- ============================================================================

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------

create table public.profiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  display_name   text not null default 'Tamu',
  country_code   text,
  avatar_choice  smallint not null default 0,
  is_anonymous   boolean not null default true,
  created_at     timestamptz not null default now(),
  upgraded_at    timestamptz
);

create index profiles_created_at_idx on public.profiles (created_at desc);

create table public.save_state (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  schema_version   smallint not null,
  state            jsonb not null,
  last_online_at   timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index save_state_updated_at_idx on public.save_state (updated_at desc);

create table public.stats (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  total_rupiah_lifetime  bigint not null default 0,
  total_customers_served bigint not null default 0,
  highest_streak         integer not null default 0,
  nights_played          integer not null default 0,
  prestige_count         smallint not null default 0,
  current_district       text not null default 'kampung_melati',
  composite_score        bigint not null default 0
    generated always as (
      total_rupiah_lifetime
      + (prestige_count::bigint * 1000000)
      + (highest_streak::bigint * 5000)
    ) stored,
  last_calculated_at     timestamptz not null default now()
);

create index stats_composite_score_idx on public.stats (composite_score desc);
create index stats_district_idx on public.stats (current_district, composite_score desc);

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------

alter table public.profiles   enable row level security;
alter table public.save_state enable row level security;
alter table public.stats      enable row level security;

-- profiles
create policy "profiles_read_public_named"
  on public.profiles for select
  to authenticated
  using ( is_anonymous = false );

create policy "profiles_read_own"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

-- save_state
create policy "save_read_own"
  on public.save_state for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "save_insert_own"
  on public.save_state for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "save_update_own"
  on public.save_state for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

-- stats
create policy "stats_read_own"
  on public.stats for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "stats_read_named"
  on public.stats for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.user_id = stats.user_id and p.is_anonymous = false
    )
  );

create policy "stats_update_own"
  on public.stats for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "stats_insert_own"
  on public.stats for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

-- ------------------------------------------------------------
-- Leaderboard view (security_invoker — RLS still applies)
-- ------------------------------------------------------------

create view public.leaderboard_top
with (security_invoker = true)
as
select
  p.user_id,
  p.display_name,
  p.country_code,
  p.avatar_choice,
  s.composite_score,
  s.prestige_count,
  s.nights_played,
  s.current_district,
  row_number() over (order by s.composite_score desc) as rank
from public.profiles p
join public.stats s on s.user_id = p.user_id
where p.is_anonymous = false
  and s.nights_played >= 3
order by s.composite_score desc
limit 1000;

grant select on public.leaderboard_top to authenticated;

-- ------------------------------------------------------------
-- Triggers: provision rows on signup; flip is_anonymous on upgrade
-- ------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, is_anonymous, display_name)
  values (
    new.id,
    coalesce(new.is_anonymous, false),
    case
      when new.raw_user_meta_data ->> 'full_name' is not null
        then new.raw_user_meta_data ->> 'full_name'
      else 'Tamu'
    end
  );

  insert into public.save_state (user_id, schema_version, state)
  values (new.id, 1, '{}'::jsonb);

  insert into public.stats (user_id) values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_upgrade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (old.is_anonymous is distinct from new.is_anonymous)
     and new.is_anonymous = false then
    update public.profiles
      set is_anonymous = false,
          upgraded_at = now(),
          display_name = coalesce(
            new.raw_user_meta_data ->> 'full_name',
            display_name
          )
      where user_id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_upgraded
  after update on auth.users
  for each row execute function public.handle_user_upgrade();
