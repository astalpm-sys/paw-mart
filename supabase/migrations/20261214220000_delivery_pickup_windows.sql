-- Nuevas franjas horarias para el despacho a domicilio y el retiro en 4 Oriente 831, Talca
-- (pedidas por Ángelo el 2026-12-14): 12 a 16, 16 a 19, 19 a 21 o por acordar.
-- Las franjas antiguas (16-20, 12-20) siguen siendo válidas para los pedidos que ya las tienen.
alter table private.orders drop constraint orders_delivery_window_check;
alter table private.orders add constraint orders_delivery_window_check check (delivery_window is null or delivery_window = any (array['12-16','16-19','19-21','acordar','16-20','12-20']));

CREATE OR REPLACE FUNCTION private.delivery_window_label(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case p when '12-16' then 'Entre 12 y 16 h'
                when '16-19' then 'Entre 16 y 19 h'
                when '19-21' then 'Entre 19 y 21 h'
                when '16-20' then 'Entre 16 y 20 h'
                when '12-20' then 'Cualquier hora entre 12 y 20 h'
                when 'acordar' then 'Otro horario, por acordar'
         end;
$function$;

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
  -- Horario en Talca (despacho o retiro): 12-16, 16-19, 19-21 o por acordar; el día se coordina en los mensajes.
  -- Si no llega (página antigua), queda «por acordar». Una página antigua de despacho aún puede mandar 16-20 o 12-20.
  if v_local then
    v_window := coalesce(v_window, 'acordar');
    if v_window not in ('12-16', '16-19', '19-21', 'acordar')
       and not (v_method = 'domicilio' and v_window in ('16-20', '12-20')) then
      raise exception '%', case when v_method = 'retiro' then 'Elige un horario de retiro.' else 'Elige un horario de entrega.' end;
    end if;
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
    v_when := case when new.delivery_window in ('12-16', '16-19', '19-21')
      then 'Elegiste retirar tu pedido en ' || v_addr || ', ' || lower(private.delivery_window_label(new.delivery_window)) || '. Primero vamos a buscar tus productos a la tienda. Si necesitas otro horario, respóndenos aquí.'
      else 'Elegiste retirar tu pedido en ' || v_addr || '. Primero vamos a buscar tus productos a la tienda; respóndenos aquí qué día y a qué hora te acomoda pasar a retirarlo y lo coordinamos.' end;
    v_body := 'Aprobamos tu pago del pedido ' || new.order_number || '. ' || v_when ||
              ' Te avisaremos en este mismo pedido cuando esté listo para retiro. Al retirarlo, muestra tu código de entrega, que aparece en este pedido.';
    insert into private.order_messages (order_id, author, kind, body, read_by_admin_at)
    values (new.id, 'admin', 'payment_approved', v_body, now());
    if new.customer_user_id is not null and not coalesce(new.is_guest, false) then
      perform private.notify(new.customer_user_id, 'payment_approved', 'Aprobamos tu pago del pedido ' || new.order_number,
        case when new.delivery_window in ('12-16', '16-19', '19-21')
             then 'Elegiste retirar en ' || v_addr || ', ' || lower(private.delivery_window_label(new.delivery_window)) || '. Te avisaremos en el pedido qué día queda listo.'
             else 'Elegiste retirar en ' || v_addr || '. Responde en el pedido, en «Mis pedidos», qué día y hora te acomoda pasar.' end, null, new.id);
    end if;
    return null;
  end if;
  v_when := case new.delivery_window
    when '16-19' then 'Tu entrega se realizará entre las 16 y las 19 h (el horario que elegiste), o según lo que acordemos.'
    when '19-21' then 'Tu entrega se realizará entre las 19 y las 21 h (el horario que elegiste), o según lo que acordemos.'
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
      when 'dispatched' then 'Tu pedido ' || new.order_number || ' ya está listo para retiro en ' || v_addr ||
        case when new.delivery_window in ('12-16', '16-19', '19-21')
             then '. Puedes pasar ' || lower(private.delivery_window_label(new.delivery_window)) || ', el horario que elegiste, o cuando acordemos aquí.'
             else ', en el día y la hora que acordemos. Si aún no lo acordamos, respóndenos aquí.' end ||
        ' Al retirarlo, muestra tu código de entrega, que aparece en este pedido.'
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
                                            then 'Retiro en ' || coalesce(o.shipping_data->>'pickup_address', '4 Oriente 831, Talca') || ' · ' || coalesce(private.delivery_window_label(o.delivery_window), 'día y hora por coordinar')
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
