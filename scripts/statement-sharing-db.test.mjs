import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const owner='00000000-0000-0000-0000-000000000001';
const other='00000000-0000-0000-0000-000000000002';
const party='10000000-0000-0000-0000-000000000001';
try {
  await db.exec(`
    create role authenticated; create role anon;
    create schema auth; create schema private;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function private.has_paid_access() returns boolean language sql stable as $$select true$$;
    create table public."Parties"(id uuid primary key,user_id uuid,name text,phone text,is_deleted boolean);
    create table public."Transactions"(id uuid primary key,user_id uuid,party_id uuid,date date,created_at timestamptz,bill_no text,credit numeric,payment numeric);
    insert into public."Parties" values ('${party}','${owner}','Sample','01700000000',false);
    insert into public."Transactions" values
      ('20000000-0000-0000-0000-000000000001','${owner}','${party}','2026-01-01',now(),'1',100,0),
      ('20000000-0000-0000-0000-000000000002','${owner}','${party}','2026-01-02',now(),'N/A',0,20);
  `);
  const original=(await db.query('select * from public."Transactions" order by id')).rows;
  await db.exec(readFileSync(new URL('../supabase/migrations/20261217120000_statement_sharing.sql',import.meta.url),'utf8'));
  await db.exec(`set test.uid='${owner}'; set role authenticated;`);
  const create=()=>db.query('select public.create_statement_share($1,$2) as share',[party,'Sample business']);
  const first=(await create()).rows[0].share;
  assert.match(first.token,/^[a-f0-9]{64}$/);
  const read=token=>db.query('select public.read_statement_share($1) as snapshot',[token]);
  assert.equal((await read(first.token)).rows[0].snapshot.transactions.length,2);
  await db.exec(`set test.uid='${other}';`);
  await assert.rejects(create,/Party not found/);
  assert.equal((await db.query('select public.latest_statement_share($1) as share',[party])).rows[0].share,null);
  await db.query('select public.revoke_statement_share($1)',[first.token]);
  assert.ok((await read(first.token)).rows[0].snapshot);
  await db.exec(`set test.uid='${owner}';`);
  const second=(await create()).rows[0].share;
  assert.equal((await read(first.token)).rows[0].snapshot,null);
  await db.query('select public.revoke_statement_share($1)',[second.token]);
  await db.exec('reset role; set role anon;');
  assert.equal((await read(second.token)).rows[0].snapshot,null);
  await assert.rejects(create,/permission denied/);
  await assert.rejects(()=>db.query('select * from private.statement_shares'),/permission denied/);
  await db.exec('reset role;');
  assert.deepEqual((await db.query('select * from public."Transactions" order by id')).rows,original);
  console.log('Statement sharing passed: ownership, revocation, anonymous access and unchanged transactions.');
} finally {await db.close();}
