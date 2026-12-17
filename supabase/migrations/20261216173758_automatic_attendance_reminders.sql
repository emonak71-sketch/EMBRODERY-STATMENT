-- Additive attendance reminders. No attendance, payroll or ledger rows are changed.
create schema if not exists private;

create table if not exists public.attendance_reminder_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  shift_count smallint not null default 2 check (shift_count in (1, 2)),
  day_start time not null default '09:00',
  night_start time not null default '21:00',
  setup_complete boolean not null default false,
  check (shift_count = 1 or day_start <> night_start)
);
alter table public.attendance_reminder_preferences enable row level security;
revoke all on public.attendance_reminder_preferences from public, anon;
grant select, insert, update on public.attendance_reminder_preferences to authenticated;
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public'
      and tablename = 'attendance_reminder_preferences' and policyname = 'attendance_reminder_preferences_own'
  ) then
    create policy attendance_reminder_preferences_own on public.attendance_reminder_preferences
      for all to authenticated using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

create unique index if not exists attendance_reminder_notice_once
  on public.app_notifications(user_id, (payload->>'attendance_date'), (payload->>'session'))
  where payload->>'kind' = 'attendance_reminder';

-- Only the scheduler and the authenticated wrapper can call this function.
create or replace function private.enqueue_attendance_reminders(p_user_id uuid default null)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, private as $$
declare inserted_count integer;
begin
  -- Clear an outstanding alert once all expected workers have been recorded.
  update public.app_notifications n set read_at = now()
  where n.read_at is null and n.payload->>'kind' = 'attendance_reminder'
    and (p_user_id is null or n.user_id = p_user_id)
    and not exists (
      select 1 from public."Workers" w where w.user_id = n.user_id
        and w.is_active is distinct from false
        and coalesce((to_jsonb(w)->>'attendance_applicable')::boolean, true)
        and (w.joining_date is null or w.joining_date <= (n.payload->>'attendance_date')::date)
        and ((n.payload->>'session' = 'morning' and not exists (
          select 1 from public."WorkerAttendance" a where a.user_id = w.user_id
            and a.worker_id = w.id and a.attendance_date = (n.payload->>'attendance_date')::date
            and a.status in ('present','absent','late','half_day','leave')
        )) or (n.payload->>'session' = 'night' and not exists (
          select 1 from public."WorkerNightAttendance" a where a.user_id = w.user_id
            and a.worker_id = w.id and a.attendance_date = (n.payload->>'attendance_date')::date
            and a.status in ('present','absent','late','half_day','leave')
        )))
    );
  insert into public.app_notifications(user_id, notification_type, title, body, payload)
  select distinct w.user_id, 'system',
    'Attendance reminder',
    case when s.session = 'morning'
      then 'Morning attendance is still incomplete. Please record it.'
      else 'Night attendance is still incomplete. Please record it.' end,
    jsonb_build_object('kind', 'attendance_reminder', 'attendance_date', d.day, 'session', s.session)
  from public."Workers" w
  join public.attendance_reminder_preferences p on p.user_id = w.user_id
  cross join lateral (values ((now() at time zone 'Asia/Dhaka')::date - 2),
                             ((now() at time zone 'Asia/Dhaka')::date - 1),
                             ((now() at time zone 'Asia/Dhaka')::date)) d(day)
  cross join lateral (values ('morning', p.day_start), ('night', p.night_start)) s(session, at_time)
  where (p_user_id is null or w.user_id = p_user_id)
    and p.enabled and p.setup_complete and (s.session = 'morning' or p.shift_count = 2)
    and w.is_active is distinct from false
    and coalesce((to_jsonb(w)->>'attendance_applicable')::boolean, true)
    and (w.joining_date is null or w.joining_date <= d.day)
    and ((d.day + s.at_time + interval '2 hours') at time zone 'Asia/Dhaka') <= now()
    and ((d.day + s.at_time + interval '2 hours') at time zone 'Asia/Dhaka') > now() - interval '24 hours'
    and ((s.session = 'morning' and not exists (
      select 1 from public."WorkerAttendance" a where a.user_id = w.user_id
        and a.worker_id = w.id and a.attendance_date = d.day
        and a.status in ('present','absent','late','half_day','leave')
    )) or (s.session = 'night' and not exists (
      select 1 from public."WorkerNightAttendance" a where a.user_id = w.user_id
        and a.worker_id = w.id and a.attendance_date = d.day
        and a.status in ('present','absent','late','half_day','leave')
    )))
  on conflict do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end $$;
revoke all on function private.enqueue_attendance_reminders(uuid) from public, anon, authenticated;

create or replace function public.sync_attendance_reminders()
returns integer language plpgsql security definer
set search_path = pg_catalog, public, private as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return private.enqueue_attendance_reminders(auth.uid());
end $$;
revoke all on function public.sync_attendance_reminders() from public, anon;
grant execute on function public.sync_attendance_reminders() to authenticated;

create extension if not exists pg_cron;
select cron.schedule('attendance-reminders-every-minute', '* * * * *',
  'select private.enqueue_attendance_reminders(null);');
