-- Paw Mart: lista de cuentas inscritas para el panel de administrador (pestaña «Cuentas»).
-- Solo lectura. Solo la puede usar un administrador activo (private.is_admin()).
-- Devuelve: nombre, correo, teléfono, fecha de inscripción, si confirmó el correo,
-- último ingreso, tipo de cuenta (comprador / vendedor / solicitud de vendedor / administrador)
-- y sus pedidos (cantidad, total sin cancelados y fecha del último).

create or replace function public.admin_list_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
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
          'application_status', (select sa.status from private.seller_applications sa
                                  where sa.applicant_user_id = u.id order by sa.created_at desc limit 1),
          'orders', (select count(*) from private.orders o where o.customer_user_id = u.id),
          'orders_open', (select count(*) from private.orders o where o.customer_user_id = u.id
                            and o.status in ('pending', 'paid', 'processing', 'dispatched')),
          'orders_total', (select coalesce(sum(o.total), 0) from private.orders o
                             where o.customer_user_id = u.id and o.status <> 'cancelled'),
          'last_order_at', (select max(o.created_at) from private.orders o where o.customer_user_id = u.id)
        ) as j
      from auth.users u
      left join private.customers c on c.user_id = u.id
      where u.deleted_at is null
    ) x
  );
end; $function$;

revoke all on function public.admin_list_accounts() from public, anon;
grant execute on function public.admin_list_accounts() to authenticated;
