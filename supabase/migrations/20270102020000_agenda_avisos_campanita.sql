-- Avisos de la agenda: un correo en cada paso y el mismo aviso en la campanita (pedido de Ángelo, 02-01-2027).
-- Solo agrega una columna y tipos de aviso, y repite funciones de la agenda con lo nuevo marcado «AVISOS».
-- No borra ni cambia filas. Abrir el enlace de un correo nunca confirma: solo muestra la hora.

-- 1. La campanita que ya existe acepta avisos de la agenda, con enlace a la hora o al panel
alter table private.notifications add column link text
  check (link ~ '^#(hora/(cliente|veterinario|clinica)/[0-9a-f-]{36}|panel/(veterinario|clinica))$');
alter table private.notifications drop constraint notifications_kind_check;
alter table private.notifications add constraint notifications_kind_check check (kind = any (array['price_drop', 'back_in_stock', 'rate_order',
  'new_review', 'review_reply', 'review_hidden', 'payment_approved', 'order_message', 'order_dispatched', 'vet_hour', 'vet_link', 'vet_account']));
alter table private.vet_mails drop constraint vet_mails_event_check;
alter table private.vet_mails add constraint vet_mails_event_check check (event in
  ('received', 'request', 'partial', 'moved', 'confirmed', 'declined', 'cancelled', 'expired', 'link_ask', 'link_ok'));

-- 2. Un solo texto para el correo y la campanita
create or replace function private.vet_agenda_text(p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare m private.vet_mails; a private.vet_appointments; l private.vet_links; v private.vet_providers; c private.vet_providers; d private.vet_appointment_details;
        v_email text; v_cli boolean; v_when text; v_who text; t text; i text; o text; b text; v_rows jsonb := '[]'::jsonb; v_quote text; v_by text; v_ok text[]; v_no text[];
begin
  select * into m from private.vet_mails where id = p_ref;
  select lower(u.email) into v_email from auth.users u where u.id = m.user_id;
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
    return jsonb_build_object('audience', 'vet', 'page', 'vet', 'link', '#panel/' || m.role, 'to', v_email, 'subject', t, 'title', t, 'intro', i, 'quote', null, 'outro', o, 'button', b, 'rows', v_rows);
  end if;
  select * into a from private.vet_appointments where id = m.appointment_id;
  -- Si la hora ya cambió de nuevo, el correo viejo no se envía.
  if a.id is null or a.rev is distinct from m.rev or (m.event in ('request', 'moved', 'received', 'partial') and a.status <> 'pending') or (m.event not in ('request', 'moved', 'received', 'partial') and a.status <> m.event) then return null; end if;
  select * into v from private.vet_providers where id = a.vet_id; select * into c from private.vet_providers where id = a.clinic_id;
  select * into d from private.vet_appointment_details where appointment_id = a.id;
  v_cli := m.role = 'cliente'; v_when := private.vet_when(lower(a.during)); v_who := coalesce(v.display_name, c.display_name);
  v_by := case when a.status = 'pending' and m.event = 'moved' then a.moved_by else a.closed_by end;
  v_by := case v_by when 'veterinario' then v.display_name when 'clinica' then c.display_name when 'cliente' then 'El cliente' end;
  v_rows := jsonb_build_array(jsonb_build_array('Cuándo', v_when), jsonb_build_array('Con', v_who),
    jsonb_build_array('Dónde', case when a.mode = 'clinica' then c.display_name || ', ' || c.address || ', ' || c.commune else 'A domicilio' || coalesce(', ' || d.sector, '') end),
    jsonb_build_array('Motivo', a.service), jsonb_build_array('Código', a.code)) || case when v_cli or d.pet_species is null then '[]'::jsonb else jsonb_build_array(jsonb_build_array('Mascota', d.pet_species)) end;
  b := case when v_cli then 'Ver mis horas' else 'Ver en mi panel' end;
  v_ok := array_remove(array[case when a.vet_ok and a.vet_id is not null then v.display_name end, case when a.clinic_ok and a.clinic_id is not null and c.user_id is distinct from v.user_id then c.display_name end], null);
  v_no := array_remove(array[case when not a.vet_ok and a.vet_id is not null then v.display_name end, case when not a.clinic_ok and a.clinic_id is not null and c.user_id is distinct from v.user_id then c.display_name end], null);
  if m.event = 'received' then
    t := 'Recibimos tu solicitud: ' || v_when; i := 'La hora quedó reservada para ti mientras la confirman.'; b := 'Ver mi solicitud';
    o := 'Todavía no está confirmada. ' || case when cardinality(v_no) > 1 then 'Deben confirmarla «' || v_no[1] || '» y «' || v_no[2] || '».' else 'Debe confirmarla «' || v_no[1] || '».' end
         || ' Tienen hasta el ' || private.vet_when(a.answer_by) || '. Te escribimos apenas esté lista.';
  elsif m.event = 'partial' then
    b := case when v_cli then 'Ver mi solicitud' else 'Responder' end;
    if v_cli and a.customer_ok then
      t := 'Falta una confirmación: ' || v_when; i := '«' || array_to_string(v_ok, '» y «') || '» ya confirmó tu hora.';
      o := 'Falta que confirme «' || array_to_string(v_no, '» y «') || '». Te escribimos cuando esté lista.';
    else
      t := 'Falta tu respuesta: ' || v_when; i := case when cardinality(v_ok) > 0 then '«' || array_to_string(v_ok, '» y «') || '» ya confirmó.' else 'El cliente aceptó la hora.' end;
      o := 'Responde antes del ' || private.vet_when(a.answer_by) || '.';
    end if;
  elsif m.event = 'request' then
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
    t := 'Hora cancelada: ' || v_when; i := case when a.closed_by = m.role then case when v_cli then 'Cancelaste esta hora. Ya le avisamos a quien te iba a atender.' else 'Cancelaste esta hora. Ya le avisamos al cliente.' end when a.closed_by = 'cliente' then 'El cliente canceló.' else '«' || v_by || '» canceló la hora.' end; v_quote := a.reason;
  else
    t := case when v_cli then 'Nadie confirmó tu hora a tiempo' else 'Se venció una solicitud de hora' end;
    i := case when v_cli then 'Se cumplió el plazo sin todas las confirmaciones, así que la hora quedó sin efecto.' else 'Faltó una confirmación dentro del plazo y la hora quedó libre.' end;
    o := case when v_cli then 'Puedes pedir otra hora cuando quieras.' end; b := case when v_cli then 'Pedir otra hora' else b end;
  end if;
  return jsonb_build_object('audience', 'vet', 'page', case when v_cli then 'horas' else 'vet' end, 'link', '#hora/' || m.role || '/' || a.id, 'to', v_email, 'subject', t, 'title', t, 'intro', i,
    'quote', v_quote, 'outro', o, 'button', b, 'rows', v_rows);
end $$;

create or replace function private.vet_agenda_email(p_ref uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select t from private.vet_agenda_text(p_ref) t
   where t->>'to' ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and t->>'to' not like '%@pawmart.invalid' $$;

create function private.vet_bell() returns trigger
language plpgsql security definer set search_path to '' as $$
declare t jsonb; v_user uuid; v_kind text;
begin
  if tg_table_name = 'vet_mails' then
    t := private.vet_agenda_text(new.id); v_user := new.user_id;
    v_kind := case when new.link_id is not null then 'vet_link' else 'vet_hour' end;
  else
    t := private.vet_email_compose('vet_' || new.status, new.id) || jsonb_build_object('link', '#panel/' || new.kind);
    v_user := new.user_id; v_kind := 'vet_account';
  end if;
  if t is not null then
    insert into private.notifications (user_id, kind, title, body, link)
    values (v_user, v_kind, left(t->>'title', 160), left(concat_ws(' ', t->>'intro', '«' || nullif(t->>'quote', '') || '»'), 600), t->>'link');
  end if;
  return null;
exception when others then
  raise warning 'Paw Mart: aviso de campanita omitido: %', sqlerrm;
  return null;
end $$;
create trigger vet_bell after insert on private.vet_mails for each row execute function private.vet_bell();
create trigger vet_bell after update of status on private.vet_providers for each row
  when (new.status is distinct from old.status and new.status in ('approved', 'needs_info', 'rejected', 'suspended')) execute function private.vet_bell();

create or replace function public.list_my_notifications(p_limit integer default 30) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'unread', (select count(*) from private.notifications n where n.user_id = (select auth.uid()) and n.read_at is null),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'link', n.link,
                 'product_id', n.product_id, 'order_code', (select o.order_number from private.orders o where o.id = n.order_id),
                 'created_at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc)
               from (select * from private.notifications n where n.user_id = (select auth.uid())
                     order by n.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100)) n), '[]'::jsonb)) $$;

-- 3. A quién se avisa en cada paso
drop function private.vet_tell(private.vet_appointments, text, text);
create or replace function private.vet_tell(a private.vet_appointments, p_event text, p_except text default null, p_only text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare r record; v_id uuid;
begin
  for r in select distinct on (x.uid) x.uid, x.role from (
      select a.customer_user_id as uid, 'cliente' as role, 1 as o
      union all select (select v.user_id from private.vet_providers v where v.id = a.vet_id), 'veterinario', 2
      union all select (select v.user_id from private.vet_providers v where v.id = a.clinic_id), 'clinica', 3) x
     where x.uid is not null and x.role is distinct from p_except and (p_only is null or x.role = p_only)
       -- 'partial': solo a quien espera o falta; quien ya confirmó no necesita otro aviso
       and (p_event <> 'partial' or x.role = 'cliente' or x.role = 'veterinario' and not a.vet_ok or x.role = 'clinica' and not a.clinic_ok)
       and (p_except is null or p_except = 'cliente' or x.role = 'cliente'
            or x.uid is distinct from (select v.user_id from private.vet_providers v where v.id = case p_except when 'veterinario' then a.vet_id else a.clinic_id end))
     order by x.uid, x.o loop
    insert into private.vet_mails (user_id, role, event, appointment_id, rev) values (r.uid, r.role, p_event, a.id, a.rev) returning id into v_id;
    -- A quien ya tiene el correo para responder se le recuerda solo en la campanita.
    if p_event <> 'partial' or r.role = 'cliente' and a.customer_ok then perform private.queue_admin_email('vet_agenda', v_id); end if;
  end loop;
exception when others then
  raise warning 'Paw Mart: aviso de agenda omitido: %', sqlerrm;
end $$;

create or replace function public.request_vet_appointment(p_data jsonb) returns jsonb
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
  perform private.vet_tell(a, 'received', null, 'cliente');  -- AVISOS: respaldo para el cliente
  perform private.vet_tell(a, 'request', 'cliente');
  return private.vet_appointment_json(a, 'cliente');
exception when exclusion_violation then raise exception 'Esa hora se acaba de tomar. Elige otra.';
end $$;

create or replace function public.answer_vet_appointment(p_id uuid, p_as text, p_action text, p_rev int, p_start timestamptz default null, p_box int default null, p_reason text default null)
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
    else v_event := 'partial';  -- AVISOS: uno confirmó y falta el otro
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

  if v_event is not null then perform private.vet_tell(a, v_event, case when v_event in ('confirmed', 'cancelled') then null else p_as end); end if;
  return private.vet_appointment_json(a, p_as);
exception when exclusion_violation then raise exception 'Esa hora o ese box se acaba de ocupar. Elige otro.';
end $$;

create or replace function private.vet_agenda_tick() returns void
language plpgsql security definer set search_path to '' as $$
declare a private.vet_appointments;
begin
  for a in update private.vet_appointments set status = 'expired', closed_by = 'plazo' where status = 'pending' and answer_by <= now() returning * loop
    perform private.vet_tell(a, 'expired');
  end loop;
  delete from private.vet_appointment_details d using private.vet_appointments x
   where x.id = d.appointment_id and upper(x.during) < now() - interval '90 days';
  -- AVISOS: si un correo de la agenda quedó esperando (falla o tope del día), se intenta de nuevo.
  if exists (select 1 from private.admin_email_outbox o where o.event = 'vet_agenda' and o.status = 'pending' and o.created_at < now() - interval '2 minutes') then
    perform net.http_post(url := s.function_url, body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000)
       from private.admin_email_settings s where s.id;
  end if;
  delete from private.notifications n where n.link is not null and n.created_at < now() - interval '180 days';
end $$;

create or replace function private.admin_email_claim_batch(p_limit integer DEFAULT 10)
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
     where status = 'pending' and event <> 'vet_agenda';  -- AVISOS: los de la agenda esperan al día siguiente
    return v_out;
  end if;
  for r in
    with picked as (
      select id from private.admin_email_outbox
       where status = 'pending' and (event <> 'vet_agenda' or v_room > 20)  -- AVISOS: quedan 20 correos al día para pedidos y reclamos
          or (status = 'sending' and locked_at < now() - interval '10 minutes')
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

revoke all on function private.vet_agenda_text(uuid), private.vet_bell(), private.vet_tell(private.vet_appointments, text, text, text) from public, anon, authenticated;
