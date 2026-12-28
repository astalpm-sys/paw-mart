-- Opciones con precio, stock y vencimiento propios (tallas del collar isabelino, tamaños del tubo endotraqueal,
-- calibres de la sutura).
--
-- * private.products.choice_spec puede llevar "variants": un precio, precio normal, stock y vencimiento por opción.
--     {"label": "Talla", "picks": 1, "max_same": 1, "unit": "collar", "options": ["S", "M", "L", "XL"],
--      "variants": {"S": {"price": 10000, "regular_price": 11000, "stock": 5, "expiry": null}, ...}}
--   Con "variants" se elige una opción por unidad (picks = 1).
-- * El producto queda con stock = suma de las opciones, precio = el menor de las opciones con stock
--   («desde») y vencimiento = el más lejano (el producto sigue a la venta mientras alguna opción no venza).
--   Un trigger lo mantiene así aunque se edite el producto desde el panel.
-- * Al comprar, cada opción es su propia línea del pedido, con su precio y su nombre
--   («Collar isabelino inflable a elección · Talla: M»). Así se ve el precio correcto en Mis compras,
--   Mis ventas, el panel del admin, el seguimiento, el correo de aviso y la comisión.
-- * El stock de cada opción se descuenta al marcar el pedido pagado y se devuelve si se anula,
--   igual que el stock del producto.

-- ---------- ayudas ----------
create or replace function private.variant_count(p_sels jsonb, p_opt text)
returns int language sql immutable set search_path to '' as $f$
  select count(*)::int from jsonb_array_elements(coalesce(p_sels, '[]'::jsonb)) u, jsonb_array_elements(u.value) x
   where x.value #>> '{}' = p_opt;
$f$;
revoke all on function private.variant_count(jsonb, text) from public, anon, authenticated;

-- Producto con opciones con precio: stock, precio «desde» y vencimiento salen de las opciones.
create or replace function private.sync_variant_product()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare v jsonb := new.choice_spec->'variants'; v_stock int; v_price numeric; v_reg numeric; v_exp date;
begin
  if v is null or jsonb_typeof(v) <> 'object' then return new; end if;
  select coalesce(sum(greatest(coalesce((e.value->>'stock')::int, 0), 0)), 0)::int into v_stock from jsonb_each(v) e;
  -- Precio «desde»: el menor entre las opciones con stock (si ninguna tiene, el menor de todas).
  select x.price, x.reg into v_price, v_reg from (
    select (e.value->>'price')::numeric price, nullif(e.value->>'regular_price', '')::numeric reg,
           coalesce((e.value->>'stock')::int, 0) > 0 has_stock
      from jsonb_each(v) e where (e.value->>'price') is not null) x
   order by x.has_stock desc, x.price, x.reg nulls last limit 1;
  select max(nullif(e.value->>'expiry', '')::date) into v_exp from jsonb_each(v) e;
  new.stock := v_stock;
  if v_price is not null then new.price := v_price; new.regular_price := coalesce(v_reg, v_price); end if;
  if v_exp is not null then new.expiration_date := v_exp; end if;
  new.choice_spec := jsonb_set(new.choice_spec, '{picks}', '1'::jsonb);
  new.choice_spec := jsonb_set(new.choice_spec, '{max_same}', '1'::jsonb);
  return new;
end; $function$;
revoke all on function private.sync_variant_product() from public, anon, authenticated;

drop trigger if exists products_sync_variants on private.products;
create trigger products_sync_variants before insert or update on private.products
  for each row execute function private.sync_variant_product();

-- ---------- compra ----------
-- Igual que antes, más: en productos con opciones con precio revisa stock y vencimiento de cada opción
-- y separa la línea en una por opción, con su precio. Luego rehace el subtotal y el total del pedido.
create or replace function public.create_order_checkout_choices(p_items jsonb, p_buyer jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
    -- Opciones con precio: una línea por opción elegida.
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
  -- Subtotal y total con los precios de cada opción (el despacho no cambia).
  select coalesce(sum(i.line_total), 0) into v_sub from private.order_items i where i.order_id = v_order;
  select shipping_total into v_ship from private.orders where id = v_order;
  if v_sub is distinct from (v_res->>'subtotal')::numeric then
    update private.orders set subtotal = v_sub, total = v_sub + v_ship where id = v_order;
    v_res := v_res || jsonb_build_object('subtotal', v_sub, 'total', v_sub + v_ship);
  end if;
  return v_res;
end; $function$;
revoke all on function public.create_order_checkout_choices(jsonb, jsonb) from public;
grant execute on function public.create_order_checkout_choices(jsonb, jsonb) to anon, authenticated;

-- ---------- stock por opción ----------
-- Al pagar descuenta el stock de cada opción; al anular un pedido pagado lo devuelve.
-- (El stock del producto lo descuenta admin_set_order_status; aquí queda igual a la suma de las opciones.)
create or replace function private.order_variant_stock()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare v_sign int; it record; v_spec jsonb; v_left int; o record; v_n int;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and old.status = 'pending' then v_sign := -1;
  elsif new.status = 'cancelled' and old.status in ('paid', 'processing') then v_sign := 1;
  else return new; end if;
  for it in select i.product_id, i.selections, i.product_name_snapshot from private.order_items i
             where i.order_id = new.id and i.product_id is not null and jsonb_typeof(i.selections) = 'array'
             order by i.product_id loop
    select choice_spec into v_spec from private.products where id = it.product_id for update;
    continue when v_spec is null or jsonb_typeof(v_spec->'variants') is distinct from 'object';
    for o in select e.key opt from jsonb_each(v_spec->'variants') e loop
      v_n := private.variant_count(it.selections, o.opt);
      continue when v_n = 0;
      v_left := coalesce((v_spec #>> array['variants', o.opt, 'stock'])::int, 0) + v_sign * v_n;
      if v_left < 0 then
        raise exception 'No hay stock suficiente de % para este pedido.', it.product_name_snapshot;
      end if;
      v_spec := jsonb_set(v_spec, array['variants', o.opt, 'stock'], to_jsonb(v_left));
    end loop;
    update private.products set choice_spec = v_spec where id = it.product_id;
  end loop;
  return new;
end; $function$;
revoke all on function private.order_variant_stock() from public, anon, authenticated;

drop trigger if exists orders_variant_stock on private.orders;
create trigger orders_variant_stock after update of status on private.orders
  for each row execute function private.order_variant_stock();
