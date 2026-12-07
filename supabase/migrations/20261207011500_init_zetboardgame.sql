-- Reproducible schema migration for ZetBoardgame (Supabase Postgres 17)
-- Applied to project: nityaiosgdnzhyeiieme (ap-southeast-1)

create schema if not exists private;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 2 and 32),
  display_name text not null check (char_length(display_name) between 1 and 48),
  avatar_color text not null default 'red' check (avatar_color in ('red', 'blue', 'orange', 'white')),
  role text not null default 'player' check (role in ('player', 'admin')),
  matches_played integer not null default 0,
  wins integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.maps (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  description text not null default '',
  edge_length_a smallint not null default 3 check (edge_length_a between 2 and 5),
  edge_length_b smallint not null default 3 check (edge_length_b between 2 and 5),
  victory_points smallint not null default 10 check (victory_points between 6 and 20),
  preset_data jsonb not null,
  is_official boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_rulesets (
  id uuid primary key default gen_random_uuid(),
  edition text not null unique default 'basic',
  title text not null,
  victory_points_to_win smallint not null default 10 check (victory_points_to_win between 6 and 20),
  robber_hand_limit smallint not null default 7 check (robber_hand_limit between 4 and 20),
  allow_same_team_adjacent_settlement boolean not null default true,
  rob_all_opponents_on_tile boolean not null default true,
  max_roads_per_player smallint not null default 15 check (max_roads_per_player between 5 and 30),
  max_settlements_per_player smallint not null default 5 check (max_settlements_per_player between 2 and 12),
  max_cities_per_player smallint not null default 4 check (max_cities_per_player between 1 and 10),
  turn_timer_seconds integer not null default 90 check (turn_timer_seconds between 15 and 600),
  rules_markdown text not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (char_length(room_code) between 4 and 10),
  name text not null check (char_length(name) between 1 and 60),
  host_id uuid not null references public.profiles(id) on delete cascade,
  map_id uuid references public.maps(id) on delete set null,
  map_snapshot jsonb not null,
  rules_snapshot jsonb not null,
  max_players smallint not null default 4 check (max_players between 2 and 4),
  is_private boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'closed')),
  kicked_user_ids uuid[] not null default '{}',
  match_state jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  seat_index smallint not null check (seat_index between 0 and 3),
  display_name text not null,
  player_color text not null check (player_color in ('red', 'blue', 'orange', 'white')),
  is_bot boolean not null default false,
  is_ready boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (room_id, seat_index),
  unique (room_id, player_color)
);
