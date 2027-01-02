-- Región y comuna de veterinarios y clínicas (pedido de Ángelo, 02-01-2027).
-- Solo agrega dos columnas y repite seis funciones con la comuna. No borra ni cambia filas:
-- lo inscrito hasta hoy queda en Talca, Región del Maule, que era lo único que pedía el formulario.
alter table private.vet_providers
  add column region text not null default 'Maule' check (region = any (private.region_list())),
  add column commune text not null default 'Talca' check (char_length(commune) between 3 and 40);

create or replace function public.save_my_vet_application(p_data jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_status text; v private.vet_providers;
        v_kind text := p_data->>'kind'; v_clinic boolean := coalesce(p_data->>'kind' = 'clinica', false);
        v_rut text := private.normalize_rut(p_data->>'rut');
        v_vrut text := private.normalize_rut(coalesce(nullif(p_data->>'vet_rut', ''), p_data->>'rut'));
        v_year text := p_data->>'degree_year';
        v_specs text[]; v_zones text[]; v_proof text[]; v_lic text[]; v_spdoc text[]; v_home boolean;
        -- REGIÓN: la versión anterior del formulario no la envía y era solo para Talca
        v_region text := coalesce(nullif(trim(p_data->>'region'), ''), 'Maule'); v_commune text := coalesce(nullif(trim(p_data->>'commune'), ''), 'Talca');
begin
  if v_uid is null then raise exception 'Inicia sesión para continuar.'; end if;
  if v_kind is null or v_kind not in ('veterinario', 'clinica') then raise exception 'Elige Veterinario o Clínica.'; end if;
  select status into v_status from private.vet_providers where user_id = v_uid and kind = v_kind for update;
  if v_status = 'suspended' then raise exception 'Tu ficha está suspendida. Escríbenos desde el Centro de ayuda.'; end if;
  if v_rut is null or v_vrut is null then raise exception 'Revisa el RUT: el dígito verificador no coincide.'; end if;
  if coalesce(p_data->>'truth', '') <> 'true' or coalesce(p_data->>'consent', '') <> 'true' then
    raise exception 'Falta tu declaración o tu autorización para revisar los datos.';
  end if;
  if v_year is null or v_year !~ '^[0-9]{4}$' or v_year::int < 1950 or v_year::int > extract(year from now())::int then
    raise exception 'Revisa el año de titulación.';
  end if;
  v_home := v_clinic and coalesce(p_data->>'home_visits', '') = 'true';
  select coalesce(array_agg(distinct s), '{}') into v_specs
    from jsonb_array_elements_text(case when jsonb_typeof(p_data->'specs') = 'array' then p_data->'specs' else '[]'::jsonb end) s
   where s = any(private.vet_spec_list());
  select coalesce(array_agg(distinct z), '{}') into v_zones
    from jsonb_array_elements_text(case when jsonb_typeof(p_data->'zones') = 'array' then p_data->'zones' else '[]'::jsonb end) z
   where z = any(private.vet_zone_list());
  -- REGIÓN: los sectores son de Talca; en otra comuna se atiende en toda la comuna
  if not (v_region = any(private.region_list())) then raise exception 'Elige la región.'; end if;
  if char_length(v_commune) not between 3 and 40 then raise exception 'Elige la comuna.'; end if;
  if v_commune = 'Talca' and v_region <> 'Maule' then raise exception 'Talca está en la Región del Maule.'; end if;
  if v_commune <> 'Talca' then v_zones := array[v_commune]; end if;
  if cardinality(v_specs) = 0 then raise exception 'Marca al menos una opción de lo que atiendes.'; end if;
  if (not v_clinic or v_home) and cardinality(v_zones) = 0 then raise exception 'Marca al menos un sector.'; end if;
  if v_clinic and nullif(trim(p_data->>'address'), '') is null then raise exception 'Escribe la dirección de la clínica.'; end if;
  -- Los archivos deben estar en la carpeta privada de esta misma persona.
  v_proof := private.valid_private_files('seller-documents', p_data->'proof_path_list', 1, 1);
  if v_clinic then v_lic := private.valid_private_files('seller-documents', p_data->'license_path_list', 1, 1); end if;
  v_spdoc := private.valid_private_files('seller-documents', p_data->'specs_path_list', 0, 1);
  if exists (select 1 from private.vet_providers x where x.rut = v_rut and x.user_id <> v_uid and x.status <> 'rejected') then
    raise exception 'Ese RUT ya está inscrito. Si es tuyo, escríbenos desde el Centro de ayuda.';
  end if;

  insert into private.vet_providers (user_id, kind, display_name, region, commune, address, zones, home_visits, specs, services, bio,
      legal_name, rut, phone, vet_name, vet_rut, university, degree_year, college_number, proof_kind, proof_path, license_path, specs_path, consent_at)
  values (v_uid, v_kind, trim(p_data->>'display_name'), v_region, v_commune, case when v_clinic then trim(p_data->>'address') end,
      case when not v_clinic or v_home then v_zones else '{}' end, v_home, v_specs, trim(p_data->>'services'), nullif(trim(p_data->>'bio'), ''),
      trim(p_data->>'legal_name'), v_rut, trim(p_data->>'phone'),
      trim(coalesce(nullif(trim(p_data->>'vet_name'), ''), p_data->>'legal_name')), v_vrut,
      trim(p_data->>'university'), v_year::int, nullif(trim(p_data->>'college_number'), ''), p_data->>'proof_kind',
      v_proof[1], v_lic[1], v_spdoc[1], now())
  on conflict (user_id, kind) do update set display_name = excluded.display_name, region = excluded.region, commune = excluded.commune, address = excluded.address, zones = excluded.zones,
      home_visits = excluded.home_visits, specs = excluded.specs, services = excluded.services, bio = excluded.bio, legal_name = excluded.legal_name,
      rut = excluded.rut, phone = excluded.phone, vet_name = excluded.vet_name, vet_rut = excluded.vet_rut, university = excluded.university,
      degree_year = excluded.degree_year, college_number = excluded.college_number, proof_kind = excluded.proof_kind, proof_path = excluded.proof_path,
      license_path = excluded.license_path, specs_path = excluded.specs_path, consent_at = excluded.consent_at,
      -- Cualquier cambio vuelve a revisión y la ficha se oculta mientras tanto.
      status = 'submitted', title_check = null, notes = null, submitted_at = clock_timestamp(), reviewed_at = null, reviewed_by = null
    where vet_providers.status <> 'suspended'
  returning * into v;
  if v.id is null then raise exception 'Tu ficha está suspendida. Escríbenos desde el Centro de ayuda.'; end if;
  perform private.audit('vet_application_submitted', 'vet_provider', v.id::text, jsonb_build_object('kind', v.kind));
  return private.vet_provider_json(v);
end $$;

create or replace function public.list_vet_providers() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'home_visits', v.home_visits, 'name', v.display_name, 'region', v.region, 'commune', v.commune,
           'address', v.address, 'zones', v.zones, 'specs', v.specs, 'services', v.services, 'bio', v.bio,
           -- AGENDA: dónde y con quién se puede pedir hora
           'places', (select coalesce(jsonb_agg(distinct jsonb_build_object('mode', h.mode,
                        'vet_id', case when v.kind = 'veterinario' then v.id when h.clinic_id is not null then h.provider_id end,
                        'clinic_id', case when v.kind = 'clinica' then v.id else h.clinic_id end,
                        'name', o.display_name, 'address', case when v.kind = 'veterinario' then o.address || ', ' || o.commune end, 'region', o.region, 'commune', o.commune, 'specs', o.specs)), '[]'::jsonb)
                       from private.vet_hours h
                       left join private.vet_providers o on o.id = case when v.kind = 'veterinario' then h.clinic_id when h.clinic_id is not null then h.provider_id end
                      where (h.provider_id = v.id or h.clinic_id = v.id)
                        and private.vet_offer_ok(case when v.kind = 'veterinario' then v.id when h.clinic_id is not null then h.provider_id end,
                                                 case when v.kind = 'clinica' then v.id else h.clinic_id end, h.mode))) order by v.display_name), '[]'::jsonb)
    from private.vet_providers v where v.status = 'approved' $$;

create or replace function private.vet_appointment_json(a private.vet_appointments, p_role text) returns jsonb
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
    'clinic_address', case when a.mode = 'clinica' then c.address || ', ' || c.commune end, 'moved_by', a.moved_by, 'closed_by', a.closed_by, 'reason', a.reason,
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

create or replace function public.get_my_vet_agenda(p_kind text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_me uuid := private.my_vet_id(p_kind); v private.vet_providers; v_clinic boolean := p_kind = 'clinica';
begin
  if v_me is null then return null; end if;
  select * into v from private.vet_providers where id = v_me;
  return jsonb_build_object('id', v_me, 'approved', v.status = 'approved', 'home', not v_clinic or v.home_visits,
    'boxes', case when v_clinic then coalesce((select a.boxes from private.vet_agenda a where a.provider_id = v_me), 1) end,
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('mode', h.mode, 'clinic_id', h.clinic_id, 'weekday', h.weekday, 'starts', to_char(h.starts, 'HH24:MI'),
                'ends', to_char(h.ends, 'HH24:MI'), 'minutes', h.minutes) order by h.weekday, h.starts), '[]'::jsonb) from private.vet_hours h where h.provider_id = v_me),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'other_id', o.id, 'name', o.display_name, 'address', coalesce(o.address || ', ', '') || o.commune, 'specs', o.specs, 'status', l.status,
                'mine', l.asked_by = p_kind, 'ok', o.status = 'approved') order by o.display_name), '[]'::jsonb)
              from private.vet_links l join private.vet_providers o on o.id = case when v_clinic then l.vet_id else l.clinic_id end
             where v_me = case when v_clinic then l.clinic_id else l.vet_id end),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'box', k.box, 's', lower(k.during), 'e', upper(k.during)) order by lower(k.during)), '[]'::jsonb)
               from private.vet_blocks k where k.provider_id = v_me and upper(k.during) > now()),
    'appointments', (select coalesce(jsonb_agg(private.vet_appointment_json(a, p_kind) order by lower(a.during)), '[]'::jsonb)
                     from private.vet_appointments a where (case when v_clinic then a.clinic_id else a.vet_id end) = v_me and upper(a.during) > now() - interval '30 days'));
end $$;

create or replace function private.vet_agenda_email(p_ref uuid) returns jsonb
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
    jsonb_build_array('Dónde', case when a.mode = 'clinica' then c.display_name || ', ' || c.address || ', ' || c.commune else 'A domicilio' || coalesce(', ' || d.sector, '') end),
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
        jsonb_build_array('Comuna', v.commune || ' (' || v.region || ')'),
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
