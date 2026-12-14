-- =====================================================================
-- Paw Mart · Retiro en 4 Oriente 831, Talca (opción de entrega)
-- El comprador elige: despacho a domicilio en Talca (costo de despacho)
-- o retiro en el punto de Paw Mart (sin costo de despacho). En ambos casos
-- Paw Mart retira los productos en cada tienda con el código de retiro y
-- paga ahí al vendedor. En el retiro, el pedido queda «Listo para retiro»
-- cuando Paw Mart ya tiene todo, y se entrega con el código del comprador.
-- No borra tablas ni datos: los pedidos en Talca existentes quedan como
-- despacho a domicilio.
-- =====================================================================

alter table private.orders
  add column if not exists delivery_method text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_method_check' and conrelid = 'private.orders'::regclass) then
    alter table private.orders add constraint orders_delivery_method_check
      check (delivery_method is null or delivery_method in ('domicilio', 'retiro'));
  end if;
end $$;
update private.orders set delivery_method = 'domicilio' where delivery_mode = 'talca' and delivery_method is null;

alter table private.payment_settings
  add column if not exists pickup_enabled boolean not null default true,
  add column if not exists pickup_address text not null default '4 Oriente 831, Talca';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payment_settings_pickup_address_len' and conrelid = 'private.payment_settings'::regclass) then
    alter table private.payment_settings add constraint payment_settings_pickup_address_len
      check (char_length(pickup_address) between 3 and 200);
  end if;
end $$;

-- Estado del pedido en palabras: en el retiro, «Despachado» se muestra como «Listo para retiro».
create or replace function private.order_status_label(p_status text, p_method text)
returns text language sql immutable set search_path = '' as $$
  select case when p_method = 'retiro' and p_status = 'dispatched' then 'Listo para retiro'
              else private.label('order', p_status) end;
$$;
revoke all on function private.order_status_label(text, text) from public, anon, authenticated;

create or replace function private.delivery_method_label(p_method text, p_pickup_address text default null)
returns text language sql immutable set search_path = '' as $$
  select case p_method when 'retiro' then 'Retiro en ' || coalesce(p_pickup_address, '4 Oriente 831, Talca')
                       when 'domicilio' then 'Despacho a domicilio en Talca' end;
$$;
revoke all on function private.delivery_method_label(text, text) from public, anon, authenticated;


CREATE OR REPLACE FUNCTION public.create_order_checkout(p_items jsonb, p_buyer jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_my_seller uuid := private.current_seller_id();
        v_rut text := private.normalize_rut(p_buyer->>'rut');
        v_name text := nullif(trim(p_buyer->>'name'), ''); v_email text := lower(trim(coalesce(p_buyer->>'email', '')));
        v_phone text := nullif(trim(p_buyer->>'phone'), ''); v_region text := p_buyer->>'region';
        v_commune text := nullif(trim(p_buyer->>'commune'), ''); v_address text := nullif(trim(p_buyer->>'address'), '');
        v_notes text := nullif(trim(coalesce(p_buyer->>'notes', '')), '');
        v_order uuid; v_code text; v_sub numeric := 0; v_ship numeric := 0; it record; p private.products; s record; v_owner uuid;
        v_has_rx boolean := false; v_rx_files text[];
        ps private.payment_settings; v_local boolean;
        v_window text := nullif(trim(coalesce(p_buyer->>'delivery_window', '')), '');
        v_method text := lower(nullif(trim(coalesce(p_buyer->>'delivery_method', '')), ''));
begin
  if v_rut is null then raise exception 'Revisa tu RUT: el dígito verificador no coincide.'; end if;
  if v_name is null or char_length(v_name) > 120 then raise exception 'Escribe tu nombre completo.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then raise exception 'Revisa tu correo electrónico.'; end if;
  if v_phone is null or char_length(v_phone) > 30 then raise exception 'Escribe un teléfono de contacto.'; end if;
  select * into ps from private.payment_settings where id;
  v_local := coalesce(ps.local_delivery, false);
  -- Entrega en Talca: despacho a domicilio (por defecto, también para páginas antiguas) o retiro en el punto de Paw Mart.
  if v_local then
    v_method := coalesce(v_method, 'domicilio');
    if v_method not in ('domicilio', 'retiro') then raise exception 'Elige cómo recibir tu pedido.'; end if;
    if v_method = 'retiro' and not coalesce(ps.pickup_enabled, false) then
      raise exception 'El retiro en % no está disponible por ahora. Elige despacho a domicilio.', ps.pickup_address;
    end if;
    if v_method = 'retiro' then
      v_region := 'Maule'; v_commune := ps.delivery_commune; v_address := null;
    end if;
  else
    v_method := null;
  end if;
  if v_region is null or not (v_region = any(private.region_list())) then raise exception 'Elige una región de despacho.'; end if;
  if v_commune is null or char_length(v_commune) > 80 then raise exception 'Escribe tu comuna.'; end if;
  if v_method is distinct from 'retiro' and (v_address is null or char_length(v_address) > 200) then
    raise exception 'Escribe la dirección de despacho.';
  end if;
  if char_length(coalesce(v_notes, '')) > 300 then raise exception 'La nota de despacho es muy larga.'; end if;
  if v_local and (v_region <> 'Maule' or lower(trim(v_commune)) <> lower(ps.delivery_commune)) then
    raise exception 'Por ahora solo despachamos en %, región del Maule.', ps.delivery_commune;
  end if;
  -- Horario de entrega en Talca: lo elige el comprador; si no llega (página antigua), queda «entre 12 y 20 h».
  if v_local and v_method = 'retiro' then
    v_window := null;   -- el día y la hora del retiro se coordinan en los mensajes del pedido
  elsif v_local then
    v_window := coalesce(v_window, '12-20');
    if v_window not in ('12-16', '16-20', '12-20', 'acordar') then raise exception 'Elige un horario de entrega.'; end if;
  else
    v_window := null;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Tu canasta está vacía.';
  end if;

  -- Productos con receta: se necesita cuenta y entre 1 y 3 archivos de receta.
  select exists (select 1 from jsonb_array_elements(p_items) e
                 join private.products pr on pr.id = (e->>'product_id')::uuid and pr.requires_prescription) into v_has_rx;
  if v_has_rx then
    if v_uid is null then
      raise exception 'Tu canasta tiene productos que requieren receta. Inicia sesión o crea tu cuenta para subir la receta de forma privada.';
    end if;
    if jsonb_array_length(coalesce(p_buyer->'prescription_paths', '[]'::jsonb)) = 0 then
      raise exception 'Sube la receta médica veterinaria para los productos que la requieren.';
    end if;
    v_rx_files := private.valid_private_files('prescriptions', p_buyer->'prescription_paths', 1, 3);
  end if;

  if v_uid is not null then
    select user_id into v_owner from private.customers where rut = v_rut;
    if v_owner is not null and v_owner <> v_uid then
      raise exception 'Ese RUT ya está asociado a otra cuenta de Paw Mart.';
    end if;
    if (select count(*) from private.orders where customer_user_id = v_uid and created_at > now() - interval '1 hour') >= 20 then
      raise exception 'Registraste muchos pedidos seguidos. Inténtalo más tarde.';
    end if;
    insert into private.customers (user_id, email, full_name, phone)
    values (v_uid, coalesce((select auth.jwt() ->> 'email'), v_email), v_name, v_phone)
    on conflict (user_id) do nothing;
    update private.customers set rut = coalesce(rut, v_rut),
           full_name = coalesce(nullif(full_name, ''), v_name), phone = coalesce(nullif(phone, ''), v_phone)
     where user_id = v_uid;
    if (select rut from private.customers where user_id = v_uid) <> v_rut then
      raise exception 'Usa el RUT registrado en tu cuenta.';
    end if;
  else
    if (select count(*) from private.orders where (buyer_rut = v_rut or lower(buyer_email) = v_email)
          and created_at > now() - interval '1 hour') >= 5 then
      raise exception 'Registraste varios pedidos seguidos. Inténtalo más tarde.';
    end if;
  end if;

  v_code := private.random_code('PM-');
  insert into private.orders (customer_user_id, order_number, buyer_rut, buyer_name, buyer_email, buyer_phone, is_guest, shipping_data,
                              delivery_mode, payment_method, delivery_window, delivery_method)
  values (v_uid, v_code, v_rut, v_name, v_email, v_phone, v_uid is null,
          jsonb_build_object('region', v_region, 'commune', v_commune, 'address', v_address, 'notes', v_notes)
            || case when v_method = 'retiro' then jsonb_build_object('pickup_address', ps.pickup_address) else '{}'::jsonb end,
          case when v_local then 'talca' end, case when v_local then 'transfer' end, v_window, v_method)
  returning id into v_order;

  for it in select (e->>'product_id')::uuid as product_id, sum((e->>'quantity')::int)::int as qty
            from jsonb_array_elements(p_items) e group by 1 loop
    if it.qty is null or it.qty < 1 or it.qty > 99 then raise exception 'Cantidad no válida.'; end if;
    select pr.* into p from private.products pr join private.sellers sl on sl.id = pr.seller_id and sl.status = 'active'
     where pr.id = it.product_id and pr.status = 'approved'
       and (pr.expiration_date is null or pr.expiration_date >= (now() at time zone 'America/Santiago')::date)
       and (not pr.requires_prescription or private.seller_can_sell_rx(pr.seller_id));
    if p.id is null then raise exception 'Uno de los productos ya no está disponible. Actualiza la página.'; end if;
    if v_my_seller is not null and p.seller_id = v_my_seller then
      raise exception 'No puedes comprar tus propios productos (%). Quítalo de la canasta.', p.name;
    end if;
    if p.stock < it.qty then raise exception 'No hay stock suficiente de %.', p.name; end if;
    insert into private.order_items (order_id, product_id, seller_id, product_name_snapshot, quantity, unit_price, line_total)
    values (v_order, p.id, p.seller_id, p.name, it.qty, p.price, p.price * it.qty);
    v_sub := v_sub + p.price * it.qty;
    p := null;
  end loop;

  for s in select sl.id, sl.business_name, sl.shipping_configured, sl.shipping_regions, sl.shipping_cost, sl.free_shipping_over,
                  sum(i.line_total) as subtotal
             from private.order_items i join private.sellers sl on sl.id = i.seller_id
            where i.order_id = v_order group by sl.id loop
    if not v_local and s.shipping_configured and not (v_region = any(s.shipping_regions)) then
      raise exception '% no despacha a la región %. Quita sus productos o elige otra dirección.', s.business_name, v_region;
    end if;
    insert into private.order_shipments (order_id, seller_id, seller_name_snapshot, shipping_cost, cost_pending)
    values (v_order, s.id, s.business_name,
            case when v_local or not s.shipping_configured then 0
                 when s.free_shipping_over is not null and s.subtotal >= s.free_shipping_over then 0
                 else s.shipping_cost end,
            not v_local and not s.shipping_configured);
  end loop;

  if v_has_rx then
    insert into private.order_prescriptions (order_id, seller_id, file_paths)
    select distinct v_order, i.seller_id, v_rx_files
      from private.order_items i join private.products pr on pr.id = i.product_id and pr.requires_prescription
     where i.order_id = v_order;
  end if;

  if v_local then
    -- Un solo cargo por pedido: Paw Mart retira en las tiendas y entrega en Talca. El retiro no paga despacho.
    v_ship := case when v_method = 'retiro' then 0 else ps.delivery_fee end;
  else
    select coalesce(sum(shipping_cost), 0) into v_ship from private.order_shipments where order_id = v_order;
  end if;
  update private.orders set subtotal = v_sub, shipping_total = v_ship, total = v_sub + v_ship where id = v_order;
  perform private.audit('order_created', 'order', v_order::text,
    jsonb_build_object('code', v_code, 'guest', v_uid is null, 'prescription', v_has_rx, 'local', v_local, 'method', v_method));
  return jsonb_build_object('code', v_code, 'subtotal', v_sub, 'shipping', v_ship, 'total', v_sub + v_ship,
    'guest', v_uid is null, 'prescription', v_has_rx, 'delivery_mode', case when v_local then 'talca' end,
    'delivery_window', v_window, 'delivery_window_label', private.delivery_window_label(v_window),
    'delivery_method', v_method, 'delivery_method_label', private.delivery_method_label(v_method, ps.pickup_address),
    'pickup_address', case when v_method = 'retiro' then ps.pickup_address end);
end; $function$;

CREATE OR REPLACE FUNCTION public.quote_shipping(p_items jsonb, p_region text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_out jsonb := '[]'::jsonb; v_ship numeric := 0; v_sub numeric := 0; r record; v_ok boolean := true;
        ps private.payment_settings;
begin
  select * into ps from private.payment_settings where id;
  if coalesce(ps.local_delivery, false) then
    if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
      raise exception 'Tu canasta está vacía.';
    end if;
    for r in
      select s.business_name, sum(p.price * least(greatest((e->>'quantity')::int, 1), 99)) as subtotal
        from jsonb_array_elements(p_items) e
        join private.products p on p.id = (e->>'product_id')::uuid and p.status = 'approved'
        join private.sellers s on s.id = p.seller_id and s.status = 'active'
       group by s.id
    loop
      v_sub := v_sub + r.subtotal;
      v_out := v_out || jsonb_build_object('seller', r.business_name, 'subtotal', r.subtotal, 'ships', true,
        'shipping_cost', 0, 'cost_pending', false);
    end loop;
    return jsonb_build_object('sellers', v_out, 'subtotal', v_sub, 'shipping', ps.delivery_fee,
      'total', v_sub + ps.delivery_fee, 'all_ship', true, 'delivery_mode', 'talca', 'delivery_commune', ps.delivery_commune,
      'pickup_enabled', coalesce(ps.pickup_enabled, false), 'pickup_address', ps.pickup_address);
  end if;

  if p_region is null or not (p_region = any(private.region_list())) then raise exception 'Elige una región de despacho.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Tu canasta está vacía.';
  end if;
  for r in
    select s.id, s.business_name, s.shipping_configured, s.shipping_regions, s.shipping_cost, s.free_shipping_over, s.shipping_days,
           sum(p.price * least(greatest((e->>'quantity')::int, 1), 99)) as subtotal
      from jsonb_array_elements(p_items) e
      join private.products p on p.id = (e->>'product_id')::uuid and p.status = 'approved'
      join private.sellers s on s.id = p.seller_id and s.status = 'active'
     group by s.id
  loop
    declare v_ships boolean := not r.shipping_configured or p_region = any(r.shipping_regions);
            v_cost numeric := case when not r.shipping_configured then 0
                                   when r.free_shipping_over is not null and r.subtotal >= r.free_shipping_over then 0
                                   else r.shipping_cost end;
    begin
      if not v_ships then v_ok := false; end if;
      v_sub := v_sub + r.subtotal;
      if v_ships then v_ship := v_ship + v_cost; end if;
      v_out := v_out || jsonb_build_object('seller', r.business_name, 'subtotal', r.subtotal, 'ships', v_ships,
        'shipping_cost', case when v_ships then v_cost end, 'cost_pending', not r.shipping_configured,
        'free_shipping_over', r.free_shipping_over, 'shipping_days', r.shipping_days);
    end;
  end loop;
  return jsonb_build_object('sellers', v_out, 'subtotal', v_sub, 'shipping', v_ship, 'total', v_sub + v_ship, 'all_ship', v_ok);
end; $function$;

CREATE OR REPLACE FUNCTION public.get_checkout_payment_info()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('transfer_details', ps.transfer_details, 'qr_path', ps.qr_path,
    'local_delivery', ps.local_delivery, 'delivery_fee', ps.delivery_fee, 'delivery_commune', ps.delivery_commune,
    'pickup_enabled', ps.local_delivery and ps.pickup_enabled, 'pickup_address', ps.pickup_address)
  from private.payment_settings ps where ps.id;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_payment_settings()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ps private.payment_settings;
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  select * into ps from private.payment_settings where id;
  return jsonb_build_object('transfer_details', ps.transfer_details, 'qr_path', ps.qr_path,
    'local_delivery', ps.local_delivery, 'delivery_fee', ps.delivery_fee, 'delivery_commune', ps.delivery_commune,
    'pickup_enabled', ps.pickup_enabled, 'pickup_address', ps.pickup_address,
    'updated_at', ps.updated_at,
    'commission_percent', (select r.commission_percent from private.revenue_settings r where r.id));
end; $function$;

CREATE OR REPLACE FUNCTION public.admin_save_payment_settings(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_details text := nullif(trim(coalesce(p->>'transfer_details', '')), '');
        v_qr text := nullif(trim(coalesce(p->>'qr_path', '')), ''); v_fee numeric; v_local boolean;
        v_pick boolean; v_pick_addr text;
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  if char_length(v_details) > 800 then raise exception 'Los datos para transferencia son muy largos (máximo 800 caracteres).'; end if;
  begin v_fee := nullif(trim(coalesce(p->>'delivery_fee', '')), '')::numeric;
  exception when others then raise exception 'Revisa el costo de despacho: usa solo dígitos.'; end;
  if v_fee is null or v_fee < 0 or v_fee > 100000 or v_fee <> round(v_fee) then
    raise exception 'El costo de despacho debe ser un monto entero entre $0 y $100.000.';
  end if;
  if v_qr is not null and (v_qr !~ '^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'payment-qr' and o.name = v_qr)) then
    raise exception 'La imagen del QR no es válida. Vuelve a subirla.';
  end if;
  v_local := coalesce((p->>'local_delivery')::boolean, true);
  -- Retiro: si la página no los envía (versión antigua), se mantienen los valores guardados.
  select coalesce((p->>'pickup_enabled')::boolean, ps.pickup_enabled),
         coalesce(nullif(trim(coalesce(p->>'pickup_address', '')), ''), ps.pickup_address)
    into v_pick, v_pick_addr from private.payment_settings ps where ps.id;
  if char_length(v_pick_addr) < 3 or char_length(v_pick_addr) > 200 then
    raise exception 'Escribe la dirección de retiro (hasta 200 caracteres).';
  end if;
  update private.payment_settings set transfer_details = v_details, qr_path = v_qr, delivery_fee = v_fee,
         local_delivery = v_local, pickup_enabled = v_pick, pickup_address = v_pick_addr, updated_at = now(), updated_by = (select auth.uid()) where id;
  perform private.audit('payment_settings_saved', 'settings', 'payment',
    jsonb_build_object('has_details', v_details is not null, 'qr', v_qr, 'delivery_fee', v_fee, 'local_delivery', v_local,
                 'pickup_enabled', v_pick, 'pickup_address', v_pick_addr));
  return public.admin_get_payment_settings();
end; $function$;

CREATE OR REPLACE FUNCTION private.order_payment_approved_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_body text; v_when text; v_addr text;
begin
  if new.delivery_mode is distinct from 'talca' then return null; end if;
  -- Códigos de retiro (uno por tienda) y de entrega (comprador).
  update private.orders set delivery_code = coalesce(delivery_code, private.six_digit_code()) where id = new.id;
  update private.order_shipments set pickup_code = private.six_digit_code() where order_id = new.id and pickup_code is null;
  if exists (select 1 from private.order_messages m where m.order_id = new.id and m.kind = 'payment_approved') then return null; end if;
  if new.delivery_method = 'retiro' then
    v_addr := coalesce(new.shipping_data->>'pickup_address', (select ps.pickup_address from private.payment_settings ps where ps.id));
    v_when := 'Elegiste retirar tu pedido en ' || v_addr || '. Primero vamos a buscar tus productos a la tienda; respóndenos aquí qué día y a qué hora te acomoda pasar a retirarlo y lo coordinamos.';
    v_body := 'Aprobamos tu pago del pedido ' || new.order_number || '. ' || v_when ||
              ' Te avisaremos en este mismo pedido cuando esté listo para retiro. Al retirarlo, muestra tu código de entrega, que aparece en este pedido.';
    insert into private.order_messages (order_id, author, kind, body, read_by_admin_at)
    values (new.id, 'admin', 'payment_approved', v_body, now());
    if new.customer_user_id is not null and not coalesce(new.is_guest, false) then
      perform private.notify(new.customer_user_id, 'payment_approved', 'Aprobamos tu pago del pedido ' || new.order_number,
        'Elegiste retirar en ' || v_addr || '. Responde en el pedido, en «Mis pedidos», qué día y hora te acomoda pasar.', null, new.id);
    end if;
    return null;
  end if;
  v_when := case new.delivery_window
    when '12-16' then 'Tu entrega se realizará durante el día, entre las 12 y las 16 h (el horario que elegiste), o según lo que acordemos.'
    when '16-20' then 'Tu entrega se realizará durante el día, entre las 16 y las 20 h (el horario que elegiste), o según lo que acordemos.'
    when 'acordar' then 'Elegiste acordar el horario: respóndenos aquí cuándo te acomoda recibirlo y lo coordinamos.'
    else 'Tu entrega se realizará durante el día, entre las 12 y las 20 h, o según lo que acordemos.' end;
  v_body := 'Aprobamos tu pago del pedido ' || new.order_number || '. ' || v_when ||
            case when new.delivery_window = 'acordar' then ''
                 else ' Si necesitas otro horario o tienes alguna indicación, responde en este mismo pedido.' end ||
            ' Cuando recibas tu pedido, dale al repartidor tu código de entrega, que aparece en este pedido.';
  insert into private.order_messages (order_id, author, kind, body, read_by_admin_at)
  values (new.id, 'admin', 'payment_approved', v_body, now());
  if new.customer_user_id is not null and not coalesce(new.is_guest, false) then
    perform private.notify(new.customer_user_id, 'payment_approved', 'Aprobamos tu pago del pedido ' || new.order_number,
      v_when || case when new.delivery_window = 'acordar' then ' Responde en el pedido, en «Mis pedidos».'
                     else ' Si necesitas otro horario, responde en el pedido, en «Mis pedidos».' end, null, new.id);
  end if;
  return null;
end; $function$;

CREATE OR REPLACE FUNCTION private.order_talca_progress_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_kind text; v_body text; v_addr text;
begin
  if new.delivery_mode is distinct from 'talca' then return null; end if;
  v_kind := case new.status when 'dispatched' then 'dispatched' when 'delivered' then 'delivered' end;
  if v_kind is null or exists (select 1 from private.order_messages m where m.order_id = new.id and m.kind = v_kind) then return null; end if;
  if new.delivery_method = 'retiro' then
    v_addr := coalesce(new.shipping_data->>'pickup_address', (select ps.pickup_address from private.payment_settings ps where ps.id));
    v_body := case v_kind
      when 'dispatched' then 'Tu pedido ' || new.order_number || ' ya está listo para retiro en ' || v_addr || ', en el día y la hora que acordemos. Si aún no lo acordamos, respóndenos aquí. Al retirarlo, muestra tu código de entrega, que aparece en este pedido.'
      else 'Retiraste tu pedido ' || new.order_number || '. ¡Gracias por comprar en Paw Mart!' end;
    insert into private.order_messages (order_id, author, kind, body, read_by_admin_at) values (new.id, 'admin', v_kind, v_body, now());
    if v_kind = 'dispatched' and new.customer_user_id is not null and not coalesce(new.is_guest, false) then
      perform private.notify(new.customer_user_id, 'order_dispatched', 'Tu pedido ' || new.order_number || ' está listo para retiro',
        'Ya está en ' || v_addr || '. Al retirarlo, muestra tu código de entrega, que ves en «Mis pedidos».', null, new.id);
    end if;
    return null;
  end if;
  v_body := case v_kind
    when 'dispatched' then 'Tu pedido ya fue retirado y se encuentra en reparto según lo acordado. Al recibirlo, dale al repartidor tu código de entrega, que aparece en este pedido.'
    else 'Entregamos tu pedido ' || new.order_number || '. ¡Gracias por comprar en Paw Mart!' end;
  insert into private.order_messages (order_id, author, kind, body, read_by_admin_at) values (new.id, 'admin', v_kind, v_body, now());
  if v_kind = 'dispatched' and new.customer_user_id is not null and not coalesce(new.is_guest, false) then
    perform private.notify(new.customer_user_id, 'order_dispatched', 'Tu pedido ' || new.order_number || ' va en camino',
      'Ya fue retirado y se encuentra en reparto según lo acordado. Al recibirlo, dale al repartidor tu código de entrega, que ves en «Mis pedidos».', null, new.id);
  end if;
  return null;
end; $function$;

CREATE OR REPLACE FUNCTION public.admin_confirm_delivery(p_order_id uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o private.orders;
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  select * into o from private.orders where id = p_order_id for update;
  if o.id is null or o.delivery_mode is distinct from 'talca' then raise exception 'Pedido no encontrado.'; end if;
  if o.status <> 'dispatched' then
    raise exception '%', case when o.delivery_method = 'retiro'
      then 'La entrega se confirma cuando el pedido está listo para retiro (ahora está «' || private.order_status_label(o.status, o.delivery_method) || '»).'
      else 'La entrega se confirma cuando el pedido está en reparto (ahora está «' || private.label('order', o.status) || '»).' end;
  end if;
  if private.code_locked(o) then
    return jsonb_build_object('ok', false, 'error', 'Hubo 5 códigos incorrectos seguidos en este pedido. Espera 15 minutos y vuelve a intentarlo.');
  end if;
  if o.delivery_code is null or regexp_replace(coalesce(p_code, ''), '\D', '', 'g') <> o.delivery_code then
    update private.orders set code_attempts = case when code_attempt_at > now() - interval '15 minutes' then code_attempts + 1 else 1 end,
           code_attempt_at = now() where id = o.id;
    perform private.audit('order_delivery_code_wrong', 'order', o.id::text, jsonb_build_object('code', o.order_number));
    return jsonb_build_object('ok', false, 'error', case when o.delivery_method = 'retiro' then 'El código no coincide. Pídele al comprador el código de entrega que ve en su pedido; sin él no entregues el pedido.' else 'El código no coincide. Pídele al comprador el código de entrega que ve en su pedido.' end);
  end if;
  update private.orders set status = 'delivered', code_attempts = 0, code_attempt_at = null where id = o.id;
  perform private.audit('order_delivered', 'order', o.id::text, jsonb_build_object('code', o.order_number, 'with_code', true));
  return jsonb_build_object('ok', true, 'status', 'delivered');
end; $function$;

CREATE OR REPLACE FUNCTION public.admin_list_orders(p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  if p_status is not null and p_status not in ('pending','paid','processing','dispatched','delivered','cancelled','refunded') then
    raise exception 'Estado no válido.';
  end if;
  return (
    select coalesce(jsonb_agg(x.o order by x.created_at desc), '[]'::jsonb)
    from (
      select o.created_at, jsonb_build_object(
        'id', o.id, 'code', o.order_number, 'created_at', o.created_at, 'updated_at', o.updated_at,
        'status', o.status, 'status_label', private.order_status_label(o.status, o.delivery_method),
        'payment_status', o.payment_status, 'total', o.total, 'subtotal', o.subtotal, 'shipping_total', o.shipping_total,
        'guest', o.is_guest, 'buyer_rut', o.buyer_rut,
        'buyer_name', coalesce(o.buyer_name, c.full_name), 'buyer_email', coalesce(o.buyer_email, c.email, u.email),
        'buyer_phone', coalesce(o.buyer_phone, c.phone), 'shipping_data', o.shipping_data,
        'delivery_mode', o.delivery_mode, 'payment_method', o.payment_method,
        'delivery_method', o.delivery_method, 'delivery_method_label', private.delivery_method_label(o.delivery_method, o.shipping_data->>'pickup_address'),
        'delivery_window', o.delivery_window, 'delivery_window_label', private.delivery_window_label(o.delivery_window),
        'messages_count', (select count(*) from private.order_messages m where m.order_id = o.id),
        'messages_unread', (select count(*) from private.order_messages m where m.order_id = o.id and m.author = 'buyer' and m.read_by_admin_at is null),
        'receipt_paths', to_jsonb(o.receipt_paths), 'receipt_uploaded_at', o.receipt_uploaded_at,
        'shipments', private.order_shipments_json(o.id),
        'payouts', (select coalesce(jsonb_agg(private.seller_payout_json(o.id, sx.seller_id)
                       || jsonb_build_object('seller', coalesce(sl.business_name, sx.seller_name_snapshot),
                       'seller_id', sx.seller_id, 'picked_up_at', sx.picked_up_at, 'shipment_status', sx.status) order by sx.seller_name_snapshot), '[]'::jsonb)
                    from private.order_shipments sx left join private.sellers sl on sl.id = sx.seller_id
                    where sx.order_id = o.id and o.delivery_mode = 'talca'),
        'items', (select coalesce(jsonb_agg(jsonb_build_object(
                    'product_name', i.product_name_snapshot, 'quantity', i.quantity,
                    'unit_price', i.unit_price, 'line_total', i.line_total,
                    'seller_name', s.business_name) order by i.product_name_snapshot), '[]'::jsonb)
                  from private.order_items i left join private.sellers s on s.id = i.seller_id
                  where i.order_id = o.id)) as o
      from private.orders o
      left join private.customers c on c.user_id = o.customer_user_id
      left join auth.users u on u.id = o.customer_user_id
      where p_status is null or o.status = p_status
      order by o.created_at desc
      limit 300
    ) x);
end; $function$;

CREATE OR REPLACE FUNCTION public.list_my_orders()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'code', o.order_number, 'status', private.order_status_label(o.status, o.delivery_method), 'status_code', o.status, 'total', o.total,
           'subtotal', o.subtotal, 'shipping', o.shipping_total, 'created_at', o.created_at,
           'region', o.shipping_data->>'region', 'commune', o.shipping_data->>'commune', 'address', o.shipping_data->>'address',
           'delivery_mode', o.delivery_mode, 'payment_method', o.payment_method,
           'delivery_method', o.delivery_method, 'pickup_address', o.shipping_data->>'pickup_address',
           'delivery_window', o.delivery_window, 'delivery_window_label', private.delivery_window_label(o.delivery_window),
           'messages_count', (select count(*) from private.order_messages m where m.order_id = o.id),
           'messages_unread', (select count(*) from private.order_messages m where m.order_id = o.id and m.author = 'admin' and m.read_by_buyer_at is null),
           'delivery_code', case when o.delivery_mode = 'talca' and o.status in ('paid','processing','dispatched') then o.delivery_code end,
           'receipt_paths', to_jsonb(o.receipt_paths), 'receipt_uploaded_at', o.receipt_uploaded_at,
           'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', i.product_name_snapshot,
                       'quantity', i.quantity, 'unit_price', i.unit_price)), '[]'::jsonb)
                     from private.order_items i where i.order_id = o.id),
           'shipments', private.order_shipments_json(o.id))
         order by o.created_at desc), '[]'::jsonb)
  from private.orders o where o.customer_user_id = (select auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.track_order(p_code text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o private.orders;
begin
  select * into o from private.orders
   where order_number = upper(trim(coalesce(p_code, ''))) and lower(buyer_email) = lower(trim(coalesce(p_email, '')));
  if o.id is null then raise exception 'No encontramos un pedido con ese código y correo.'; end if;
  return jsonb_build_object('code', o.order_number, 'status', private.order_status_label(o.status, o.delivery_method), 'created_at', o.created_at,
    'subtotal', o.subtotal, 'shipping', o.shipping_total, 'total', o.total,
    'region', o.shipping_data->>'region', 'commune', o.shipping_data->>'commune',
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', i.product_name_snapshot,
               'quantity', i.quantity, 'unit_price', i.unit_price)), '[]'::jsonb) from private.order_items i where i.order_id = o.id),
    'shipments', private.order_shipments_json(o.id),
    'status_code', o.status, 'guest', o.customer_user_id is null,
    'delivery_mode', o.delivery_mode, 'payment_method', o.payment_method,
    'delivery_method', o.delivery_method, 'pickup_address', o.shipping_data->>'pickup_address',
    'delivery_window', o.delivery_window, 'delivery_window_label', private.delivery_window_label(o.delivery_window),
    'messages_count', (select count(*) from private.order_messages m where m.order_id = o.id),
    'messages_unread', (select count(*) from private.order_messages m where m.order_id = o.id and m.author = 'admin' and m.read_by_buyer_at is null),
    'delivery_code', case when o.delivery_mode = 'talca' and o.status in ('paid','processing','dispatched') then o.delivery_code end,
    'invoices', (select coalesce(jsonb_agg(private.invoice_json(v) - 'file'), '[]'::jsonb) from private.order_invoices v where v.order_id = o.id),
    'claims', case when o.customer_user_id is null then
                (select coalesce(jsonb_agg(private.claim_json(c, 'buyer') - 'photos' order by c.created_at desc), '[]'::jsonb)
                 from private.claims c where c.order_id = o.id) else '[]'::jsonb end);
end; $function$;

CREATE OR REPLACE FUNCTION public.list_my_sales()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select o.created_at, jsonb_build_object(
      'code', o.order_number, 'created_at', o.created_at,
      'status', o.status, 'status_label', private.order_status_label(o.status, o.delivery_method),
      'delivery_mode', o.delivery_mode, 'delivery_method', o.delivery_method, 'payout', private.seller_payout_json(o.id, sh.seller_id),
      'pickup_code', case when o.delivery_mode = 'talca' and o.status in ('paid','processing') and sh.picked_up_at is null then sh.pickup_code end,
      'picked_up_at', sh.picked_up_at,
      'buyer_name', case when o.status in ('paid','processing','dispatched','delivered') and o.delivery_mode is null then o.buyer_name end,
      'buyer_phone', case when o.status in ('paid','processing','dispatched','delivered') and o.delivery_mode is null then o.buyer_phone end,
      'region', o.shipping_data->>'region', 'commune', o.shipping_data->>'commune',
      'address', case when o.status in ('paid','processing','dispatched','delivered') and o.delivery_mode is null then o.shipping_data->>'address' end,
      'notes', case when o.status in ('paid','processing','dispatched','delivered') and o.delivery_mode is null then o.shipping_data->>'notes' end,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', i.product_name_snapshot, 'quantity', i.quantity,
                  'unit_price', i.unit_price, 'line_total', i.line_total) order by i.product_name_snapshot), '[]'::jsonb)
                from private.order_items i where i.order_id = o.id and i.seller_id = sh.seller_id),
      'shipment', jsonb_build_object('status', sh.status, 'status_label', private.shipment_label(sh.status),
                  'shipping_cost', sh.shipping_cost, 'cost_pending', sh.cost_pending,
                  'courier', sh.courier, 'tracking_number', sh.tracking_number)) j
    from private.order_shipments sh join private.orders o on o.id = sh.order_id
    where sh.seller_id = private.current_seller_id()
    union all
    select o.created_at, jsonb_build_object(
      'code', o.order_number, 'created_at', o.created_at, 'status', o.status, 'status_label', private.order_status_label(o.status, o.delivery_method),
      'items', jsonb_agg(jsonb_build_object('product_name', i.product_name_snapshot, 'quantity', i.quantity,
                  'unit_price', i.unit_price, 'line_total', i.line_total)), 'shipment', null)
    from private.order_items i join private.orders o on o.id = i.order_id
    where i.seller_id = private.current_seller_id()
      and not exists (select 1 from private.order_shipments sh where sh.order_id = o.id and sh.seller_id = i.seller_id)
    group by o.id
  ) x;
$function$;

CREATE OR REPLACE FUNCTION public.admin_order_detail(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o private.orders;
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede ver este pedido.'; end if;
  select * into o from private.orders where order_number = upper(trim(coalesce(p_code, '')));
  if o.id is null then raise exception 'No encontramos ese pedido.'; end if;
  return jsonb_build_object('code', o.order_number, 'status', o.status, 'status_label', private.order_status_label(o.status, o.delivery_method),
    'delivery_method', o.delivery_method,
    'guest', o.is_guest, 'buyer_name', o.buyer_name, 'buyer_rut', o.buyer_rut, 'buyer_email', o.buyer_email,
    'buyer_phone', o.buyer_phone, 'shipping_data', o.shipping_data,
    'subtotal', o.subtotal, 'shipping', o.shipping_total, 'total', o.total,
    'shipments', private.order_shipments_json(o.id));
end; $function$;

CREATE OR REPLACE FUNCTION private.admin_email_compose(p_event text, p_ref uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          jsonb_build_array('Entrega', case when o.delivery_method = 'retiro'
                                            then 'Retiro en ' || coalesce(o.shipping_data->>'pickup_address', '4 Oriente 831, Talca') || ' · día y hora por coordinar'
                                            when o.delivery_mode = 'talca'
                                            then 'Despacho a domicilio en Talca · ' || coalesce(private.delivery_window_label(o.delivery_window), 'sin horario')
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
end $function$;
