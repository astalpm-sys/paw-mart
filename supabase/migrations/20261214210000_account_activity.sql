-- Paw Mart: tiempo de uso por cuenta (solo personas con sesión iniciada).
-- La tienda envía cada ~30 s, mientras la pestaña está visible y la persona la usa,
-- los segundos de uso de esa visita. Se guarda: inicio y última señal de la visita,
-- segundos de uso, si fue celular o computador y si fue la app instalada o el navegador.
-- No se guarda qué escribe, qué mira ni su ubicación. Se borra a los 12 meses.

create table if not exists private.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_session uuid not null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  active_seconds integer not null default 0,
  device text not null default 'computador' check (device in ('celular', 'computador')),
  app text not null default 'navegador' check (app in ('app', 'navegador')),
  unique (user_id, client_session)
);
create index if not exists user_sessions_user_started on private.user_sessions (user_id, started_at desc);
create index if not exists user_sessions_last_seen on private.user_sessions (last_seen_at);
alter table private.user_sessions enable row level security;

-- Registro desde la tienda. Cada llamada suma como máximo 60 s y nunca más que el
-- tiempo real transcurrido desde la señal anterior, así no se puede inflar.
create or replace function public.track_activity(p_session uuid, p_seconds integer, p_device text, p_app text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_uid uuid := (select auth.uid()); v_sec integer; v_dev text; v_app text;
begin
  if v_uid is null or p_session is null then return; end if;
  v_sec := greatest(0, least(coalesce(p_seconds, 0), 60));
  v_dev := case when p_device = 'celular' then 'celular' else 'computador' end;
  v_app := case when p_app = 'app' then 'app' else 'navegador' end;
  insert into private.user_sessions as s (user_id, client_session, active_seconds, device, app)
  values (v_uid, p_session, least(v_sec, 60), v_dev, v_app)
  on conflict (user_id, client_session) do update
    set active_seconds = s.active_seconds
          + least(excluded.active_seconds, greatest(0, ceil(extract(epoch from (now() - s.last_seen_at)))::integer + 5)),
        last_seen_at = now();
  -- Limpieza: visitas de más de 12 meses de esta misma cuenta.
  if random() < 0.02 then
    delete from private.user_sessions where user_id = v_uid and started_at < now() - interval '12 months';
  end if;
end; $function$;
revoke all on function public.track_activity(uuid, integer, text, text) from public, anon;
grant execute on function public.track_activity(uuid, integer, text, text) to authenticated;

-- Lista de cuentas, ahora con su actividad.
create or replace function public.admin_list_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  return (
    select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb)
    from (
      select u.created_at,
        jsonb_build_object(
          'id', u.id,
          'full_name', coalesce(nullif(trim(c.full_name), ''), nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), '')),
          'email', coalesce(u.email, c.email),
          'phone', coalesce(nullif(trim(c.phone), ''), nullif(trim(u.phone), '')),
          'created_at', u.created_at,
          'email_confirmed', u.email_confirmed_at is not null,
          'email_confirmed_at', u.email_confirmed_at,
          'last_sign_in_at', u.last_sign_in_at,
          'is_admin', exists (select 1 from private.admin_users a where a.user_id = u.id and a.is_active),
          'seller', (select jsonb_build_object('business_name', s.business_name, 'status', s.status)
                       from private.sellers s where s.user_id = u.id order by s.created_at desc limit 1),
          'application_status', (select sa.status from private.seller_applications sa
                                  where sa.applicant_user_id = u.id order by sa.created_at desc limit 1),
          'orders', (select count(*) from private.orders o where o.customer_user_id = u.id),
          'orders_open', (select count(*) from private.orders o where o.customer_user_id = u.id
                            and o.status in ('pending', 'paid', 'processing', 'dispatched')),
          'orders_total', (select coalesce(sum(o.total), 0) from private.orders o
                             where o.customer_user_id = u.id and o.status <> 'cancelled'),
          'last_order_at', (select max(o.created_at) from private.orders o where o.customer_user_id = u.id),
          'sessions', act.sessions,
          'active_seconds', act.secs,
          'last_seen_at', act.last_seen,
          'sessions_7d', act.sessions_7d,
          'seconds_7d', act.secs_7d,
          'active_days_30d', act.days_30d
        ) as j
      from auth.users u
      left join private.customers c on c.user_id = u.id
      left join lateral (
        select count(*) sessions, coalesce(sum(us.active_seconds), 0) secs, max(us.last_seen_at) last_seen,
               count(*) filter (where us.started_at >= now() - interval '7 days') sessions_7d,
               coalesce(sum(us.active_seconds) filter (where us.started_at >= now() - interval '7 days'), 0) secs_7d,
               count(distinct (us.started_at at time zone 'America/Santiago')::date)
                 filter (where us.started_at >= now() - interval '30 days') days_30d
        from private.user_sessions us where us.user_id = u.id and us.active_seconds > 0
      ) act on true
      where u.deleted_at is null
    ) x
  );
end; $function$;
revoke all on function public.admin_list_accounts() from public, anon;
grant execute on function public.admin_list_accounts() to authenticated;

-- Detalle de una cuenta: tiempo por día (30 días), visitas recientes y equipos.
create or replace function public.admin_account_activity(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare v_today date := (now() at time zone 'America/Santiago')::date;
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  return jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('day', d.day::date, 'seconds', coalesce(a.secs, 0), 'sessions', coalesce(a.n, 0)) order by d.day)
             from generate_series(v_today - 29, v_today, interval '1 day') as d(day)
             left join (select (us.started_at at time zone 'America/Santiago')::date as day, sum(us.active_seconds) secs, count(*) n
                        from private.user_sessions us where us.user_id = p_user_id and us.active_seconds > 0
                          and us.started_at >= now() - interval '31 days' group by 1) a on a.day = d.day::date),
    'recent', (select coalesce(jsonb_agg(r order by r.started_at desc), '[]'::jsonb) from (
                 select us.started_at, us.last_seen_at, us.active_seconds, us.device, us.app
                 from private.user_sessions us where us.user_id = p_user_id and us.active_seconds > 0
                 order by us.started_at desc limit 15) r),
    'devices', (select coalesce(jsonb_object_agg(k, secs), '{}'::jsonb) from (
                 select us.device || ' · ' || us.app k, sum(us.active_seconds) secs
                 from private.user_sessions us where us.user_id = p_user_id and us.active_seconds > 0 group by 1) z),
    'avg_session_seconds', (select coalesce(round(avg(us.active_seconds)), 0) from private.user_sessions us
                            where us.user_id = p_user_id and us.active_seconds > 0),
    'first_seen_at', (select min(us.started_at) from private.user_sessions us where us.user_id = p_user_id and us.active_seconds > 0)
  );
end; $function$;
revoke all on function public.admin_account_activity(uuid) from public, anon;
grant execute on function public.admin_account_activity(uuid) to authenticated;

-- Estadísticas del grupo (sin contar administradores).
create or replace function public.admin_activity_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare v_today date := (now() at time zone 'America/Santiago')::date;
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  return (
    with acc as (
      select u.id, u.created_at, u.email_confirmed_at,
             exists (select 1 from private.sellers s where s.user_id = u.id) is_seller
      from auth.users u
      where u.deleted_at is null
        and not exists (select 1 from private.admin_users a where a.user_id = u.id and a.is_active)
    ), ses as (
      select us.*, (us.started_at at time zone 'America/Santiago')::date as day
      from private.user_sessions us join acc on acc.id = us.user_id
      where us.active_seconds > 0 and us.started_at >= now() - interval '31 days'
    )
    select jsonb_build_object(
      'accounts', (select count(*) from acc),
      'buyers', (select count(*) from acc where not is_seller),
      'sellers', (select count(*) from acc where is_seller),
      'new_7d', (select count(*) from acc where created_at >= now() - interval '7 days'),
      'unconfirmed', (select count(*) from acc where email_confirmed_at is null),
      'active_today', (select count(distinct user_id) from ses where day = v_today),
      'active_7d', (select count(distinct user_id) from ses where started_at >= now() - interval '7 days'),
      'active_30d', (select count(distinct user_id) from ses where started_at >= now() - interval '30 days'),
      'seconds_today', (select coalesce(sum(active_seconds), 0) from ses where day = v_today),
      'seconds_7d', (select coalesce(sum(active_seconds), 0) from ses where started_at >= now() - interval '7 days'),
      'sessions_7d', (select count(*) from ses where started_at >= now() - interval '7 days'),
      'avg_session_seconds_30d', (select coalesce(round(avg(active_seconds)), 0) from ses where started_at >= now() - interval '30 days'),
      'devices_30d', (select coalesce(jsonb_object_agg(k, secs), '{}'::jsonb) from (
                        select device || ' · ' || app k, sum(active_seconds) secs from ses
                        where started_at >= now() - interval '30 days' group by 1) z),
      'days', (select jsonb_agg(jsonb_build_object('day', d.day::date, 'active', coalesce(a.users, 0), 'seconds', coalesce(a.secs, 0),
                                                   'new_accounts', (select count(*) from acc where (acc.created_at at time zone 'America/Santiago')::date = d.day::date))
                                order by d.day)
               from generate_series(v_today - 13, v_today, interval '1 day') as d(day)
               left join (select day, count(distinct user_id) users, sum(active_seconds) secs from ses group by day) a on a.day = d.day::date),
      'tracking_since', (select min(started_at) from private.user_sessions)
    )
  );
end; $function$;
revoke all on function public.admin_activity_summary() from public, anon;
grant execute on function public.admin_activity_summary() to authenticated;
