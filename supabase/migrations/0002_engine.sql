-- HEXAVERSE game engine. Every rule that affects score, time or fairness lives here,
-- inside Postgres, so no browser can change it. hx_*  = callable API, hxi_* = internal.
-- Note: Supabase blocks DELETE/UPDATE without WHERE for API sessions (safeupdate), hence the explicit `where true`.

-- ───────────────────────── helpers ─────────────────────────
create or replace function hxi_ms(t timestamptz) returns bigint language sql immutable as $$
  select (extract(epoch from t) * 1000)::bigint $$;

create or replace function hxi_hash(s text) returns text language sql immutable as $$
  select encode(sha256(convert_to(s, 'UTF8')), 'hex') $$;

create or replace function hxi_role_ord(r text) returns int language sql immutable as $$
  select coalesce(array_position(array['captain','decoder','strategist','analyst'], r), 9) $$;

create or replace function hxi_cur_world(phase text) returns int language sql immutable as $$
  select case when phase like 'WORLD_%' then substr(phase, 7)::int when phase = 'PRACTICE' then 0 end $$;

create or replace function hxi_digits(n int) returns text language sql volatile as $$
  select string_agg((get_byte(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), g) % 10)::text, '')
  from generate_series(0, n - 1) g $$;

create or replace function hxi_code(n int) returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
    (get_byte(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), g) % 31) + 1, 1), '')
  from generate_series(0, n - 1) g $$;

create or replace function hxi_norm(s text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(lower(coalesce(s, '')), '[^a-z0-9]', '', 'g'), '^the(?=.{4,})', '') $$;

create or replace function hxi_lev(a text, b text) returns int language plpgsql immutable as $$
declare la int := length(a); lb int := length(b); prev int[]; cur int[]; i int; j int; cost int;
begin
  if la = 0 then return lb; end if;
  if lb = 0 then return la; end if;
  for j in 0..lb loop prev[j + 1] := j; end loop;
  for i in 1..la loop
    cur[1] := i;
    for j in 1..lb loop
      cost := case when substr(a, i, 1) = substr(b, j, 1) then 0 else 1 end;
      cur[j + 1] := least(prev[j + 1] + 1, cur[j] + 1, prev[j] + cost);
    end loop;
    prev := cur;
  end loop;
  return prev[lb + 1];
end $$;

-- Short-answer matching: exact after normalising, plural-insensitive, small typo tolerance.
create or replace function hxi_text_match(guess text, accept jsonb) returns boolean language plpgsql immutable as $$
declare g text := hxi_norm(guess); a text; n text; d int;
begin
  if g = '' or length(g) > 60 then return false; end if;
  for a in select jsonb_array_elements_text(accept) loop
    n := hxi_norm(a);
    if g = n or g = n || 's' or g || 's' = n then return true; end if;
    if n ~ '^[0-9]+$' or g ~ '^[0-9]+$' then continue; end if;
    if length(n) >= 5 and abs(length(n) - length(g)) <= 3 then
      d := hxi_lev(g, n);
      if d <= 1 or (length(n) >= 9 and d <= 2) or (length(n) >= 14 and d <= 3) then return true; end if;
    end if;
  end loop;
  return false;
end $$;

create or replace function hxi_canon_groups(j jsonb) returns text language sql immutable as $$
  select coalesce(string_agg(g, '|' order by g), '') from (
    select (select string_agg(x, ',' order by x::int) from jsonb_array_elements_text(grp) x) g
    from jsonb_array_elements(j) grp) t $$;

-- ───────────────────────── password rules ─────────────────────────
-- Mirrors lib/pw.ts exactly; scripts/build-bank.ts and the engine tests check both agree.
create or replace function hxi_pw_rule(r jsonb, pw text) returns boolean language plpgsql immutable as $$
declare t text := r->>'t'; n int := (r->>'n')::int; i int; s text; m text[]; cnt int; lo text := lower(pw); len int := char_length(pw);
begin
  case t
    when 'minlen' then return len >= n;
    when 'maxlen' then return len <= n;
    when 'upper' then return pw ~ '[A-Z]';
    when 'lower' then return pw ~ '[a-z]';
    when 'digit' then return pw ~ '[0-9]';
    when 'special' then return pw ~ '[!@#$%^&*?_+=.~-]';
    when 'nospace' then return position(' ' in pw) = 0;
    when 'lenmod' then return len % n = 0;
    when 'noletter' then return position(lower(r->>'s') in lo) = 0;
    when 'include' then return position(lower(r->>'s') in lo) > 0;
    when 'any' then
      for s in select jsonb_array_elements_text(r->'list') loop
        if position(lower(s) in lo) > 0 then return true; end if;
      end loop;
      return false;
    when 'digitsum' then
      select coalesce(sum(x[1]::int), 0) into cnt from regexp_matches(pw, '[0-9]', 'g') x;
      return cnt = n;
    when 'count' then
      select count(*) into cnt from regexp_matches(pw,
        case r->>'cls' when 'digit' then '[0-9]' when 'upper' then '[A-Z]' when 'vowel' then '[aeiouAEIOU]' else '[!@#$%^&*?_+=.~-]' end, 'g');
      return cnt >= coalesce((r->>'min')::int, 0) and cnt <= coalesce((r->>'max')::int, 9999);
    when 'palin' then
      for i in 1..greatest(len - n + 1, 0) loop
        s := substr(lo, i, n);
        if s ~ '^[a-z]+$' and s = reverse(s) then return true; end if;
        if i + n <= len then
          s := substr(lo, i, n + 1);
          if s ~ '^[a-z]+$' and s = reverse(s) then return true; end if;
        end if;
      end loop;
      return false;
    when 'math' then
      for m in select regexp_matches(pw, '([0-9]{1,4})([+*-])([0-9]{1,4})=([0-9]{1,8})', 'g') loop
        if (m[2] = '+' and m[1]::int + m[3]::int = m[4]::int)
          or (m[2] = '-' and m[1]::int - m[3]::int = m[4]::int)
          or (m[2] = '*' and m[1]::int * m[3]::int = m[4]::int) then return true; end if;
      end loop;
      return false;
    when 'starts' then
      return case r->>'cls' when 'upper' then pw ~ '^[A-Z]' when 'digit' then pw ~ '^[0-9]' else pw ~ '^[!@#$%^&*?_+=.~-]' end;
    when 'ends' then
      return case r->>'cls' when 'upper' then pw ~ '[A-Z]$' when 'digit' then pw ~ '[0-9]$' else pw ~ '[!@#$%^&*?_+=.~-]$' end;
    else return false;
  end case;
end $$;

create or replace function hxi_pw_ok(rules jsonb, pw text) returns boolean language plpgsql immutable as $$
declare r jsonb;
begin
  if pw is null or char_length(pw) = 0 or char_length(pw) > 80 then return false; end if;
  for r in select jsonb_array_elements(rules) loop
    if not hxi_pw_rule(r, pw) then return false; end if;
  end loop;
  return true;
end $$;

-- ───────────────────────── leaderboard ─────────────────────────
-- Rank: highest points, then lowest cumulative recorded time, shared rank on a full tie.
-- A world with zero points counts its whole duration.
create or replace function hxi_board() returns table (squad_id int, total int, rec bigint, rnk int)
language sql stable security definer set search_path = public as $$
  with e as (select * from hx_event where id = 1), c as (select * from hx_config where id = 1),
  w as (
    select world, duration_ms from hx_world_log where world between 1 and 5
    union all
    select hxi_cur_world(e.phase), ((c.durations->>hxi_cur_world(e.phase)::text)::int * 1000)
    from e, c where e.phase like 'WORLD_%'
      and not exists (select 1 from hx_world_log l where l.world = hxi_cur_world(e.phase))
  ),
  sq as (select s.id from hx_squads s where exists (select 1 from hx_players p where p.squad_id = s.id)),
  t as (
    select sq.id, coalesce(sum(coalesce(p.score, 0)), 0)::int total,
      coalesce(sum(case when coalesce(p.score, 0) > 0 then p.rec_ms else w.duration_ms end), 0)::bigint rec
    from sq left join w on true
    left join hx_progress p on p.squad_id = sq.id and p.world = w.world
    group by sq.id)
  select id, total, rec, (rank() over (order by total desc, rec asc))::int from t $$;

create or replace function hxi_feed(p_kind text, p_squad int, p_msg text) returns void
language sql security definer set search_path = public as $$
  insert into hx_feed (kind, squad_id, msg) values (p_kind, p_squad, p_msg) $$;

create or replace function hxi_squad_label(p_squad int) returns text
language sql stable security definer set search_path = public as $$
  select name from hx_squads where id = p_squad $$;

-- ───────────────────────── event state machine ─────────────────────────
create or replace function hxi_open_world(w int) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from hx_rank_snap where world = w;
  insert into hx_rank_snap (world, squad_id, rnk) select w, b.squad_id, b.rnk from hxi_board() b;
end $$;

create or replace function hxi_close_world(w int, p_ms int) returns void
language plpgsql security definer set search_path = public as $$
declare best record; r record;
begin
  if w in (1, 5) then
    for r in select p.squad_id, c.seq from hx_progress p join hx_challenges c on c.world = w and c.kind = 'semantic'
        and ((w = 1 and c.seq = p.cur_seq) or (w = 5 and c.seq between p.cur_seq and p.cur_seq + 4))
      where p.world = w and not exists (select 1 from hx_results x where x.squad_id = p.squad_id and x.world = w and x.seq = c.seq)
        and exists (select 1 from hx_guesses g where g.squad_id = p.squad_id and g.world = w and g.seq = c.seq) loop
      perform hxi_resolve(r.squad_id, w, r.seq, 'partial');
    end loop;
  end if;
  insert into hx_world_log (world, duration_ms) values (w, p_ms)
    on conflict (world) do update set duration_ms = excluded.duration_ms, closed_at = now();
  select s.squad_id, s.rnk - b.rnk as gain into best
  from hx_rank_snap s join hxi_board() b on b.squad_id = s.squad_id
  where s.world = w and s.rnk - b.rnk > 0
  order by s.rnk - b.rnk desc, b.rnk asc limit 1;
  if found and w > 1 then
    insert into hx_ach (key, squad_id) values ('COMEBACK', best.squad_id) on conflict do nothing;
    perform hxi_feed('COMEBACK', best.squad_id,
      'THE COMEBACK — ' || hxi_squad_label(best.squad_id) || ' climbed ' || best.gain || ' places');
  end if;
end $$;

-- Reconciles the event with the wall clock. Called at the top of every API function, so the
-- timeline advances on persisted timestamps even if the host tab is closed. Each phase starts
-- exactly where the previous one ended, so no squad gains or loses play time.
create or replace function hxi_tick() returns void
language plpgsql security definer set search_path = public as $$
declare e hx_event; c hx_config; t timestamptz; w int;
begin
  select * into e from hx_event where id = 1;
  if e.paused or e.phase_ends is null or e.phase_ends > now() then return; end if;
  select * into e from hx_event where id = 1 for update;
  select * into c from hx_config where id = 1;
  loop
    exit when e.paused or e.phase_ends is null or e.phase_ends > now();
    t := e.phase_ends;
    if e.phase = 'PRACTICE' then
      delete from hx_progress where world = 0;
      delete from hx_results where world = 0;
      delete from hx_guesses where world = 0;
      e.phase := 'LOBBY'; e.phase_started := t; e.play_start := null; e.phase_ends := null;
    elsif e.phase = 'COUNTDOWN' or (e.phase like 'WORLD_%' and e.phase <> 'WORLD_5') then
      if e.phase = 'COUNTDOWN' then w := 1;
      else
        w := hxi_cur_world(e.phase);
        perform hxi_close_world(w, (hxi_ms(e.phase_ends) - hxi_ms(e.play_start))::int);
        w := w + 1;
      end if;
      update hx_event set phase = 'WORLD_' || w where id = 1;  -- so the rank snapshot sees the new world
      perform hxi_open_world(w);
      e.phase := 'WORLD_' || w; e.phase_started := t;
      e.play_start := t + make_interval(secs => c.intro_secs);
      e.phase_ends := e.play_start + make_interval(secs => (c.durations->>w::text)::int);
    elsif e.phase = 'WORLD_5' then
      perform hxi_close_world(5, (hxi_ms(e.phase_ends) - hxi_ms(e.play_start))::int);
      e.phase := 'RESULTS'; e.phase_started := t; e.play_start := null;
      e.phase_ends := t + make_interval(secs => c.results_secs); e.finalized := true;
    elsif e.phase = 'RESULTS' then
      e.phase := 'WINNER_REVEAL'; e.phase_started := t; e.reveal_at := t;
      e.phase_ends := t + interval '120 seconds';
    else
      e.phase := 'COMPLETED'; e.phase_started := t; e.phase_ends := null;
    end if;
  end loop;
  update hx_event set phase = e.phase, phase_started = e.phase_started, play_start = e.play_start,
    phase_ends = e.phase_ends, reveal_at = e.reveal_at, finalized = e.finalized, version = version + 1
  where id = 1;
end $$;

-- ───────────────────────── state builders ─────────────────────────
create or replace function hxi_event_json() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'phase', e.phase, 'paused', e.paused, 'started', hxi_ms(e.phase_started), 'play', hxi_ms(e.play_start),
    'ends', hxi_ms(e.phase_ends), 'paused_at', hxi_ms(e.paused_at),
    'lb', (e.lb_visible and e.phase not in ('WORLD_5', 'RESULTS')),
    'ann', e.announcement, 'ann_at', hxi_ms(e.announcement_at), 'reveal_at', hxi_ms(e.reveal_at),
    'name', c.event_name, 'date', c.event_date, 'venue', c.venue, 'size', c.squad_size, 'emp', c.require_emp_id,
    'durations', c.durations, 'points', c.points, 'intro', c.intro_secs, 'v', e.version, 'active', c.active,
    'players', (select count(*) from hx_players), 'squads', (select count(*) from hx_squads),
    'now', hxi_ms(clock_timestamp()))
  from hx_event e, hx_config c where e.id = 1 and c.id = 1 $$;

create or replace function hxi_feed_json(p_limit int) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) from (
    select jsonb_build_object('id', f.id, 'kind', f.kind, 'msg', f.msg, 'at', hxi_ms(f.at), 'squad', f.squad_id,
      'pv', case when s.consent then s.photo_ver else 0 end, 'emblem', s.emblem, 'sname', s.name, 'num', s.number) x
    from hx_feed f left join hx_squads s on s.id = f.squad_id order by f.id desc limit p_limit) q $$;

create or replace function hxi_entry(p_squad int, p_place int, p_rank int, p_total int, p_rec bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('place', p_place, 'rank', p_rank, 'squad', s.id, 'num', s.number, 'name', s.name,
    'total', p_total, 'rec', p_rec, 'emblem', s.emblem, 'pv', case when s.consent then s.photo_ver else 0 end,
    'members', (select coalesce(jsonb_agg(p.name order by hxi_role_ord(p.role), p.created_at), '[]'::jsonb) from hx_players p where p.squad_id = s.id),
    'badges', (select coalesce(jsonb_agg(a.key order by a.at), '[]'::jsonb) from hx_ach a where a.squad_id = s.id))
  from hx_squads s where s.id = p_squad $$;

-- Podium entries appear on a server-side schedule from reveal_at, so nobody can peek early.
create or replace function hxi_final(p_all boolean) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e hx_event; el numeric; pod jsonb; full_board jsonb := null;
begin
  select * into e from hx_event where id = 1;
  if e.phase not in ('WINNER_REVEAL', 'COMPLETED') or e.reveal_at is null then
    if not p_all then return null; end if;
    el := 9999;
  else
    el := extract(epoch from clock_timestamp() - e.reveal_at);
  end if;
  if p_all then el := 9999; end if;
  select coalesce(jsonb_agg(hxi_entry(q.squad_id, q.place::int, q.rnk, q.total, q.rec) order by q.place desc), '[]'::jsonb) into pod
  from (select b.*, row_number() over (order by b.rnk, b.squad_id) place from hxi_board() b) q
  where q.place <= 3 and ((q.place = 3 and el >= 6) or (q.place = 2 and el >= 14) or (q.place = 1 and el >= 24));
  if el >= 36 then
    select coalesce(jsonb_agg(hxi_entry(b.squad_id, 0, b.rnk, b.total, b.rec) order by b.rnk, b.squad_id), '[]'::jsonb)
    into full_board from hxi_board() b;
  end if;
  return jsonb_build_object('podium', pod, 'board', full_board, 'count', (select count(*) from hxi_board()));
end $$;

create or replace function hxi_clues(p_clues jsonb, p_squad int, p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; n int; mine jsonb := '[]'::jsonb; i int;
begin
  if p_clues is null or jsonb_typeof(p_clues) <> 'array' or jsonb_array_length(p_clues) = 0 then return null; end if;
  -- Clues are dealt across the teammates who are online right now; if someone drops,
  -- their clue moves to a connected teammate on the next refresh.
  select array_agg(id order by hxi_role_ord(role), created_at) into ids from hx_players
  where squad_id = p_squad and (last_seen > now() - interval '25 seconds' or id = p_player);
  n := array_length(ids, 1);
  for i in 0..jsonb_array_length(p_clues) - 1 loop
    if ids[(i % n) + 1] = p_player then
      mine := mine || jsonb_build_array(jsonb_build_object('i', i + 1, 't', p_clues->>i));
    end if;
  end loop;
  return jsonb_build_object('mine', mine, 'total', jsonb_array_length(p_clues));
end $$;

-- Which of n items this player holds when they are dealt round-robin across connected teammates.
create or replace function hxi_deal(n int, p_squad int, p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; cnt int; mine jsonb := '[]'::jsonb; i int;
begin
  select array_agg(id order by hxi_role_ord(role), created_at) into ids from hx_players
  where squad_id = p_squad and (last_seen > now() - interval '25 seconds' or id = p_player);
  cnt := array_length(ids, 1);
  for i in 0..n - 1 loop
    if ids[(i % cnt) + 1] = p_player then mine := mine || to_jsonb(i); end if;
  end loop;
  return mine;
end $$;

-- Semantic partial credit: share of the full points by the squad's closest guess so far.
create or replace function hxi_sem_partial(p_squad int, p_world int, p_seq int, p_full int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select case when min(rnk) <= 10 then p_full * 60 / 100 when min(rnk) <= 100 then p_full * 30 / 100
                               when min(rnk) <= 1000 then p_full * 10 / 100 else 0 end
                   from hx_guesses where squad_id = p_squad and world = p_world and seq = p_seq), 0) $$;

create or replace function hxi_challenge_json(ch hx_challenges, p_squad int, p_player uuid, p_att int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j jsonb; n int; g jsonb; hint jsonb := '{}'::jsonb; full_pts int;
begin
  j := ch.pub || jsonb_build_object('seq', ch.seq, 'kind', ch.kind, 'lock', ch.lock, 'max', ch.max_attempts, 'att', p_att);
  if ch.sec ? 'clues' then j := j || jsonb_build_object('clues', hxi_clues(ch.sec->'clues', p_squad, p_player)); end if;
  if ch.kind = 'password' then
    -- Rule 1 is public; every other rule's wording is dealt to one connected teammate, so the squad must talk.
    j := j || jsonb_build_object('mine', hxi_deal(jsonb_array_length(ch.pub->'rules') - 1, p_squad, p_player));
  end if;
  if ch.kind = 'semantic' then
    select count(*) into n from hx_guesses where squad_id = p_squad and world = ch.world and seq = ch.seq;
    select (points->>ch.world::text)::int into full_pts from hx_config where id = 1;
    j := j || jsonb_build_object('full', full_pts, 'partial', hxi_sem_partial(p_squad, ch.world, ch.seq, full_pts));
    select coalesce(jsonb_agg(jsonb_build_object('w', word, 'r', rnk) order by rnk), '[]'::jsonb) into g from (
      select word, rnk from hx_guesses where squad_id = p_squad and world = ch.world and seq = ch.seq order by rnk limit 50) q;
    if n >= 12 then hint := hint || jsonb_build_object('cat', ch.sec->>'cat'); end if;
    if n >= 25 then hint := hint || jsonb_build_object('first', upper(left(ch.sec->>'word', 1)), 'len', length(ch.sec->>'word')); end if;
    j := j || jsonb_build_object('guesses', g, 'n', n, 'hint', hint,
      'last', (select jsonb_build_object('w', word, 'r', rnk) from hx_guesses
               where squad_id = p_squad and world = ch.world and seq = ch.seq order by at desc limit 1));
  end if;
  return j;
end $$;

create or replace function hxi_world_json(pl hx_players, w int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pr hx_progress; ch hx_challenges; j jsonb; locks jsonb := '[]'::jsonb; bank int; i int; st text;
begin
  insert into hx_progress (squad_id, world) values (pl.squad_id, w) on conflict do nothing;
  select * into pr from hx_progress where squad_id = pl.squad_id and world = w;
  select count(*) into bank from hx_challenges where world = w;
  j := jsonb_build_object('w', w, 'score', pr.score, 'solved', pr.solved, 'skipped', pr.skipped, 'failed', pr.failed,
    'streak', pr.streak, 'seq', pr.cur_seq, 'bank', bank, 'sug', coalesce(pr.state->'sug', '[]'::jsonb));
  if w = 5 then
    for i in pr.cur_seq..pr.cur_seq + 4 loop
      select * into ch from hx_challenges where world = 5 and seq = i;
      exit when not found;
      st := coalesce(pr.state->'done'->>i::text, 'open');
      if st = 'open' then
        locks := locks || jsonb_build_array(hxi_challenge_json(ch, pl.squad_id, pl.id, coalesce((pr.state->'att'->>i::text)::int, 0)) || jsonb_build_object('st', st));
      else
        locks := locks || jsonb_build_array(jsonb_build_object('seq', i, 'lock', ch.lock, 'kind', ch.kind, 'st', st));
      end if;
    end loop;
    j := j || jsonb_build_object('locks', locks, 'vault', pr.cur_seq / 5 + 1, 'vaults', coalesce((pr.state->>'vaults')::int, 0),
      'exhausted', jsonb_array_length(locks) = 0);
  else
    select * into ch from hx_challenges where world = w and seq = pr.cur_seq;
    if found then j := j || jsonb_build_object('ch', hxi_challenge_json(ch, pl.squad_id, pl.id, pr.attempts), 'exhausted', false);
    else j := j || jsonb_build_object('exhausted', true); end if;
  end if;
  return j;
end $$;

create or replace function hxi_state(pl hx_players) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e hx_event; s hx_squads; w int; j jsonb; ev jsonb;
begin
  update hx_players set last_seen = now() where id = pl.id and last_seen < now() - interval '8 seconds';
  select * into e from hx_event where id = 1;
  ev := hxi_event_json();
  j := jsonb_build_object('ev', ev,
    'me', jsonb_build_object('id', pl.public_id, 'name', pl.name, 'avatar', pl.avatar, 'role', pl.role, 'pin', pl.pin,
      'assists', pl.assists, 'emp', pl.emp_id),
    'feed', hxi_feed_json(3));
  if pl.squad_id is null then return j; end if;
  select * into s from hx_squads where id = pl.squad_id;
  j := j || jsonb_build_object('squad', jsonb_build_object('id', s.id, 'num', s.number, 'name', s.name, 'code', s.code,
    'emblem', s.emblem, 'consent', s.consent, 'pv', s.photo_ver, 'photo_done', s.photo_done,
    'members', (select jsonb_agg(jsonb_build_object('id', p.public_id, 'name', p.name, 'role', p.role, 'avatar', p.avatar,
        'on', p.last_seen > now() - interval '25 seconds' or p.id = pl.id) order by hxi_role_ord(p.role), p.created_at)
      from hx_players p where p.squad_id = s.id)),
    'scores', (select coalesce(jsonb_agg(jsonb_build_object('w', p.world, 'score', p.score, 'solved', p.solved,
        'skipped', p.skipped, 'failed', p.failed, 'rec', p.rec_ms, 'best', p.best_streak) order by p.world), '[]'::jsonb)
      from hx_progress p where p.squad_id = s.id and p.world > 0),
    'badges', (select coalesce(jsonb_agg(a.key), '[]'::jsonb) from hx_ach a where a.squad_id = s.id));
  w := hxi_cur_world(e.phase);
  if w is not null then j := j || jsonb_build_object('world', hxi_world_json(pl, w)); end if;
  if e.phase <> 'LOBBY' and (ev->>'lb')::boolean then
    j := j || jsonb_build_object('rank', (select b.rnk from hxi_board() b where b.squad_id = s.id));
  end if;
  if e.phase in ('WINNER_REVEAL', 'COMPLETED') then
    j := j || jsonb_build_object('final', hxi_final(false));
    if (j->'final'->'board') is not null and jsonb_typeof(j->'final'->'board') = 'array' then
      j := j || jsonb_build_object('mine', (select hxi_entry(b.squad_id, 0, b.rnk, b.total, b.rec) from hxi_board() b where b.squad_id = s.id));
    end if;
  end if;
  return j;
end $$;

create or replace function hxi_player(p_token uuid) returns hx_players
language sql stable security definer set search_path = public as $$
  select * from hx_players where token = p_token $$;

-- ───────────────────────── player API ─────────────────────────
create or replace function hx_public() returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform hxi_tick(); return hxi_event_json(); end $$;

create or replace function hx_state(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players;
begin
  perform hxi_tick();
  pl := hxi_player(p_token);
  if pl.id is null then return jsonb_build_object('error', 'no_session', 'ev', hxi_event_json()); end if;
  return hxi_state(pl);
end $$;

create or replace function hx_register(p_name text, p_emp text default null, p_avatar text default 'a1') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c hx_config; nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); pl hx_players;
begin
  select * into c from hx_config where id = 1;
  if not c.active then return jsonb_build_object('error', 'no_event'); end if;
  if length(nm) < 2 or length(nm) > 24 then return jsonb_build_object('error', 'bad_name'); end if;
  if c.require_emp_id and length(btrim(coalesce(p_emp, ''))) < 2 then return jsonb_build_object('error', 'emp_required'); end if;
  if (select count(*) from hx_players) >= c.max_players then return jsonb_build_object('error', 'event_full'); end if;
  insert into hx_players (name, emp_id, avatar, public_id, pin)
  values (nm, nullif(left(btrim(coalesce(p_emp, '')), 20), ''), left(coalesce(p_avatar, 'a1'), 8),
    'HX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), hxi_digits(6))
  returning * into pl;
  return jsonb_build_object('token', pl.token);
end $$;

create or replace function hx_profile(p_token uuid, p_name text, p_avatar text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if length(nm) < 2 or length(nm) > 24 then return jsonb_build_object('error', 'bad_name'); end if;
  update hx_players set name = nm, avatar = left(coalesce(p_avatar, avatar), 8) where id = pl.id;
  return hxi_state(hxi_player(p_token));
end $$;

create or replace function hxi_new_squad() returns hx_squads
language plpgsql security definer set search_path = public as $$
declare s hx_squads; adj text[] := array['Neon','Quantum','Cyber','Phantom','Turbo','Cosmic','Rogue','Hyper','Shadow','Electric','Atomic','Crimson','Emerald','Golden','Midnight','Solar','Lunar','Binary','Vector','Prism'];
  noun text[] := array['Falcons','Wolves','Ninjas','Titans','Raiders','Sparks','Vipers','Comets','Knights','Pixels','Hackers','Rockets','Phoenix','Dragons','Panthers','Wizards','Cobras','Legends','Glitchers','Mavericks'];
  n int; nm text; i int;
begin
  n := nextval('hx_squad_no');
  nm := adj[1 + floor(random() * 20)::int] || ' ' || noun[1 + floor(random() * 20)::int];
  if exists (select 1 from hx_squads where name = nm) then nm := nm || ' ' || n; end if;
  for i in 1..20 loop
    begin
      insert into hx_squads (number, name, code, emblem) values (n, nm, hxi_code(5), (n % 8))
      returning * into s;
      return s;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'could not allocate squad code';
end $$;

create or replace function hx_create_squad(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); s hx_squads;
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.squad_id is not null then return hxi_state(pl); end if;
  if (select count(*) from hx_squads) >= 80 then return jsonb_build_object('error', 'squads_full'); end if;
  s := hxi_new_squad();
  update hx_players set squad_id = s.id, role = 'captain' where id = pl.id and squad_id is null;
  return hxi_state(hxi_player(p_token));
end $$;

create or replace function hx_join_squad(p_token uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); s hx_squads; c hx_config; n int;
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.squad_id is not null then return hxi_state(pl); end if;
  select * into c from hx_config where id = 1;
  -- Row lock serialises concurrent joins so a squad can never be overbooked.
  select * into s from hx_squads where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then return jsonb_build_object('error', 'bad_code'); end if;
  select count(*) into n from hx_players where squad_id = s.id;
  if n >= c.squad_size then return jsonb_build_object('error', 'squad_full'); end if;
  update hx_players set squad_id = s.id, role = null where id = pl.id;
  return hxi_state(hxi_player(p_token));
end $$;

create or replace function hx_claim_role(p_token uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token);
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.squad_id is null then return jsonb_build_object('error', 'no_squad'); end if;
  if p_role not in ('captain', 'decoder', 'strategist', 'analyst') then return jsonb_build_object('error', 'bad_role'); end if;
  if pl.role = 'captain' and p_role <> 'captain' and (select phase from hx_event where id = 1) <> 'LOBBY' then
    return jsonb_build_object('error', 'captain_locked');
  end if;
  begin
    -- The unique (squad_id, role) index makes the claim atomic: the second claimant fails.
    update hx_players set role = p_role where id = pl.id;
  exception when unique_violation then
    return jsonb_build_object('error', 'role_taken') || hxi_state(pl);
  end;
  return hxi_state(hxi_player(p_token));
end $$;

create or replace function hx_leave_squad(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); nxt uuid;
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.squad_id is null then return hxi_state(pl); end if;
  if (select phase from hx_event where id = 1) <> 'LOBBY' then return jsonb_build_object('error', 'locked'); end if;
  perform 1 from hx_squads where id = pl.squad_id for update;
  update hx_players set squad_id = null, role = null where id = pl.id;
  if not exists (select 1 from hx_players where squad_id = pl.squad_id) then
    delete from hx_squads where id = pl.squad_id;
  elsif pl.role = 'captain' then
    select id into nxt from hx_players where squad_id = pl.squad_id order by created_at limit 1;
    update hx_players set role = 'captain' where id = nxt;
  end if;
  return hxi_state(hxi_player(p_token));
end $$;

create or replace function hx_rename_squad(p_token uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.role is distinct from 'captain' then return jsonb_build_object('error', 'not_captain'); end if;
  if (select phase from hx_event where id = 1) <> 'LOBBY' then return jsonb_build_object('error', 'locked'); end if;
  if length(nm) < 3 or length(nm) > 22 then return jsonb_build_object('error', 'bad_name'); end if;
  update hx_squads set name = nm where id = pl.squad_id;
  return hxi_state(pl);
end $$;

-- Captain hand-over, or take-over when the captain's device has dropped off.
create or replace function hx_set_captain(p_token uuid, p_target text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); cap hx_players; tg hx_players; old_role text;
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.squad_id is null then return jsonb_build_object('error', 'no_squad'); end if;
  perform 1 from hx_squads where id = pl.squad_id for update;
  select * into cap from hx_players where squad_id = pl.squad_id and role = 'captain';
  select * into tg from hx_players where squad_id = pl.squad_id and public_id = p_target;
  if tg.id is null then return jsonb_build_object('error', 'bad_target'); end if;
  if cap.id is not null and cap.id = tg.id then return hxi_state(pl); end if;
  if cap.id is not null and cap.id <> pl.id then
    if tg.id <> pl.id then return jsonb_build_object('error', 'not_captain'); end if;
    if cap.last_seen > now() - interval '25 seconds' then return jsonb_build_object('error', 'captain_online'); end if;
  end if;
  old_role := tg.role;
  if cap.id is not null then update hx_players set role = null where id = cap.id; end if;
  update hx_players set role = 'captain' where id = tg.id;
  if cap.id is not null then update hx_players set role = old_role where id = cap.id; end if;
  return hxi_state(hxi_player(p_token));
end $$;

-- Lost your browser session: squad code + personal recovery PIN restores it on any device.
create or replace function hx_rejoin(p_code text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s hx_squads; pl hx_players; tok uuid;
begin
  select * into s from hx_squads where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then return jsonb_build_object('error', 'bad_code'); end if;
  if s.fails >= 5 and s.fail_at > now() - interval '60 seconds' then return jsonb_build_object('error', 'locked_out'); end if;
  select * into pl from hx_players where squad_id = s.id and pin = btrim(coalesce(p_pin, ''));
  if not found then
    update hx_squads set fails = case when fail_at > now() - interval '60 seconds' then fails + 1 else 1 end, fail_at = now() where id = s.id;
    return jsonb_build_object('error', 'bad_pin');
  end if;
  update hx_squads set fails = 0 where id = s.id;
  update hx_players set token = gen_random_uuid(), last_seen = now() where id = pl.id returning token into tok;
  return jsonb_build_object('token', tok);
end $$;

create or replace function hx_set_photo(p_token uuid, p_full text, p_thumb text, p_consent boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token);
begin
  if pl.id is null then return jsonb_build_object('error', 'no_session'); end if;
  if pl.role is distinct from 'captain' then return jsonb_build_object('error', 'not_captain'); end if;
  if p_full is null then  -- squad declined a photo: keep the illustrated emblem
    delete from hx_photos where squad_id = pl.squad_id;
    update hx_squads set photo_done = true, consent = false, photo_ver = 0 where id = pl.squad_id;
    return hxi_state(pl);
  end if;
  if p_full !~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/=]+$' or p_thumb !~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/=]+$' then
    return jsonb_build_object('error', 'bad_image');
  end if;
  if length(p_full) > 700000 or length(p_thumb) > 60000 then return jsonb_build_object('error', 'too_large'); end if;
  insert into hx_photos (squad_id, full_img, thumb) values (pl.squad_id, p_full, p_thumb)
    on conflict (squad_id) do update set full_img = excluded.full_img, thumb = excluded.thumb, updated_at = now();
  update hx_squads set photo_done = true, consent = coalesce(p_consent, false), photo_ver = photo_ver + 1 where id = pl.squad_id;
  return hxi_state(pl);
end $$;

-- Photos are never public URLs: each read is authorised by a player token, the projector key or the host secret.
create or replace function hx_photo(p_auth text, p_squad int, p_full boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare c hx_config; s hx_squads; ok boolean := false; pl hx_players;
begin
  select * into c from hx_config where id = 1;
  select * into s from hx_squads where id = p_squad;
  if not found then return null; end if;
  if c.host_hash <> '' and hxi_hash(p_auth) = c.host_hash then ok := true;
  elsif p_auth = c.display_key then ok := c.display_photos and s.consent;
  elsif p_auth ~ '^[0-9a-f-]{36}$' then
    pl := hxi_player(p_auth::uuid);
    ok := pl.id is not null and (pl.squad_id = p_squad or s.consent);
  end if;
  if not ok then return null; end if;
  return (select case when p_full then full_img else thumb end from hx_photos where squad_id = p_squad);
end $$;

create or replace function hx_suggest(p_token uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players := hxi_player(p_token); w int; t text := left(btrim(coalesce(p_text, '')), 40);
begin
  if pl.id is null or pl.squad_id is null then return jsonb_build_object('error', 'no_session'); end if;
  perform hxi_tick();
  w := hxi_cur_world((select phase from hx_event where id = 1));
  if w is null or t = '' then return hxi_state(pl); end if;
  update hx_progress set state = jsonb_set(state, '{sug}', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select x from jsonb_array_elements(coalesce(state->'sug', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('n', pl.name, 't', t))) with ordinality q(x, o)
        order by o desc limit 6) z))
  where squad_id = pl.squad_id and world = w;
  update hx_players set assists = assists + 1 where id = pl.id;
  return hxi_state(pl);
end $$;

-- ───────────────────────── answering ─────────────────────────
create or replace function hxi_resolve(p_squad int, p_world int, p_seq int, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
declare pr hx_progress; e hx_event; c hx_config; ch hx_challenges; pts int := 0; ms int; ins int; st jsonb; done jsonb; n_done int; n_solved int; vaults int; nm text;
begin
  select * into pr from hx_progress where squad_id = p_squad and world = p_world for update;
  select * into e from hx_event where id = 1;
  select * into c from hx_config where id = 1;
  select * into ch from hx_challenges where world = p_world and seq = p_seq;
  ms := greatest((hxi_ms(now()) - hxi_ms(e.play_start))::int, 0);
  if p_outcome = 'solved' then pts := coalesce((c.points->>p_world::text)::int, 0);
  elsif p_outcome in ('skipped', 'partial') and ch.kind = 'semantic' and p_world > 0
    and (p_outcome = 'partial' or (select count(*) from hx_guesses where squad_id = p_squad and world = p_world and seq = p_seq) >= 10) then
    -- closeness counts: a skipped word (after 10+ guesses) or the word in play at the bell banks partial points
    pts := hxi_sem_partial(p_squad, p_world, p_seq, coalesce((c.points->>p_world::text)::int, 0));
  end if;
  if p_outcome = 'partial' and pts = 0 then return; end if;
  -- Primary key (squad, world, seq) makes scoring idempotent: a challenge can only ever be resolved once.
  insert into hx_results (squad_id, world, seq, outcome, points, ms) values (p_squad, p_world, p_seq, p_outcome, pts, ms)
    on conflict do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return; end if;
  nm := hxi_squad_label(p_squad);
  if p_outcome = 'solved' then
    pr.score := pr.score + pts; pr.solved := pr.solved + 1; pr.streak := pr.streak + 1;
    pr.best_streak := greatest(pr.best_streak, pr.streak); pr.rec_ms := ms;
  elsif p_outcome = 'partial' then
    pr.score := pr.score + pts; if pr.rec_ms = 0 then pr.rec_ms := ms; end if;
  elsif p_outcome = 'skipped' then pr.skipped := pr.skipped + 1; pr.streak := 0;
    pr.score := pr.score + pts; if pts > 0 then pr.rec_ms := ms; end if;
  else pr.failed := pr.failed + 1; pr.streak := 0;
  end if;
  if p_outcome = 'partial' then st := pr.state;
  elsif p_world = 5 then
    done := coalesce(pr.state->'done', '{}'::jsonb) || jsonb_build_object(p_seq::text, p_outcome);
    vaults := coalesce((pr.state->>'vaults')::int, 0);
    select count(*), count(*) filter (where value = 'solved') into n_done, n_solved from jsonb_each_text(done);
    if n_done >= 5 then
      if n_solved = 5 then
        vaults := vaults + 1;
        perform hxi_feed('VAULT', p_squad, nm || ' cracked vault #' || (pr.cur_seq / 5 + 1));
        insert into hx_firsts (key, squad_id) values ('VAULT_BREAKERS', p_squad) on conflict do nothing;
        get diagnostics ins = row_count;
        if ins > 0 then
          insert into hx_ach (key, squad_id) values ('VAULT_BREAKERS', p_squad) on conflict do nothing;
          perform hxi_feed('VAULT_BREAKERS', p_squad, 'VAULT BREAKERS — ' || nm || ' opened the first complete vault');
        end if;
      end if;
      pr.cur_seq := pr.cur_seq + 5;
      st := jsonb_build_object('vaults', vaults, 'sug', '[]'::jsonb);
    else
      st := pr.state || jsonb_build_object('done', done, 'vaults', vaults);
    end if;
  else
    pr.cur_seq := pr.cur_seq + 1; pr.attempts := 0; st := '{}'::jsonb;
  end if;
  update hx_progress set score = pr.score, solved = pr.solved, skipped = pr.skipped, failed = pr.failed, streak = pr.streak,
    best_streak = pr.best_streak, rec_ms = pr.rec_ms, cur_seq = pr.cur_seq, attempts = pr.attempts, state = st
  where squad_id = p_squad and world = p_world;
  if p_outcome <> 'solved' or p_world = 0 then return; end if;
  -- Recognition only: achievements never change points.
  if p_world = 1 and ch.kind = 'semantic' then
    insert into hx_firsts (key, squad_id) values ('FIRST_DECODE', p_squad) on conflict do nothing;
    get diagnostics ins = row_count;
    if ins > 0 then
      insert into hx_ach (key, squad_id) values ('FIRST_DECODE', p_squad) on conflict do nothing;
      perform hxi_feed('FIRST_DECODE', p_squad, 'FIRST DECODE — ' || nm || ' solved the first secret word');
    end if;
  end if;
  if p_world = 2 and pr.solved = 5 then
    insert into hx_firsts (key, squad_id) values ('PASSWORD_MASTERS', p_squad) on conflict do nothing;
    get diagnostics ins = row_count;
    if ins > 0 then
      insert into hx_ach (key, squad_id) values ('PASSWORD_MASTERS', p_squad) on conflict do nothing;
      perform hxi_feed('PASSWORD_MASTERS', p_squad, 'PASSWORD MASTERS — ' || nm || ' cracked five passwords first');
    end if;
  end if;
  if pr.streak = 5 then
    insert into hx_ach (key, squad_id) values ('UNSTOPPABLE', p_squad) on conflict do nothing;
    get diagnostics ins = row_count;
    if ins > 0 then perform hxi_feed('UNSTOPPABLE', p_squad, 'UNSTOPPABLE — ' || nm || ' hit five in a row'); end if;
  end if;
end $$;

-- Shared gate for submit/skip: right player, right phase, inside the play window, right challenge.
create or replace function hxi_gate(pl hx_players, p_world int, p_seq int, out status text, out pr hx_progress, out ch hx_challenges, out att int)
language plpgsql security definer set search_path = public as $$
declare e hx_event;
begin
  att := 0;
  if pl.id is null or pl.squad_id is null then status := 'no_session'; return; end if;
  if pl.role is distinct from 'captain' then status := 'not_captain'; return; end if;
  select * into e from hx_event where id = 1;
  if e.paused then status := 'paused'; return; end if;
  if hxi_cur_world(e.phase) is distinct from p_world or e.play_start is null or now() < e.play_start or now() >= e.phase_ends then
    status := 'closed'; return;
  end if;
  insert into hx_progress (squad_id, world) values (pl.squad_id, p_world) on conflict do nothing;
  select * into pr from hx_progress where squad_id = pl.squad_id and world = p_world for update;
  if p_world = 5 then
    if p_seq < pr.cur_seq or p_seq > pr.cur_seq + 4 or (pr.state->'done') ? p_seq::text then status := 'stale'; return; end if;
    att := coalesce((pr.state->'att'->>p_seq::text)::int, 0);
  else
    if p_seq <> pr.cur_seq then status := 'stale'; return; end if;
    att := pr.attempts;
  end if;
  select * into ch from hx_challenges where world = p_world and seq = p_seq;
  if not found then status := 'exhausted'; return; end if;
  status := 'ok';
end $$;

create or replace function hx_submit(p_token uuid, p_world int, p_seq int, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players; g record; ch hx_challenges; pr hx_progress; ok boolean := false; res jsonb := '{}'::jsonb;
  wd text; r int; alt text; failed boolean := false; v_sem int;
begin
  perform hxi_tick();
  pl := hxi_player(p_token);
  select * into g from hxi_gate(pl, p_world, p_seq);
  if g.status <> 'ok' then
    if g.status = 'no_session' then return jsonb_build_object('status', g.status); end if;
    return jsonb_build_object('status', g.status, 'state', hxi_state(pl));
  end if;
  ch := g.ch; pr := g.pr;
  if pr.last_try is not null and pr.last_try > clock_timestamp() - interval '250 milliseconds' then
    return jsonb_build_object('status', 'slow');
  end if;
  update hx_progress set last_try = clock_timestamp(), tries = tries + 1 where squad_id = pl.squad_id and world = p_world;

  if ch.kind = 'semantic' then
    wd := regexp_replace(lower(coalesce(p_answer->>'text', '')), '[^a-z]', '', 'g');
    if wd = '' or length(wd) > 30 then return jsonb_build_object('status', 'empty'); end if;
    v_sem := (ch.sec->>'sem')::int;
    select rnk into r from hx_sem_ranks where hx_sem_ranks.sem = v_sem and word = wd;
    if r is null then  -- light inflection fallback before declaring the word unknown
      foreach alt in array array[regexp_replace(wd, 's$', ''), regexp_replace(wd, 'es$', ''), regexp_replace(wd, 'ies$', 'y'),
                                  regexp_replace(wd, 'ing$', ''), regexp_replace(wd, 'ed$', ''), regexp_replace(wd, 'd$', '')] loop
        if alt <> wd and length(alt) > 1 then
          select rnk into r from hx_sem_ranks where hx_sem_ranks.sem = v_sem and word = alt;
          if r is not null then wd := alt; exit; end if;
        end if;
      end loop;
    end if;
    if r is null then return jsonb_build_object('status', 'unknown', 'word', wd); end if;
    insert into hx_guesses (squad_id, world, seq, word, rnk) values (pl.squad_id, p_world, p_seq, wd, r) on conflict do nothing;
    ok := (r = 1);
    res := jsonb_build_object('rank', r, 'word', wd);
  elsif ch.kind = 'password' then
    ok := hxi_pw_ok(ch.pub->'rules', p_answer->>'text');  -- the string is checked and discarded, never stored
  elsif ch.kind = 'text' then
    ok := hxi_text_match(p_answer->>'text', ch.sec->'accept');
  elsif ch.kind = 'choice' then
    ok := (p_answer->>'choice') ~ '^[0-9]+$' and (p_answer->>'choice')::int = (ch.sec->>'answer')::int;
  elsif ch.kind = 'group' then
    ok := jsonb_typeof(p_answer->'groups') = 'array' and hxi_canon_groups(p_answer->'groups') = hxi_canon_groups(ch.sec->'groups');
  end if;

  if ok then
    perform hxi_resolve(pl.squad_id, p_world, p_seq, 'solved');
    return res || jsonb_build_object('status', 'correct', 'points', (select (points->>p_world::text)::int from hx_config where id = 1),
      'state', hxi_state(pl));
  end if;
  if ch.kind = 'semantic' then
    return res || jsonb_build_object('status', 'wrong', 'state', hxi_state(pl));
  end if;
  if ch.max_attempts > 0 and g.att + 1 >= ch.max_attempts then
    perform hxi_resolve(pl.squad_id, p_world, p_seq, 'failed');
    failed := true;
  elsif p_world = 5 then
    update hx_progress set state = jsonb_set(jsonb_set(state, '{att}', coalesce(state->'att', '{}'::jsonb)), array['att', p_seq::text], to_jsonb(g.att + 1))
    where squad_id = pl.squad_id and world = 5;
  else
    update hx_progress set attempts = attempts + 1 where squad_id = pl.squad_id and world = p_world;
  end if;
  return jsonb_build_object('status', case when failed then 'failed' else 'wrong' end, 'state', hxi_state(pl));
end $$;

create or replace function hx_skip(p_token uuid, p_world int, p_seq int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl hx_players; g record;
begin
  perform hxi_tick();
  pl := hxi_player(p_token);
  select * into g from hxi_gate(pl, p_world, p_seq);
  if g.status = 'no_session' then return jsonb_build_object('status', g.status); end if;
  if g.status = 'ok' then perform hxi_resolve(pl.squad_id, p_world, p_seq, 'skipped'); end if;
  return jsonb_build_object('status', case when g.status = 'ok' then 'skipped' else g.status end, 'state', hxi_state(pl));
end $$;

create or replace function hx_verify(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('valid', true, 'name', p.name, 'role', p.role, 'squad', s.name, 'num', s.number,
      'event', c.event_name, 'date', c.event_date, 'venue', c.venue)
    from hx_players p left join hx_squads s on s.id = p.squad_id, hx_config c
    where p.public_id = upper(btrim(p_id)) and c.id = 1), jsonb_build_object('valid', false)) $$;

-- ───────────────────────── projector ─────────────────────────
create or replace function hx_display(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c hx_config; e hx_event; j jsonb; w int; ev jsonb;
begin
  perform hxi_tick();
  select * into c from hx_config where id = 1;
  if p_key is distinct from c.display_key then return jsonb_build_object('error', 'bad_key'); end if;
  select * into e from hx_event where id = 1;
  ev := hxi_event_json();
  j := jsonb_build_object('ev', ev, 'photos', c.display_photos, 'feed', hxi_feed_json(8),
    'connected', (select count(*) from hx_players where last_seen > now() - interval '25 seconds'));
  if e.phase in ('LOBBY', 'PRACTICE', 'COUNTDOWN') then
    j := j || jsonb_build_object('intros', (select coalesce(jsonb_agg(x order by (x->>'num')::int desc), '[]'::jsonb) from (
      select jsonb_build_object('squad', s.id, 'num', s.number, 'name', s.name, 'emblem', s.emblem,
        'pv', case when s.consent then s.photo_ver else 0 end,
        'members', (select coalesce(jsonb_agg(p.name order by hxi_role_ord(p.role)), '[]'::jsonb) from hx_players p where p.squad_id = s.id)) x
      from hx_squads s order by s.number desc limit 60) q));
  end if;
  w := hxi_cur_world(e.phase);
  if w is not null and w > 0 then
    j := j || jsonb_build_object('world', jsonb_build_object('w', w,
      'solved', (select coalesce(sum(solved), 0) from hx_progress where world = w),
      'active', (select count(*) from hx_progress where world = w and tries > 0),
      'vaults', (select coalesce(sum((state->>'vaults')::int), 0) from hx_progress where world = 5 and w = 5),
      'progress', case when (ev->>'lb')::boolean then (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select jsonb_build_object('squad', s.id, 'num', s.number, 'name', s.name, 'emblem', s.emblem, 'solved', p.solved, 'score', p.score,
            'pv', case when s.consent then s.photo_ver else 0 end) x
          from hx_progress p join hx_squads s on s.id = p.squad_id where p.world = w order by p.score desc, p.rec_ms asc limit 12) q) end));
  end if;
  if (ev->>'lb')::boolean and e.phase like 'WORLD_%' then
    j := j || jsonb_build_object('board', (select coalesce(jsonb_agg(hxi_entry(b.squad_id, 0, b.rnk, b.total, b.rec) order by b.rnk, b.squad_id), '[]'::jsonb)
      from (select * from hxi_board() order by rnk, squad_id limit 10) b));
  end if;
  if e.phase in ('WINNER_REVEAL', 'COMPLETED') then j := j || jsonb_build_object('final', hxi_final(false)); end if;
  return j;
end $$;

-- ───────────────────────── host ─────────────────────────
-- Before the event: every registered player ends up in a squad with a role, every squad has a captain.
create or replace function hxi_autofix() returns void
language plpgsql security definer set search_path = public as $$
declare p record; s hx_squads; c hx_config; r text; sid int;
begin
  select * into c from hx_config where id = 1;
  for p in select * from hx_players where squad_id is null order by created_at loop
    select q.id into sid from (select s2.id, (select count(*) from hx_players x where x.squad_id = s2.id) n from hx_squads s2) q
      where q.n < c.squad_size order by q.n desc, q.id limit 1;
    if sid is null then s := hxi_new_squad(); sid := s.id; end if;
    update hx_players set squad_id = sid, role = null where id = p.id;
  end loop;
  for sid in select id from hx_squads loop
    if not exists (select 1 from hx_players where squad_id = sid) then delete from hx_squads where id = sid; continue; end if;
    if not exists (select 1 from hx_players where squad_id = sid and role = 'captain') then
      update hx_players set role = 'captain' where id = (select id from hx_players where squad_id = sid order by (role is null), created_at limit 1);
    end if;
    for p in select * from hx_players where squad_id = sid and role is null order by created_at loop
      select x into r from unnest(array['decoder', 'strategist', 'analyst']) x
        where not exists (select 1 from hx_players q where q.squad_id = sid and q.role = x) limit 1;
      update hx_players set role = r where id = p.id;
    end loop;
  end loop;
end $$;

create or replace function hxi_host_json() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c hx_config; e hx_event; w int;
begin
  select * into c from hx_config where id = 1;
  select * into e from hx_event where id = 1;
  w := hxi_cur_world(e.phase);
  return jsonb_build_object('ev', hxi_event_json(), 'active', c.active,
    'config', to_jsonb(c) - 'host_hash',
    'lb_setting', e.lb_visible,
    'connected', (select count(*) from hx_players where last_seen > now() - interval '25 seconds'),
    'unassigned', (select count(*) from hx_players where squad_id is null),
    'submitted', (select coalesce(sum(tries), 0) from hx_progress where world = coalesce(w, -1)),
    'resolved', (select count(*) from hx_results where world = coalesce(w, -1)),
    'bank', (select coalesce(jsonb_object_agg(world, n), '{}'::jsonb) from (select world, count(*) n from hx_challenges group by world) q),
    'sem_words', (select count(distinct sem) from hx_sem_ranks where rnk = 1),
    'feed', hxi_feed_json(10),
    'squads', (select coalesce(jsonb_agg(x order by (x->>'num')::int), '[]'::jsonb) from (
      select jsonb_build_object('id', s.id, 'num', s.number, 'name', s.name, 'code', s.code, 'emblem', s.emblem, 'consent', s.consent,
        'pv', s.photo_ver, 'photo_done', s.photo_done,
        'n', (select count(*) from hx_players p where p.squad_id = s.id),
        'on', (select count(*) from hx_players p where p.squad_id = s.id and p.last_seen > now() - interval '25 seconds'),
        'captain', (select p.name from hx_players p where p.squad_id = s.id and p.role = 'captain'),
        'ready', (select count(*) >= 3 and bool_and(p.role is not null) and bool_or(p.role = 'captain') from hx_players p where p.squad_id = s.id) and s.photo_done,
        'total', b.total, 'rec', b.rec, 'rank', b.rnk,
        'members', (select coalesce(jsonb_agg(p.name || ' (' || coalesce(p.role, '—') || ')' order by hxi_role_ord(p.role)), '[]'::jsonb) from hx_players p where p.squad_id = s.id)) x
      from hx_squads s left join hxi_board() b on b.squad_id = s.id) q));
end $$;

create or replace function hxi_export() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('rank', b.rnk, 'num', s.number, 'squad', s.name, 'total', b.total, 'rec_ms', b.rec,
        'worlds', (select coalesce(jsonb_object_agg(p.world, jsonb_build_object('score', p.score, 'solved', p.solved, 'skipped', p.skipped, 'rec', p.rec_ms)), '{}'::jsonb)
                   from hx_progress p where p.squad_id = s.id and p.world > 0),
        'badges', (select coalesce(string_agg(a.key, ' '), '') from hx_ach a where a.squad_id = s.id),
        'members', (select string_agg(p.name || ' [' || coalesce(p.role, '-') || coalesce(' ' || p.emp_id, '') || ']', '; ' order by hxi_role_ord(p.role)) from hx_players p where p.squad_id = s.id))
      order by b.rnk, s.number), '[]'::jsonb) from hxi_board() b join hx_squads s on s.id = b.squad_id),
      'final', hxi_final(true)) $$;

create or replace function hxi_events_json() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('active', c.active,
    'current', jsonb_build_object('name', c.event_name, 'event_date', c.event_date, 'venue', c.venue, 'phase', e.phase,
      'players', (select count(*) from hx_players), 'squads', (select count(*) from hx_squads)),
    'archive', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'event_date', a.event_date, 'venue', a.venue, 'players', a.players,
        'squads', a.squads, 'ended_at', hxi_ms(a.ended_at), 'winner', a.results->'rows'->0->>'squad', 'top', a.results->'rows'->0->>'total') order by a.ended_at desc), '[]'::jsonb) from hx_archive a))
  from hx_config c, hx_event e where c.id = 1 and e.id = 1 $$;

create or replace function hx_host(p_secret text, p_action text default 'state', p_arg jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c hx_config; e hx_event; d interval; k text; n int;
begin
  select * into c from hx_config where id = 1;
  select * into e from hx_event where id = 1 for update;
  if e.host_fails >= 8 and e.host_fail_at > now() - interval '60 seconds' then return jsonb_build_object('error', 'locked_out'); end if;
  if c.host_hash = '' or p_secret is null or hxi_hash(p_secret) <> c.host_hash then
    update hx_event set host_fails = case when host_fail_at > now() - interval '60 seconds' then host_fails + 1 else 1 end, host_fail_at = now() where id = 1;
    return jsonb_build_object('error', 'unauthorized');
  end if;
  perform hxi_tick();
  select * into e from hx_event where id = 1;

  if p_action = 'state' then null;
  elsif p_action = 'config' then
    update hx_config set
      event_name = coalesce(nullif(left(p_arg->>'event_name', 40), ''), event_name),
      event_date = coalesce(left(p_arg->>'event_date', 40), event_date),
      venue = coalesce(left(p_arg->>'venue', 60), venue),
      require_emp_id = coalesce((p_arg->>'require_emp_id')::boolean, require_emp_id),
      display_photos = coalesce((p_arg->>'display_photos')::boolean, display_photos),
      retention_days = coalesce((p_arg->>'retention_days')::int, retention_days)
    where id = 1;
    if e.phase = 'LOBBY' then  -- game-shaping settings are frozen once the event is running
      update hx_config set
        squad_size = coalesce((p_arg->>'squad_size')::int, squad_size),
        durations = durations || coalesce(p_arg->'durations', '{}'::jsonb),
        points = points || coalesce(p_arg->'points', '{}'::jsonb)
      where id = 1;
    end if;
  elsif p_action = 'start' then
    if e.phase <> 'LOBBY' then return jsonb_build_object('error', 'already_started'); end if;
    perform hxi_autofix();
    delete from hx_progress where true; delete from hx_results where true; delete from hx_guesses where true; delete from hx_firsts where true; delete from hx_ach where true;
    delete from hx_feed where true; delete from hx_world_log where true; delete from hx_rank_snap where true;
    update hx_event set phase = 'COUNTDOWN', phase_started = now(), play_start = null, paused = false, finalized = false, reveal_at = null,
      phase_ends = now() + make_interval(secs => c.countdown_secs), version = version + 1 where id = 1;
  elsif p_action = 'practice' then
    if e.phase <> 'LOBBY' then return jsonb_build_object('error', 'not_lobby'); end if;
    delete from hx_progress where world = 0; delete from hx_results where world = 0; delete from hx_guesses where world = 0;
    update hx_event set phase = 'PRACTICE', phase_started = now(), play_start = now() + interval '3 seconds', paused = false,
      phase_ends = now() + interval '3 seconds' + make_interval(secs => (c.durations->>'0')::int), version = version + 1 where id = 1;
  elsif p_action = 'pause' then
    if not e.paused and e.phase_ends is not null then
      update hx_event set paused = true, paused_at = now(), version = version + 1 where id = 1;
    end if;
  elsif p_action = 'resume' then
    if e.paused then  -- shift the whole phase by the pause length: paused time is never played or recorded
      d := now() - e.paused_at;
      update hx_event set paused = false, paused_at = null, phase_started = phase_started + d, play_start = play_start + d,
        phase_ends = phase_ends + d, reveal_at = reveal_at + d, version = version + 1 where id = 1;
    end if;
  elsif p_action = 'extend' then
    n := least(greatest(coalesce((p_arg->>'secs')::int, 60), 10), 600);
    if hxi_cur_world(e.phase) is not null then
      update hx_event set phase_ends = phase_ends + make_interval(secs => n), version = version + 1 where id = 1;
      perform hxi_feed('HOST', null, 'Round extended by ' || n || ' seconds');
    end if;
  elsif p_action = 'broadcast' then
    update hx_event set announcement = nullif(left(btrim(coalesce(p_arg->>'msg', '')), 140), ''), announcement_at = now(), version = version + 1 where id = 1;
  elsif p_action = 'lb' then
    update hx_event set lb_visible = coalesce((p_arg->>'on')::boolean, not lb_visible), version = version + 1 where id = 1;
  elsif p_action = 'skip' then
    if e.phase_ends is not null and e.phase not in ('WINNER_REVEAL') then
      d := case when e.paused then now() - e.paused_at else interval '0' end;
      update hx_event set paused = false, paused_at = null, phase_started = phase_started + d, play_start = play_start + d, phase_ends = now() where id = 1;
      perform hxi_tick();
    end if;
  elsif p_action = 'replay' then  -- replays the reveal animation; scores are already final and untouched
    if e.phase in ('WINNER_REVEAL', 'COMPLETED') then
      update hx_event set reveal_at = now(), version = version + 1 where id = 1;
    end if;
  elsif p_action = 'remove_photo' then
    delete from hx_photos where squad_id = (p_arg->>'squad')::int;
    update hx_squads set photo_ver = 0, consent = false where id = (p_arg->>'squad')::int;
  elsif p_action = 'purge_photos' then
    delete from hx_photos where true; update hx_squads set photo_ver = 0, consent = false where true;
  elsif p_action = 'rename' then
    update hx_squads set name = left(btrim(p_arg->>'name'), 22) where id = (p_arg->>'squad')::int and length(btrim(p_arg->>'name')) >= 3;
  elsif p_action = 'new_display_key' then
    update hx_config set display_key = replace(gen_random_uuid()::text, '-', '') where id = 1;
  elsif p_action = 'set_secret' then
    if length(coalesce(p_arg->>'secret', '')) < 8 then return jsonb_build_object('error', 'weak_secret'); end if;
    update hx_config set host_hash = hxi_hash(p_arg->>'secret') where id = 1;
  elsif p_action = 'reset' then
    if p_arg->>'confirm' is distinct from 'RESET' then return jsonb_build_object('error', 'confirm_required'); end if;
    delete from hx_progress where true; delete from hx_results where true; delete from hx_guesses where true; delete from hx_firsts where true; delete from hx_ach where true;
    delete from hx_feed where true; delete from hx_world_log where true; delete from hx_rank_snap where true;
    update hx_event set phase = 'LOBBY', phase_started = now(), play_start = null, phase_ends = null, paused = false, paused_at = null,
      finalized = false, reveal_at = null, announcement = null, version = version + 1 where id = 1;
  elsif p_action = 'wipe' then
    if p_arg->>'confirm' is distinct from 'WIPE' then return jsonb_build_object('error', 'confirm_required'); end if;
    delete from hx_progress where true; delete from hx_results where true; delete from hx_guesses where true; delete from hx_firsts where true; delete from hx_ach where true;
    delete from hx_feed where true; delete from hx_world_log where true; delete from hx_rank_snap where true; delete from hx_photos where true; delete from hx_players where true; delete from hx_squads where true;
    perform setval('hx_squad_no', 1, false);
    update hx_event set phase = 'LOBBY', phase_started = now(), play_start = null, phase_ends = null, paused = false, paused_at = null,
      finalized = false, reveal_at = null, announcement = null, version = version + 1 where id = 1;
  elsif p_action = 'export' then
    return hxi_export();
  elsif p_action = 'events' then
    return hxi_events_json();
  elsif p_action = 'event_results' then
    return coalesce((select results || jsonb_build_object('name', name, 'event_date', event_date, 'venue', venue) from hx_archive where id = (p_arg->>'id')::int), jsonb_build_object('error', 'not_found'));
  elsif p_action = 'delete_event' then
    delete from hx_archive where id = (p_arg->>'id')::int;
    return hxi_events_json();
  elsif p_action in ('create_event', 'end_event') then
    if p_action = 'create_event' and length(btrim(coalesce(p_arg->>'event_name', ''))) < 3 then return jsonb_build_object('error', 'bad_name'); end if;
    -- one live event at a time: the current one is saved to the archive, then cleared
    if (select count(*) from hx_players) > 0 then
      insert into hx_archive (name, event_date, venue, players, squads, results)
      values (c.event_name, c.event_date, c.venue, (select count(*) from hx_players), (select count(*) from hx_squads), hxi_export());
    end if;
    delete from hx_progress where true; delete from hx_results where true; delete from hx_guesses where true; delete from hx_firsts where true; delete from hx_ach where true;
    delete from hx_feed where true; delete from hx_world_log where true; delete from hx_rank_snap where true; delete from hx_photos where true; delete from hx_players where true; delete from hx_squads where true;
    perform setval('hx_squad_no', 1, false);
    update hx_event set phase = 'LOBBY', phase_started = now(), play_start = null, phase_ends = null, paused = false, paused_at = null,
      finalized = false, reveal_at = null, announcement = null, final_cache = null, version = version + 1 where id = 1;
    if p_action = 'create_event' then
      update hx_config set active = true, event_name = left(btrim(p_arg->>'event_name'), 40), event_date = left(coalesce(p_arg->>'event_date', ''), 40),
        venue = left(coalesce(p_arg->>'venue', ''), 60), display_key = replace(gen_random_uuid()::text, '-', '') where id = 1;
    else
      update hx_config set active = false where id = 1;
    end if;
    return hxi_events_json();
  else
    return jsonb_build_object('error', 'unknown_action');
  end if;
  return hxi_host_json();
end $$;

-- ───────────────────────── permissions ─────────────────────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'hx%' loop
    execute format('revoke all on function %s from public', f.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon, authenticated', f.sig);
      if f.proname like 'hx\_%' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
    end if;
  end loop;
end $$;
