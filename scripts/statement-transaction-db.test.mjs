import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('statement entry preserves sample history and enforces new entry rules', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select current_setting('test.uid', true)::uuid $$;
      grant usage on schema auth to authenticated;
      create table "Parties" (id text primary key, user_id uuid not null);
      create table "Transactions" (
        id integer generated always as identity primary key,
        user_id uuid not null, party_id text references "Parties", date date not null,
        bill_no text, details text, pcs numeric, rate numeric, credit numeric, payment numeric
      );
      insert into "Parties" values
        ('a', '00000000-0000-0000-0000-000000000001'),
        ('b', '00000000-0000-0000-0000-000000000001'),
        ('c', '00000000-0000-0000-0000-000000000002');
      insert into "Transactions" (user_id, party_id, date, bill_no, credit, payment) values
        ('00000000-0000-0000-0000-000000000001', 'a', '2026-11-01', '0219', 850, 0),
        ('00000000-0000-0000-0000-000000000001', 'b', '2026-11-01', '220', 600, 0),
        ('00000000-0000-0000-0000-000000000001', 'a', '2026-11-02', '220', 650, 0),
        ('00000000-0000-0000-0000-000000000001', 'a', '2026-11-02', '999', 0, 200);
      alter table "Parties" enable row level security;
      alter table "Transactions" enable row level security;
      create policy party_owner on "Parties" for select to authenticated using (user_id = auth.uid());
      create policy transaction_owner on "Transactions" to authenticated
        using (user_id = auth.uid()) with check (user_id = auth.uid());
      grant select on "Parties" to authenticated;
      grant select, insert on "Transactions" to authenticated;
    `);
    const original = await db.query('select * from "Transactions" order by id');
    const originalBalances = await db.query('select party_id, sum(credit - payment) from "Transactions" group by party_id order by party_id');
    await db.exec(readFileSync(new URL('../supabase/statement-transaction-entry.sql', import.meta.url), 'utf8'));
    assert.deepEqual((await db.query('select * from "Transactions" order by id')).rows, original.rows);
    assert.deepEqual((await db.query('select party_id, sum(credit - payment) from "Transactions" group by party_id order by party_id')).rows, originalBalances.rows);

    await db.exec("set test.uid = '00000000-0000-0000-0000-000000000001'; set role authenticated;");
    const save = async (party_id, bill_no, credit, payment, confirmed = false) => {
      const entry = { party_id, bill_no, credit, payment, date: '2026-11-02', details: 'Sample', pcs: 0, rate: 0 };
      const { rows } = await db.query('select add_statement_transaction($1::jsonb, $2::boolean) result', [JSON.stringify(entry), confirmed]);
      return rows[0].result;
    };
    assert.deepEqual(await save('b', '219', 10, 0), { status: 'duplicate_memo', party_id: 'a', bill_no: '0219' });
    assert.deepEqual(await save('a', '230', 10, 0), { status: 'next_memo', memo: '221' });
    assert.deepEqual(await save('b', '221', 10, 0), { status: 'saved' });
    assert.deepEqual(await save('a', '221', 10, 0), { status: 'duplicate_memo', party_id: 'b', bill_no: '221' });
    assert.deepEqual(await save('a', 'N/A', 0, 80), { status: 'duplicate_payment' });
    assert.equal((await db.query('select * from "Transactions"')).rows.length, 5);
    assert.deepEqual(await save('a', 'N/A', 0, 80, true), { status: 'saved' });
    assert.deepEqual(await save('b', 'N/A', 0, 80), { status: 'saved' });
    await assert.rejects(() => save('c', '222', 10, 0), /valid party/);
    assert.deepEqual((await db.query('select * from "Transactions" where id <= 4 order by id')).rows, original.rows);
    await db.exec('reset role; set role anon;');
    await assert.rejects(() => save('a', '222', 10, 0), /permission denied/);
  } finally {
    await db.close();
  }
});
