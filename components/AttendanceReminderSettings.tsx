import React, {useEffect, useState} from 'react';
import {Bell} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext';
import {isValidReminderTime} from '../desktop/attendanceCore';
import {loadReminderSettings, ReminderSettings, saveReminderSettings} from '../services/attendanceReminders';

export default function AttendanceReminderSettings({userId, onSaved}: {userId: string; onSaved?: () => void}) {
  const {language} = useLanguage();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const bn = language === 'bn';
  useEffect(() => {
    let alive = true;
    void loadReminderSettings(userId).then(value => { if (alive) setSettings(value); })
      .catch(() => { if (alive) setMessage(bn ? 'রিমাইন্ডার সেটিংস লোড করা যায়নি।' : 'Could not load reminder settings.'); });
    return () => { alive = false; };
  }, [userId, bn]);
  const save = async () => {
    if (!settings) return;
    if (!isValidReminderTime(settings.day_start.slice(0, 5)) || !isValidReminderTime(settings.night_start.slice(0, 5))) {
      setMessage(bn ? 'সঠিক সময় লিখুন।' : 'Enter valid times.'); return;
    }
    if (settings.shift_count === 2 && settings.day_start.slice(0, 5) === settings.night_start.slice(0, 5)) {
      setMessage(bn ? 'দুই শিফটের শুরুর সময় আলাদা দিন।' : 'Choose different start times for the two shifts.'); return;
    }
    setSaving(true);
    try {
      await saveReminderSettings(userId, {...settings, day_start: settings.day_start.slice(0, 5), night_start: settings.night_start.slice(0, 5), setup_complete:true});
      setMessage(bn ? 'সেটিংস সেভ হয়েছে।' : 'Reminder settings saved.');
      onSaved?.();
    } catch { setMessage(bn ? 'সেভ করা যায়নি। আবার চেষ্টা করুন।' : 'Could not save. Please try again.'); }
    finally { setSaving(false); }
  };
  return <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <h2 className="flex items-center gap-2 font-black"><Bell size={19}/>{bn ? 'হাজিরার রিমাইন্ডার' : 'Attendance reminders'}</h2>
    <p className="mt-2 text-xs text-slate-500">{bn ? 'ডিউটি শুরুর ২ ঘণ্টা পরে হাজিরা বাকি থাকলে রিমাইন্ডার দেখাবে। সময় ঢাকা অনুযায়ী।' : 'A reminder is created two hours after each shift starts if attendance is incomplete. Times use Dhaka time.'}</p>
    {settings && <div className="mt-4 space-y-4">
      <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={settings.enabled} onChange={e => setSettings({...settings, enabled:e.target.checked})}/>{bn ? 'রিমাইন্ডার চালু' : 'Enable reminders'}</label>
      <label className="block text-xs font-bold">{bn ? 'শিফটের সংখ্যা' : 'Number of shifts'}
        <select value={settings.shift_count} onChange={e => setSettings({...settings, shift_count:Number(e.target.value) as 1|2})}
          className="mt-1 block w-full rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <option value={1}>{bn ? '১ শিফট' : '1 shift'}</option><option value={2}>{bn ? '২ শিফট' : '2 shifts'}</option>
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['day_start', ...(settings.shift_count===2 ? ['night_start'] as const : [])] as const).map(key => <label key={key} className="text-xs font-bold">
          {key === 'day_start' ? (bn ? 'প্রথম শিফট শুরু' : 'First shift starts') : (bn ? 'দ্বিতীয় শিফট শুরু' : 'Second shift starts')}
          <input type="time" value={settings[key].slice(0, 5)} onChange={e => setSettings({...settings, [key]:e.target.value})}
            className="mt-1 block w-full rounded-xl bg-slate-100 p-3 dark:bg-slate-800" />
        </label>)}
      </div>
      <button type="button" disabled={saving} onClick={() => void save()} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{bn ? 'সেভ করুন' : 'Save'}</button>
    </div>}
    {message && <p role="status" className="mt-3 text-xs">{message}</p>}
  </section>;
}
