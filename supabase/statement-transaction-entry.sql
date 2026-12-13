-- Installs an entry endpoint without updating existing transactions.
create or replace function public.add_statement_transaction(
  entry jsonb,
  confirm_duplicate_payment boolean default false
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  tx public."Transactions"%rowtype;
  duplicate_party text;
  duplicate_bill text;
  next_memo numeric;
begin
  if owner_id is null then
    raise exception 'Sign in before adding a transaction.';
  end if;

  tx := pg_catalog.jsonb_populate_record(null::public."Transactions", entry);
  if tx.date is null or tx.credit is null or tx.payment is null
    or not ((tx.credit > 0 and tx.payment = 0) or (tx.payment > 0 and tx.credit = 0))
    or not exists (select 1 from public."Parties" p where p.id = tx.party_id and p.user_id = owner_id) then
    raise exception 'Select a valid party, date and amount.';
  end if;

  -- One lock per account serializes checks and inserts across its parties.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('statement-entry:' || owner_id::text, 0));

  if tx.credit > 0 then
    if tx.bill_no is null or tx.bill_no !~ '^[0-9]+$' then
      raise exception 'Enter a numeric memo number.';
    end if;
    select t.party_id::text, t.bill_no into duplicate_party, duplicate_bill
    from public."Transactions" t
    where t.user_id = owner_id and t.credit <> 0
      and case when pg_catalog.btrim(t.bill_no) ~ '^[0-9]+$'
        then pg_catalog.btrim(t.bill_no)::numeric end = tx.bill_no::numeric
    order by t.id
    limit 1;
    if duplicate_party is not null then
      return pg_catalog.jsonb_build_object('status', 'duplicate_memo', 'party_id', duplicate_party, 'bill_no', duplicate_bill);
    end if;
    select coalesce(max(case when pg_catalog.btrim(t.bill_no) ~ '^[0-9]+$'
      then pg_catalog.btrim(t.bill_no)::numeric end), 0) + 1 into next_memo
    from public."Transactions" t where t.user_id = owner_id and t.credit <> 0;
    if tx.bill_no::numeric <> next_memo then
      return pg_catalog.jsonb_build_object('status', 'next_memo', 'memo', next_memo::text);
    end if;
  elsif confirm_duplicate_payment is not true and exists (
    select 1 from public."Transactions" t
    where t.user_id = owner_id and t.party_id = tx.party_id and t.date = tx.date and t.payment <> 0
  ) then
    return pg_catalog.jsonb_build_object('status', 'duplicate_payment');
  end if;

  insert into public."Transactions" (party_id, date, bill_no, details, pcs, rate, credit, payment, user_id)
  values (tx.party_id, tx.date, tx.bill_no, tx.details, tx.pcs, tx.rate, tx.credit, tx.payment, owner_id);
  return pg_catalog.jsonb_build_object('status', 'saved');
end;
$$;

revoke execute on function public.add_statement_transaction(jsonb, boolean) from public, anon;
grant execute on function public.add_statement_transaction(jsonb, boolean) to authenticated;
