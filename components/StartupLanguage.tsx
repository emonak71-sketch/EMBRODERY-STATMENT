import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';

export const LANGUAGE_SELECTED_KEY = 'app_language_selected_v1';

export default function StartupLanguage({ children }: { children: React.ReactNode }) {
  const { language, setLanguage } = useLanguage();
  const [choice, setChoice] = useState(language);
  const [ready, setReady] = useState(() => {
    try { return localStorage.getItem(LANGUAGE_SELECTED_KEY) === 'true'; }
    catch { return false; }
  });
  if (ready) return <>{children}</>;
  return (
    <main className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-slate-950 p-5 text-white">
      <section className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
        <h1 className="text-2xl font-black">Choose language</h1>
        <p className="mt-1 text-slate-300">ভাষা নির্বাচন করুন</p>
        <div className="my-6 grid grid-cols-2 gap-3">
          {([['en', 'English'], ['bn', 'বাংলা']] as const).map(([value, label]) => (
            <button key={value} type="button" lang={value} aria-pressed={choice === value}
              onClick={() => setChoice(value)}
              className={`rounded-xl border p-4 font-bold ${choice === value ? 'border-blue-400 bg-blue-700' : 'border-slate-600 bg-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => {
          setLanguage(choice);
          try { localStorage.setItem(LANGUAGE_SELECTED_KEY, 'true'); } catch {}
          setReady(true);
        }}
          className="w-full rounded-xl bg-blue-600 p-3 font-bold">Continue / চালিয়ে যান</button>
      </section>
    </main>
  );
}
