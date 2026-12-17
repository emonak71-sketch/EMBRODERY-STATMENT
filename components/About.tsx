import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { APP_VERSION } from '../desktop/appVersion';

export default function About() {
  const { language } = useLanguage();
  const bn = language === 'bn';
  const rows = [
    [bn ? 'ভার্সন' : 'Version', APP_VERSION],
    [bn ? 'মালিক' : 'Owner', 'Em On'],
    [bn ? 'ব্র্যান্ড' : 'Brand', 'Embroidery Statement'],
  ];
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-4">
        <img src="/embroidery-statement-blue-logo.jpg" alt="" className="h-16 w-16 rounded-2xl object-contain" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'অ্যাপ সম্পর্কে' : 'About'}</h1>
          <p className="text-base text-slate-600 dark:text-slate-300">Embroidery Statement</p>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <dl className="space-y-4 text-base">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-slate-600 dark:text-slate-300">{label}</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-2">
            <dt>Facebook</dt>
            <dd><a className="text-primary-600 underline dark:text-primary-300" href="https://www.facebook.com/embroderystatment/" target="_blank" rel="noreferrer">facebook.com/embroderystatment</a></dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt>WhatsApp</dt>
            <dd><a className="text-primary-600 underline dark:text-primary-300" href="https://wa.me/8801650206700" target="_blank" rel="noreferrer">01650206700</a></dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
