import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try {
  await db.exec(`
    create role authenticated; create role anon;
    create schema auth; create schema private;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create table private.admin_access_grants(id uuid,user_id uuid,granted_days integer,payment_date date,
      payment_amount_bdt numeric,payment_method text,payment_reference text,starts_at timestamptz,
      ends_at timestamptz,revoked_at timestamptz,created_at timestamptz);
    insert into private.admin_access_grants values
      ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',30,current_date,99,'Nagad Personal',null,now(),now()+interval '30 days',null,now()),
      ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',30,current_date,null,null,null,now(),now()+interval '30 days',null,now());
  `);
  const original=(await db.query('select * from private.admin_access_grants order by id')).rows;
  await db.exec(readFileSync(new URL('../supabase/migrations/20261217130000_my_subscription_payment_history.sql',import.meta.url),'utf8'));
  await db.exec("set role authenticated; set test.uid='00000000-0000-0000-0000-000000000001';");
  const read=()=>db.query('select * from public.get_my_subscription_payment_history()');
  assert.equal((await read()).rows.length,1);
  assert.equal(Number((await read()).rows[0].payment_amount_bdt),99);
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000002';");
  assert.equal((await read()).rows[0].payment_amount_bdt,null);
  await db.exec("set test.uid='';");
  await assert.rejects(read,/Sign in required/);
  await db.exec('reset role; set role anon;');
  await assert.rejects(read,/permission denied/);
  await db.exec('reset role;');
  assert.deepEqual((await db.query('select * from private.admin_access_grants order by id')).rows,original);
  console.log('Subscription history: own records only, legacy amounts and unchanged grants passed.');
} finally {await db.close();}
