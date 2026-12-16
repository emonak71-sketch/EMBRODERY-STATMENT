import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import type { TabType } from '../types';

const steps: { tab: TabType; title: [string, string]; body: [string, string] }[] = [
  { tab: 'dashboard', title: ['Dashboard', 'ড্যাশবোর্ড'], body: ['See your total work, collections and outstanding balance here.', 'এখানে মোট কাজ, আদায় ও বকেয়া দেখুন।'] },
  { tab: 'parties', title: ['Parties', 'পার্টি'], body: ['Add a customer or find an existing party here.', 'এখানে নতুন পার্টি যোগ করুন বা পুরোনো পার্টি খুঁজুন।'] },
  { tab: 'ledger', title: ['Ledger', 'খতিয়ান'], body: ['Open a party statement, add work or payments, and save statements here.', 'এখানে পার্টির স্টেটমেন্ট খুলুন, কাজ বা পেমেন্ট যোগ করুন এবং স্টেটমেন্ট সেভ করুন।'] },
  { tab: 'workers', title: ['Workers & Payroll', 'কর্মী ও বেতন'], body: ['Manage workers, daily attendance and salary here.', 'এখানে কর্মী, দৈনিক হাজিরা ও বেতন পরিচালনা করুন।'] },
  { tab: 'billing', title: ['Subscription & Billing', 'সাবস্ক্রিপশন ও বিলিং'], body: ['Check your access or renew your subscription here.', 'এখানে অ্যাক্সেস দেখুন বা সাবস্ক্রিপশন নবায়ন করুন।'] },
  { tab: 'settings', title: ['Settings', 'সেটিংস'], body: ['Change language, shift times and reminder settings here. You can reopen this guide anytime.', 'এখানে ভাষা, শিফটের সময় ও রিমাইন্ডার বদলান। গাইড আবারও খুলতে পারবেন।'] },
];

export default function AppGuide({ onClose, onOpen }: { onClose: () => void; onOpen: (tab: TabType) => void }) {
  const { language } = useLanguage();
  const [index, setIndex] = useState(0);
  const lang = language === 'bn' ? 1 : 0;
  const labels = lang ? ['অ্যাপ গাইড', 'আগেরটি', 'পরেরটি', 'বাদ দিন', 'এই পাতা খুলুন', 'শেষ করুন'] :
    ['App guide', 'Previous', 'Next', 'Skip', 'Open this page', 'Finish'];
  const step = steps[index];
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4">
      <section role="dialog" aria-modal="true" aria-label={labels[0]} className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-white">
        <div className="flex justify-between text-sm font-bold text-blue-600 dark:text-blue-400">
          <span>{labels[0]}</span><span>{index + 1} / {steps.length}</span>
        </div>
        <div className="my-4 flex gap-1" aria-hidden="true">
          {steps.map((s, i) => <span key={s.tab} className={`h-1.5 flex-1 rounded-full ${i <= index ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`} />)}
        </div>
        <h2 className="text-2xl font-black">{step.title[lang]}</h2>
        <p className="my-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{step.body[lang]}</p>
        <button type="button" className="mb-5 text-sm font-bold text-blue-600 dark:text-blue-400" onClick={() => onOpen(step.tab)}>{labels[4]} →</button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="text-sm font-bold">{labels[3]}</button>
          <div className="flex gap-2">
            {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} className="rounded-xl border px-3 py-2 text-sm">{labels[1]}</button>}
            <button type="button" onClick={() => index === steps.length - 1 ? onClose() : setIndex(index + 1)}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white">{index === steps.length - 1 ? labels[5] : labels[2]}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
