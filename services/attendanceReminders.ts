import { supabase } from './supabaseClient';
import { readReminderPreferences, REMINDER_PREF_KEY } from '../components/DesktopSettings';
import { minutesFromHHMM } from '../desktop/attendanceCore';

export type ReminderSession = 'morning' | 'night';
export type ReminderSettings = { enabled: boolean; shift_count: 1 | 2; day_start: string; night_start: string; setup_complete: boolean };
export type AttendanceNotice = {
  id: string;
  payload: { kind?: string; attendance_date?: string; session?: ReminderSession };
  created_at: string;
};

export async function loadReminderSettings(userId: string): Promise<ReminderSettings> {
  const read = () => supabase.from('attendance_reminder_preferences')
    .select('enabled,shift_count,day_start,night_start,setup_complete').eq('user_id', userId).maybeSingle();
  let result = await read();
  if (result.error) throw result.error;
  if (!result.data) {
    // Preserve any existing desktop preferences on the first account sync.
    const old = readReminderPreferences();
    const legacy = Boolean(localStorage.getItem(REMINDER_PREF_KEY));
    const start = (time: string) => {
      const minutes = (minutesFromHHMM(time) - 120 + 1440) % 1440;
      return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
    };
    const { error } = await supabase.from('attendance_reminder_preferences').upsert({
      user_id: userId, enabled: old.enabled, shift_count: 2,
      day_start: start(old.morning), night_start: start(old.night), setup_complete: legacy,
    }, { onConflict: 'user_id', ignoreDuplicates: true });
    if (error) throw error;
    result = await read();
    if (result.error) throw result.error;
  }
  if (!result.data) throw new Error('Reminder settings could not be loaded.');
  return result.data as ReminderSettings;
}

export async function saveReminderSettings(userId: string, settings: ReminderSettings) {
  const { error } = await supabase.from('attendance_reminder_preferences')
    .upsert({ user_id: userId, ...settings }, { onConflict: 'user_id' });
  if (error) throw error;
  window.dispatchEvent(new Event('embroidery:reminder-preferences'));
}

export async function syncAttendanceReminders() {
  const { error } = await supabase.rpc('sync_attendance_reminders');
  if (error) throw error;
}

export async function getAttendanceNotices(userId: string): Promise<AttendanceNotice[]> {
  const { data, error } = await supabase.from('app_notifications')
    .select('id,payload,created_at').eq('user_id', userId).is('read_at', null)
    .eq('payload->>kind', 'attendance_reminder')
    .gte('created_at', new Date(Date.now() - 86400000).toISOString())
    .order('created_at', { ascending: false }).limit(2);
  if (error) throw error;
  return (data || []) as AttendanceNotice[];
}

export async function dismissAttendanceNotice(userId: string, id: string) {
  const { error } = await supabase.from('app_notifications')
    .update({ read_at: new Date().toISOString() }).eq('user_id', userId).eq('id', id);
  if (error) throw error;
}
