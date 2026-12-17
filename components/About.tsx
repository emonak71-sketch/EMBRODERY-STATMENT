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
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{bn ? 'অ্যাপ সম্পর্কে' : 'About the app'}</h1>
          <p className="text-base text-slate-600 dark:text-slate-300">Embroidery Statement</p>
        </div>
      </div>
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{bn ? 'এমব্রয়ডারি ব্যবসার হিসাব সহজ করুন' : 'Simplify your embroidery business accounts'}</h2>
          <p className="mt-2 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {bn ? 'Embroidery Statement হলো এমব্রয়ডারি ব্যবসার কাজ, পেমেন্ট ও বকেয়ার হিসাব গুছিয়ে রাখার একটি অ্যাপ। পার্টি অনুযায়ী লেনদেন দেখুন, স্টেটমেন্ট তৈরি করুন এবং সহজে হিসাব মিলিয়ে নিন।' : 'Embroidery Statement helps embroidery businesses organize work, payments and outstanding balances. View transactions by party, create statements and reconcile accounts with ease.'}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{bn ? 'প্রধান সুবিধা' : 'Key features'}</h3>
          <ul className="mt-2 list-disc space-y-2 ps-5 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {(bn ? [
              'পার্টির তালিকা, কাজ, পেমেন্ট ও বকেয়া এক জায়গায় দেখুন।',
              'তারিখ, মেমো বা পার্টি দিয়ে লেনদেন খুঁজুন এবং প্রয়োজনে সম্পাদনা করুন।',
              'A4 PDF হিসেবে স্টেটমেন্ট সেভ করুন বা একাধিক পার্টির স্টেটমেন্ট আলাদা ফাইলে ডাউনলোড করুন।',
              'কর্মীর হাজিরা ও বেতনের হিসাব রাখুন এবং রিমাইন্ডার ব্যবহার করুন।',
              'বাংলা বা ইংরেজি ভাষা এবং পছন্দের থিম বেছে নিন।',
            ] : [
              'View parties, work, payments and outstanding balances in one place.',
              'Search transactions by date, memo or party and edit entries when needed.',
              'Save statements as A4 PDFs or download separate files for multiple parties.',
              'Track employee attendance and payroll, and use reminders.',
              'Choose Bangla or English and customize your theme.',
            ]).map(feature => <li key={feature}>{feature}</li>)}
          </ul>
        </div>
        <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {bn ? 'ওয়েব, Windows, Android ও Mac-এ ব্যবহার করুন। iPhone-এ ওয়েব অ্যাপ ব্যবহার করা যায়। সাহায্যের জন্য সহায়তা বিভাগে যান বা নিচের যোগাযোগের লিংক ব্যবহার করুন।' : 'Use the app on the web, Windows, Android and Mac. On iPhone, use the web app. For help, visit the Help section or use the contact links below.'}
        </p>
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
