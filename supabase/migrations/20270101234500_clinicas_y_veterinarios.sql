-- Paw Mart · Cuenta «Clínicas y Veterinarios» (pedido de Ángelo, 01-01-2027).
-- Veterinarios y clínicas se inscriben solos y Paw Mart los aprueba. Solo agrega:
-- dos tablas nuevas, sus funciones y un dato más en funciones que ya existen.
-- No crea la agenda (horarios y reservas). En la base se aplicó en dos partes:
-- clinicas_y_veterinarios y clinicas_y_veterinarios_avisos_y_cuenta (mismo resultado que este archivo).

-- 1. Perfil que se suma a la cuenta (una sola cuenta por persona) ------------
create table private.vet_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('veterinario', 'clinica')),
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table private.vet_accounts enable row level security;
revoke all on private.vet_accounts from public, anon, authenticated;

-- 2. Inscripciones -----------------------------------------------------------
create table private.vet_providers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('veterinario', 'clinica')),
  status text not null default 'submitted'
    check (status in ('submitted', 'needs_info', 'approved', 'rejected', 'suspended')),
  -- Públicos al aprobar
  display_name text not null check (char_length(display_name) between 3 and 80),
  address text check (char_length(address) between 3 and 160),
  zones text[] not null default '{}',
  home_visits boolean not null default false,
  specs text[] not null check (cardinality(specs) between 1 and 12),
  services text not null check (char_length(services) between 3 and 300),
  bio text check (char_length(bio) <= 400),
  -- Privados: la persona y los administradores
  legal_name text not null check (char_length(legal_name) between 3 and 150),
  rut text not null,
  phone text not null check (char_length(phone) between 8 and 30),
  vet_name text not null check (char_length(vet_name) between 3 and 120),
  vet_rut text not null,
  university text not null check (char_length(university) between 3 and 120),
  degree_year int not null check (degree_year between 1950 and 2100),
  college_number text check (char_length(college_number) <= 12),
  proof_kind text not null check (proof_kind in ('certificado_profesionales', 'titulo_codigo', 'otro')),
  proof_path text not null,
  license_path text,
  specs_path text,
  consent_at timestamptz not null,
  -- Revisión
  notes text check (char_length(notes) <= 500),
  title_check text check (title_check in ('registro_civil', 'universidad', 'colmevet')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind),
  check (kind <> 'clinica' or (address is not null and license_path is not null)),
  check (kind <> 'veterinario' or cardinality(zones) > 0),
  check (status <> 'approved' or title_check is not null)
);
-- Un RUT, una inscripción por subdivisión (las rechazadas no bloquean otra).
create unique index vet_providers_rut_uq on private.vet_providers (rut, kind) where status <> 'rejected';
create index vet_providers_status_ix on private.vet_providers (status, submitted_at);
create index vet_providers_reviewed_by_ix on private.vet_providers (reviewed_by);
alter table private.vet_providers enable row level security;
revoke all on private.vet_providers from public, anon, authenticated;
create trigger touch_updated_at before update on private.vet_providers
  for each row execute function private.touch_updated_at();

create function private.vet_spec_list() returns text[] language sql immutable set search_path to '' as $$
  select array['Medicina general','Medicina felina','Dermatología','Cardiología','Traumatología','Oftalmología','Odontología','Animales exóticos'] $$;
create function private.vet_zone_list() returns text[] language sql immutable set search_path to '' as $$
  select array['Todo Talca','Talca centro','Talca norte','Talca sur','Talca oriente','Talca poniente'] $$;

-- Ficha completa: solo para su dueño y para el panel. Nunca para la tienda.
create function private.vet_provider_json(v private.vet_providers) returns jsonb
language sql stable security definer set search_path to '' as $$
  select to_jsonb(v) - 'user_id' - 'reviewed_by'
         || jsonb_build_object('email', (select u.email from auth.users u where u.id = v.user_id)) $$;

-- null si la cuenta no tiene el perfil; si no, una entrada por subdivisión.
create function private.vet_profile_json(p_uid uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_agg(jsonb_build_object('kind', a.kind, 'status', coalesce(v.status, 'incomplete'), 'display_name', v.display_name) order by a.kind desc)
    from private.vet_accounts a
    left join private.vet_providers v on v.user_id = a.user_id and v.kind = a.kind
   where a.user_id = p_uid $$;

create function private.vet_provider_account() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  insert into private.vet_accounts (user_id, kind) values (new.user_id, new.kind) on conflict do nothing;
  return null;
end $$;
create trigger vet_provider_account after insert on private.vet_providers
  for each row execute function private.vet_provider_account();

-- 3. Lo que hace la persona ---------------------------------------------------
create function public.start_my_vet_profile(p_kind text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesión para continuar.'; end if;
  if p_kind is null or p_kind not in ('veterinario', 'clinica') then raise exception 'Elige Veterinario o Clínica.'; end if;
  insert into private.vet_accounts (user_id, kind) values ((select auth.uid()), p_kind) on conflict do nothing;
end $$;

create function public.drop_my_vet_profile(p_kind text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesión para continuar.'; end if;
  if exists (select 1 from private.vet_providers v where v.user_id = (select auth.uid()) and v.kind = p_kind) then
    raise exception 'Esa inscripción ya fue enviada.';
  end if;
  delete from private.vet_accounts a where a.user_id = (select auth.uid()) and a.kind = p_kind;
end $$;

create function public.get_my_vet_application(p_kind text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select private.vet_provider_json(v) from private.vet_providers v
   where v.user_id = (select auth.uid()) and v.kind = p_kind $$;

create function public.save_my_vet_application(p_data jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_status text; v private.vet_providers;
        v_kind text := p_data->>'kind'; v_clinic boolean := coalesce(p_data->>'kind' = 'clinica', false);
        v_rut text := private.normalize_rut(p_data->>'rut');
        v_vrut text := private.normalize_rut(coalesce(nullif(p_data->>'vet_rut', ''), p_data->>'rut'));
        v_year text := p_data->>'degree_year';
        v_specs text[]; v_zones text[]; v_proof text[]; v_lic text[]; v_spdoc text[]; v_home boolean;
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

  insert into private.vet_providers (user_id, kind, display_name, address, zones, home_visits, specs, services, bio,
      legal_name, rut, phone, vet_name, vet_rut, university, degree_year, college_number, proof_kind, proof_path, license_path, specs_path, consent_at)
  values (v_uid, v_kind, trim(p_data->>'display_name'), case when v_clinic then trim(p_data->>'address') end,
      case when not v_clinic or v_home then v_zones else '{}' end, v_home, v_specs, trim(p_data->>'services'), nullif(trim(p_data->>'bio'), ''),
      trim(p_data->>'legal_name'), v_rut, trim(p_data->>'phone'),
      trim(coalesce(nullif(trim(p_data->>'vet_name'), ''), p_data->>'legal_name')), v_vrut,
      trim(p_data->>'university'), v_year::int, nullif(trim(p_data->>'college_number'), ''), p_data->>'proof_kind',
      v_proof[1], v_lic[1], v_spdoc[1], now())
  on conflict (user_id, kind) do update set display_name = excluded.display_name, address = excluded.address, zones = excluded.zones,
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

-- 4. Tienda: solo aprobados y solo datos públicos ------------------------------
create function public.list_vet_providers() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'home_visits', v.home_visits, 'name', v.display_name,
           'address', v.address, 'zones', v.zones, 'specs', v.specs, 'services', v.services, 'bio', v.bio) order by v.display_name), '[]'::jsonb)
    from private.vet_providers v where v.status = 'approved' $$;

-- 5. Panel de administración ----------------------------------------------------
create function public.admin_list_vet_applications() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  return (select coalesce(jsonb_agg(private.vet_provider_json(v) order by v.submitted_at), '[]'::jsonb) from private.vet_providers v);
end $$;

-- p_seen: la fecha de envío que el administrador tenía a la vista. Si la persona cambió
-- algo mientras tanto, no se decide sobre datos que nadie miró.
create function public.admin_review_vet_application(p_id uuid, p_decision text, p_notes text, p_title_check text, p_seen timestamptz)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v private.vet_providers; n text := nullif(trim(coalesce(p_notes, '')), '');
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  if p_decision is null or p_decision not in ('approved', 'needs_info', 'rejected', 'suspended') then raise exception 'Decisión no válida.'; end if;
  if p_decision = 'approved' and coalesce(p_title_check, '') not in ('registro_civil', 'universidad', 'colmevet') then
    raise exception 'Marca cómo comprobaste el título antes de aprobar.';
  end if;
  if p_decision <> 'approved' and n is null then raise exception 'Escribe el motivo: la persona lo verá.'; end if;
  if char_length(n) > 500 then raise exception 'El mensaje puede tener hasta 500 letras.'; end if;
  select * into v from private.vet_providers where id = p_id for update;
  if v.id is null then raise exception 'Inscripción no encontrada.'; end if;
  if p_seen is distinct from v.submitted_at then raise exception 'La persona cambió sus datos hace un momento. Vuelve a abrir la inscripción y revísala otra vez.'; end if;
  if p_decision = 'suspended' and v.status <> 'approved' then raise exception 'Solo se suspende una ficha aprobada.'; end if;
  if p_decision in ('needs_info', 'rejected') and v.status not in ('submitted', 'needs_info') then raise exception 'Esa inscripción ya tiene una decisión.'; end if;
  if p_decision = 'approved' and v.status = 'approved' then return private.vet_provider_json(v); end if;
  update private.vet_providers set status = p_decision, notes = case when p_decision = 'approved' then null else n end,
         title_check = case when p_decision = 'approved' then p_title_check else title_check end,
         reviewed_at = now(), reviewed_by = (select auth.uid())
   where id = p_id returning * into v;
  perform private.audit('vet_application_' || p_decision, 'vet_provider', v.id::text, jsonb_build_object('notes', n, 'title_check', p_title_check));
  return private.vet_provider_json(v);
end $$;

-- 6. Correos: inscripción nueva a Paw Mart y resultado a la persona --------------
alter table private.admin_email_outbox drop constraint admin_email_outbox_event_check;
alter table private.admin_email_outbox add constraint admin_email_outbox_event_check check (event = any (array[
  'new_order', 'claim_new', 'claim_escalated', 'product_pending', 'seller_application', 'seller_verification',
  'seller_next_step', 'receipt_upload', 'buyer_message', 'test',
  'vet_application', 'vet_corrected', 'vet_approved', 'vet_needs_info', 'vet_rejected', 'vet_suspended']));

create function private.vet_email_compose(p_event text, p_ref uuid) returns jsonb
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
    v_outro := 'La agenda de horas todavía no está disponible. La verás en tu panel cuando se active.';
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

create function private.vet_email_trigger() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.status = 'submitted' and (tg_op = 'INSERT' or new.submitted_at is distinct from old.submitted_at) then
    perform private.queue_admin_email(case when tg_op = 'UPDATE' and old.status <> 'submitted' then 'vet_corrected' else 'vet_application' end, new.id);
  elsif tg_op = 'UPDATE' and new.status <> 'submitted' and new.status is distinct from old.status then
    perform private.queue_admin_email('vet_' || new.status, new.id);
  end if;
  return null;
exception when others then
  raise warning 'Paw Mart: aviso por correo omitido: %', sqlerrm;
  return null;
end $$;
create trigger vet_email after insert or update of status, submitted_at on private.vet_providers
  for each row execute function private.vet_email_trigger();

-- 7. Funciones que ya existían: mismo texto con lo nuevo marcado «-- VET» --------
CREATE OR REPLACE FUNCTION public.get_my_profile()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); c private.customers; a private.seller_applications; v_role text;
begin
  if v_uid is null then return null; end if;
  select * into c from private.customers where user_id = v_uid;
  select * into a from private.seller_applications where applicant_user_id = v_uid order by created_at desc limit 1;
  v_role := case when private.is_admin() then 'admin'
                 when a.id is not null or private.current_seller_id() is not null then 'seller'
                 else 'buyer' end;
  return jsonb_build_object(
    'id', v_uid, 'role', v_role, 'seller_id', private.current_seller_id(),
    'vet', private.vet_profile_json(v_uid),  -- VET
    'email', coalesce(c.email, (select auth.jwt() ->> 'email')),
    'full_name', c.full_name, 'phone', c.phone,
    'application', case when a.id is null then null else jsonb_build_object(
      'business', a.business_name, 'contact_name', a.contact_name, 'rut', a.tax_identifier,
      'phone', a.phone, 'address', a.application_data->>'address',
      'business_type', a.application_data->>'business_type',
      'description', a.application_data->>'description',
      'status', case when a.status = 'approved' and private.current_seller_id() is null
                     then 'Suspendido' else private.label('application', a.status) end) end);
end; $function$;

CREATE OR REPLACE FUNCTION public.private_file_in_use(p_bucket text, p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p_bucket
    when 'prescriptions' then exists (select 1 from private.order_prescriptions r where p_name = any(r.file_paths))
    when 'seller-documents' then exists (select 1 from private.seller_applications a
                                         where a.business_doc_path = p_name or a.sanitary_doc_path = p_name)
                                 or exists (select 1 from private.vet_providers v  -- VET
                                             where p_name in (v.proof_path, v.license_path, v.specs_path))
    when 'claim-photos' then exists (select 1 from private.claims c where p_name = any(c.photo_paths))
    when 'invoices' then exists (select 1 from private.order_invoices v where v.file_path = p_name)
    else true end;
$function$;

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
      v_mail := case when r.event like 'vet\_%' then private.vet_email_compose(r.event, r.ref_id)  -- VET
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

CREATE OR REPLACE FUNCTION public.admin_list_accounts()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          'vet', private.vet_profile_json(u.id),  -- VET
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

-- 8. Permisos --------------------------------------------------------------------
revoke all on function private.vet_spec_list(), private.vet_zone_list(), private.vet_provider_json(private.vet_providers),
  private.vet_profile_json(uuid), private.vet_provider_account(), private.vet_email_compose(text, uuid), private.vet_email_trigger()
  from public, anon, authenticated;
revoke all on function public.start_my_vet_profile(text), public.drop_my_vet_profile(text), public.get_my_vet_application(text),
  public.save_my_vet_application(jsonb), public.list_vet_providers(), public.admin_list_vet_applications(),
  public.admin_review_vet_application(uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.list_vet_providers() to anon, authenticated;
grant execute on function public.start_my_vet_profile(text), public.drop_my_vet_profile(text), public.get_my_vet_application(text),
  public.save_my_vet_application(jsonb), public.admin_list_vet_applications(),
  public.admin_review_vet_application(uuid, text, text, text, timestamptz) to authenticated;
