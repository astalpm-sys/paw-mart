-- Paw Mart: ruta de reparto.
-- 1) El comprador marca su casa en un mapa al comprar con despacho a domicilio en Talca;
--    el punto (lat, lng) queda en orders.shipping_data junto a la dirección escrita.
-- 2) El administrador puede ubicar o corregir el punto de un pedido desde «Ruta de reparto»,
--    y queda guardado para la próxima vez.
-- Solo se aceptan puntos en los alrededores de Talca. Nada más cambia en el pedido.

create or replace function private.set_order_point(p_order uuid, p_lat text, p_lng text, p_source text)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_lat numeric; v_lng numeric;
begin
  if p_order is null or p_lat is null or p_lng is null then return false; end if;
  if trim(p_lat) !~ '^-?[0-9]{1,3}(\.[0-9]{1,20})?$' or trim(p_lng) !~ '^-?[0-9]{1,3}(\.[0-9]{1,20})?$' then return false; end if;
  v_lat := round(trim(p_lat)::numeric, 6); v_lng := round(trim(p_lng)::numeric, 6);
  -- Alrededores de Talca (con margen para Maule y San Clemente cercanos).
  if v_lat not between -35.70 and -35.20 or v_lng not between -71.95 and -71.35 then return false; end if;
  update private.orders
     set shipping_data = coalesce(shipping_data, '{}'::jsonb)
                         || jsonb_build_object('lat', v_lat, 'lng', v_lng, 'geo_source', p_source, 'geo_at', now())
   where id = p_order and delivery_mode = 'talca' and coalesce(delivery_method, 'domicilio') <> 'retiro';
  return found;
end; $function$;
revoke all on function private.set_order_point(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.admin_set_order_location(p_order_id uuid, p_lat numeric, p_lng numeric)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if not private.is_admin() then raise exception 'Acceso solo para administradores.'; end if;
  if not private.set_order_point(p_order_id, p_lat::text, p_lng::text, 'admin') then
    raise exception 'No pude guardar el punto: debe estar en Talca y el pedido debe ser con despacho a domicilio.';
  end if;
  return (select jsonb_build_object('lat', shipping_data->'lat', 'lng', shipping_data->'lng', 'geo_source', shipping_data->'geo_source')
            from private.orders where id = p_order_id);
end; $function$;
revoke all on function public.admin_set_order_location(uuid, numeric, numeric) from public, anon;
grant execute on function public.admin_set_order_location(uuid, numeric, numeric) to authenticated;

-- create_order_checkout_choices igual a la versión en vivo (md5 e58ed9dcc2f9e9227acfd49f6dfff189 al 28-12),
-- más una línea al final que guarda el punto marcado por el comprador.
CREATE OR REPLACE FUNCTION public.create_order_checkout_choices(p_items jsonb, p_buyer jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_res jsonb; v_order uuid; r record; v_sels jsonb; v_sum text; v_var jsonb; v_label text;
        o record; v_n int; v_vv jsonb; v_today date := (now() at time zone 'America/Santiago')::date;
        v_sub numeric; v_ship numeric; v_bad text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Tu canasta está vacía.'; end if;
  perform set_config('pawmart.choices_checked', 'on', true);
  v_res := public.create_order_checkout(p_items, p_buyer);
  select o2.id into v_order from private.orders o2 where o2.order_number = v_res->>'code';
  for r in select i.id, i.product_id, i.seller_id, i.quantity, i.product_name_snapshot, p.choice_spec
             from private.order_items i join private.products p on p.id = i.product_id
            where i.order_id = v_order and p.choice_spec is not null loop
    select coalesce(jsonb_agg(c.value), '[]'::jsonb) into v_sels
      from jsonb_array_elements(p_items) e,
           jsonb_array_elements(case when jsonb_typeof(e->'choices') = 'array' then e->'choices' else '[]'::jsonb end) c
     where e->>'product_id' = r.product_id::text;
    v_sum := private.choices_summary(r.choice_spec, v_sels, r.quantity);
    v_var := r.choice_spec->'variants';
    if v_var is null or jsonb_typeof(v_var) <> 'object' then
      update private.order_items
         set selections = v_sels, product_name_snapshot = r.product_name_snapshot || ' · ' || v_sum
       where id = r.id;
      continue;
    end if;
    v_label := coalesce(nullif(trim(r.choice_spec->>'label'), ''), 'Opción');
    delete from private.order_items where id = r.id;
    for o in select x.value #>> '{}' opt, x.ord from jsonb_array_elements(r.choice_spec->'options') with ordinality x(value, ord)
              order by x.ord loop
      v_n := private.variant_count(v_sels, o.opt);
      continue when v_n = 0;
      v_vv := v_var->o.opt;
      if v_vv is null or (v_vv->>'price') is null then
        raise exception 'La opción «%» de % ya no está disponible. Revisa tu canasta.', o.opt, r.product_name_snapshot;
      end if;
      if coalesce((v_vv->>'stock')::int, 0) < v_n then
        raise exception 'No hay stock suficiente de % (% %). Quedan %.', r.product_name_snapshot, lower(v_label), o.opt,
          greatest(coalesce((v_vv->>'stock')::int, 0), 0);
      end if;
      if nullif(v_vv->>'expiry', '')::date < v_today then
        raise exception '% (% %) ya venció. Quítalo de la canasta.', r.product_name_snapshot, lower(v_label), o.opt;
      end if;
      insert into private.order_items (order_id, product_id, seller_id, product_name_snapshot, quantity, unit_price, line_total, selections)
      values (v_order, r.product_id, r.seller_id, r.product_name_snapshot || ' · ' || v_label || ': ' || o.opt,
              v_n, (v_vv->>'price')::numeric, (v_vv->>'price')::numeric * v_n,
              (select jsonb_agg(jsonb_build_array(o.opt)) from generate_series(1, v_n)));
    end loop;
  end loop;
  perform set_config('pawmart.choices_checked', '', true);
  select coalesce(sum(i.line_total), 0) into v_sub from private.order_items i where i.order_id = v_order;
  select shipping_total into v_ship from private.orders where id = v_order;
  if v_sub is distinct from (v_res->>'subtotal')::numeric then
    update private.orders set subtotal = v_sub, total = v_sub + v_ship where id = v_order;
    v_res := v_res || jsonb_build_object('subtotal', v_sub, 'total', v_sub + v_ship);
  end if;
  -- Punto que el comprador marcó en el mapa (solo despacho a domicilio en Talca).
  perform private.set_order_point(v_order, p_buyer->>'lat', p_buyer->>'lng', 'comprador');
  return v_res;
end; $function$;
