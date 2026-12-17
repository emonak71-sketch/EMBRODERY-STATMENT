-- Read-only access to the signed-in customer's owner-recorded subscription payments.
-- Existing grants, payments and accounting records are left untouched.
create or replace function public.get_my_subscription_payment_history()
returns table (
  grant_id uuid, granted_days integer, payment_date date,
  payment_amount_bdt numeric, payment_method text, payment_reference text,
  starts_at timestamptz, ends_at timestamptz, revoked_at timestamptz, created_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception using errcode='42501', message='Sign in required.';
  end if;
  return query
    select g.id,g.granted_days,g.payment_date,g.payment_amount_bdt,g.payment_method,
      g.payment_reference,g.starts_at,g.ends_at,g.revoked_at,g.created_at
    from private.admin_access_grants g
    where g.user_id=auth.uid()
    order by g.created_at desc
    limit 200;
end;
$function$;
revoke all on function public.get_my_subscription_payment_history() from public, anon, authenticated;
grant execute on function public.get_my_subscription_payment_history() to authenticated;
notify pgrst, 'reload schema';
