import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
    create function public.test_now() returns timestamptz language sql stable as
      $$ select current_setting('test.now')::timestamptz $$;
    create table public."Workers"(id uuid primary key, user_id uuid, is_active boolean, joining_date date);
    create table public."WorkerAttendance"(worker_id uuid, user_id uuid, attendance_date date, status text);
    create table public."WorkerNightAttendance"(worker_id uuid, user_id uuid, attendance_date date, status text);
    create table public.app_notifications(id uuid default gen_random_uuid(), user_id uuid, notification_type text,
      title text, body text, payload jsonb, read_at timestamptz, created_at timestamptz default now());
    select set_config('test.now', '2026-12-16 06:00:00+00', false);
  `);
  const migration = readFileSync(new URL('../supabase/migrations/20261216173758_automatic_attendance_reminders.sql', import.meta.url), 'utf8')
    .replaceAll('now()', 'public.test_now()')
    .replace(/create extension if not exists pg_cron;[\s\S]*$/, '');
  await db.exec(migration);
  const u1='00000000-0000-0000-0000-000000000001', u2='00000000-0000-0000-0000-000000000002';
  const w1='10000000-0000-0000-0000-000000000001', w2='10000000-0000-0000-0000-000000000002';
  await db.exec(`insert into auth.users values ('${u1}'),('${u2}');
    insert into public."Workers" values ('${w1}','${u1}',true,'2026-01-01'),('${w2}','${u2}',true,'2026-01-01');
    insert into public.attendance_reminder_preferences(user_id,shift_count,day_start,night_start,setup_complete)
      values ('${u1}',2,'09:00','21:00',true),('${u2}',1,'09:00','21:00',true);
    insert into public."WorkerAttendance" values ('${w2}','${u2}','2026-12-16','present');
    insert into public."WorkerNightAttendance" values ('${w1}','${u1}','2026-12-15','present');`);
  const count = async () => Number((await db.query('select count(*) as n from public.app_notifications')).rows[0].n);
  await db.exec('select private.enqueue_attendance_reminders(null)');
  assert.equal(await count(),1,'only incomplete attendance gets a reminder');
  await db.exec('select private.enqueue_attendance_reminders(null)');
  assert.equal(await count(),1,'repeated runs do not duplicate reminders');
  await db.exec(`select set_config('test.now','2026-12-16 18:00:00+00',false);
    select private.enqueue_attendance_reminders(null);`);
  assert.equal(await count(),2,'second shift reminds two hours after its start');
  await db.exec(`update public.attendance_reminder_preferences set night_start='23:30' where user_id='${u1}';
    select set_config('test.now','2026-12-16 19:31:00+00',false);
    select private.enqueue_attendance_reminders(null);`);
  assert.equal(await count(),2,'no duplicate for the same shift after changing its time');
  const rows=(await db.query(`select payload->>'attendance_date' as day, payload->>'session' as session from public.app_notifications where user_id='${u1}'`)).rows;
  assert.deepEqual(rows.map(r=>r.session).sort(),['morning','night']);
  await db.exec(`select set_config('test.user_id','${u2}',false); set role authenticated;
    select public.sync_attendance_reminders(); reset role;`);
  assert.equal(await count(),2,'one account cannot enqueue another account’s reminders');
  assert.equal(Number((await db.query('select count(*) as n from public."WorkerAttendance"')).rows[0].n),1);
  await db.exec(`insert into public."WorkerAttendance" values ('${w1}','${u1}','2026-12-16','present');
    select private.enqueue_attendance_reminders(null);`);
  assert.equal((await db.query(`select read_at is not null as cleared from public.app_notifications
    where user_id='${u1}' and payload->>'session'='morning'`)).rows[0].cleared,true);
  const u3='00000000-0000-0000-0000-000000000003', w3='10000000-0000-0000-0000-000000000003';
  await db.exec(`insert into auth.users values ('${u3}');
    insert into public."Workers" values ('${w3}','${u3}',true,'2026-01-01');
    insert into public.attendance_reminder_preferences(user_id,shift_count,day_start,setup_complete)
      values ('${u3}',1,'23:30',true);
    select set_config('test.now','2026-12-16 19:29:00+00',false);
    select private.enqueue_attendance_reminders('${u3}');`);
  const userCount = async () => Number((await db.query(`select count(*) as n from public.app_notifications
    where user_id='${u3}' and payload->>'attendance_date'='2026-12-16'`)).rows[0].n);
  assert.equal(await userCount(),0,'no reminder before two hours');
  await db.exec(`select set_config('test.now','2026-12-16 19:30:00+00',false);
    select private.enqueue_attendance_reminders('${u3}');`);
  assert.equal(await userCount(),1,'overnight shift is due exactly two hours after start');
  assert.equal((await db.query(`select payload->>'attendance_date' as day from public.app_notifications
    where user_id='${u3}' and payload->>'attendance_date'='2026-12-16'`)).rows[0].day,'2026-12-16');
  console.log('Attendance reminder database checks passed.');
} finally { await db.close(); }
