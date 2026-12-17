import React, { useEffect, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Copy, MessageCircle, Smartphone } from 'lucide-react';
import {isWindowsDesktop,openWhatsAppConfirmation} from '../desktop/tauriBridge';

export const subscriptionPrices = [99,179,259,349,429,509,589,669,749,839,919,999] as const;
export const subscriptionDays = [30,60,90,120,150,180,210,240,270,300,330,365] as const;
const wallets = [
  { name:'bKash', number:'01650206700', packageName:'com.bKash.customerapp', appStore:'https://apps.apple.com/bd/app/bkash/id1351183172' },
  { name:'Nagad', number:'01785794707', packageName:'com.konasl.nagad', appStore:'https://apps.apple.com/bd/app/nagad/id1471844924' }
] as const;

export function subscriptionMessage(bn:boolean, email:string, months:number, amount:number, method:string) {
  return bn ? [
    'আসসালামু আলাইকুম, আমি এমব্রয়ডারি স্টেটমেন্টের সাবস্ক্রিপশনের টাকা পাঠিয়েছি।',
    'জিমেইল: '+email, 'মেয়াদ: '+months.toLocaleString('bn-BD')+' মাস',
    'টাকা: ৳'+amount.toLocaleString('bn-BD'), 'পদ্ধতি: '+method,
    'লেনদেন নম্বর: ', 'পেমেন্টের স্ক্রিনশট সংযুক্ত করছি।'
  ].join('\n') : [
    'Assalamu Alaikum, I sent my Embroidery Statement subscription payment.',
    'Gmail: '+email, 'Duration: '+months+' months', 'Amount: BDT '+amount,
    'Method: '+method, 'Transaction ID: ', 'I will attach the payment screenshot.'
  ].join('\n');
}

export default function SubscriptionCheckout({language,email}:{language:'bn'|'en';email:string}) {
  const bn=language==='bn';
  const label=(en:string,bengali:string)=>bn?bengali:en;
  const number=(n:number)=>n.toLocaleString(bn?'bn-BD':'en-BD',{useGrouping:false});
  const [saved]=useState(()=>{
    try {
      const value=JSON.parse(sessionStorage.getItem('subscription_checkout_v1')||'null');
      return {months:Number.isInteger(value?.months)&&value.months>=1&&value.months<=12?value.months:1,
        method:value?.method===0||value?.method===1?value.method:null,chosen:value?.chosen===true};
    } catch { return {months:1,method:null,chosen:false}; }
  });
  const [open,setOpen]=useState(saved.chosen);
  const [chosen,setChosen]=useState(saved.chosen);
  const [months,setMonths]=useState<number>(saved.months);
  const [method,setMethod]=useState<number|null>(saved.method);
  useEffect(()=>{
    try { sessionStorage.setItem('subscription_checkout_v1',JSON.stringify({months,method,chosen})); } catch { /* Storage may be unavailable. */ }
  },[months,method,chosen]);
  const [copied,setCopied]=useState('');
  const [error,setError]=useState('');
  const [shareNotice,setShareNotice]=useState('');
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  useEffect(()=>{
    if(!file){setPreview('');return;}
    const url=URL.createObjectURL(file);setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  const amount=subscriptionPrices[months-1];
  const wallet=method===null?null:wallets[method];
  const message=wallet?subscriptionMessage(bn,email,months,amount,wallet.name):'';
  const whatsapp='https://wa.me/8801650206700?text='+encodeURIComponent(message);
  async function copy(value:string) {
    try {
      if(navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const el=document.createElement('textarea');el.value=value;el.style.position='fixed';el.style.opacity='0';
        document.body.appendChild(el);el.select();
        try { if(!document.execCommand('copy')) throw new Error(); } finally { el.remove(); }
      }
      setCopied(value);setError('');
    } catch { setError(label('Could not copy. Select and copy the value manually.','কপি করা যায়নি। লেখাটি বেছে কপি করুন।')); }
  }
  function selectReceipt(selected:File|null) {
    setError('');setFile(null);
    if(!selected)return;
    if(!['image/png','image/jpeg','image/webp'].includes(selected.type)||selected.size>10*1024*1024){
      setError(label('Choose a PNG, JPEG or WebP screenshot up to 10 MB.','১০ এমবির মধ্যে PNG, JPEG বা WebP স্ক্রিনশট বাছুন।'));return;
    }
    setFile(selected);
  }
  async function copyReceipt(receipt:File) {
      try {
        if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw new Error();
        const bitmap=await createImageBitmap(receipt);
        const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
        const context=canvas.getContext('2d');if(!context)throw new Error();
        context.drawImage(bitmap,0,0);bitmap.close();
        const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error()),'image/png'));
        await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
        setShareNotice(label('Screenshot copied. Paste it into WhatsApp before sending.','স্ক্রিনশট কপি হয়েছে। পাঠানোর আগে WhatsApp-এ পেস্ট করুন।'));
      }catch{
        setShareNotice(label('WhatsApp opened. Attach the selected screenshot before sending.','WhatsApp খুলেছে। পাঠানোর আগে স্ক্রিনশট যুক্ত করুন।'));
      }
  }
  async function shareScreenshot() {
    if(!file||!email||!wallet)return;
    setError('');setShareNotice('');
    if(!isWindowsDesktop()&&navigator.canShare?.({files:[file]})&&navigator.share){
      try { await navigator.share({files:[file],text:message});return; }
      catch(e){if(e instanceof Error&&e.name==='AbortError')return;}
    }
    try {
      // The native opener is required inside the Windows desktop app.
      // Browsers navigate in the current tab so popup blocking cannot suppress it.
      if(isWindowsDesktop()) {
        await openWhatsAppConfirmation(whatsapp);
        await copyReceipt(file);
      } else {
        window.location.assign(whatsapp);
      }
    }catch{
      setError(label('Could not open WhatsApp. Copy the message link and open it in your browser.','WhatsApp খোলা যায়নি। বার্তার লিংক কপি করে ব্রাউজারে খুলুন।'));
    }
  }
  const android=typeof navigator!=='undefined'&&/Android/i.test(navigator.userAgent);
  const ios=typeof navigator!=='undefined'&&(/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
  return <section className="space-y-4 rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)} className="flex w-full items-center gap-2 rounded-xl bg-sky-700 px-4 py-3 text-left text-sm font-black text-white">
      <CalendarClock size={18}/>{label('Subscription','সাবস্ক্রিপশন')}<ChevronDown size={16} className={'ml-auto transition '+(open?'rotate-180':'')}/>
    </button>
    {open&&<>
    <h2 className="text-sm font-black">{label('Choose a subscription','সাবস্ক্রিপশন বাছুন')}</h2>
    <p className="text-sm">{label('Your verified Gmail:','আপনার যাচাইকৃত জিমেইল:')} <strong className="break-all">{email||'—'}</strong></p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {subscriptionPrices.map((price,i)=><button key={i} type="button" aria-pressed={chosen&&months===i+1} onClick={()=>{setMonths(i+1);setChosen(true);setMethod(null);setFile(null);setCopied('');setError('');}} className={'rounded-xl border p-3 text-left transition '+(chosen&&months===i+1?'border-sky-600 bg-sky-100 dark:bg-sky-950':'border-slate-300 dark:border-slate-700')}>
        <span className="block text-xs font-bold">{number(i+1)} {label(i===0?'month':'months','মাস')}</span>
        <strong className="mt-1 block text-xl">৳{number(price)}</strong>
      </button>)}
    </div>
    {chosen&&<>
    <h3 className="text-sm font-black">{label('Choose payment method','পেমেন্ট পদ্ধতি বাছুন')}</h3>
    <div className="grid grid-cols-2 gap-2">
      {wallets.map((w,i)=><button type="button" key={w.name} aria-pressed={method===i} onClick={()=>{setMethod(i);setCopied('');setFile(null);setError('');}} className={'rounded-xl border p-3 font-bold '+(method===i?'border-sky-600 bg-sky-100 dark:bg-sky-950':'border-slate-300 dark:border-slate-700')}>{w.name}</button>)}
    </div>
    {wallet&&<div className="space-y-3 rounded-xl border border-sky-300 p-4 dark:border-sky-800">
      <p className="text-sm font-bold">{wallet.name} · {number(months)} {label(months===1?'month':'months','মাস')} · ৳{number(amount)}</p>
      {[{label:label('Recipient number','প্রাপকের নম্বর'),value:wallet.number},{label:label('Amount','টাকার পরিমাণ'),value:String(amount)}].map(item=>
        <div key={item.label} className="flex flex-wrap items-center justify-between gap-2">
          <span>{item.label} <strong>{item.value}</strong></span>
          <button type="button" onClick={()=>void copy(item.value)} className="inline-flex items-center gap-1 rounded-lg border border-slate-400 px-3 py-2 text-xs font-bold">
            {copied===item.value?<Check size={15}/>:<Copy size={15}/>} {copied===item.value?label('Copied','কপি হয়েছে'):item.value===wallet.number?label('Copy Number','নম্বর কপি করুন'):label('Copy Amount','টাকা কপি করুন')}
          </button>
        </div>)}
      {android&&<a className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-3 py-2 text-sm font-bold text-white" href={'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package='+wallet.packageName+';S.browser_fallback_url='+encodeURIComponent('https://play.google.com/store/apps/details?id='+wallet.packageName)+';end'}><Smartphone size={16}/>{label('Open payment app','পেমেন্ট অ্যাপ খুলুন')}</a>}
      {ios&&<a className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-3 py-2 text-sm font-bold text-white" href={wallet.appStore} target="_blank" rel="noopener noreferrer"><Smartphone size={16}/>{label('Open App Store','অ্যাপ স্টোর খুলুন')}</a>}
      <p className="rounded-lg bg-amber-100 p-3 text-xs font-bold leading-5 text-amber-950">{label('You must take a screenshot after payment.','পেমেন্ট করার পর অবশ্যই একটি স্ক্রিনশট নিতে হবে।')}</p>
      <p className="text-xs leading-5">{label('Open the wallet app, choose Send Money and enter the number and amount. Return here after payment.','ওয়ালেট অ্যাপ খুলে সেন্ড মানি বাছুন। নম্বর ও টাকা লিখুন। পেমেন্ট শেষে এখানে ফিরে আসুন।')}</p>
      <label className="block text-xs font-bold">{label('Select payment screenshot (required)','পেমেন্টের স্ক্রিনশট বাছুন (আবশ্যক)')}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="mt-2 block w-full text-xs" onChange={e=>selectReceipt(e.target.files?.[0]??null)}/>
      </label>
      {preview&&<img src={preview} alt={label('Selected payment screenshot','বাছাই করা পেমেন্ট স্ক্রিনশট')} className="max-h-48 max-w-full rounded-lg object-contain"/>}
      <button type="button" disabled={!file||!email} onClick={()=>void shareScreenshot()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"><MessageCircle size={17}/>{label('Send confirmation to owner on WhatsApp','মালিককে হোয়াটসঅ্যাপে নিশ্চিত করুন')}</button>
      {file&&email&&<div className="flex flex-wrap gap-3 text-xs font-bold text-sky-700 dark:text-sky-300">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={e=>{
          if(isWindowsDesktop()){e.preventDefault();void shareScreenshot();}
        }} className="underline">{label('Open owner’s WhatsApp directly','মালিকের হোয়াটসঅ্যাপ সরাসরি খুলুন')}</a>
        <button type="button" onClick={()=>void copy(whatsapp)} className="underline">{label('Copy WhatsApp link','WhatsApp লিংক কপি করুন')}</button>
      </div>}
      {shareNotice&&<p role="status" className="text-xs text-emerald-600 dark:text-emerald-300">{shareNotice}</p>}
      <p className="text-xs">{label('Your Gmail, duration and amount are filled in. If the share sheet opens, choose WhatsApp and the owner’s number. If WhatsApp opens directly, attach the screenshot before sending. Never share your PIN or OTP.','জিমেইল, মেয়াদ ও টাকা বার্তায় বসবে। শেয়ার তালিকা খুললে WhatsApp ও মালিকের নম্বর বাছুন। সরাসরি WhatsApp খুললে পাঠানোর আগে স্ক্রিনশট যুক্ত করুন। পিন বা ওটিপি দেবেন না।')}</p>
    </div>}
    </>}
    </>}
    {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
  </section>;
}
