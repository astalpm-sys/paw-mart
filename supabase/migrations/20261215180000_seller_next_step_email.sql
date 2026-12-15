-- Paw Mart · Correo al postulante a vendedor con el paso que le falta
-- - Al registrarse como vendedor (alta de private.seller_applications), además
--   del aviso al administrador, se encola un correo para el postulante con los
--   pasos para completar su verificación: confirmar su correo (si aún no lo
--   hace), entrar al Portal de vendedores y tocar «Completar verificación».
-- - Usa la misma cola (private.admin_email_outbox) y la misma Edge Function
--   «notify-admin», que lo envía con Resend desde avisos@pawmart.cl.
-- - El destinatario es el correo de la cuenta (auth.users) del postulante,
--   nunca uno que venga de la petición.
-- - Solo se envía al registrarse. A las solicitudes que ya existían no les
--   llega nada.
-- - Si al momento de enviarlo la verificación ya se envió o la solicitud ya no
--   está pendiente, el correo se omite.
-- - Se puede apagar con:
--     update private.admin_email_settings set notify_seller_next_step = false;

-- 1. Interruptor ----------------------------------------------------------
alter table private.admin_email_settings
  add column if not exists notify_seller_next_step boolean not null default true;

-- 2. Nuevo tipo de aviso en la cola ---------------------------------------
alter table private.admin_email_outbox drop constraint if exists admin_email_outbox_event_check;
alter table private.admin_email_outbox add constraint admin_email_outbox_event_check
  check (event in ('new_order', 'claim_new', 'claim_escalated', 'product_pending',
                   'seller_application', 'seller_verification', 'seller_next_step',
                   'receipt_upload', 'buyer_message', 'test'));

-- 3. Encolar (igual que antes, con el nuevo tipo) -------------------------
create or replace function private.queue_admin_email(p_event text, p_ref uuid)
returns void language plpgsql security definer set search_path = '' as $$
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
      when 'test' then true
      else false end;
    if not coalesce(v_on, false) then return; end if;
    -- El mismo aviso sobre lo mismo, como máximo uno cada 10 minutos.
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
  -- Despierta a la función. La llamada sale solo si la operación se confirma.
  begin
    perform net.http_post(url := s.function_url, body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb,
                          timeout_milliseconds := 10000);
  exception when others then
    raise warning 'Paw Mart: no se pudo despertar notify-admin: %', sqlerrm;
  end;
end $$;

-- 4. Disparador: al registrarse, también el correo al postulante ----------
create or replace function private.admin_email_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'orders' then
    if tg_op = 'INSERT' then
      perform private.queue_admin_email('new_order', new.id);
    elsif new.receipt_uploaded_at is not null and new.receipt_uploaded_at is distinct from old.receipt_uploaded_at then
      perform private.queue_admin_email('receipt_upload', new.id);
    end if;
  elsif tg_table_name = 'claims' then
    if tg_op = 'INSERT' then
      perform private.queue_admin_email('claim_new', new.id);
    elsif new.status = 'escalated' and old.status is distinct from 'escalated' then
      perform private.queue_admin_email('claim_escalated', new.id);
    end if;
  elsif tg_table_name = 'products' then
    if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
      perform private.queue_admin_email('product_pending', new.id);
    end if;
  elsif tg_table_name = 'seller_applications' then
    if tg_op = 'INSERT' then
      perform private.queue_admin_email('seller_application', new.id);
      if coalesce(new.verification_status, 'incomplete') = 'incomplete' then
        perform private.queue_admin_email('seller_next_step', new.id);
      end if;
    elsif new.verification_status = 'submitted'
          and new.verification_submitted_at is distinct from old.verification_submitted_at then
      perform private.queue_admin_email('seller_verification', new.id);
    end if;
  elsif tg_table_name = 'order_messages' then
    if new.author = 'buyer' and new.kind = 'text' then
      perform private.queue_admin_email('buyer_message', new.order_id);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'Paw Mart: aviso por correo omitido: %', sqlerrm;
  return null;
end $$;

-- 5. Armar el correo para el postulante -----------------------------------
-- Devuelve {audience, to, subject, title, intro, steps: [[título, detalle], ...],
-- outro} o null si ya no corresponde enviarlo.
create or replace function private.seller_next_step_compose(p_ref uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a private.seller_applications; u auth.users; v_steps jsonb := '[]'::jsonb; v_name text;
begin
  select * into a from private.seller_applications where id = p_ref;
  if a.id is null or a.applicant_user_id is null then return null; end if;
  if coalesce(a.verification_status, 'incomplete') <> 'incomplete'
     or a.status not in ('pending', 'under_review') then
    return null;
  end if;
  select * into u from auth.users where id = a.applicant_user_id;
  if u.id is null or u.email is null or u.email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;

  if u.email_confirmed_at is null then
    v_steps := v_steps || jsonb_build_array(jsonb_build_array(
      'Confirma tu correo',
      'Abre el otro correo que te enviamos y toca el enlace para confirmar tu dirección.'));
  end if;
  v_steps := v_steps || jsonb_build_array(
    jsonb_build_array('Entra al Portal de vendedores',
      'En pawmart.cl, toca «Portal de vendedores» e inicia sesión con este correo y la contraseña que elegiste.'),
    jsonb_build_array('Toca «Completar verificación»',
      'Envía tu RUT, el documento del negocio (por ejemplo, el inicio de actividades ante el SII) y, si vendes medicamentos, tu autorización sanitaria.'));

  -- Saludo con el nombre de pila, salvo que el contacto sea el mismo nombre de la tienda.
  if nullif(trim(a.contact_name), '') is not null and lower(trim(a.contact_name)) <> lower(trim(a.business_name)) then
    v_name := nullif(trim(split_part(trim(a.contact_name), ' ', 1)), '');
  end if;
  return jsonb_build_object(
    'audience', 'seller',
    'to', lower(u.email),
    'subject', 'Falta un paso para vender en Paw Mart',
    'title', case when v_name is null then 'Recibimos tu solicitud'
                  else 'Hola, ' || left(v_name, 40) || '. Recibimos tu solicitud' end,
    'intro', 'Tu solicitud para vender en Paw Mart como «' || left(a.business_name, 120)
             || '» quedó registrada. Para que podamos revisarla, falta tu verificación:',
    'steps', v_steps,
    'outro', 'Con esos datos, Paw Mart revisa tu solicitud. Hasta que la apruebe, no podrás publicar productos.',
    'rows', '[]'::jsonb,
    'quote', null);
end $$;

-- 6. Tomar avisos: el del postulante va a su correo -----------------------
create or replace function private.admin_email_claim_batch(p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.admin_email_settings; v_room int; v_out jsonb := '[]'::jsonb; r record; v_mail jsonb;
begin
  select * into s from private.admin_email_settings where id;
  if s.id is null or s.recipient is null then return v_out; end if;
  -- Los que fallaron 3 veces quedan como fallidos.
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
        -- El destinatario es el que trae el correo armado (la cuenta del postulante).
        v_out := v_out || jsonb_build_array(v_mail || jsonb_build_object('id', r.id, 'attempt', r.attempts));
      end if;
    else
      v_mail := private.admin_email_compose(r.event, r.ref_id);
      if v_mail is null then
        update private.admin_email_outbox set status = 'skipped', last_error = 'El registro ya no existe.' where id = r.id;
      else
        v_out := v_out || jsonb_build_array(v_mail || jsonb_build_object('id', r.id, 'attempt', r.attempts, 'to', s.recipient));
      end if;
    end if;
  end loop;
  return v_out;
end $$;

revoke all on function private.queue_admin_email(text, uuid) from public, anon, authenticated;
revoke all on function private.admin_email_trigger() from public, anon, authenticated;
revoke all on function private.seller_next_step_compose(uuid) from public, anon, authenticated;
revoke all on function private.admin_email_claim_batch(integer) from public, anon, authenticated;
