-- =====================================================================
-- Paw Mart · Agenda de veterinarios y clínicas (pedido de Ángelo, 02-01-2027)
-- Aprobada por Ángelo el 02-01-2027 («perfecto, publica por favor»).
-- En la base se aplicó en tres partes: agenda_tablas_y_horas, agenda_solicitudes_y_panel
-- y agenda_correos_y_cuenta (mismo resultado que este archivo).
-- Solo agrega tablas y funciones; cambia seis funciones que ya existen (al final).
--
-- Reglas de Ángelo (02-01-2027):
--   · Cada veterinario o clínica marca sus horas en su panel.
--   · El cliente pide una hora; ellos la confirman o proponen otra, con aviso por correo.
--   · El cliente paga directo; Paw Mart no cobra comisión por ahora.
--   · Si un veterinario atiende en una clínica, el cliente elige hora y lugar y confirman
--     los dos. Recién entonces se confirma al cliente.
-- Detalles que se le mostraron y aceptó:
--   · Plazo para responder: 24 horas, y nunca menos de 2 horas antes de la cita.
--   · Se pide con 4 horas de anticipación como mínimo y hasta 60 días antes.
--   · Dirección, teléfono y nombre de la mascota se ven recién al confirmar, y se
--     borran 90 días después de la cita.
-- =====================================================================
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_cron;

-- 1. Tablas -------------------------------------------------------------------
create table private.vet_agenda (             -- ajustes de cada clínica
  provider_id uuid primary key references private.vet_providers(id) on delete cascade,
  boxes int not null default 1 check (boxes between 1 and 20)
);
create table private.vet_links (              -- veterinario que atiende en una clínica: lo aceptan los dos
  id uuid primary key default gen_random_uuid(),
  vet_id uuid not null references private.vet_providers(id) on delete cascade,
  clinic_id uuid not null references private.vet_providers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  asked_by text not null check (asked_by in ('veterinario', 'clinica')),
  created_at timestamptz not null default now(),
  unique (vet_id, clinic_id)
);
create index vet_links_clinic_ix on private.vet_links (clinic_id);
create table private.vet_hours (              -- horario semanal, separado por lugar
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references private.vet_providers(id) on delete cascade,
  mode text not null check (mode in ('domicilio', 'clinica')),
  clinic_id uuid references private.vet_providers(id) on delete cascade,  -- solo si un veterinario atiende en esa clínica
  weekday int not null check (weekday between 1 and 7),                   -- 1 = lunes
  starts time not null, ends time not null,
  minutes int not null check (minutes in (15, 20, 30, 45, 60, 90, 120)),
  check (ends > starts), check (clinic_id is null or mode = 'clinica')
);
create index vet_hours_provider_ix on private.vet_hours (provider_id, mode, clinic_id);
create index vet_hours_clinic_ix on private.vet_hours (clinic_id);
create table private.vet_blocks (             -- días u horas en que no se atiende, o un box ocupado por fuera
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references private.vet_providers(id) on delete cascade,
  box int check (box between 1 and 20),       -- null = todo
  during tstzrange not null check (not isempty(during) and not lower_inf(during) and not upper_inf(during))
);
create index vet_blocks_ix on private.vet_blocks using gist (provider_id, during);
create table private.vet_appointments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default private.random_code('VET-'),
  customer_user_id uuid references auth.users(id) on delete set null,
  vet_id uuid references private.vet_providers(id) on delete cascade,     -- null: atiende el equipo de la clínica
  clinic_id uuid references private.vet_providers(id) on delete cascade,  -- null: veterinario a domicilio
  mode text not null check (mode in ('domicilio', 'clinica')),
  service text not null check (char_length(service) between 2 and 120),
  during tstzrange not null check (not isempty(during) and not lower_inf(during) and not upper_inf(during)),
  box int check (box between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined', 'cancelled', 'expired')),
  customer_ok boolean not null default true, vet_ok boolean not null default false, clinic_ok boolean not null default false,
  rev int not null default 1,                 -- sube cada vez que cambia la hora: nadie confirma una hora que ya cambió
  moved_by text check (moved_by in ('veterinario', 'clinica')),
  closed_by text check (closed_by in ('cliente', 'veterinario', 'clinica', 'plazo')),
  reason text check (char_length(reason) <= 300),
  answer_by timestamptz not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (vet_id is not null or clinic_id is not null),
  check (mode = 'domicilio' or clinic_id is not null),
  check (mode = 'clinica' or vet_id is null or clinic_id is null),
  check (status <> 'confirmed' or (customer_ok and (vet_id is null or vet_ok) and (clinic_id is null or clinic_ok))),
  -- La base rechaza que dos personas tomen la misma hora, aunque aprieten a la vez:
  constraint vet_appointments_vet_free exclude using gist (vet_id with =, during with &&)
    where (vet_id is not null and status in ('pending', 'confirmed')),
  constraint vet_appointments_box_free exclude using gist (clinic_id with =, box with =, during with &&)
    where (box is not null and status in ('pending', 'confirmed')),
  constraint vet_appointments_visit_free exclude using gist (clinic_id with =, during with &&)
    where (mode = 'domicilio' and clinic_id is not null and status in ('pending', 'confirmed'))
);
create index vet_appointments_customer_ix on private.vet_appointments (customer_user_id, created_at desc);
create index vet_appointments_vet_ix on private.vet_appointments (vet_id);
create index vet_appointments_clinic_ix on private.vet_appointments using gist (clinic_id, during);
create index vet_appointments_pending_ix on private.vet_appointments (answer_by) where status = 'pending';
create table private.vet_appointment_details (  -- lo delicado va aparte
  appointment_id uuid primary key references private.vet_appointments(id) on delete cascade,
  customer_name text check (char_length(customer_name) <= 120),
  phone text not null check (char_length(phone) between 8 and 30),
  sector text check (char_length(sector) <= 60),
  address text check (char_length(address) between 5 and 200),
  pet_name text not null check (char_length(pet_name) between 1 and 60),
  pet_species text not null check (char_length(pet_species) between 2 and 40),
  notes text check (char_length(notes) <= 400)
);
create table private.vet_mails (              -- a quién se le avisa qué (la cola de correos apunta aquí)
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('cliente', 'veterinario', 'clinica')),
  event text not null check (event in ('request', 'moved', 'confirmed', 'declined', 'cancelled', 'expired', 'link_ask', 'link_ok')),
  appointment_id uuid references private.vet_appointments(id) on delete cascade,
  link_id uuid references private.vet_links(id) on delete cascade,
  rev int, created_at timestamptz not null default now()
);
create index vet_mails_appointment_ix on private.vet_mails (appointment_id);
create index vet_mails_link_ix on private.vet_mails (link_id);
create index vet_mails_user_ix on private.vet_mails (user_id);
do $$ declare t text; begin
  foreach t in array array['vet_agenda','vet_links','vet_hours','vet_blocks','vet_appointments','vet_appointment_details','vet_mails'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop; end $$;
create trigger touch_updated_at before update on private.vet_appointments
  for each row execute function private.touch_updated_at();

-- 2. Piezas internas ------------------------------------------------------------
create function private.my_vet_id(p_kind text) returns uuid
language sql stable security definer set search_path to '' as $$
  select v.id from private.vet_providers v where v.user_id = (select auth.uid()) and v.kind = p_kind $$;

create function private.vet_when(p_at timestamptz) returns text
language sql stable set search_path to '' as $$
  select (array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[extract(isodow from l)::int] || ' ' || extract(day from l)::int || ' de ' ||
         (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from l)::int] ||
         ', ' || to_char(l, 'HH24:MI') from (select p_at at time zone 'America/Santiago' as l) x $$;

-- Un lugar donde se puede pedir hora: veterinario a domicilio, veterinario en una clínica,
-- equipo de una clínica, o clínica a domicilio. Solo fichas aprobadas y vínculos aceptados.
create function private.vet_offer_ok(p_vet uuid, p_clinic uuid, p_mode text) returns boolean
language sql stable security definer set search_path to '' as $$
  select case
    when p_mode = 'domicilio' and p_vet is not null and p_clinic is null then
      exists (select 1 from private.vet_providers v where v.id = p_vet and v.kind = 'veterinario' and v.status = 'approved')
    when p_mode = 'domicilio' and p_vet is null and p_clinic is not null then
      exists (select 1 from private.vet_providers c where c.id = p_clinic and c.kind = 'clinica' and c.status = 'approved' and c.home_visits)
    when p_mode = 'clinica' and p_vet is null and p_clinic is not null then
      exists (select 1 from private.vet_providers c where c.id = p_clinic and c.kind = 'clinica' and c.status = 'approved')
    when p_mode = 'clinica' and p_vet is not null and p_clinic is not null then
      exists (select 1 from private.vet_links l join private.vet_providers v on v.id = l.vet_id join private.vet_providers c on c.id = l.clinic_id
               where l.vet_id = p_vet and l.clinic_id = p_clinic and l.status = 'active' and v.status = 'approved' and c.status = 'approved')
    else false end $$;

-- Primer box libre de la clínica en ese rato; null si no queda ninguno.
create function private.vet_free_box(p_clinic uuid, p_during tstzrange, p_except uuid default null) returns int
language sql stable security definer set search_path to '' as $$
  select min(b) from generate_series(1, coalesce((select a.boxes from private.vet_agenda a where a.provider_id = p_clinic), 1)) b
   where not exists (select 1 from private.vet_blocks k where k.provider_id = p_clinic and k.during && p_during and (k.box is null or k.box = b))
     and not exists (select 1 from private.vet_appointments x where x.clinic_id = p_clinic and x.box = b and x.during && p_during
                        and x.status in ('pending', 'confirmed') and x.id is distinct from p_except) $$;

-- Horas libres de un lugar. Nunca dice quién tiene las tomadas.
create function private.vet_slots(p_vet uuid, p_clinic uuid, p_mode text, p_from date, p_to date, p_except uuid default null)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path to '' as $$
  with h as (
    select distinct (d::date + g.t) at time zone 'America/Santiago' as s, h.minutes
      from generate_series(greatest(p_from, (now() at time zone 'America/Santiago')::date)::timestamp,
                           least(p_to, (now() at time zone 'America/Santiago')::date + 60)::timestamp, interval '1 day') d
      join private.vet_hours h on h.weekday = extract(isodow from d)::int and h.mode = p_mode and h.provider_id = coalesce(p_vet, p_clinic)
       and h.clinic_id is not distinct from (case when p_vet is not null then p_clinic end)
      cross join lateral (select h.starts + make_interval(mins => n * h.minutes) as t
                            from generate_series(0, (extract(epoch from h.ends - h.starts) / 60 / h.minutes)::int - 1) n) g
     where private.vet_offer_ok(p_vet, p_clinic, p_mode) and g.t + make_interval(mins => h.minutes) <= h.ends),
  r as (select s, s + make_interval(mins => minutes) as e, tstzrange(s, s + make_interval(mins => minutes)) as w from h where s >= now() + interval '4 hours')
  select r.s, r.e from r
   where not exists (select 1 from private.vet_appointments x where x.vet_id = p_vet and x.during && r.w
                        and (x.status = 'confirmed' or x.status = 'pending' and x.answer_by > now()) and x.id is distinct from p_except)
     and not exists (select 1 from private.vet_blocks k where k.provider_id = p_vet and k.during && r.w)
     and case when p_mode = 'clinica' then
           -- Boxes libres menos las solicitudes que todavía no tienen box asignado.
           (select count(*) from generate_series(1, coalesce((select a.boxes from private.vet_agenda a where a.provider_id = p_clinic), 1)) b
             where not exists (select 1 from private.vet_blocks k where k.provider_id = p_clinic and k.during && r.w and (k.box is null or k.box = b))
               and not exists (select 1 from private.vet_appointments x where x.clinic_id = p_clinic and x.box = b and x.during && r.w
                                  and (x.status = 'confirmed' or x.status = 'pending' and x.answer_by > now()) and x.id is distinct from p_except))
           > (select count(*) from private.vet_appointments x where x.clinic_id = p_clinic and x.mode = 'clinica' and x.box is null and x.during && r.w
                 and x.status = 'pending' and x.answer_by > now() and x.id is distinct from p_except)
         when p_clinic is not null then
           not exists (select 1 from private.vet_appointments x where x.clinic_id = p_clinic and x.mode = 'domicilio' and x.during && r.w
                          and (x.status = 'confirmed' or x.status = 'pending' and x.answer_by > now()) and x.id is distinct from p_except)
           and not exists (select 1 from private.vet_blocks k where k.provider_id = p_clinic and k.box is null and k.during && r.w)
         else true end
   order by r.s $$;

create function private.vet_answer_by(p_start timestamptz) returns timestamptz
language sql stable set search_path to '' as $$ select least(now() + interval '24 hours', p_start - interval '2 hours') $$;

-- Deja avisos para las partes de una hora. Si médico y clínica son la misma cuenta, uno solo.
create function private.vet_tell(a private.vet_appointments, p_event text, p_except text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare r record; v_id uuid;
begin
  for r in select distinct on (x.uid) x.uid, x.role from (
      select a.customer_user_id as uid, 'cliente' as role, 1 as o
      union all select (select v.user_id from private.vet_providers v where v.id = a.vet_id), 'veterinario', 2
      union all select (select v.user_id from private.vet_providers v where v.id = a.clinic_id), 'clinica', 3) x
     where x.uid is not null and x.role is distinct from p_except
       and (p_except is null or p_except = 'cliente' or x.role = 'cliente'
            or x.uid is distinct from (select v.user_id from private.vet_providers v where v.id = case p_except when 'veterinario' then a.vet_id else a.clinic_id end))
     order by x.uid, x.o loop
    insert into private.vet_mails (user_id, role, event, appointment_id, rev) values (r.uid, r.role, p_event, a.id, a.rev) returning id into v_id;
    perform private.queue_admin_email('vet_agenda', v_id);
  end loop;
exception when others then
  raise warning 'Paw Mart: aviso de agenda omitido: %', sqlerrm;
end $$;

-- Vence lo que nadie respondió a tiempo y borra los datos delicados de citas antiguas.
-- La corre pg_cron cada 10 minutos; las pantallas ya tratan como libre una hora vencida.
create function private.vet_agenda_tick() returns void
language plpgsql security definer set search_path to '' as $$
declare a private.vet_appointments;
begin
  for a in update private.vet_appointments set status = 'expired', closed_by = 'plazo' where status = 'pending' and answer_by <= now() returning * loop
    perform private.vet_tell(a, 'expired');
  end loop;
  delete from private.vet_appointment_details d using private.vet_appointments x
   where x.id = d.appointment_id and upper(x.during) < now() - interval '90 days';
end $$;

-- Lo que ve cada parte. p_role decide; nunca se mezcla lo de una con lo de otra.
create function private.vet_appointment_json(a private.vet_appointments, p_role text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare r jsonb; d private.vet_appointment_details; v private.vet_providers; c private.vet_providers; v_same boolean;
begin
  select * into v from private.vet_providers where id = a.vet_id;
  select * into c from private.vet_providers where id = a.clinic_id;
  select * into d from private.vet_appointment_details where appointment_id = a.id;
  v_same := v.user_id is not distinct from c.user_id;
  r := jsonb_build_object('id', a.id, 'code', a.code, 'rev', a.rev, 'mode', a.mode, 'service', a.service,
    'status', case when a.status = 'pending' and a.answer_by <= now() then 'expired' else a.status end,
    'starts_at', lower(a.during), 'ends_at', upper(a.during), 'answer_by', a.answer_by, 'past', upper(a.during) < now(),
    'vet_id', a.vet_id, 'clinic_id', a.clinic_id, 'vet_name', v.display_name, 'clinic_name', c.display_name,
    'clinic_address', case when a.mode = 'clinica' then c.address end, 'moved_by', a.moved_by, 'closed_by', a.closed_by, 'reason', a.reason,
    'customer_ok', a.customer_ok, 'vet_ok', case when a.vet_id is not null then a.vet_ok end, 'clinic_ok', case when a.clinic_id is not null then a.clinic_ok end,
    'same_owner', v_same, 'pet_species', d.pet_species, 'notes', d.notes, 'sector', d.sector);
  if p_role = 'cliente' then
    return r || jsonb_build_object('pet_name', d.pet_name, 'phone', d.phone, 'address', d.address,
      -- El teléfono de quien atiende llega al cliente solo con la hora confirmada.
      'contact_phone', case when a.status = 'confirmed' then coalesce(c.phone, v.phone) end);
  end if;
  if p_role = 'clinica' then r := r || jsonb_build_object('box', a.box); end if;
  if a.status = 'confirmed' then
    r := r || jsonb_build_object('pet_name', d.pet_name, 'phone', d.phone, 'customer_name', d.customer_name,
      'address', case when a.mode = 'domicilio' then d.address end);
  end if;
  return r;
end $$;

-- 3. Tienda ----------------------------------------------------------------------
create function public.list_vet_slots(p_vet uuid, p_clinic uuid, p_mode text, p_from date default null, p_days int default 14) returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('s', x.starts_at, 'e', x.ends_at) order by x.starts_at), '[]'::jsonb)
    from private.vet_slots(p_vet, p_clinic, p_mode, coalesce(p_from, (now() at time zone 'America/Santiago')::date),
           coalesce(p_from, (now() at time zone 'America/Santiago')::date) + least(greatest(coalesce(p_days, 14), 1), 31) - 1) x $$;

create function public.request_vet_appointment(p_data jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_vet uuid := nullif(p_data->>'vet_id', '')::uuid; v_clinic uuid := nullif(p_data->>'clinic_id', '')::uuid;
        v_mode text := p_data->>'mode'; v_start timestamptz := (p_data->>'starts_at')::timestamptz; v_end timestamptz; v_day date;
        v_zones text[]; a private.vet_appointments;
begin
  if v_uid is null then raise exception 'Entra a tu cuenta para pedir la hora.'; end if;
  if coalesce(char_length(trim(p_data->>'pet_name')), 0) not between 1 and 60 or coalesce(char_length(trim(p_data->>'pet_species')), 0) not between 2 and 40 then
    raise exception 'Escribe el nombre y la especie de tu mascota.'; end if;
  if coalesce(char_length(trim(p_data->>'phone')), 0) not between 8 and 30 then raise exception 'Escribe un teléfono para que puedan llamarte.'; end if;
  if coalesce(char_length(trim(p_data->>'service')), 0) not between 2 and 120 then raise exception 'Elige el motivo.'; end if;
  if char_length(p_data->>'notes') > 400 then raise exception 'El detalle puede tener hasta 400 letras.'; end if;
  if v_mode = 'domicilio' then
    select zones into v_zones from private.vet_providers where id = coalesce(v_vet, v_clinic);
    if coalesce(char_length(trim(p_data->>'address')), 0) not between 5 and 200 then raise exception 'Escribe la dirección de la visita.'; end if;
    if p_data->>'sector' is null or not (p_data->>'sector' = any (v_zones) or 'Todo Talca' = any (v_zones) and p_data->>'sector' = any (private.vet_zone_list())) then
      raise exception 'Elige un sector donde atienden.'; end if;
  end if;
  if exists (select 1 from private.vet_providers v where v.id in (v_vet, v_clinic) and v.user_id = v_uid) then raise exception 'No puedes pedirte una hora a ti mismo.'; end if;
  -- Turno: las solicitudes al mismo médico o clínica se revisan de a una.
  perform 1 from private.vet_providers v where v.id in (v_vet, v_clinic) order by v.id for update;
  update private.vet_appointments set status = 'expired', closed_by = 'plazo' where status = 'pending' and answer_by <= now() and (vet_id = v_vet or clinic_id = v_clinic);
  if (select count(*) from private.vet_appointments x where x.customer_user_id = v_uid and x.status = 'pending' and x.answer_by > now()) >= 5 then
    raise exception 'Tienes 5 solicitudes sin respuesta. Espera o cancela alguna antes de pedir otra.'; end if;
  v_day := (v_start at time zone 'America/Santiago')::date;
  select s.ends_at into v_end from private.vet_slots(v_vet, v_clinic, v_mode, v_day, v_day) s where s.starts_at = v_start limit 1;
  if v_end is null then raise exception 'Esa hora ya no está disponible. Elige otra.'; end if;
  insert into private.vet_appointments (customer_user_id, vet_id, clinic_id, mode, service, during, answer_by)
  values (v_uid, v_vet, v_clinic, v_mode, trim(p_data->>'service'), tstzrange(v_start, v_end), private.vet_answer_by(v_start)) returning * into a;
  insert into private.vet_appointment_details (appointment_id, customer_name, phone, sector, address, pet_name, pet_species, notes)
  values (a.id, (select left(c.full_name, 120) from private.customers c where c.user_id = v_uid), trim(p_data->>'phone'),
          case when v_mode = 'domicilio' then p_data->>'sector' end, case when v_mode = 'domicilio' then trim(p_data->>'address') end,
          trim(p_data->>'pet_name'), trim(p_data->>'pet_species'), nullif(trim(p_data->>'notes'), ''));
  perform private.vet_tell(a, 'request', 'cliente');
  return private.vet_appointment_json(a, 'cliente');
exception when exclusion_violation then raise exception 'Esa hora se acaba de tomar. Elige otra.';
end $$;

create function public.list_my_vet_appointments() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(private.vet_appointment_json(a, 'cliente') order by lower(a.during) desc), '[]'::jsonb)
    from (select * from private.vet_appointments x where x.customer_user_id = (select auth.uid()) order by lower(x.during) desc limit 60) a $$;

-- 4. Responder: una sola puerta para las tres partes ------------------------------
create function public.answer_vet_appointment(p_id uuid, p_as text, p_action text, p_rev int, p_start timestamptz default null, p_box int default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); a private.vet_appointments; v_vet uuid; v_clinic uuid; v_end timestamptz; v_day date; v_same boolean;
        v_reason text := nullif(trim(coalesce(p_reason, '')), ''); v_box int; v_event text;
begin
  select * into a from private.vet_appointments where id = p_id;
  select user_id into v_vet from private.vet_providers where id = a.vet_id;
  select user_id into v_clinic from private.vet_providers where id = a.clinic_id;
  if v_uid is null or a.id is null or v_uid is distinct from (case p_as when 'cliente' then a.customer_user_id when 'veterinario' then v_vet when 'clinica' then v_clinic end) then
    raise exception 'No encontramos esa hora en tu cuenta.'; end if;
  perform 1 from private.vet_providers v where v.id in (a.vet_id, a.clinic_id) order by v.id for update;
  select * into a from private.vet_appointments where id = p_id for update;
  v_same := coalesce(v_vet = v_clinic, false);
  if a.status not in ('pending', 'confirmed') then raise exception 'Esa hora ya se cerró.'; end if;
  if p_rev is distinct from a.rev then raise exception 'La hora cambió hace un momento. Revísala otra vez antes de responder.'; end if;
  if a.status = 'pending' and a.answer_by <= now() then raise exception 'Se pasó el plazo para responder y la hora quedó libre.'; end if;
  if lower(a.during) <= now() then raise exception 'Esa hora ya pasó.'; end if;
  if char_length(v_reason) > 300 then raise exception 'El mensaje puede tener hasta 300 letras.'; end if;

  if p_action = 'accept' then
    if a.status <> 'pending' then return private.vet_appointment_json(a, p_as); end if;
    -- La clínica confirma con un box: el que eligió o el primero libre.
    if a.mode = 'clinica' and (p_as = 'clinica' or v_same and p_as = 'veterinario') then
      if p_box is not null then
        if p_box < 1 or p_box > coalesce((select g.boxes from private.vet_agenda g where g.provider_id = a.clinic_id), 1)
           or exists (select 1 from private.vet_blocks k where k.provider_id = a.clinic_id and k.during && a.during and (k.box is null or k.box = p_box)) then
          raise exception 'Ese box no está disponible a esa hora.'; end if;
        v_box := p_box;
      else
        v_box := private.vet_free_box(a.clinic_id, a.during, a.id);
        if v_box is null then raise exception 'No queda un box libre a esa hora. Propón otra hora o libera un box.'; end if;
      end if;
    end if;
    update private.vet_appointments x set
        customer_ok = x.customer_ok or p_as = 'cliente',
        vet_ok = x.vet_ok or x.vet_id is not null and (p_as = 'veterinario' or v_same and p_as = 'clinica'),
        clinic_ok = x.clinic_ok or x.clinic_id is not null and (p_as = 'clinica' or v_same and p_as = 'veterinario'),
        box = coalesce(v_box, x.box)
      where x.id = a.id returning * into a;
    if a.customer_ok and (a.vet_id is null or a.vet_ok) and (a.clinic_id is null or a.clinic_ok) then
      update private.vet_appointments set status = 'confirmed' where id = a.id returning * into a;
      v_event := 'confirmed';
    end if;
  elsif p_action = 'propose' then
    if p_as = 'cliente' then raise exception 'Cancela esta solicitud y pide otra hora.'; end if;
    v_day := (p_start at time zone 'America/Santiago')::date;
    if p_start = lower(a.during) then raise exception 'Elige una hora distinta.'; end if;
    select s.ends_at into v_end from private.vet_slots(a.vet_id, a.clinic_id, a.mode, v_day, v_day, a.id) s where s.starts_at = p_start limit 1;
    if v_end is null then raise exception 'Esa hora ya no está disponible. Elige otra.'; end if;
    if a.mode = 'clinica' and (p_as = 'clinica' or v_same) then v_box := private.vet_free_box(a.clinic_id, tstzrange(p_start, v_end), a.id); end if;
    -- Hora nueva: confirma quien la propone y los demás vuelven a responder.
    update private.vet_appointments x set during = tstzrange(p_start, v_end), status = 'pending', rev = x.rev + 1, moved_by = p_as, reason = v_reason, box = v_box,
        customer_ok = false, vet_ok = x.vet_id is not null and (p_as = 'veterinario' or v_same), clinic_ok = x.clinic_id is not null and (p_as = 'clinica' or v_same),
        answer_by = private.vet_answer_by(p_start)
      where x.id = a.id returning * into a;
    v_event := 'moved';
  elsif p_action = 'decline' then
    if p_as <> 'cliente' and v_reason is null then raise exception 'Escribe el motivo: el cliente lo verá.'; end if;
    update private.vet_appointments set status = case when a.status = 'confirmed' or p_as = 'cliente' then 'cancelled' else 'declined' end, closed_by = p_as, reason = v_reason
      where id = a.id returning * into a;
    v_event := a.status;
  else raise exception 'Respuesta no válida.'; end if;

  if v_event is not null then perform private.vet_tell(a, v_event, case when v_event = 'confirmed' then null else p_as end); end if;
  return private.vet_appointment_json(a, p_as);
exception when exclusion_violation then raise exception 'Esa hora o ese box se acaba de ocupar. Elige otro.';
end $$;

-- 5. Panel del veterinario y de la clínica ------------------------------------------
create function public.get_my_vet_agenda(p_kind text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id(p_kind); v private.vet_providers; v_clinic boolean := p_kind = 'clinica';
begin
  if v_me is null then return null; end if;
  select * into v from private.vet_providers where id = v_me;
  return jsonb_build_object('id', v_me, 'approved', v.status = 'approved', 'home', not v_clinic or v.home_visits,
    'boxes', case when v_clinic then coalesce((select a.boxes from private.vet_agenda a where a.provider_id = v_me), 1) end,
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('mode', h.mode, 'clinic_id', h.clinic_id, 'weekday', h.weekday, 'starts', to_char(h.starts, 'HH24:MI'),
                'ends', to_char(h.ends, 'HH24:MI'), 'minutes', h.minutes) order by h.weekday, h.starts), '[]'::jsonb) from private.vet_hours h where h.provider_id = v_me),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'other_id', o.id, 'name', o.display_name, 'address', o.address, 'specs', o.specs, 'status', l.status,
                'mine', l.asked_by = p_kind, 'ok', o.status = 'approved') order by o.display_name), '[]'::jsonb)
              from private.vet_links l join private.vet_providers o on o.id = case when v_clinic then l.vet_id else l.clinic_id end
             where v_me = case when v_clinic then l.clinic_id else l.vet_id end),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'box', k.box, 's', lower(k.during), 'e', upper(k.during)) order by lower(k.during)), '[]'::jsonb)
               from private.vet_blocks k where k.provider_id = v_me and upper(k.during) > now()),
    'appointments', (select coalesce(jsonb_agg(private.vet_appointment_json(a, p_kind) order by lower(a.during)), '[]'::jsonb)
                     from private.vet_appointments a where (case when v_clinic then a.clinic_id else a.vet_id end) = v_me and upper(a.during) > now() - interval '30 days'));
end $$;

create function public.save_my_vet_hours(p_kind text, p_mode text, p_clinic uuid, p_minutes int, p_hours jsonb) returns void
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id(p_kind); x record; v_d int := 0; v_e time;
begin
  if v_me is null then raise exception 'Primero completa tu inscripción.'; end if;
  if p_kind = 'clinica' then p_clinic := null; end if;
  if p_kind = 'veterinario' and (p_mode = 'clinica') <> (p_clinic is not null) then raise exception 'Elige la clínica.'; end if;
  if p_mode is null or not private.vet_offer_ok(case when p_kind = 'veterinario' then v_me end, case when p_kind = 'clinica' then v_me else p_clinic end, p_mode) then
    raise exception 'Ese lugar todavía no está activo.'; end if;
  if p_minutes is null or p_minutes not in (15, 20, 30, 45, 60, 90, 120) then raise exception 'Elige cuánto dura cada hora.'; end if;
  if jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 42 then raise exception 'Revisa los horarios.'; end if;
  perform 1 from private.vet_providers where id = v_me for update;
  delete from private.vet_hours h where h.provider_id = v_me and h.mode = p_mode and h.clinic_id is not distinct from p_clinic;
  for x in select (j->>'weekday')::int d, (j->>'starts')::time s, (j->>'ends')::time e from jsonb_array_elements(p_hours) j order by 1, 2 loop
    if x.e <= x.s or x.e - x.s < make_interval(mins => p_minutes) then raise exception 'La hora de término debe ser después del inicio, con espacio para al menos una atención.'; end if;
    if v_d = x.d and x.s < v_e then raise exception 'Dos horarios del mismo día se topan. Une o corrige uno.'; end if;
    insert into private.vet_hours (provider_id, mode, clinic_id, weekday, starts, ends, minutes) values (v_me, p_mode, p_clinic, x.d, x.s, x.e, p_minutes);
    v_d := x.d; v_e := x.e;
  end loop;
end $$;

create function public.save_my_vet_boxes(p_boxes int) returns void
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id('clinica');
begin
  if v_me is null then raise exception 'Primero completa la inscripción de tu clínica.'; end if;
  if p_boxes is null or p_boxes not between 1 and 20 then raise exception 'Escribe entre 1 y 20 box.'; end if;
  perform 1 from private.vet_providers where id = v_me for update;
  if exists (select 1 from private.vet_appointments a where a.clinic_id = v_me and a.box > p_boxes and a.status in ('pending', 'confirmed') and upper(a.during) > now()) then
    raise exception 'Hay horas confirmadas en los box que quieres quitar.'; end if;
  insert into private.vet_agenda (provider_id, boxes) values (v_me, p_boxes) on conflict (provider_id) do update set boxes = excluded.boxes;
end $$;

-- Fechas y horas en hora de Chile. Sin horas = todo el día.
create function public.add_my_vet_block(p_kind text, p_day date, p_from time default null, p_to time default null, p_box int default null) returns void
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id(p_kind); v_r tstzrange;
begin
  if v_me is null then raise exception 'Primero completa tu inscripción.'; end if;
  if p_day is null or p_day < (now() at time zone 'America/Santiago')::date or p_day > current_date + 400 then raise exception 'Elige una fecha desde hoy.'; end if;
  if (p_from is null) <> (p_to is null) or p_to <= p_from then raise exception 'La hora de término debe ser después del inicio.'; end if;
  v_r := tstzrange((p_day + coalesce(p_from, time '00:00')) at time zone 'America/Santiago',
                   case when p_to is null then ((p_day + 1)::timestamp) at time zone 'America/Santiago' else (p_day + p_to) at time zone 'America/Santiago' end);
  if p_kind <> 'clinica' then p_box := null; end if;
  if p_box not between 1 and coalesce((select a.boxes from private.vet_agenda a where a.provider_id = v_me), 1) then raise exception 'Ese box no existe.'; end if;
  perform 1 from private.vet_providers where id = v_me for update;
  if (select count(*) from private.vet_blocks k where k.provider_id = v_me and upper(k.during) > now()) >= 200 then raise exception 'Tienes demasiados bloqueos. Quita alguno.'; end if;
  if exists (select 1 from private.vet_appointments a where a.during && v_r and a.status = 'confirmed'
               and (a.vet_id = v_me or a.clinic_id = v_me and (p_box is null or a.box = p_box))) then
    raise exception 'Tienes una hora confirmada en ese rato. Cancélala primero o cambia el bloqueo.'; end if;
  insert into private.vet_blocks (provider_id, box, during) values (v_me, p_box, v_r);
end $$;
create function public.remove_my_vet_block(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  delete from private.vet_blocks k using private.vet_providers v where k.id = p_id and v.id = k.provider_id and v.user_id = (select auth.uid()) $$;

-- Vínculo: 'ask' lo pide, 'accept' lo acepta la otra parte, 'end' lo termina cualquiera.
create function public.set_my_vet_link(p_kind text, p_other uuid, p_action text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id(p_kind); v_vet uuid; v_clinic uuid; l private.vet_links; o private.vet_providers; v_mail uuid; v_same boolean;
begin
  if v_me is null then raise exception 'Primero completa tu inscripción.'; end if;
  select * into o from private.vet_providers where id = p_other and kind = case p_kind when 'clinica' then 'veterinario' else 'clinica' end;
  if o.id is null then raise exception 'No encontramos esa ficha.'; end if;
  v_vet := case when p_kind = 'clinica' then p_other else v_me end; v_clinic := case when p_kind = 'clinica' then v_me else p_other end;
  perform 1 from private.vet_providers v where v.id in (v_vet, v_clinic) order by v.id for update;
  select * into l from private.vet_links where vet_id = v_vet and clinic_id = v_clinic;
  v_same := o.user_id = (select auth.uid());
  if p_action = 'ask' then
    if l.id is not null then raise exception 'Ya hay una invitación o un vínculo con esa ficha.'; end if;
    if o.status <> 'approved' or not exists (select 1 from private.vet_providers v where v.id = v_me and v.status = 'approved') then
      raise exception 'Las dos fichas deben estar aprobadas por Paw Mart.'; end if;
    if (select count(*) from private.vet_links k where k.asked_by = p_kind and k.status = 'pending' and v_me = (case when p_kind = 'clinica' then k.clinic_id else k.vet_id end)) >= 20 then
      raise exception 'Tienes muchas invitaciones sin respuesta. Espera a que respondan.'; end if;
    insert into private.vet_links (vet_id, clinic_id, asked_by, status) values (v_vet, v_clinic, p_kind, case when v_same then 'active' else 'pending' end) returning * into l;
    if v_same then return; end if;
  elsif p_action = 'accept' then
    if l.id is null or l.status <> 'pending' or l.asked_by = p_kind then raise exception 'No hay una invitación por aceptar.'; end if;
    update private.vet_links set status = 'active' where id = l.id;
  elsif p_action = 'end' then
    if l.id is null then return; end if;
    if exists (select 1 from private.vet_appointments a where a.vet_id = v_vet and a.clinic_id = v_clinic and lower(a.during) > now()
                 and (a.status = 'confirmed' or a.status = 'pending' and a.answer_by > now())) then
      raise exception 'Hay horas por atender en ese lugar. Cancélalas primero.'; end if;
    delete from private.vet_hours h where h.provider_id = v_vet and h.clinic_id = v_clinic;
    delete from private.vet_links where id = l.id;
    return;
  else raise exception 'Acción no válida.'; end if;
  insert into private.vet_mails (user_id, role, event, link_id)
  values (o.user_id, o.kind, case p_action when 'ask' then 'link_ask' else 'link_ok' end, l.id) returning id into v_mail;
  perform private.queue_admin_email('vet_agenda', v_mail);
end $$;

-- 6. Correos -------------------------------------------------------------------------
alter table private.admin_email_outbox drop constraint admin_email_outbox_event_check;
alter table private.admin_email_outbox add constraint admin_email_outbox_event_check check (event = any (array[
  'new_order', 'claim_new', 'claim_escalated', 'product_pending', 'seller_application', 'seller_verification',
  'seller_next_step', 'receipt_upload', 'buyer_message', 'test',
  'vet_application', 'vet_corrected', 'vet_approved', 'vet_needs_info', 'vet_rejected', 'vet_suspended', 'vet_agenda']));

-- Sin dirección, teléfono ni nombre de la mascota: eso se ve solo dentro de la cuenta.
create function private.vet_agenda_email(p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare m private.vet_mails; a private.vet_appointments; l private.vet_links; v private.vet_providers; c private.vet_providers; d private.vet_appointment_details;
        v_email text; v_cli boolean; v_when text; v_who text; t text; i text; o text; b text; v_rows jsonb := '[]'::jsonb; v_quote text; v_by text;
begin
  select * into m from private.vet_mails where id = p_ref;
  select lower(u.email) into v_email from auth.users u where u.id = m.user_id;
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_email like '%@pawmart.invalid' then return null; end if;
  if m.link_id is not null then
    select * into l from private.vet_links where id = m.link_id;
    if l.id is null or (m.event = 'link_ask') <> (l.status = 'pending') then return null; end if;
    select * into v from private.vet_providers where id = l.vet_id; select * into c from private.vet_providers where id = l.clinic_id;
    v_who := case when m.role = 'clinica' then v.display_name else c.display_name end;
    if m.event = 'link_ask' then
      t := case when m.role = 'clinica' then 'Un veterinario quiere atender en tu clínica' else 'Una clínica quiere que atiendas ahí' end;
      i := '«' || v_who || '» te pidió trabajar juntos en Paw Mart.'; o := 'Si aceptas, cada hora que pida un cliente la confirman los dos.'; b := 'Responder en mi panel';
    else
      t := 'Ya atienden juntos en Paw Mart'; i := '«' || v_who || '» aceptó.'; b := 'Ver mi panel';
      o := case when m.role = 'clinica' then 'Cuando marque sus horas, los clientes podrán pedirlas en tu clínica.' else 'Marca en tu panel las horas que atiendes en ese lugar.' end;
    end if;
    return jsonb_build_object('audience', 'vet', 'page', 'vet', 'to', v_email, 'subject', t, 'title', t, 'intro', i, 'quote', null, 'outro', o, 'button', b, 'rows', v_rows);
  end if;
  select * into a from private.vet_appointments where id = m.appointment_id;
  -- Si la hora ya cambió de nuevo, el correo viejo no se envía.
  if a.id is null or a.rev is distinct from m.rev or (m.event in ('request', 'moved') and a.status <> 'pending') or (m.event not in ('request', 'moved') and a.status <> m.event) then return null; end if;
  select * into v from private.vet_providers where id = a.vet_id; select * into c from private.vet_providers where id = a.clinic_id;
  select * into d from private.vet_appointment_details where appointment_id = a.id;
  v_cli := m.role = 'cliente'; v_when := private.vet_when(lower(a.during)); v_who := coalesce(v.display_name, c.display_name);
  v_by := case when a.status = 'pending' and m.event = 'moved' then a.moved_by else a.closed_by end;
  v_by := case v_by when 'veterinario' then v.display_name when 'clinica' then c.display_name when 'cliente' then 'El cliente' end;
  v_rows := jsonb_build_array(jsonb_build_array('Cuándo', v_when), jsonb_build_array('Con', v_who),
    jsonb_build_array('Dónde', case when a.mode = 'clinica' then c.display_name || ', ' || c.address else 'A domicilio' || coalesce(', ' || d.sector, '') end),
    jsonb_build_array('Motivo', a.service)) || case when v_cli or d.pet_species is null then '[]'::jsonb else jsonb_build_array(jsonb_build_array('Mascota', d.pet_species)) end;
  b := case when v_cli then 'Ver mis horas' else 'Ver en mi panel' end;
  if m.event = 'request' then
    t := 'Te piden una hora: ' || v_when; i := 'Un cliente de Paw Mart espera tu respuesta.'; b := 'Responder';
    o := case when a.vet_id is not null and a.clinic_id is not null then 'La hora se confirma cuando respondan el veterinario y la clínica. ' else '' end || 'Responde antes del ' || private.vet_when(a.answer_by) || '. Después de ese plazo la hora queda libre.';
  elsif m.event = 'moved' then
    t := 'Te proponen otra hora: ' || v_when; i := '«' || v_by || '» propone cambiar la hora.'; v_quote := a.reason; b := 'Responder';
    o := 'La nueva hora se confirma cuando todos la acepten. Responde antes del ' || private.vet_when(a.answer_by) || '.';
  elsif m.event = 'confirmed' then
    t := 'Hora confirmada: ' || v_when;
    i := case when v_cli then 'Tu hora está confirmada. El pago es directo a quien te atiende.' else 'La hora está confirmada. Los datos de contacto están en tu panel.' end;
  elsif m.event = 'declined' then
    t := case when v_cli then 'No pueden atenderte a esa hora' else 'La hora no se confirmó' end; i := '«' || v_by || '» no pudo confirmar.'; v_quote := a.reason;
    o := case when v_cli then 'Puedes pedir otra hora cuando quieras.' end; b := case when v_cli then 'Pedir otra hora' else b end;
  elsif m.event = 'cancelled' then
    t := 'Hora cancelada: ' || v_when; i := case when a.closed_by = 'cliente' then 'El cliente canceló.' else '«' || v_by || '» canceló la hora.' end; v_quote := a.reason;
  else
    t := case when v_cli then 'Nadie confirmó tu hora a tiempo' else 'Se venció una solicitud de hora' end;
    i := case when v_cli then 'Se cumplió el plazo sin todas las confirmaciones, así que la hora quedó sin efecto.' else 'Faltó una confirmación dentro del plazo y la hora quedó libre.' end;
    o := case when v_cli then 'Puedes pedir otra hora cuando quieras.' end; b := case when v_cli then 'Pedir otra hora' else b end;
  end if;
  return jsonb_build_object('audience', 'vet', 'page', case when v_cli then 'horas' else 'vet' end, 'to', v_email, 'subject', t, 'title', t, 'intro', i,
    'quote', v_quote, 'outro', o, 'button', b, 'rows', v_rows);
end $$;

-- 7. Funciones que ya existían: mismo texto, con lo nuevo marcado «-- AGENDA» ------------
create or replace function private.vet_email_compose(p_event text, p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v private.vet_providers; v_email text; v_clinic boolean; v_title text; v_intro text; v_outro text; v_button text := 'Ver mi panel';
begin
  select * into v from private.vet_providers where id = p_ref;
  if v.id is null then return null; end if;
  v_clinic := v.kind = 'clinica';
  if p_event in ('vet_application', 'vet_corrected') then
    if v.status <> 'submitted' then return null; end if;
    return jsonb_build_object(
      'subject', case when v_clinic then 'Clínica por revisar: ' else 'Veterinario por revisar: ' end || left(v.display_name, 80)
                 || case when p_event = 'vet_corrected' then ' (cambió sus datos)' else '' end,
      'title', case when p_event = 'vet_corrected' then 'Hay una inscripción corregida por revisar'
                    when v_clinic then 'Una clínica quiere atender en Paw Mart' else 'Un veterinario quiere atender en Paw Mart' end,
      'intro', 'Revisa su inscripción y sus documentos en el panel, en «Clínicas y Veterinarios».',
      'rows', jsonb_build_array(
        jsonb_build_array('Ficha', v.display_name),
        jsonb_build_array('Tipo', case when v_clinic then 'Clínica' else 'Veterinario' end),
        jsonb_build_array('Atiende', array_to_string(v.specs, ', '))),
      'quote', null);
  end if;
  -- Si ya cambió de estado, el correo viejo no se envía.
  if p_event <> 'vet_' || v.status then return null; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v.user_id;
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_email like '%@pawmart.invalid' then return null; end if;
  if v.status = 'approved' then
    v_title := 'Tu ficha ya está en Paw Mart';
    v_intro := 'Aprobamos la inscripción de «' || v.display_name || '». Los clientes ya pueden ver tu ficha en «Servicios veterinarios».';
    v_outro := 'Ya puedes marcar tus horas en tu panel para que los clientes las pidan.';  -- AGENDA
  elsif v.status = 'needs_info' then
    v_title := 'Falta un dato en tu inscripción';
    v_intro := 'Revisamos la inscripción de «' || v.display_name || '» y necesitamos que corrijas o agregues esto:';
    v_outro := 'Entra a tu panel, toca «Corregir y enviar» y la revisamos otra vez.';
    v_button := 'Corregir mi inscripción';
  elsif v.status = 'rejected' then
    v_title := 'No aprobamos tu inscripción';
    v_intro := 'Revisamos la inscripción de «' || v.display_name || '» y no la aprobamos por este motivo:';
  else
    v_title := 'Tu ficha está suspendida';
    v_intro := 'La ficha «' || v.display_name || '» dejó de mostrarse en Paw Mart por este motivo:';
  end if;
  return jsonb_build_object('audience', 'vet', 'to', v_email, 'subject', v_title, 'title', v_title, 'intro', v_intro,
    'quote', v.notes, 'outro', v_outro, 'button', v_button, 'rows', '[]'::jsonb);
end $$;

create or replace function public.list_vet_providers() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'home_visits', v.home_visits, 'name', v.display_name,
           'address', v.address, 'zones', v.zones, 'specs', v.specs, 'services', v.services, 'bio', v.bio,
           -- AGENDA: dónde y con quién se puede pedir hora
           'places', (select coalesce(jsonb_agg(distinct jsonb_build_object('mode', h.mode,
                        'vet_id', case when v.kind = 'veterinario' then v.id when h.clinic_id is not null then h.provider_id end,
                        'clinic_id', case when v.kind = 'clinica' then v.id else h.clinic_id end,
                        'name', o.display_name, 'address', case when v.kind = 'veterinario' then o.address end, 'specs', o.specs)), '[]'::jsonb)
                       from private.vet_hours h
                       left join private.vet_providers o on o.id = case when v.kind = 'veterinario' then h.clinic_id when h.clinic_id is not null then h.provider_id end
                      where (h.provider_id = v.id or h.clinic_id = v.id)
                        and private.vet_offer_ok(case when v.kind = 'veterinario' then v.id when h.clinic_id is not null then h.provider_id end,
                                                 case when v.kind = 'clinica' then v.id else h.clinic_id end, h.mode))) order by v.display_name), '[]'::jsonb)
    from private.vet_providers v where v.status = 'approved' $$;

CREATE OR REPLACE FUNCTION private.account_deletion_blockers(p_uid uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_out text[] := '{}'; v_n int; v_seller uuid;
begin
  if exists (select 1 from private.admin_users a where a.user_id = p_uid) then
    v_out := array_append(v_out, 'Las cuentas de administración de Paw Mart no se eliminan desde aquí.');
  end if;
  select count(*) into v_n from private.orders o where o.customer_user_id = p_uid and o.status in ('pending','paid','processing','dispatched');
  if v_n > 0 then v_out := array_append(v_out, format('Tienes %s pedido(s) en curso. Espera a que se entreguen o se cancelen.', v_n)); end if;
  select count(*) into v_n from private.claims c join private.orders o on o.id = c.order_id
   where o.customer_user_id = p_uid and private.claim_is_active(c.status);
  if v_n > 0 then v_out := array_append(v_out, format('Tienes %s reclamo(s) abierto(s) como comprador.', v_n)); end if;
  for v_seller in select s.id from private.sellers s where s.user_id = p_uid loop
    select count(distinct o.id) into v_n from private.order_items i join private.orders o on o.id = i.order_id
     where i.seller_id = v_seller and o.status in ('pending','paid','processing','dispatched');
    if v_n > 0 then v_out := array_append(v_out, format('Tu tienda tiene %s venta(s) en curso. Termina esos envíos primero.', v_n)); end if;
    select count(*) into v_n from private.claims c where c.seller_id = v_seller and private.claim_is_active(c.status);
    if v_n > 0 then v_out := array_append(v_out, format('Tu tienda tiene %s reclamo(s) abierto(s).', v_n)); end if;
  end loop;
  -- AGENDA: horas por atender, como cliente, veterinario o clínica
  select count(*) into v_n from private.vet_appointments a where upper(a.during) > now() and (a.status = 'confirmed' or a.status = 'pending' and a.answer_by > now())
     and (a.customer_user_id = p_uid or exists (select 1 from private.vet_providers v where v.user_id = p_uid and v.id in (a.vet_id, a.clinic_id)));
  if v_n > 0 then v_out := array_append(v_out, format('Tienes %s hora(s) de atención pendiente(s). Cancélalas primero para avisar a la otra persona.', v_n)); end if;
  return v_out;
end; $function$;

CREATE OR REPLACE FUNCTION public.delete_my_account(p_confirm text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_blockers text[]; v_orders int; v_seller boolean;
begin
  if v_uid is null then raise exception 'Inicia sesión para eliminar tu cuenta.'; end if;
  if upper(trim(coalesce(p_confirm, ''))) <> 'ELIMINAR' then raise exception 'Escribe ELIMINAR para confirmar.'; end if;
  v_blockers := private.account_deletion_blockers(v_uid);
  if cardinality(v_blockers) > 0 then raise exception '%', array_to_string(v_blockers, ' '); end if;

  -- Pedidos: se conservan para el historial y los documentos de los
  -- vendedores, pero sin nombre, RUT, correo, teléfono ni dirección.
  update private.orders set buyer_name = 'Cuenta eliminada', buyer_rut = null, buyer_email = null, buyer_phone = null,
         shipping_data = jsonb_strip_nulls(jsonb_build_object('region', shipping_data->>'region', 'commune', shipping_data->>'commune'))
   where customer_user_id = v_uid;
  get diagnostics v_orders = row_count;
  update private.support_tickets set contact_email = null, contact_phone = null where customer_user_id = v_uid;
  delete from private.stock_alerts where user_id = v_uid;
  delete from private.customers where user_id = v_uid;

  -- Vendedor: la tienda se cierra y sus productos se archivan. Los datos
  -- tributarios de la tienda se conservan por las ventas ya realizadas.
  v_seller := exists (select 1 from private.sellers s where s.user_id = v_uid)
              or exists (select 1 from private.seller_applications a where a.applicant_user_id = v_uid);
  update private.products set status = 'archived', is_sponsored = false
   where seller_id in (select s.id from private.sellers s where s.user_id = v_uid) and status <> 'archived';
  update private.sellers set status = 'closed' where user_id = v_uid;
  update private.seller_applications set contact_name = 'Cuenta eliminada', phone = null,
         email = 'eliminada-' || id::text || '@pawmart.invalid',
         status = case when status in ('pending','under_review') then 'rejected' else status end,
         review_notes = case when status in ('pending','under_review') then 'Cuenta eliminada por su titular.' else review_notes end
   where applicant_user_id = v_uid;

  -- AGENDA: se borran los datos que dejó al pedir horas.
  delete from private.vet_appointment_details d using private.vet_appointments a where a.id = d.appointment_id and a.customer_user_id = v_uid;
  update private.vet_appointments set customer_user_id = null where customer_user_id = v_uid;
  delete from private.vet_mails where user_id = v_uid;

  -- VET: se borran su inscripción y su ficha de veterinario o clínica.
  delete from private.vet_providers where user_id = v_uid;
  delete from private.vet_accounts where user_id = v_uid;

  -- Acceso: se quita el correo y la clave, y se cierran las sesiones.
  update auth.users set email = 'eliminada-' || v_uid::text || '@pawmart.invalid', phone = null,
         encrypted_password = '', raw_user_meta_data = '{}'::jsonb,
         banned_until = '2999-12-31 00:00:00+00', updated_at = now()
   where id = v_uid;
  delete from auth.identities where user_id = v_uid;
  delete from auth.mfa_factors where user_id = v_uid;
  delete from auth.refresh_tokens where user_id = v_uid::text;
  delete from auth.sessions where user_id = v_uid;

  insert into private.audit_log (actor_user_id, actor_email, action, entity_type, entity_id, details)
  values (v_uid, null, 'account_deleted', 'account', v_uid::text, jsonb_build_object('orders_kept', v_orders, 'seller', v_seller));
  return 'Tu cuenta fue eliminada.';
end; $function$;

CREATE OR REPLACE FUNCTION private.queue_admin_email(p_event text, p_ref uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s private.admin_email_settings; v_on boolean;
begin
  begin
    select * into s from private.admin_email_settings where id;
    if s.id is null or s.recipient is null then return; end if;
    v_on := case p_event
      when 'new_order' then s.notify_new_order
      when 'claim_new' then s.notify_claim
      when 'claim_escalated' then s.notify_claim
      when 'product_pending' then s.notify_product_pending
      when 'seller_application' then s.notify_seller_application
      when 'seller_verification' then s.notify_seller_application
      when 'seller_next_step' then s.notify_seller_next_step
      when 'receipt_upload' then s.notify_receipt_upload
      when 'buyer_message' then s.notify_buyer_message
      when 'vet_application' then s.notify_seller_application  -- VET
      when 'vet_corrected' then s.notify_seller_application
      when 'vet_approved' then true
      when 'vet_needs_info' then true
      when 'vet_rejected' then true
      when 'vet_suspended' then true
      when 'vet_agenda' then true  -- AGENDA
      when 'test' then true
      else false end;
    if not coalesce(v_on, false) then return; end if;
    if p_ref is not null and exists (
         select 1 from private.admin_email_outbox
          where event = p_event and ref_id = p_ref and created_at > now() - interval '10 minutes') then
      return;
    end if;
    insert into private.admin_email_outbox (event, ref_id) values (p_event, p_ref);
  exception when others then
    raise warning 'Paw Mart: no se pudo encolar el aviso %: %', p_event, sqlerrm;
    return;
  end;
  begin
    perform net.http_post(url := s.function_url, body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb,
                          timeout_milliseconds := 10000);
  exception when others then
    raise warning 'Paw Mart: no se pudo despertar notify-admin: %', sqlerrm;
  end;
end $function$;

CREATE OR REPLACE FUNCTION private.admin_email_claim_batch(p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s private.admin_email_settings; v_room int; v_out jsonb := '[]'::jsonb; r record; v_mail jsonb;
begin
  select * into s from private.admin_email_settings where id;
  if s.id is null or s.recipient is null then return v_out; end if;
  update private.admin_email_outbox set status = 'failed'
   where status in ('pending', 'sending') and attempts >= 3
     and (status = 'pending' or locked_at < now() - interval '10 minutes');
  v_room := s.daily_limit - (select count(*) from private.admin_email_outbox
                              where status in ('sent', 'sending')
                                and coalesce(sent_at, locked_at) >= date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago');
  if v_room <= 0 then
    update private.admin_email_outbox set status = 'skipped', last_error = 'Tope diario de correos alcanzado.'
     where status = 'pending';
    return v_out;
  end if;
  for r in
    with picked as (
      select id from private.admin_email_outbox
       where status = 'pending' or (status = 'sending' and locked_at < now() - interval '10 minutes')
       order by id limit least(greatest(p_limit, 1), v_room)
       for update skip locked)
    update private.admin_email_outbox x set status = 'sending', locked_at = now(), attempts = x.attempts + 1
      from picked where x.id = picked.id
    returning x.id, x.event, x.ref_id, x.attempts
  loop
    if r.event = 'seller_next_step' then
      v_mail := private.seller_next_step_compose(r.ref_id);
      if v_mail is null then
        update private.admin_email_outbox set status = 'skipped', last_error = 'Ya no corresponde enviarlo.' where id = r.id;
      else
        v_out := v_out || jsonb_build_array(v_mail || jsonb_build_object('id', r.id, 'attempt', r.attempts));
      end if;
    else
      v_mail := case when r.event = 'vet_agenda' then private.vet_agenda_email(r.ref_id)  -- AGENDA
                     when r.event like 'vet\_%' then private.vet_email_compose(r.event, r.ref_id)  -- VET
                     else private.admin_email_compose(r.event, r.ref_id) end;
      if v_mail is null then
        update private.admin_email_outbox set status = 'skipped', last_error = 'El registro ya no existe.' where id = r.id;
      else
        v_out := v_out || jsonb_build_array(jsonb_build_object('to', s.recipient) || v_mail || jsonb_build_object('id', r.id, 'attempt', r.attempts));  -- VET: el resultado va a la persona
      end if;
    end if;
  end loop;
  return v_out;
end $function$;

-- 8. Permisos y reloj -----------------------------------------------------------------------
revoke all on function private.my_vet_id(text), private.vet_when(timestamptz), private.vet_offer_ok(uuid, uuid, text), private.vet_free_box(uuid, tstzrange, uuid),
  private.vet_slots(uuid, uuid, text, date, date, uuid), private.vet_answer_by(timestamptz), private.vet_tell(private.vet_appointments, text, text), private.vet_agenda_tick(),
  private.vet_appointment_json(private.vet_appointments, text), private.vet_agenda_email(uuid) from public, anon, authenticated;
revoke all on function public.list_vet_slots(uuid, uuid, text, date, int), public.request_vet_appointment(jsonb), public.list_my_vet_appointments(),
  public.answer_vet_appointment(uuid, text, text, int, timestamptz, int, text), public.get_my_vet_agenda(text), public.save_my_vet_hours(text, text, uuid, int, jsonb),
  public.save_my_vet_boxes(int), public.add_my_vet_block(text, date, time, time, int), public.remove_my_vet_block(uuid), public.set_my_vet_link(text, uuid, text) from public, anon, authenticated;
grant execute on function public.list_vet_slots(uuid, uuid, text, date, int) to anon, authenticated;
grant execute on function public.request_vet_appointment(jsonb), public.list_my_vet_appointments(),
  public.answer_vet_appointment(uuid, text, text, int, timestamptz, int, text), public.get_my_vet_agenda(text), public.save_my_vet_hours(text, text, uuid, int, jsonb),
  public.save_my_vet_boxes(int), public.add_my_vet_block(text, date, time, time, int), public.remove_my_vet_block(uuid), public.set_my_vet_link(text, uuid, text) to authenticated;
select cron.schedule('paw-mart-agenda', '*/10 * * * *', 'select private.vet_agenda_tick()');
