-- Paw Mart · Avisos por correo al administrador
-- - Cuando pasa algo que el administrador debe revisar, la base de datos deja
--   el aviso en una cola (private.admin_email_outbox) y despierta a la Edge
--   Function «notify-admin», que lo envía con Resend desde avisos@pawmart.cl.
-- - Avisos activos: compras nuevas, reclamos (nuevos y escalados a Paw Mart),
--   productos por aprobar y solicitudes de vendedor (incluye documentos de
--   verificación enviados).
-- - Avisos que vienen apagados aquí: comprobante de transferencia subido y
--   mensajes del comprador en un pedido. En Outlet vet se encendieron el
--   2026-12-14, junto con el destinatario, con:
--     update private.admin_email_settings set notify_receipt_upload = true;
--     update private.admin_email_settings set notify_buyer_message = true;
-- - Destinatario: private.admin_email_settings.recipient (se guarda aparte).
-- - El correo se arma al enviarlo, con lo que ya muestra el panel (sin RUT,
--   correo, teléfono, dirección ni datos bancarios del comprador).
-- - Un error al avisar nunca bloquea la compra, el reclamo ni el registro.
-- - Tope diario (por defecto 90) para no pasar el plan gratis de Resend.
-- - La cola no es accesible desde la web: solo la usan la base y la función.

create extension if not exists pg_net;

-- 1. Configuración --------------------------------------------------------
create table if not exists private.admin_email_settings (
  id boolean primary key default true check (id),
  -- El correo del administrador no se escribe aquí (el repositorio es público):
  -- se guarda aparte con  update private.admin_email_settings set recipient = '...';
  -- Mientras esté vacío, no se encola ni se envía nada.
  recipient text check (recipient ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  function_url text not null default 'https://zxwtxrdxmafgtbgwoewq.supabase.co/functions/v1/notify-admin',
  daily_limit integer not null default 90 check (daily_limit between 0 and 100),
  notify_new_order boolean not null default true,
  notify_claim boolean not null default true,
  notify_product_pending boolean not null default true,
  notify_seller_application boolean not null default true,
  notify_receipt_upload boolean not null default false,
  notify_buyer_message boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table private.admin_email_settings enable row level security;
insert into private.admin_email_settings (id) values (true) on conflict (id) do nothing;

-- 2. Cola de avisos -------------------------------------------------------
create table if not exists private.admin_email_outbox (
  id bigint generated always as identity primary key,
  event text not null check (event in ('new_order', 'claim_new', 'claim_escalated', 'product_pending',
                                       'seller_application', 'seller_verification', 'receipt_upload',
                                       'buyer_message', 'test')),
  ref_id uuid,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  provider_id text,
  last_error text,
  created_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz
);
alter table private.admin_email_outbox enable row level security;
create index if not exists admin_email_outbox_pending_idx on private.admin_email_outbox (id) where status in ('pending', 'sending');
create index if not exists admin_email_outbox_ref_idx on private.admin_email_outbox (event, ref_id, created_at);

revoke all on private.admin_email_settings from public, anon, authenticated;
revoke all on private.admin_email_outbox from public, anon, authenticated;

-- 3. Encolar un aviso (nunca lanza error) ---------------------------------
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

-- 4. Disparadores ---------------------------------------------------------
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

drop trigger if exists admin_email_new on private.orders;
create trigger admin_email_new after insert on private.orders
  for each row execute function private.admin_email_trigger();
drop trigger if exists admin_email_receipt on private.orders;
create trigger admin_email_receipt after update of receipt_uploaded_at on private.orders
  for each row when (new.receipt_uploaded_at is distinct from old.receipt_uploaded_at)
  execute function private.admin_email_trigger();

drop trigger if exists admin_email_new on private.claims;
create trigger admin_email_new after insert on private.claims
  for each row execute function private.admin_email_trigger();
drop trigger if exists admin_email_escalated on private.claims;
create trigger admin_email_escalated after update of status on private.claims
  for each row when (new.status = 'escalated' and old.status is distinct from 'escalated')
  execute function private.admin_email_trigger();

drop trigger if exists admin_email_new on private.products;
create trigger admin_email_new after insert on private.products
  for each row when (new.status = 'pending')
  execute function private.admin_email_trigger();
drop trigger if exists admin_email_pending on private.products;
create trigger admin_email_pending after update of status on private.products
  for each row when (new.status = 'pending' and old.status is distinct from 'pending')
  execute function private.admin_email_trigger();

drop trigger if exists admin_email_new on private.seller_applications;
create trigger admin_email_new after insert on private.seller_applications
  for each row execute function private.admin_email_trigger();
drop trigger if exists admin_email_verification on private.seller_applications;
create trigger admin_email_verification after update of verification_submitted_at on private.seller_applications
  for each row when (new.verification_status = 'submitted'
                     and new.verification_submitted_at is distinct from old.verification_submitted_at)
  execute function private.admin_email_trigger();

drop trigger if exists admin_email_new on private.order_messages;
create trigger admin_email_new after insert on private.order_messages
  for each row when (new.author = 'buyer' and new.kind = 'text')
  execute function private.admin_email_trigger();

-- 5. Armar el correo ------------------------------------------------------
create or replace function private.admin_email_clp(p numeric)
returns text language sql immutable set search_path = '' as $$
  select '$' || replace(to_char(round(coalesce(p, 0)), 'FM999,999,999,990'), ',', '.');
$$;

-- Devuelve {subject, title, intro, rows: [[etiqueta, valor], ...], quote}
-- o null si el registro ya no existe.
create or replace function private.admin_email_compose(p_event text, p_ref uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o private.orders; c private.claims; p private.products; a private.seller_applications;
        v_items text; v_seller text; v_msg text; v_n int;
begin
  if p_event = 'test' then
    return jsonb_build_object('subject', 'Prueba de avisos de Paw Mart',
      'title', 'Los avisos por correo funcionan',
      'intro', 'Este es un correo de prueba. Desde ahora te llegarán aquí los avisos de Paw Mart.',
      'rows', jsonb_build_array(), 'quote', null);
  end if;

  if p_event in ('new_order', 'receipt_upload', 'buyer_message') then
    select * into o from private.orders where id = p_ref;
    if o.id is null then return null; end if;
    select string_agg(i.product_name_snapshot || ' × ' || i.quantity
                      || coalesce(' (' || s.business_name || ')', ''), E'\n' order by i.product_name_snapshot)
      into v_items
      from private.order_items i left join private.sellers s on s.id = i.seller_id
     where i.order_id = o.id;
    if p_event = 'new_order' then
      return jsonb_build_object(
        'subject', 'Nueva compra N° ' || o.order_number || ' · ' || private.admin_email_clp(o.total),
        'title', 'Nueva compra en Paw Mart',
        'intro', case when o.payment_method = 'transfer'
                      then 'Llegó una compra nueva. Queda pendiente de pago hasta que confirmes la transferencia.'
                      else 'Llegó una compra nueva.' end,
        'rows', jsonb_build_array(
          jsonb_build_array('Pedido', 'N° ' || o.order_number),
          jsonb_build_array('Comprador', coalesce(nullif(o.buyer_name, ''), 'Sin nombre')
                                         || case when o.is_guest then ' (sin cuenta)' else '' end),
          jsonb_build_array('Total', private.admin_email_clp(o.total)),
          jsonb_build_array('Productos', coalesce(v_items, 'Sin productos')),
          jsonb_build_array('Entrega', case when o.delivery_mode = 'talca'
                                            then 'Despacho en Talca · ' || coalesce(private.delivery_window_label(o.delivery_window), 'sin horario')
                                            else 'Envío del vendedor' end),
          jsonb_build_array('Pago', case when o.payment_method = 'transfer' then 'Transferencia' else coalesce(o.payment_method, '—') end)),
        'quote', null);
    elsif p_event = 'receipt_upload' then
      return jsonb_build_object(
        'subject', 'Comprobante subido · pedido N° ' || o.order_number,
        'title', 'El comprador subió su comprobante',
        'intro', 'Revisa la transferencia y confirma el pago en el panel.',
        'rows', jsonb_build_array(
          jsonb_build_array('Pedido', 'N° ' || o.order_number),
          jsonb_build_array('Comprador', coalesce(nullif(o.buyer_name, ''), 'Sin nombre')),
          jsonb_build_array('Total', private.admin_email_clp(o.total))),
        'quote', null);
    else
      select m.body into v_msg from private.order_messages m
       where m.order_id = o.id and m.author = 'buyer' and m.kind = 'text'
       order by m.created_at desc limit 1;
      select count(*) into v_n from private.order_messages m
       where m.order_id = o.id and m.author = 'buyer' and m.read_by_admin_at is null;
      return jsonb_build_object(
        'subject', 'Mensaje del comprador · pedido N° ' || o.order_number,
        'title', 'Te escribieron en un pedido',
        'intro', 'Responde desde el pedido en el panel.',
        'rows', jsonb_build_array(
          jsonb_build_array('Pedido', 'N° ' || o.order_number),
          jsonb_build_array('Comprador', coalesce(nullif(o.buyer_name, ''), 'Sin nombre')),
          jsonb_build_array('Sin leer', v_n::text)),
        'quote', left(v_msg, 500));
    end if;
  end if;

  if p_event in ('claim_new', 'claim_escalated') then
    select * into c from private.claims where id = p_ref;
    if c.id is null then return null; end if;
    select * into o from private.orders where id = c.order_id;
    return jsonb_build_object(
      'subject', case when p_event = 'claim_new' then 'Nuevo reclamo ' else 'Reclamo escalado a Paw Mart ' end
                 || c.code || coalesce(' · pedido N° ' || o.order_number, ''),
      'title', case when p_event = 'claim_new' then 'Nuevo reclamo' else 'Un reclamo necesita tu decisión' end,
      'intro', case when p_event = 'claim_new'
                    then 'Un comprador abrió un reclamo. Primero responde el vendedor.'
                    else 'El comprador pidió que Paw Mart revise el reclamo.' end,
      'rows', jsonb_build_array(
        jsonb_build_array('Reclamo', c.code),
        jsonb_build_array('Pedido', coalesce('N° ' || o.order_number, '—')),
        jsonb_build_array('Vendedor', coalesce(c.seller_name_snapshot, '—')),
        jsonb_build_array('Motivo', coalesce(private.claim_reason_label(c.reason), c.reason)),
        jsonb_build_array('Pide', coalesce(private.claim_requested_label(c.requested), c.requested))),
      'quote', left(case when p_event = 'claim_new' then c.description else c.buyer_escalation end, 500));
  end if;

  if p_event = 'product_pending' then
    select * into p from private.products where id = p_ref;
    if p.id is null then return null; end if;
    select business_name into v_seller from private.sellers where id = p.seller_id;
    return jsonb_build_object(
      'subject', 'Producto por aprobar: ' || left(p.name, 80),
      'title', 'Hay un producto por aprobar',
      'intro', 'Un vendedor subió o cambió un producto. Revísalo en el panel.',
      'rows', jsonb_build_array(
        jsonb_build_array('Producto', p.name),
        jsonb_build_array('Vendedor', coalesce(v_seller, '—')),
        jsonb_build_array('Precio', private.admin_email_clp(p.price)),
        jsonb_build_array('Categoría', coalesce(p.category, '—')),
        jsonb_build_array('Receta', case when p.requires_prescription then 'Requiere receta' else 'No requiere' end)),
      'quote', null);
  end if;

  if p_event in ('seller_application', 'seller_verification') then
    select * into a from private.seller_applications where id = p_ref;
    if a.id is null then return null; end if;
    return jsonb_build_object(
      'subject', case when p_event = 'seller_application' then 'Nueva solicitud de vendedor: '
                      else 'Documentos de vendedor por revisar: ' end || left(a.business_name, 80),
      'title', case when p_event = 'seller_application' then 'Alguien quiere vender en Paw Mart'
                    else 'Un vendedor envió su verificación' end,
      'intro', 'Revisa la solicitud en el panel.',
      'rows', jsonb_build_array(
        jsonb_build_array('Tienda', a.business_name),
        jsonb_build_array('Contacto', coalesce(a.contact_name, '—')),
        jsonb_build_array('Vende medicamentos', case when a.sells_medicines then 'Sí' else 'No' end)),
      'quote', null);
  end if;
  return null;
end $$;

-- 6. Tomar y marcar avisos (solo la Edge Function, conectada como postgres) --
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
    v_mail := private.admin_email_compose(r.event, r.ref_id);
    if v_mail is null then
      update private.admin_email_outbox set status = 'skipped', last_error = 'El registro ya no existe.' where id = r.id;
    else
      v_out := v_out || jsonb_build_array(v_mail || jsonb_build_object('id', r.id, 'attempt', r.attempts, 'to', s.recipient));
    end if;
  end loop;
  return v_out;
end $$;

create or replace function private.admin_email_mark(p_id bigint, p_ok boolean, p_provider_id text, p_error text)
returns void language sql security definer set search_path = '' as $$
  update private.admin_email_outbox
     set status = case when p_ok then 'sent' when attempts >= 3 then 'failed' else 'pending' end,
         sent_at = case when p_ok then now() end,
         provider_id = left(p_provider_id, 100),
         last_error = case when p_ok then null else left(p_error, 500) end
   where id = p_id;
$$;

-- Correo de prueba: select private.admin_email_test();
create or replace function private.admin_email_test()
returns void language sql security definer set search_path = '' as $$
  select private.queue_admin_email('test', null);
$$;

revoke all on function private.queue_admin_email(text, uuid) from public, anon, authenticated;
revoke all on function private.admin_email_trigger() from public, anon, authenticated;
revoke all on function private.admin_email_clp(numeric) from public, anon, authenticated;
revoke all on function private.admin_email_compose(text, uuid) from public, anon, authenticated;
revoke all on function private.admin_email_claim_batch(integer) from public, anon, authenticated;
revoke all on function private.admin_email_mark(bigint, boolean, text, text) from public, anon, authenticated;
revoke all on function private.admin_email_test() from public, anon, authenticated;
