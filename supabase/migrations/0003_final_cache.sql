-- The final board is identical for every caller once scores are final, so build it once and
-- reuse it: during the reveal every phone polls this, and rebuilding it per call cost ~20 ms.
alter table hx_event add column if not exists final_cache jsonb;

create or replace function hxi_final(p_all boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e hx_event; el numeric := 9999; c jsonb; sig text; live boolean;
begin
  select * into e from hx_event where id = 1;
  live := e.phase in ('WINNER_REVEAL', 'COMPLETED') and e.reveal_at is not null;
  if not live and not p_all then return null; end if;
  if live and not p_all then el := extract(epoch from clock_timestamp() - e.reveal_at); end if;
  select md5(coalesce(string_agg(s.id || ':' || s.photo_ver || ':' || s.consent || ':' || s.name, ',' order by s.id), '')
    || coalesce((select closed_at::text from hx_world_log where world = 5), '')) into sig from hx_squads s;
  c := e.final_cache;
  if c is null or c->>'sig' is distinct from sig then
    select jsonb_build_object('sig', sig, 'count', count(*),
      'podium', coalesce(jsonb_agg(hxi_entry(q.squad_id, q.place::int, q.rnk, q.total, q.rec) order by q.place desc) filter (where q.place <= 3), '[]'::jsonb),
      'board', coalesce(jsonb_agg(hxi_entry(q.squad_id, 0, q.rnk, q.total, q.rec) order by q.rnk, q.squad_id), '[]'::jsonb)) into c
    from (select b.*, row_number() over (order by b.rnk, b.squad_id) place from hxi_board() b) q;
    if live then update hx_event set final_cache = c where id = 1; end if;
  end if;
  return jsonb_build_object('count', c->'count',
    'podium', (select coalesce(jsonb_agg(x order by (x->>'place')::int desc), '[]'::jsonb) from jsonb_array_elements(c->'podium') x
               where ((x->>'place')::int = 3 and el >= 6) or ((x->>'place')::int = 2 and el >= 14) or ((x->>'place')::int = 1 and el >= 24)),
    'board', case when el >= 36 then c->'board' else null end);
end $$;
revoke all on function hxi_final(boolean) from public;
do $$ begin if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on function hxi_final(boolean) from anon, authenticated; end if; end $$;
