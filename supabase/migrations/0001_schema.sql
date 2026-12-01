-- HEXAVERSE schema. All tables are locked behind RLS with no policies:
-- browsers can only reach the game through the hx_* functions in 0002_engine.sql.

create table if not exists hx_config (
  id int primary key default 1 check (id = 1),
  event_name text not null default 'HEXAVERSE',
  event_date text not null default '',
  venue text not null default '',
  squad_size int not null default 4 check (squad_size in (3, 4)),
  require_emp_id boolean not null default false,
  host_hash text not null default '',
  display_key text not null default replace(gen_random_uuid()::text, '-', ''),
  durations jsonb not null default '{"0":120,"1":600,"2":720,"3":480,"4":600,"5":600}',
  points jsonb not null default '{"0":0,"1":100,"2":100,"3":25,"4":25,"5":50}',
  intro_secs int not null default 8,
  countdown_secs int not null default 10,
  results_secs int not null default 25,
  display_photos boolean not null default true,
  max_players int not null default 400,
  retention_days int not null default 7,
  active boolean not null default false
);
alter table hx_config add column if not exists active boolean not null default false;

create table if not exists hx_event (
  id int primary key default 1 check (id = 1),
  phase text not null default 'LOBBY',
  phase_started timestamptz not null default now(),
  play_start timestamptz,
  phase_ends timestamptz,
  paused boolean not null default false,
  paused_at timestamptz,
  lb_visible boolean not null default true,
  announcement text,
  announcement_at timestamptz,
  reveal_at timestamptz,
  finalized boolean not null default false,
  host_fails int not null default 0,
  host_fail_at timestamptz,
  version int not null default 0
);

create sequence if not exists hx_squad_no;

create table if not exists hx_squads (
  id serial primary key,
  number int not null unique,
  name text not null,
  code text not null unique,
  emblem int not null default 0,
  consent boolean not null default false,
  photo_ver int not null default 0,
  photo_done boolean not null default false,
  fails int not null default 0,
  fail_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists hx_players (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  public_id text not null unique,
  name text not null,
  emp_id text,
  avatar text not null default 'a1',
  squad_id int references hx_squads(id) on delete set null,
  role text check (role in ('captain', 'decoder', 'strategist', 'analyst')),
  pin text not null,
  assists int not null default 0,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists hx_players_role on hx_players (squad_id, role) where role is not null;
create index if not exists hx_players_squad on hx_players (squad_id);

create table if not exists hx_photos (
  squad_id int primary key references hx_squads(id) on delete cascade,
  full_img text not null,
  thumb text not null,
  updated_at timestamptz not null default now()
);

create table if not exists hx_challenges (
  world int not null,
  seq int not null,
  kind text not null,
  lock text,
  max_attempts int not null default 0,
  pub jsonb not null default '{}',
  sec jsonb not null default '{}',
  primary key (world, seq)
);

create table if not exists hx_sem_ranks (
  sem int not null,
  word text not null,
  rnk int not null,
  primary key (sem, word)
);

create table if not exists hx_progress (
  squad_id int not null references hx_squads(id) on delete cascade,
  world int not null,
  cur_seq int not null default 0,
  score int not null default 0,
  solved int not null default 0,
  skipped int not null default 0,
  failed int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  attempts int not null default 0,
  tries int not null default 0,
  rec_ms int not null default 0,
  last_try timestamptz,
  state jsonb not null default '{}',
  primary key (squad_id, world)
);

create table if not exists hx_results (
  squad_id int not null references hx_squads(id) on delete cascade,
  world int not null,
  seq int not null,
  outcome text not null,
  points int not null default 0,
  ms int not null default 0,
  at timestamptz not null default now(),
  primary key (squad_id, world, seq)
);

create table if not exists hx_guesses (
  squad_id int not null references hx_squads(id) on delete cascade,
  world int not null,
  seq int not null,
  word text not null,
  rnk int not null,
  at timestamptz not null default now(),
  primary key (squad_id, world, seq, word)
);

create table if not exists hx_firsts (key text primary key, squad_id int not null);
create table if not exists hx_ach (
  key text not null,
  squad_id int not null references hx_squads(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (key, squad_id)
);
create table if not exists hx_feed (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,
  squad_id int,
  msg text not null
);
create table if not exists hx_world_log (
  world int primary key,
  duration_ms int not null,
  closed_at timestamptz not null default now()
);
create table if not exists hx_rank_snap (
  world int not null,
  squad_id int not null,
  rnk int not null,
  primary key (world, squad_id)
);

create table if not exists hx_archive (
  id serial primary key,
  name text not null,
  event_date text not null default '',
  venue text not null default '',
  players int not null default 0,
  squads int not null default 0,
  ended_at timestamptz not null default now(),
  results jsonb not null default '{}'
);
alter table hx_archive enable row level security;
alter table hx_event add column if not exists final_cache jsonb;

insert into hx_config (id) values (1) on conflict do nothing;
insert into hx_event (id) values (1) on conflict do nothing;

alter table hx_config enable row level security;
alter table hx_event enable row level security;
alter table hx_squads enable row level security;
alter table hx_players enable row level security;
alter table hx_photos enable row level security;
alter table hx_challenges enable row level security;
alter table hx_sem_ranks enable row level security;
alter table hx_progress enable row level security;
alter table hx_results enable row level security;
alter table hx_guesses enable row level security;
alter table hx_firsts enable row level security;
alter table hx_ach enable row level security;
alter table hx_feed enable row level security;
alter table hx_world_log enable row level security;
alter table hx_rank_snap enable row level security;
