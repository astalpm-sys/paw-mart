-- Paw Mart: hasta 15 fotos por producto y cambio de orden sin volver a revisión.

-- 1) El límite de fotos sube de 5 a 15. El resto de la validación queda igual.
create or replace function private.valid_product_images(p_seller uuid, p_urls jsonb)
 returns text[]
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare v_out text[] := '{}'; v_url text;
        v_prefix text := 'https://zxwtxrdxmafgtbgwoewq.supabase.co/storage/v1/object/public/product-images/' || p_seller::text || '/';
begin
  if p_urls is null or jsonb_typeof(p_urls) = 'null' then return '{}'; end if;
  if jsonb_typeof(p_urls) <> 'array' or jsonb_array_length(p_urls) > 15 then
    raise exception 'Puedes subir hasta 15 fotos por producto.';
  end if;
  for v_url in select jsonb_array_elements_text(p_urls) loop
    if left(v_url, length(v_prefix)) <> v_prefix
       or substr(v_url, length(v_prefix) + 1) !~ '^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$' then
      raise exception 'Una de las fotos no es válida. Vuelve a subirla.';
    end if;
    v_out := v_out || v_url;
  end loop;
  return v_out;
end; $function$;

-- 2) Cambiar solo el orden de las fotos (las mismas fotos, sin agregar ni quitar)
--    no cambia el estado del producto: si estaba aprobado, sigue publicado.
create or replace function public.reorder_my_product_photos(p_id uuid, p_urls jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_seller uuid := private.current_seller_id(); v_new text[]; v_old text[]; v_id uuid;
begin
  if v_seller is null then raise exception 'Solo los vendedores aprobados pueden ordenar fotos.'; end if;
  select x.image_urls into v_old from private.products x where x.id = p_id and x.seller_id = v_seller for update;
  if not found then raise exception 'Producto no encontrado.'; end if;
  v_new := private.valid_product_images(v_seller, p_urls);
  if cardinality(v_new) <> cardinality(coalesce(v_old, '{}'))
     or not (v_new @> v_old and v_old @> v_new)
     or (select count(distinct u) from unnest(v_new) u) <> cardinality(v_new) then
    raise exception 'Solo puedes cambiar el orden de las fotos que ya tiene el producto.';
  end if;
  update private.products set image_urls = v_new where id = p_id and seller_id = v_seller returning id into v_id;
  return v_id;
end; $function$;

revoke all on function public.reorder_my_product_photos(uuid, jsonb) from public, anon;
grant execute on function public.reorder_my_product_photos(uuid, jsonb) to authenticated;
