-- =============================================================================
-- Chibi Tower Rush — Global Leaderboard (Normal & Nightmare Best Floor Only)
-- Paste & Run once in Supabase Dashboard -> SQL Editor
-- =============================================================================

create table if not exists public.leaderboard_scores (
  player_id text not null,
  difficulty text not null check (difficulty in ('normal', 'nightmare')),
  nickname text not null check (char_length(nickname) between 2 and 16),
  best_floor integer not null check (best_floor between 1 and 2000),
  floors_cleared integer not null default 0 check (floors_cleared between 0 and 2000),
  squad_chibi_ids text[] not null default '{}'::text[],
  combat_power integer not null default 0 check (combat_power between 0 and 50000000),
  updated_at timestamptz not null default now(),
  primary key (player_id, difficulty)
);

create index if not exists leaderboard_scores_diff_floor_idx
  on public.leaderboard_scores (difficulty, best_floor desc, updated_at asc);

alter table public.leaderboard_scores enable row level security;

drop policy if exists "leaderboard_public_read" on public.leaderboard_scores;
create policy "leaderboard_public_read"
  on public.leaderboard_scores
  for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on public.leaderboard_scores to anon, authenticated;

-- Monotonic & rate-limited RPC submit (no direct INSERT/UPDATE/DELETE via RLS)
drop function if exists public.submit_floor_score(text, text, text, integer, integer, text[], integer);

create or replace function public.submit_floor_score(
  p_player_id text,
  p_difficulty text,
  p_nickname text,
  p_best_floor integer,
  p_floors_cleared integer default 1,
  p_squad_chibi_ids text[] default '{}'::text[],
  p_combat_power integer default 0
)
returns table (
  out_player_id text,
  out_difficulty text,
  out_nickname text,
  out_best_floor integer,
  out_updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id text := btrim(coalesce(p_player_id, ''));
  v_nickname text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  v_squad text[] := coalesce(
    (
      select array_agg(s)
      from unnest(coalesce(p_squad_chibi_ids[1:3], '{}'::text[])) as s
      where s ~ '^[a-z0-9-]{2,48}$'
    ),
    '{}'::text[]
  );
  v_floor integer := greatest(1, least(2000, coalesce(p_best_floor, 0)));
  v_clears integer := greatest(0, least(2000, coalesce(p_floors_cleared, 0)));
  v_cp integer := greatest(0, least(50000000, coalesce(p_combat_power, 0)));
begin
  if char_length(v_player_id) < 8 or char_length(v_player_id) > 64 then
    raise exception 'Invalid player_id';
  end if;

  if p_difficulty not in ('normal', 'nightmare') then
    raise exception 'Invalid difficulty';
  end if;

  if char_length(v_nickname) < 2 then
    v_nickname := 'Raider';
  elsif char_length(v_nickname) > 16 then
    v_nickname := left(v_nickname, 16);
  end if;

  -- Prevent instant checkpoint-entry submissions past B1F without clearing at least 1 floor
  if v_floor > 1 and v_clears < 1 then
    raise exception 'Minimum 1 cleared floor required';
  end if;

  -- Sanity bounds against forged high-floor zero-CP / empty-squad RPC payloads
  if (v_floor >= 50 and v_cp < 100) or (v_floor >= 120 and v_cp < 250) then
    raise exception 'Combat power below minimum threshold for floor';
  end if;

  if array_length(v_squad, 1) is null or array_length(v_squad, 1) < 1 then
    raise exception 'Valid squad required';
  end if;

  insert into public.leaderboard_scores as ls (
    player_id,
    difficulty,
    nickname,
    best_floor,
    floors_cleared,
    squad_chibi_ids,
    combat_power,
    updated_at
  )
  values (
    v_player_id,
    p_difficulty,
    v_nickname,
    v_floor,
    v_clears,
    v_squad,
    v_cp,
    now()
  )
  on conflict (player_id, difficulty)
  do update set
    nickname = excluded.nickname,
    best_floor = greatest(ls.best_floor, excluded.best_floor),
    floors_cleared = case
      when excluded.best_floor > ls.best_floor then excluded.floors_cleared
      else greatest(ls.floors_cleared, excluded.floors_cleared)
    end,
    squad_chibi_ids = case
      when excluded.best_floor >= ls.best_floor then excluded.squad_chibi_ids
      else ls.squad_chibi_ids
    end,
    combat_power = greatest(ls.combat_power, excluded.combat_power),
    updated_at = now()
  where excluded.best_floor > ls.best_floor
     or ls.updated_at <= now() - interval '15 seconds';

  return query
    select ls.player_id, ls.difficulty, ls.nickname, ls.best_floor, ls.updated_at
    from public.leaderboard_scores as ls
    where ls.player_id = v_player_id
      and ls.difficulty = p_difficulty;
end;
$$;

revoke all on function public.submit_floor_score(text, text, text, integer, integer, text[], integer) from public;
grant execute on function public.submit_floor_score(text, text, text, integer, integer, text[], integer) to anon, authenticated;
