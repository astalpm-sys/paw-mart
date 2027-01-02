-- Avisos con la app cerrada (segunda parte; necesita las claves de Paw Mart guardadas como secreto en Supabase).
-- Solo agrega una tabla, una columna y funciones nuevas. Cada persona activa o desactiva los avisos en cada equipo.
create table private.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Solo los servicios de avisos de los navegadores: nunca se llama a otra dirección.
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_=-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_=-]{16,40}$'),
  created_at timestamptz not null default now()
);
create index push_devices_user_ix on private.push_devices (user_id);
alter table private.push_devices enable row level security;
revoke all on private.push_devices from public, anon, authenticated;
alter table private.notifications add column push_at timestamptz;

create function public.save_my_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Inicia sesión.'; end if;
  insert into private.push_devices (user_id, endpoint, p256dh, auth) values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from private.push_devices d where d.user_id = v_uid and d.id not in
    (select x.id from private.push_devices x where x.user_id = v_uid order by x.created_at desc limit 10);
exception when check_violation then raise exception 'Este navegador no permite activar los avisos.';
end $$;
create function public.remove_my_push(p_endpoint text) returns void
language sql security definer set search_path to '' as $$
  delete from private.push_devices where user_id = (select auth.uid()) and endpoint = p_endpoint $$;

create function private.push_wake() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from private.push_devices d where d.user_id = new.user_id) then
    perform net.http_post(url := replace(s.function_url, '/notify-admin', '/notify-push'), body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000)
       from private.admin_email_settings s where s.id;
  end if;
  return null;
exception when others then
  raise warning 'Paw Mart: no se pudo despertar notify-push: %', sqlerrm; return null;
end $$;
create trigger push_wake after insert on private.notifications for each row execute function private.push_wake();

-- Lo llama solo la función notify-push. Cada aviso se entrega una vez; los de más de una hora no se mandan.
create function private.push_claim_batch(p_limit int default 20) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_out jsonb;
begin
  with picked as (
    select n.id from private.notifications n where n.push_at is null and n.read_at is null and n.created_at > now() - interval '1 hour'
       and exists (select 1 from private.push_devices d where d.user_id = n.user_id)
     order by n.created_at limit least(greatest(p_limit, 1), 50) for update skip locked),
  done as (update private.notifications n set push_at = now() from picked p where n.id = p.id returning n.*)
  select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'body', d.body, 'link', d.link, 'tag', d.id,
           'unread', (select count(*) from private.notifications u where u.user_id = d.user_id and u.read_at is null),
           'devices', (select jsonb_agg(jsonb_build_object('id', x.id, 'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth))
                         from private.push_devices x where x.user_id = d.user_id)) order by d.created_at), '[]'::jsonb) into v_out from done d;
  return v_out;
end $$;
create function private.push_gone(p_id uuid) returns void
language sql security definer set search_path to '' as $$ delete from private.push_devices where id = p_id $$;

revoke all on function private.push_wake(), private.push_claim_batch(int), private.push_gone(uuid) from public, anon, authenticated;
revoke all on function public.save_my_push(text, text, text), public.remove_my_push(text) from public, anon;
grant execute on function public.save_my_push(text, text, text), public.remove_my_push(text) to authenticated;
