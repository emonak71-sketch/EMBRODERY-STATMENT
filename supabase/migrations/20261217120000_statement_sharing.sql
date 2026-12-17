-- Read-only, expiring statement snapshots. No changes to Parties or Transactions.
create table if not exists private.statement_shares (
  token text primary key,
  user_id uuid not null,
  party_id uuid not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz
);
alter table private.statement_shares enable row level security;
revoke all on private.statement_shares from public, anon, authenticated;

create or replace function public.create_statement_share(p_party_id uuid, p_business_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  party jsonb;
  rows jsonb;
  share_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  expiry timestamptz := now() + interval '7 days';
begin
  if uid is null or not private.has_paid_access() then raise exception 'Active account required'; end if;
  select jsonb_build_object('name', p.name, 'phone', p.phone) into party
    from public."Parties" p where p.id = p_party_id and p.user_id = uid and not coalesce(p.is_deleted, false);
  if party is null then raise exception 'Party not found'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'party_id', t.party_id, 'date', t.date, 'bill_no', t.bill_no,
    'credit', t.credit, 'payment', t.payment
  ) order by t.date, t.created_at, t.id), '[]'::jsonb) into rows
  from public."Transactions" t
  where t.user_id = uid and t.party_id = p_party_id;
  -- Replacing a link invalidates the earlier copy for this party.
  update private.statement_shares set revoked_at = now()
    where user_id = uid and party_id = p_party_id and revoked_at is null;
  insert into private.statement_shares(token,user_id,party_id,snapshot,expires_at)
  values(share_token,uid,p_party_id,jsonb_build_object(
    'business_name',left(coalesce(p_business_name,'Business'),200),
    'party',party,'transactions',rows,'created_at',now()),expiry);
  return jsonb_build_object('token',share_token,'expires_at',expiry);
end $$;

create or replace function public.read_statement_share(p_token text)
returns jsonb language sql security definer set search_path = '' as $$
  select snapshot from private.statement_shares
  where token = p_token and length(p_token) = 64 and revoked_at is null and expires_at > now()
$$;

create or replace function public.latest_statement_share(p_party_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('token',token,'expires_at',expires_at)
  from private.statement_shares
  where user_id = auth.uid() and party_id = p_party_id and revoked_at is null and expires_at > now()
  order by created_at desc limit 1
$$;

create or replace function public.revoke_statement_share(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update private.statement_shares set revoked_at = now()
  where token = p_token and user_id = auth.uid() and revoked_at is null;
end $$;
revoke all on function public.create_statement_share(uuid,text) from public, anon;
revoke all on function public.latest_statement_share(uuid) from public, anon;
revoke all on function public.revoke_statement_share(text) from public, anon;
revoke all on function public.read_statement_share(text) from public;
grant execute on function public.create_statement_share(uuid,text), public.latest_statement_share(uuid), public.revoke_statement_share(text) to authenticated;
grant execute on function public.read_statement_share(text) to anon, authenticated;
