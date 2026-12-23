-- Paw Mart · planes iguales a la oferta enviada a las tiendas (22-12-2026)
-- 1. Cuatro planes mensuales: Esencial $9.990, Plus $12.990, Premium $14.990, Full $19.990.
--    Se mantienen los 2 meses gratis (el período de prueba cuenta como Plan Esencial).
--    El plan anual queda oculto.
-- 2. Comisión por tienda: el admin la fija para cada vendedor (por ejemplo entre 7 % y 10 %).
--    Si no la fija, vale la comisión general de «Tarifas y planes» (hoy 10 %).
-- 3. Banner incluido en el plan: Plus hasta 20 productos; Premium y Full sin límite.
--    Con banner incluido, destacar un producto no genera cobro y se activa al tiro.
--    Sin cupo incluido, se sigue cobrando la tarifa diaria como hoy.

-- ---------- esquema ----------
alter table private.subscription_plans drop constraint if exists subscription_plans_code_check;
alter table private.subscription_plans add constraint subscription_plans_code_check
  check (code = any (array['monthly','annual','plus','premium','full']));
alter table private.subscription_plans
  add column if not exists featured_included boolean not null default false,
  add column if not exists featured_limit integer;
alter table private.subscription_plans drop constraint if exists subscription_plans_featured_limit_check;
alter table private.subscription_plans add constraint subscription_plans_featured_limit_check
  check (featured_limit is null or featured_limit > 0);

alter table private.sellers add column if not exists commission_percent numeric;
alter table private.sellers drop constraint if exists sellers_commission_percent_check;
alter table private.sellers add constraint sellers_commission_percent_check
  check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 50));

alter table private.sponsored_requests add column if not exists included boolean not null default false;

-- ---------- planes ----------
update private.subscription_plans
   set name = 'Plan Esencial', price = 9990, months = 1, sort_order = 1, is_active = true,
       featured_included = false, featured_limit = null, updated_at = now(),
       description = 'Publica tus productos, maneja tu inventario y recibe alarmas. Asistencia de lunes a domingo, de 09:00 a 23:00.'
 where code = 'monthly';

insert into private.subscription_plans (code, name, months, price, description, is_active, sort_order, featured_included, featured_limit)
values
  ('plus', 'Plan Plus', 1, 12990,
   'Todo lo del Plan Esencial y hasta 20 productos destacados en el banner de la tienda, sin costo extra.',
   true, 2, true, 20),
  ('premium', 'Plan Premium', 1, 14990,
   'Todo lo del Plan Plus, con banner sin límite y publicidad. La publicidad la coordina Paw Mart contigo.',
   true, 3, true, null),
  ('full', 'Plan Full', 1, 19990,
   'Todo lo del Plan Premium y la posibilidad de ofrecer servicios veterinarios. Los servicios los coordina Paw Mart contigo.',
   true, 4, true, null)
on conflict (code) do update
   set name = excluded.name, months = excluded.months, price = excluded.price, description = excluded.description,
       is_active = excluded.is_active, sort_order = excluded.sort_order,
       featured_included = excluded.featured_included, featured_limit = excluded.featured_limit, updated_at = now();

update private.subscription_plans set is_active = false, sort_order = 9, updated_at = now() where code = 'annual';

-- ---------- ayudantes ----------
create or replace function private.seller_commission_rate(p_seller uuid)
 returns numeric language sql stable security definer set search_path to ''
as $function$
  select coalesce((select s.commission_percent from private.sellers s where s.id = p_seller),
                  (select r.commission_percent from private.revenue_settings r where r.id));
$function$;

create or replace function private.seller_current_plan_code(p_seller uuid)
 returns text language sql stable security definer set search_path to ''
as $function$
  select ss.plan_code from private.seller_subscriptions ss
   where ss.seller_id = p_seller and ss.status = 'active' and ss.starts_at <= now() and ss.ends_at > now()
   order by ss.ends_at desc limit 1;
$function$;

create or replace function private.seller_featured_used(p_seller uuid)
 returns integer language sql stable security definer set search_path to ''
as $function$
  select count(distinct r.product_id)::int from private.sponsored_requests r
   where r.seller_id = p_seller and r.included and r.status = 'active' and r.ends_at > now();
$function$;

revoke all on function private.seller_commission_rate(uuid) from public, anon, authenticated;
revoke all on function private.seller_current_plan_code(uuid) from public, anon, authenticated;
revoke all on function private.seller_featured_used(uuid) from public, anon, authenticated;

-- ---------- comisión por tienda en pedidos ----------
create or replace function private.order_commission_charges()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
declare v_rate numeric; it record; v_amount numeric; v_local boolean := new.delivery_mode = 'talca';
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    for it in select i.seller_id, sum(i.line_total) as base from private.order_items i
              where i.order_id = new.id and i.seller_id is not null group by 1 loop
      v_rate := private.seller_commission_rate(it.seller_id);
      if v_rate is not null and v_rate > 0 then
        v_amount := round(it.base * v_rate / 100);
        insert into private.seller_charges (seller_id, kind, description, amount, order_id, base_amount, rate, status, paid_at, note)
        values (it.seller_id, 'commission',
                'Comisión ' || replace(trim_scale(v_rate)::text, '.', ',') || '% del pedido ' || coalesce(new.order_number, ''),
                v_amount, new.id, it.base, v_rate,
                case when v_local then 'paid' else 'pending' end,
                case when v_local then now() end,
                case when v_local then 'Se descuenta del pago que Paw Mart te hace al retirar el producto.' end)
        on conflict (order_id, seller_id) where kind = 'commission' do nothing;
      end if;
    end loop;
  elsif new.status in ('cancelled','refunded') and old.status is distinct from new.status then
    update private.seller_charges set status = 'cancelled', cancelled_at = now(),
           note = 'Pedido ' || private.label('order', new.status) || '.'
     where order_id = new.id and kind = 'commission'
       and (status = 'pending' or (v_local and status = 'paid'));
  end if;
  return new;
end; $function$;

create or replace function private.seller_payout_json(p_order uuid, p_seller uuid)
 returns jsonb language sql stable security definer set search_path to ''
as $function$
  with b as (select coalesce(sum(i.line_total), 0) as base from private.order_items i where i.order_id = p_order and i.seller_id = p_seller),
       c as (select ch.rate, ch.amount from private.seller_charges ch
             where ch.order_id = p_order and ch.seller_id = p_seller and ch.kind = 'commission' and ch.status <> 'cancelled'),
       s as (select private.seller_commission_rate(p_seller) as rate)
  select jsonb_build_object('base', b.base,
    'commission_percent', coalesce((select rate from c), (select rate from s)),
    'commission', coalesce((select amount from c), round(b.base * (select rate from s) / 100)),
    'payout', case when coalesce((select rate from c), (select rate from s)) is null then null
                   else b.base - coalesce((select amount from c), round(b.base * (select rate from s) / 100)) end)
  from b;
$function$;

create or replace function public.get_seller_sale_terms()
 returns jsonb language sql stable security definer set search_path to ''
as $function$
  select jsonb_build_object(
    'commission_percent', coalesce(private.seller_commission_rate(private.current_seller_id()),
                                   (select r.commission_percent from private.revenue_settings r where r.id)),
    'local_delivery', ps.local_delivery, 'delivery_commune', ps.delivery_commune)
  from private.payment_settings ps where ps.id;
$function$;

-- ---------- «Mi plan» del vendedor ----------
create or replace function public.get_my_plan()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare v_seller uuid := private.current_seller_id(); st private.revenue_settings; cur private.seller_subscriptions;
        pend private.seller_subscriptions; nxt private.seller_subscriptions; cp private.subscription_plans;
begin
  if v_seller is null then raise exception 'Solo los vendedores aprobados tienen plan.'; end if;
  select * into st from private.revenue_settings where id;
  select * into cur from private.seller_subscriptions
   where seller_id = v_seller and status = 'active' and starts_at <= now() and ends_at > now()
   order by ends_at desc limit 1;
  select * into nxt from private.seller_subscriptions
   where seller_id = v_seller and status = 'active' and starts_at > now() order by starts_at limit 1;
  select * into pend from private.seller_subscriptions where seller_id = v_seller and status = 'pending';
  select * into cp from private.subscription_plans where code = cur.plan_code;
  return jsonb_build_object(
    'commission_percent', private.seller_commission_rate(v_seller),
    'featured_price_per_day', st.featured_price_per_day,
    'plan_required', st.plan_required,
    'payment_instructions', st.payment_instructions,
    'has_plan', cur.id is not null,
    'plan_until', private.seller_plan_until(v_seller),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'months', p.months,
                'price', p.price, 'description', p.description,
                'featured_included', p.featured_included, 'featured_limit', p.featured_limit) order by p.sort_order), '[]'::jsonb)
              from private.subscription_plans p where p.is_active),
    'current', case when cur.id is null then null else jsonb_build_object('plan_name', cur.plan_name,
                'plan_code', cur.plan_code, 'base_plan_name', cp.name,
                'starts_at', cur.starts_at, 'ends_at', cur.ends_at, 'granted', cur.granted,
                'days_left', greatest(0, ceil(extract(epoch from (cur.ends_at - now())) / 86400))::int) end,
    'featured_included', coalesce(cp.featured_included, false),
    'featured_limit', cp.featured_limit,
    'featured_used', private.seller_featured_used(v_seller),
    'next', case when nxt.id is null then null else jsonb_build_object('plan_name', nxt.plan_name,
                'starts_at', nxt.starts_at, 'ends_at', nxt.ends_at) end,
    'pending', case when pend.id is null then null else jsonb_build_object('id', pend.id, 'plan_name', pend.plan_name,
                'price', pend.price, 'created_at', pend.created_at,
                'charge_code', (select c.code from private.seller_charges c where c.subscription_id = pend.id
                                 and c.status = 'pending' limit 1)) end,
    'pending_total', (select coalesce(sum(c.amount), 0) from private.seller_charges c
                      where c.seller_id = v_seller and c.status = 'pending'),
    'charges', (select coalesce(jsonb_agg(private.charge_json(c) order by c.created_at desc), '[]'::jsonb)
                from (select * from private.seller_charges c2 where c2.seller_id = v_seller
                      order by c2.created_at desc limit 100) c));
end; $function$;

-- ---------- destacar: incluido en el plan o pagado ----------
drop function if exists public.request_sponsorship(uuid, integer);
create function public.request_sponsorship(p_product_id uuid, p_days integer)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_seller uuid := private.current_seller_id(); v_ppd numeric; v_req uuid; v_name text;
        cp private.subscription_plans; v_used int; v_until timestamptz;
begin
  if v_seller is null then raise exception 'Solo los vendedores aprobados pueden solicitar promoción.'; end if;
  if p_days not in (3,7,14,30) then raise exception 'Elige 3, 7, 14 o 30 días.'; end if;
  select name into v_name from private.products where id = p_product_id and seller_id = v_seller and status = 'approved';
  if v_name is null then raise exception 'Selecciona una de tus publicaciones aprobadas.'; end if;
  if exists (select 1 from private.sponsored_requests where product_id = p_product_id and status = 'pending') then
    raise exception 'Ya existe una solicitud pendiente para este producto.';
  end if;

  select * into cp from private.subscription_plans where code = private.seller_current_plan_code(v_seller);
  if coalesce(cp.featured_included, false) then
    v_used := private.seller_featured_used(v_seller);
    if cp.featured_limit is null or v_used < cp.featured_limit
       or exists (select 1 from private.sponsored_requests r where r.seller_id = v_seller and r.product_id = p_product_id
                  and r.included and r.status = 'active' and r.ends_at > now()) then
      insert into private.sponsored_requests (seller_id, product_id, days, price, price_per_day, included, notes)
      values (v_seller, p_product_id, p_days, 0, 0, true, 'Incluido en el ' || cp.name || '.') returning id into v_req;
      v_until := private.activate_featured(v_req);
      perform private.audit('featured_included', 'product', p_product_id::text,
        jsonb_build_object('days', p_days, 'plan', cp.code, 'until', v_until));
      return jsonb_build_object('included', true, 'plan_name', cp.name, 'ends_at', v_until);
    end if;
  end if;

  select featured_price_per_day into v_ppd from private.revenue_settings where id;
  if v_ppd is null then raise exception 'Paw Mart aún no define la tarifa para destacar productos. Vuelve a intentarlo pronto.'; end if;
  insert into private.sponsored_requests (seller_id, product_id, days, price, price_per_day)
  values (v_seller, p_product_id, p_days, v_ppd * p_days, v_ppd) returning id into v_req;
  insert into private.seller_charges (seller_id, kind, description, amount, sponsored_request_id)
  values (v_seller, 'featured', 'Destacar «' || left(v_name, 120) || '» por ' || p_days || ' días', v_ppd * p_days, v_req);
  perform private.audit('featured_requested', 'product', p_product_id::text, jsonb_build_object('days', p_days, 'price', v_ppd * p_days));
  return jsonb_build_object('included', false, 'amount', v_ppd * p_days);
end; $function$;
revoke all on function public.request_sponsorship(uuid, integer) from public, anon;
grant execute on function public.request_sponsorship(uuid, integer) to authenticated, service_role;

-- ---------- admin: tarifas y planes ----------
create or replace function public.admin_get_revenue_settings()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare st private.revenue_settings;
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  select * into st from private.revenue_settings where id;
  return jsonb_build_object('commission_percent', st.commission_percent, 'featured_price_per_day', st.featured_price_per_day,
    'plan_required', st.plan_required, 'payment_instructions', st.payment_instructions, 'updated_at', st.updated_at,
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'months', p.months, 'price', p.price,
                'description', p.description, 'is_active', p.is_active,
                'featured_included', p.featured_included, 'featured_limit', p.featured_limit) order by p.sort_order), '[]'::jsonb)
              from private.subscription_plans p),
    'sellers_without_plan', (select count(*) from private.sellers s where s.status = 'active' and not private.seller_has_plan(s.id)));
end; $function$;

create or replace function public.admin_save_revenue_settings(p jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_comm numeric; v_ppd numeric; v_req boolean; v_instr text; pl jsonb; v_price numeric; v_name text; v_desc text;
        v_inc boolean; v_lim integer;
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  begin
    v_comm := nullif(trim(coalesce(p->>'commission_percent', '')), '')::numeric;
    v_ppd := nullif(trim(coalesce(p->>'featured_price_per_day', '')), '')::numeric;
  exception when others then raise exception 'Revisa los números: usa solo dígitos (y coma o punto en el porcentaje).';
  end;
  if v_comm is not null and (v_comm < 0 or v_comm > 50) then raise exception 'La comisión debe estar entre 0 y 50 %%.'; end if;
  if v_ppd is not null and (v_ppd < 0 or v_ppd <> round(v_ppd)) then raise exception 'La tarifa diaria de destacados debe ser un monto entero en pesos.'; end if;
  v_req := coalesce((p->>'plan_required')::boolean, false);
  v_instr := nullif(trim(coalesce(p->>'payment_instructions', '')), '');
  if char_length(v_instr) > 1500 then raise exception 'Las instrucciones de pago son muy largas (máximo 1.500 caracteres).'; end if;
  for pl in select * from jsonb_array_elements(coalesce(p->'plans', '[]'::jsonb)) loop
    begin
      v_price := nullif(trim(coalesce(pl->>'price', '')), '')::numeric;
      v_lim := nullif(trim(coalesce(pl->>'featured_limit', '')), '')::integer;
    exception when others then raise exception 'Revisa el precio y el cupo de banner de los planes: usa solo dígitos.'; end;
    if v_price is not null and (v_price < 0 or v_price <> round(v_price)) then raise exception 'El precio de un plan debe ser un monto entero en pesos.'; end if;
    if v_lim is not null and v_lim <= 0 then raise exception 'El cupo de productos en el banner debe ser mayor que cero (vacío = sin límite).'; end if;
    v_inc := coalesce((pl->>'featured_included')::boolean, false);
    v_name := trim(coalesce(pl->>'name', ''));
    if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'Cada plan necesita un nombre de 2 a 60 letras.'; end if;
    v_desc := nullif(trim(coalesce(pl->>'description', '')), '');
    if char_length(v_desc) > 400 then raise exception 'La descripción de un plan es muy larga (máximo 400 caracteres).'; end if;
    update private.subscription_plans set name = v_name, price = v_price, description = v_desc,
           is_active = coalesce((pl->>'is_active')::boolean, true),
           featured_included = v_inc, featured_limit = case when v_inc then v_lim end, updated_at = now()
     where code = pl->>'code';
  end loop;
  if v_req and not exists (select 1 from private.subscription_plans where is_active and price is not null) then
    raise exception 'Para exigir plan, primero define el precio de al menos un plan activo.';
  end if;
  update private.revenue_settings set commission_percent = v_comm, featured_price_per_day = v_ppd, plan_required = v_req,
         payment_instructions = v_instr, updated_at = now(), updated_by = (select auth.uid()) where id;
  perform private.audit('revenue_settings_saved', 'settings', 'revenue',
    jsonb_build_object('commission_percent', v_comm, 'featured_price_per_day', v_ppd, 'plan_required', v_req,
                       'plans', (select jsonb_agg(jsonb_build_object('code', code, 'price', price, 'active', is_active,
                                  'featured_included', featured_included, 'featured_limit', featured_limit)) from private.subscription_plans)));
  return public.admin_get_revenue_settings();
end; $function$;

-- ---------- admin: comisión de cada tienda ----------
create or replace function public.admin_set_seller_commission(p_seller_id uuid, p_percent text, p_note text)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_rate numeric; v_old numeric; v_name text; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  if v_note is null then raise exception 'Escribe el motivo (queda en la auditoría).'; end if;
  select business_name, commission_percent into v_name, v_old from private.sellers where id = p_seller_id;
  if v_name is null then raise exception 'Vendedor no encontrado.'; end if;
  begin
    v_rate := nullif(replace(replace(trim(coalesce(p_percent, '')), '%', ''), ',', '.'), '')::numeric;
  exception when others then raise exception 'Escribe el porcentaje solo con números, por ejemplo 8 o 7,5.';
  end;
  if v_rate is not null and (v_rate < 0 or v_rate > 50) then raise exception 'La comisión debe estar entre 0 y 50 %%.'; end if;
  update private.sellers set commission_percent = v_rate where id = p_seller_id;
  perform private.audit('seller_commission_set', 'seller', p_seller_id::text,
    jsonb_build_object('from', v_old, 'to', v_rate, 'note', v_note));
  return jsonb_build_object('commission_percent', v_rate, 'effective', private.seller_commission_rate(p_seller_id),
    'message', case when v_rate is null
      then v_name || ' vuelve a la comisión general (' || coalesce(replace(trim_scale(private.seller_commission_rate(p_seller_id))::text, '.', ',') || ' %', 'por definir') || ').'
      else v_name || ' paga ' || replace(trim_scale(v_rate)::text, '.', ',') || ' % de comisión en sus próximos pedidos.' end);
end; $function$;
revoke all on function public.admin_set_seller_commission(uuid, text, text) from public, anon;
grant execute on function public.admin_set_seller_commission(uuid, text, text) to authenticated, service_role;

create or replace function public.admin_revenue_summary()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare v_now timestamp := now() at time zone 'America/Santiago';
begin
  if not private.can_manage_finance() then raise exception 'Acceso solo para el superadministrador o finanzas.'; end if;
  return jsonb_build_object(
    'pending_total', (select coalesce(sum(amount), 0) from private.seller_charges where status = 'pending'),
    'pending_count', (select count(*) from private.seller_charges where status = 'pending'),
    'paid_month', (select coalesce(sum(amount), 0) from private.seller_charges where status = 'paid'
                   and date_trunc('month', paid_at at time zone 'America/Santiago') = date_trunc('month', v_now)),
    'paid_year', (select coalesce(sum(amount), 0) from private.seller_charges where status = 'paid'
                  and date_trunc('year', paid_at at time zone 'America/Santiago') = date_trunc('year', v_now)),
    'active_plans', (select count(distinct seller_id) from private.seller_subscriptions
                     where status = 'active' and starts_at <= now() and ends_at > now()),
    'active_featured', (select count(*) from private.sponsored_requests where status = 'active' and starts_at <= now() and ends_at > now()),
    'commission_default', (select r.commission_percent from private.revenue_settings r where r.id),
    'months', (select coalesce(jsonb_agg(m order by m->>'month' desc), '[]'::jsonb) from (
        select jsonb_build_object('month', to_char(date_trunc('month', paid_at at time zone 'America/Santiago'), 'YYYY-MM'),
          'subscription', coalesce(sum(amount) filter (where kind = 'subscription'), 0),
          'featured', coalesce(sum(amount) filter (where kind = 'featured'), 0),
          'commission', coalesce(sum(amount) filter (where kind = 'commission'), 0),
          'total', coalesce(sum(amount), 0)) m
        from private.seller_charges where status = 'paid' and paid_at > now() - interval '12 months'
        group by date_trunc('month', paid_at at time zone 'America/Santiago')) x),
    'sellers', (select coalesce(jsonb_agg(jsonb_build_object('seller_id', s.id, 'seller', s.business_name,
                  'has_plan', private.seller_has_plan(s.id), 'plan_until', private.seller_plan_until(s.id),
                  'plan_name', (select ss.plan_name from private.seller_subscriptions ss where ss.seller_id = s.id
                                and ss.status = 'active' and ss.starts_at <= now() and ss.ends_at > now() order by ss.ends_at desc limit 1),
                  'pending_plan', exists (select 1 from private.seller_subscriptions ss where ss.seller_id = s.id and ss.status = 'pending'),
                  'commission_percent', s.commission_percent,
                  'commission_effective', private.seller_commission_rate(s.id),
                  'owed', (select coalesce(sum(c.amount), 0) from private.seller_charges c where c.seller_id = s.id and c.status = 'pending'))
                  order by s.business_name), '[]'::jsonb)
                from private.sellers s where s.status = 'active'));
end; $function$;
