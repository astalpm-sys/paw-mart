-- Opciones a elección por producto (por ejemplo, los 4 sabores del «Churu pack 4 tubos a elección»).
--
-- * private.products.choice_spec: qué se elige. Ejemplo:
--     {"label": "Sabores", "picks": 4, "max_same": 2,
--      "options": ["atún", "atún con camarón", "pollo", "pollo con queso", "pollo con ostión"]}
--   picks = cuántas opciones elige el comprador por unidad; max_same = cuántas veces puede repetir una;
--   unit = cómo se llama cada unidad en el pedido («pack», «bolsa»).
--   Vacío (null) = el producto no tiene opciones, todo sigue igual.
-- * private.order_items.selections: lo que eligió el comprador, una lista por unidad comprada
--   (2 packs = 2 listas de 4 sabores). Además, el nombre guardado en el pedido lleva los sabores
--   («Churu pack 4 tubos a elección · Sabores: atún ×2, pollo, pollo con queso»), así se ven
--   en «Mis compras», «Mis ventas», el panel del admin, el seguimiento y el correo de aviso sin
--   cambiar cada pantalla.
-- * public.create_order_checkout_choices: la compra nueva. Revisa las elecciones y llama a
--   create_order_checkout. Una página antigua (sin selector) no puede comprar un producto con
--   opciones: el pedido se rechaza con un aviso para actualizar la página.

alter table private.products add column if not exists choice_spec jsonb;
alter table private.order_items add column if not exists selections jsonb;

-- Revisa las elecciones de una línea del pedido y devuelve el texto que se agrega al nombre.
create or replace function private.choices_summary(p_spec jsonb, p_sels jsonb, p_qty int)
returns text
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v_label text := coalesce(nullif(trim(p_spec->>'label'), ''), 'Opciones');
  v_picks int := coalesce((p_spec->>'picks')::int, 1);
  v_max int := coalesce((p_spec->>'max_same')::int, v_picks);
  v_unit text := coalesce(nullif(trim(p_spec->>'unit'), ''), 'unidad');
  v_opts jsonb := coalesce(p_spec->'options', '[]'::jsonb);
  v_pack jsonb; v_n int := 0; v_parts text[] := '{}'; v_txt text; v_bad text;
begin
  if jsonb_typeof(p_sels) <> 'array' or jsonb_array_length(p_sels) <> p_qty then
    raise exception 'Falta elegir % en tu canasta. Si no ves dónde elegir, actualiza la página.', lower(v_label);
  end if;
  for v_pack in select value from jsonb_array_elements(p_sels) loop
    v_n := v_n + 1;
    if jsonb_typeof(v_pack) <> 'array' or jsonb_array_length(v_pack) <> v_picks then
      raise exception 'Revisa tu canasta: en cada % se eligen % (%).', v_unit, v_picks, lower(v_label);
    end if;
    select x.value #>> '{}' into v_bad from jsonb_array_elements(v_pack) x
     where jsonb_typeof(x.value) <> 'string' or not (v_opts @> jsonb_build_array(x.value)) limit 1;
    if found then raise exception 'Una de las opciones elegidas ya no está disponible. Revisa tu canasta.'; end if;
    select x.value #>> '{}' into v_bad from jsonb_array_elements(v_pack) x
     group by x.value having count(*) > v_max limit 1;
    if found then
      raise exception 'Puedes repetir «%» como máximo % veces por %.', v_bad, v_max, v_unit;
    end if;
    -- Texto en el orden de la lista de opciones: «atún ×2, pollo, pollo con queso».
    select string_agg(o.value #>> '{}' || case when c.n > 1 then ' ×' || c.n else '' end, ', ' order by o.ord)
      into v_txt
      from jsonb_array_elements(v_opts) with ordinality o(value, ord)
      join (select x.value, count(*) n from jsonb_array_elements(v_pack) x group by x.value) c on c.value = o.value;
    v_parts := v_parts || (case when p_qty > 1 then v_unit || ' ' || v_n || ': ' else '' end || v_txt);
  end loop;
  return v_label || ': ' || array_to_string(v_parts, '; ');
end; $function$;
revoke all on function private.choices_summary(jsonb, jsonb, int) from public, anon, authenticated;

-- Las páginas antiguas (sin selector) no pueden comprar productos con opciones.
create or replace function private.guard_order_item_choices()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if coalesce(current_setting('pawmart.choices_checked', true), '') <> 'on'
     and exists (select 1 from private.products p where p.id = new.product_id and p.choice_spec is not null) then
    raise exception 'Este producto tiene opciones a elección. Actualiza la página (o cierra y abre la app) para elegirlas.';
  end if;
  return new;
end; $function$;
revoke all on function private.guard_order_item_choices() from public, anon, authenticated;

drop trigger if exists order_items_guard_choices on private.order_items;
create trigger order_items_guard_choices before insert on private.order_items
  for each row execute function private.guard_order_item_choices();

-- Compra con opciones. p_items: [{product_id, quantity, choices: [[...], [...]]}, ...]
-- (choices solo en productos con opciones; una lista por unidad). Mismo p_buyer que create_order_checkout.
create or replace function public.create_order_checkout_choices(p_items jsonb, p_buyer jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_res jsonb; v_order uuid; r record; v_sels jsonb; v_sum text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Tu canasta está vacía.'; end if;
  perform set_config('pawmart.choices_checked', 'on', true);
  v_res := public.create_order_checkout(p_items, p_buyer);
  perform set_config('pawmart.choices_checked', '', true);
  select o.id into v_order from private.orders o where o.order_number = v_res->>'code';
  for r in select i.id, i.product_id, i.quantity, i.product_name_snapshot, p.choice_spec
             from private.order_items i join private.products p on p.id = i.product_id
            where i.order_id = v_order and p.choice_spec is not null loop
    select coalesce(jsonb_agg(c.value), '[]'::jsonb) into v_sels
      from jsonb_array_elements(p_items) e,
           jsonb_array_elements(case when jsonb_typeof(e->'choices') = 'array' then e->'choices' else '[]'::jsonb end) c
     where e->>'product_id' = r.product_id::text;
    v_sum := private.choices_summary(r.choice_spec, v_sels, r.quantity);
    update private.order_items
       set selections = v_sels, product_name_snapshot = r.product_name_snapshot || ' · ' || v_sum
     where id = r.id;
  end loop;
  return v_res;
end; $function$;
revoke all on function public.create_order_checkout_choices(jsonb, jsonb) from public;
grant execute on function public.create_order_checkout_choices(jsonb, jsonb) to anon, authenticated;

-- Opciones de los productos que se ven en la tienda: {"<id>": {...choice_spec}}.
create or replace function public.list_product_choices()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_object_agg(p.id, p.choice_spec), '{}'::jsonb)
    from private.products p
   where p.choice_spec is not null and p.status = 'approved';
$function$;
revoke all on function public.list_product_choices() from public;
grant execute on function public.list_product_choices() to anon, authenticated;

-- Churu pack 4 tubos a elección: 4 tubos entre 5 sabores, un sabor como máximo 2 veces.
update private.products
   set choice_spec = '{"label": "Sabores", "picks": 4, "max_same": 2, "unit": "pack",
                       "options": ["atún", "atún con camarón", "pollo", "pollo con queso", "pollo con ostión"]}'::jsonb
 where id = '9f29f683-3301-41ed-acc0-f6a8201134f7';

-- Arena Catit Go Natural 5,6 kg a elección: un aroma por bolsa, natural o lavanda.
update private.products
   set choice_spec = '{"label": "Aroma", "picks": 1, "max_same": 1, "unit": "bolsa",
                       "options": ["natural", "lavanda"]}'::jsonb
 where id = '377d56e9-64b1-4a1c-bc46-1c098325d48e';

-- La descripción ya no pide escribir la elección en el mensaje del pedido.
update private.products
   set description = replace(description, 'Después de comprar, escríbenos tus sabores en el mensaje del pedido.',
                             'Al agregarlo al carrito eliges tus 4 sabores.')
 where id = '9f29f683-3301-41ed-acc0-f6a8201134f7';
update private.products
   set description = replace(description, 'Después de comprar, escríbenos el aroma de cada bolsa en el mensaje del pedido.',
                             'Al agregarla al carrito eliges el aroma de cada bolsa.')
 where id = '377d56e9-64b1-4a1c-bc46-1c098325d48e';
