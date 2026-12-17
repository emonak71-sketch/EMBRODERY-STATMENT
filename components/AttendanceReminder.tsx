import React, { useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { desktopInvoke, isTauriApp } from '../desktop/tauriBridge';
import { supabase } from '../services/supabaseClient';
import { AttendanceNotice, dismissAttendanceNotice, getAttendanceNotices, loadReminderSettings, syncAttendanceReminders } from '../services/attendanceReminders';
import AttendanceReminderSettings from './AttendanceReminderSettings';

export default function AttendanceReminder({userId, onOpen}: {
  userId: string; onOpen: (session: 'morning' | 'night') => void;
}) {
  const {language} = useLanguage();
  const [notices, setNotices] = useState<AttendanceNotice[]>([]);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const busy = useRef(false);
  const notice = notices[0];
  const session = notice?.payload.session;
  const title = language === 'bn' ? 'হাজিরার রিমাইন্ডার' : 'Attendance reminder';
  const body = session === 'morning'
    ? (language === 'bn' ? 'সকালের হাজিরা এখনো অসম্পূর্ণ।' : 'Morning attendance is still incomplete.')
    : (language === 'bn' ? 'রাতের হাজিরা এখনো অসম্পূর্ণ।' : 'Night attendance is still incomplete.');

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const settings = await loadReminderSettings(userId);
        if (alive) setSetupNeeded(!settings.setup_complete);
        await syncAttendanceReminders();
        const rows = await getAttendanceNotices(userId);
        if (alive) setNotices(rows);
      } catch (error) {
        console.warn('Attendance reminders unavailable; will retry.', error);
      } finally { busy.current = false; }
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
    const visible = () => { if (!document.hidden) void refresh(); };
    const channel = supabase.channel('attendance-reminder-' + userId)
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'app_notifications', filter:'user_id=eq.' + userId},
        payload => { if (payload.new.payload?.kind === 'attendance_reminder') void refresh(); })
      .subscribe();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('embroidery:reminder-preferences', visible);
    window.addEventListener('embroidery:attendance-saved', visible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('embroidery:reminder-preferences', visible);
      window.removeEventListener('embroidery:attendance-saved', visible);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!notice || !session) return;
    const key = 'attendance_notice_shown:' + userId + ':' + notice.id;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch { return; }
    if (isTauriApp()) {
      void desktopInvoke('desktop_notify_message', {title, body}).catch(() => undefined);
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification(title, {body}); } catch { /* In-app reminder remains visible. */ }
    }
  }, [notice?.id, session, title, body, userId]);

  const dismiss = async () => {
    if (!notice) return;
    try {
      await dismissAttendanceNotice(userId, notice.id);
      setNotices(current => current.filter(item => item.id !== notice.id));
    } catch (error) { console.warn('Could not dismiss attendance reminder.', error); }
  };
  return <>
  {setupNeeded && <div role="dialog" aria-modal="true" aria-label="Set up attendance shifts" className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
    <div className="w-full max-w-lg rounded-[2rem] bg-white dark:bg-slate-900">
      <AttendanceReminderSettings userId={userId} onSaved={() => setSetupNeeded(false)} />
    </div>
  </div>}
  {notice && session && <aside role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-slate-900 shadow-sm dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
    <Bell size={20} className="shrink-0 text-amber-600" />
    <div className="min-w-0 flex-1"><strong className="block text-sm">{title}</strong><span className="text-xs">{body} {notice.payload.attendance_date}</span></div>
    <button type="button" onClick={() => { onOpen(session); void dismiss(); }} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white">{language === 'bn' ? 'হাজিরা দেখুন' : 'Open attendance'}</button>
    <button type="button" onClick={() => void dismiss()} aria-label="Dismiss reminder" className="rounded-lg p-2"><X size={16}/></button>
  </aside>}
  </>;
}
