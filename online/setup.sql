-- Ponmudi online: accounts, synced progress, leaderboards, clubs and race rooms.
-- Paste all of this into the SQL editor of a new Supabase project and press Run. Running it again is safe and keeps all data.
--
-- How it is protected: nobody can read or write a table directly. The game can only call the functions at the end, and each
-- one works out who is calling from their sign-in. Names shown to others are made up by the game or chosen by the player,
-- never taken from their Google account.

create schema if not exists ponmudi;
revoke all on schema ponmudi from public;

-- ------------------------------------------------------------------ tables
create table if not exists ponmudi.players (
  id uuid primary key references auth.users on delete cascade,
  name text not null, hidden boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists ponmudi.saves (
  player uuid primary key references ponmudi.players on delete cascade,
  rev integer not null default 1, data jsonb not null, updated_at timestamptz not null default now()
);
-- par = three-star time in seconds, the same as in src/core/config.js. Times under half of it are refused.
create table if not exists ponmudi.vehicles (id text primary key, par integer not null);
create table if not exists ponmudi.open_rides (
  player uuid primary key references ponmudi.players on delete cascade,
  id uuid not null, vehicle text not null references ponmudi.vehicles, started_at timestamptz not null
);
create table if not exists ponmudi.rides (
  id uuid primary key, player uuid not null references ponmudi.players on delete cascade,
  vehicle text not null references ponmudi.vehicles, ms integer not null, hits integer not null, points integer not null,
  upgraded integer not null default 0, -- how many garage upgrades the vehicle had, shown beside the time
  at timestamptz not null default now()
);
create index if not exists rides_week on ponmudi.rides (at, vehicle, ms);
create index if not exists rides_player on ponmudi.rides (player, at);
create table if not exists ponmudi.bests (
  player uuid not null references ponmudi.players on delete cascade, vehicle text not null references ponmudi.vehicles,
  ms integer not null, upgraded integer not null default 0, at timestamptz not null default now(), primary key (player, vehicle)
);
create index if not exists bests_board on ponmudi.bests (vehicle, ms);
create table if not exists ponmudi.clubs (
  id uuid primary key default gen_random_uuid(), name text not null, code text not null unique,
  owner uuid references ponmudi.players on delete set null, hidden boolean not null default false, created_at timestamptz not null default now()
);
create unique index if not exists clubs_name on ponmudi.clubs (lower(name));
create table if not exists ponmudi.club_members (
  player uuid primary key references ponmudi.players on delete cascade,
  club uuid not null references ponmudi.clubs on delete cascade, joined_at timestamptz not null default now()
);
create index if not exists club_members_club on ponmudi.club_members (club);
create table if not exists ponmudi.races (
  code text primary key, host uuid not null references ponmudi.players on delete cascade, created_at timestamptz not null default now()
);
create table if not exists ponmudi.racers (
  code text not null references ponmudi.races on delete cascade, player uuid not null references ponmudi.players on delete cascade,
  joined_at timestamptz not null default now(), primary key (code, player)
);
create index if not exists racers_player on ponmudi.racers (player);
create table if not exists ponmudi.reports (
  reporter uuid not null references ponmudi.players on delete cascade, kind text not null check (kind in ('player', 'club')),
  target uuid not null, at timestamptz not null default now(), primary key (reporter, kind, target)
);

do $$ declare t text; begin
  foreach t in array array['players','saves','vehicles','open_rides','rides','bests','clubs','club_members','races','racers','reports'] loop
    execute format('alter table ponmudi.%I enable row level security', t);
  end loop;
end $$;

insert into ponmudi.vehicles (id, par) values ('ksrtc', 700), ('bullet', 520), ('splendor', 560), ('kaadan', 540),
  ('scooty', 600), ('auto', 700), ('jeep', 580), ('pickup', 590), ('tractor', 800), ('van', 620), ('lorry', 700)
  on conflict (id) do update set par = excluded.par;

-- ------------------------------------------------------------------ helpers, which the game cannot call
create or replace function ponmudi.week_start() returns timestamptz language sql stable set search_path = '' as
  $$ select date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' $$; -- Monday 00:00 in India

-- letters and digits that cannot be mistaken for one another, from a secure random source
create or replace function ponmudi.new_code(n integer) returns text language plpgsql volatile set search_path = '' as $$
declare a constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()); o text := '';
begin
  for i in 0..n - 1 loop o := o || substr(a, 1 + get_byte(b, case when i < 6 then i else i + 10 end) % length(a), 1); end loop;
  return o;
end $$;

create or replace function ponmudi.made_up_name() returns text language sql volatile set search_path = '' as $$
  select (array['Misty','Sunny','Steady','Speedy','Rainy','Happy','Brave','Quiet','Lucky','Early'])[1 + floor(random() * 10)::int] || ' '
      || (array['Tahr','Gaur','Hornbill','Peacock','Langur','Elephant','Kingfisher','Mongoose','Squirrel','Bulbul'])[1 + floor(random() * 10)::int] || ' '
      || (100 + floor(random() * 900)::int)::text
$$;

-- Tidies a name, or stops with a reason. Latin and Malayalam letters, digits, spaces and . _ -
create or replace function ponmudi.good_name(raw text, longest integer) returns text language plpgsql immutable set search_path = '' as $$
declare n text := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g')); flat text;
begin
  if char_length(n) < 3 or char_length(n) > longest then raise exception 'name_length'; end if;
  if n !~ ('^[A-Za-z0-9 ._' || U&'\0D00-\0D7F\200C\200D' || '-]+$') or n !~ ('[A-Za-z' || U&'\0D05-\0D39' || ']') then raise exception 'name_letters'; end if;
  flat := translate(lower(n), '013457 ._-', 'oieast');
  if flat ~ '(fuck|cunt|bitch|nigger|nigga|faggot|porn|penis|vagina|whore|hitler|thayoli|tayoli|pundachi|kazhuveri)' or lower(n) ~ '\m(shit|rape|rapist|slut|nazi|myre|myir)\M' then raise exception 'name_rude'; end if;
  return n;
end $$;

-- The caller's id. Makes their player the first time.
create or replace function ponmudi.me() returns uuid language plpgsql volatile set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sign_in'; end if;
  insert into ponmudi.players (id, name) values (u, ponmudi.made_up_name()) on conflict (id) do nothing;
  return u;
end $$;

create or replace function ponmudi.shown(name text, hidden boolean) returns text language sql immutable set search_path = '' as
  $$ select case when hidden then 'Driver' else name end $$;

-- Weekly club points: each member's best ten rides
create or replace function ponmudi.member_points(c uuid) returns table (player uuid, points bigint, rides bigint) language sql stable set search_path = '' as $$
  select m.player, coalesce(sum(r.points) filter (where r.n <= 10), 0), count(r.n)
  from ponmudi.club_members m left join (
    select x.player, x.points, x.at, row_number() over (partition by x.player order by x.points desc, x.at) n
    from ponmudi.rides x join ponmudi.club_members y on y.player = x.player and y.club = c
    where x.at >= greatest(ponmudi.week_start(), y.joined_at)
  ) r on r.player = m.player
  where m.club = c group by m.player
$$;

create or replace function ponmudi.leave_club(u uuid) returns void language plpgsql volatile set search_path = '' as $$
declare c uuid;
begin
  delete from ponmudi.club_members where player = u returning club into c; if c is null then return; end if;
  delete from ponmudi.clubs k where k.id = c and not exists (select 1 from ponmudi.club_members m where m.club = c);
  update ponmudi.clubs k set owner = (select m.player from ponmudi.club_members m where m.club = c order by m.joined_at, m.player limit 1)
    where k.id = c and (k.owner = u or k.owner is null);
end $$;

-- ------------------------------------------------------------------ what the game can call
-- Who am I?
create or replace function public.pm_me() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me();
begin
  return (select jsonb_build_object('id', p.id, 'name', p.name, 'hidden', p.hidden) from ponmudi.players p where p.id = u);
end $$;

create or replace function public.pm_rename(new_name text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); n text := ponmudi.good_name(new_name, 16);
begin
  update ponmudi.players set name = n where id = u; return n;
end $$;

-- Removes the account and everything kept for it
create or replace function public.pm_delete_me() returns void language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sign_in'; end if;
  perform ponmudi.leave_club(u);
  delete from ponmudi.reports where kind = 'player' and target = u;
  delete from auth.users where id = u;
end $$;

-- Progress shared between devices. rev goes up by one with every save; a save on top of an older rev is refused and the newer copy is
-- returned, so the game can join the two and try again.
create or replace function public.pm_save_get() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me();
begin
  return coalesce((select jsonb_build_object('rev', s.rev, 'data', s.data) from ponmudi.saves s where s.player = u), jsonb_build_object('rev', 0, 'data', null));
end $$;

create or replace function public.pm_save_put(base integer, data jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); r integer;
begin
  if jsonb_typeof(pm_save_put.data) is distinct from 'object' or octet_length(pm_save_put.data::text) > 300000 then raise exception 'save_size'; end if;
  if base = 0 then
    insert into ponmudi.saves (player, data) values (u, pm_save_put.data) on conflict (player) do nothing returning rev into r;
  else
    update ponmudi.saves s set data = pm_save_put.data, rev = s.rev + 1, updated_at = now() where s.player = u and s.rev = base returning s.rev into r;
  end if;
  if r is null then return public.pm_save_get() || '{"ok":false}'; end if;
  return jsonb_build_object('ok', true, 'rev', r);
end $$;

-- A ride counts only if it was started online, and only if at least as much time really passed as the game says it took.
create or replace function public.pm_ride_start(vehicle text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); i uuid := gen_random_uuid();
begin
  if not exists (select 1 from ponmudi.vehicles v where v.id = pm_ride_start.vehicle) then raise exception 'vehicle'; end if;
  insert into ponmudi.open_rides as o (player, id, vehicle, started_at) values (u, i, pm_ride_start.vehicle, now())
    on conflict (player) do update set id = excluded.id, vehicle = excluded.vehicle, started_at = excluded.started_at;
  return i;
end $$;

create or replace function public.pm_ride_finish(ride uuid, ms integer, hits integer, upgraded integer default 0) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); o record; par integer; pts integer; old integer; rank bigint; up integer := least(greatest(coalesce(upgraded, 0), 0), 99);
begin
  delete from ponmudi.open_rides x where x.player = u and x.id = ride returning * into o;
  if o.id is null then raise exception 'ride_unknown'; end if;
  select v.par into par from ponmudi.vehicles v where v.id = o.vehicle;
  if ms is null or ms < par * 500 or ms > 7200000 or ms > extract(epoch from now() - o.started_at) * 1000 then raise exception 'ride_time'; end if;
  -- 100 for reaching the top, up to 100 for speed (all of it at the three-star time), 20 for a ride without a hit
  pts := 100 + round(100 * least(1, greatest(0, (1.6 - ms / (par * 1000.0)) / 0.6))) + case when coalesce(hits, 1) <= 0 then 20 else 0 end;
  insert into ponmudi.rides (id, player, vehicle, ms, hits, points, upgraded) values (o.id, u, o.vehicle, ms, least(greatest(coalesce(hits, 1), 0), 9999), pts, up);
  select b.ms into old from ponmudi.bests b where b.player = u and b.vehicle = o.vehicle;
  insert into ponmudi.bests as b (player, vehicle, ms, upgraded) values (u, o.vehicle, pm_ride_finish.ms, up)
    on conflict (player, vehicle) do update set ms = excluded.ms, upgraded = excluded.upgraded, at = now() where excluded.ms < b.ms;
  delete from ponmudi.rides r where r.player = u and r.at < now() - interval '35 days'; -- single rides are only needed for weekly scores
  select count(*) + 1 into rank from ponmudi.bests b where b.vehicle = o.vehicle and b.ms < least(pm_ride_finish.ms, coalesce(old, pm_ride_finish.ms));
  return jsonb_build_object('points', pts, 'rank', rank, 'best', old is null or ms < old);
end $$;

-- The fastest 50 with one vehicle, and the caller's own place. span: all, week or club. Anyone may look; club needs sign-in.
create or replace function public.pm_board(vehicle text, span text default 'all') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); c uuid;
begin
  if span = 'club' then select m.club into c from ponmudi.club_members m where m.player = u; end if;
  return (
    with t as (
      select b.player, b.ms, b.at, b.upgraded from ponmudi.bests b where span is distinct from 'week' and b.vehicle = pm_board.vehicle
        and (span is distinct from 'club' or b.player in (select m.player from ponmudi.club_members m where m.club = c))
      union all
      select * from (select distinct on (r.player) r.player, r.ms, r.at, r.upgraded from ponmudi.rides r
        where span = 'week' and r.vehicle = pm_board.vehicle and r.at >= ponmudi.week_start() order by r.player, r.ms, r.at) w
    ), k as (select t.*, rank() over (order by t.ms) as place, row_number() over (order by t.ms, t.at) as n from t)
    select jsonb_build_object('total', (select count(*) from k),
      'rows', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', ponmudi.shown(p.name, p.hidden), 'ms', k.ms, 'up', k.upgraded, 'place', k.place, 'me', p.id is not distinct from u) order by k.n)
        from k join ponmudi.players p on p.id = k.player where k.n <= 50), '[]'::jsonb),
      'mine', (select jsonb_build_object('place', k.place, 'ms', k.ms) from k where k.player = u)));
end $$;

-- Clubs
create or replace function public.pm_club() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); c uuid;
begin
  if u is null then raise exception 'sign_in'; end if;
  select m.club into c from ponmudi.club_members m where m.player = u; if c is null then return null; end if;
  return (select jsonb_build_object('id', k.id, 'name', ponmudi.shown(k.name, k.hidden), 'code', k.code, 'owner', k.owner = u, 'ends', ponmudi.week_start() + interval '7 days',
      'points', (select sum(q.points) from ponmudi.member_points(c) q),
      'members', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', ponmudi.shown(p.name, p.hidden), 'points', q.points, 'rides', q.rides, 'me', p.id = u) order by q.points desc, p.created_at)
        from ponmudi.member_points(c) q join ponmudi.players p on p.id = q.player))
    from ponmudi.clubs k where k.id = c);
end $$;

create or replace function public.pm_club_create(name text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); n text := ponmudi.good_name(pm_club_create.name, 24); c uuid;
begin
  if exists (select 1 from ponmudi.club_members m where m.player = u) then raise exception 'club_already'; end if;
  begin
    insert into ponmudi.clubs (name, code, owner) values (n, ponmudi.new_code(8), u) returning id into c;
  exception when unique_violation then raise exception 'club_taken'; end;
  insert into ponmudi.club_members (player, club) values (u, c);
  return public.pm_club();
end $$;

create or replace function public.pm_club_join(code text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); c uuid;
begin
  if exists (select 1 from ponmudi.club_members m where m.player = u) then raise exception 'club_already'; end if;
  select k.id into c from ponmudi.clubs k where k.code = upper(btrim(pm_club_join.code)) for update; -- one at a time, so the limit holds
  if c is null then raise exception 'club_unknown'; end if;
  if (select count(*) from ponmudi.club_members m where m.club = c) >= 30 then raise exception 'club_full'; end if;
  insert into ponmudi.club_members (player, club) values (u, c);
  return public.pm_club();
end $$;

create or replace function public.pm_club_leave() returns void language plpgsql volatile security definer set search_path = '' as $$
begin perform ponmudi.leave_club(ponmudi.me()); end $$;

-- The owner can remove a member. The code changes too, so they cannot walk back in.
create or replace function public.pm_club_remove(member uuid) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); c uuid;
begin
  select k.id into c from ponmudi.clubs k join ponmudi.club_members m on m.club = k.id and m.player = u where k.owner = u;
  if c is null or member = u then raise exception 'club_owner'; end if;
  delete from ponmudi.club_members m where m.player = member and m.club = c;
  if found then update ponmudi.clubs set code = ponmudi.new_code(8) where id = c; end if;
  return public.pm_club();
end $$;

-- The best 20 clubs this week
create or replace function public.pm_club_table() returns jsonb language sql stable security definer set search_path = '' as $$
  with r as (
    select m.club, x.points, row_number() over (partition by x.player order by x.points desc, x.at) n
    from ponmudi.rides x join ponmudi.club_members m on m.player = x.player where x.at >= greatest(ponmudi.week_start(), m.joined_at)
  ), t as (select club, sum(points) points from r where n <= 10 group by club order by 2 desc limit 20)
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', ponmudi.shown(k.name, k.hidden), 'points', t.points, 'members', (select count(*) from ponmudi.club_members m where m.club = k.id),
    'mine', exists (select 1 from ponmudi.club_members m where m.club = k.id and m.player = auth.uid())) order by t.points desc, k.created_at), '[]'::jsonb)
  from t join ponmudi.clubs k on k.id = t.club
$$;

-- Live races: a room with a five-letter code for two to four friends. Rooms close after three hours.
create or replace function public.pm_race(code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if not exists (select 1 from ponmudi.racers r where r.code = pm_race.code and r.player = u) then raise exception 'race_unknown'; end if;
  return (select jsonb_build_object('code', c.code, 'host', c.host, 'players', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', ponmudi.shown(p.name, p.hidden)) order by r.joined_at, p.id)
    from ponmudi.racers r join ponmudi.players p on p.id = r.player where r.code = c.code)) from ponmudi.races c where c.code = pm_race.code);
end $$;

create or replace function public.pm_race_leave() returns void language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me();
begin
  delete from ponmudi.races where host = u; delete from ponmudi.racers where player = u;
end $$;

create or replace function public.pm_race_create() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); c text := ponmudi.new_code(5);
begin
  delete from ponmudi.races where created_at < now() - interval '3 hours'; perform public.pm_race_leave();
  insert into ponmudi.races (code, host) values (c, u); insert into ponmudi.racers (code, player) values (c, u);
  return public.pm_race(c);
end $$;

create or replace function public.pm_race_join(code text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me(); c text := upper(btrim(pm_race_join.code));
begin
  perform 1 from ponmudi.races r where r.code = c and r.created_at > now() - interval '3 hours' for update;
  if not found then raise exception 'race_unknown'; end if;
  if not exists (select 1 from ponmudi.racers r where r.code = c and r.player = u) then
    if (select count(*) from ponmudi.racers r where r.code = c) >= 4 then raise exception 'race_full'; end if;
    perform public.pm_race_leave(); insert into ponmudi.racers (code, player) values (c, u);
  end if;
  return public.pm_race(c);
end $$;

-- Report a rude name. Three different reports hide it until you have looked (see online/README.md).
create or replace function public.pm_report(kind text, target uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := ponmudi.me();
begin
  if kind not in ('player', 'club') or target = u then return; end if;
  if (select count(*) from ponmudi.reports r where r.reporter = u and r.at > now() - interval '1 day') >= 10 then raise exception 'report_limit'; end if;
  insert into ponmudi.reports (reporter, kind, target) values (u, pm_report.kind, pm_report.target) on conflict do nothing;
  if (select count(*) from ponmudi.reports r where r.kind = pm_report.kind and r.target = pm_report.target) >= 3 then
    if pm_report.kind = 'player' then update ponmudi.players set hidden = true where id = pm_report.target; else update ponmudi.clubs set hidden = true where id = pm_report.target; end if;
  end if;
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'pm\_%' loop
    execute format('revoke all on function %s from public, anon', f); execute format('grant execute on function %s to authenticated', f);
  end loop;
  grant execute on function public.pm_board(text, text), public.pm_club_table() to anon;
end $$;

-- Race messages go straight between players through Supabase Realtime. Only people in the room can send or hear them.
create or replace function public.pm_in_race(topic text) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from ponmudi.racers r join ponmudi.races c on c.code = r.code where r.player = auth.uid() and 'race:' || r.code = topic and c.created_at > now() - interval '3 hours') $$;
revoke all on function public.pm_in_race(text) from public, anon; grant execute on function public.pm_in_race(text) to authenticated;
drop policy if exists "ponmudi racers listen" on realtime.messages;
create policy "ponmudi racers listen" on realtime.messages for select to authenticated using (extension = 'broadcast' and public.pm_in_race((select realtime.topic())));
drop policy if exists "ponmudi racers talk" on realtime.messages;
create policy "ponmudi racers talk" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and public.pm_in_race((select realtime.topic())));
