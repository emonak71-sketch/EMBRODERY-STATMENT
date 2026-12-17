import React,{useEffect,useState} from 'react';
import {Download,Loader2,X} from 'lucide-react';
import type {Party,Transaction} from '../types';

export default function StatementExportDialog({party,parties,transactions,business,bn,shareUrl,onClose,onImage,loadData}:{
  party:Party;parties:Party[];transactions:Transaction[];business:string;bn:boolean;shareUrl?:string;
  onClose:()=>void;onImage:()=>void;loadData?:()=>Promise<{parties:Party[];transactions:Transaction[]}>;
}) {
  const l=(en:string,b:string)=>bn?b:en;
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const [file,setFile]=useState<File|null>(null);
  const [url,setUrl]=useState('');
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  const active=parties.filter(p=>!p.is_deleted);
  async function prepare(all:boolean) {
    setBusy(true);setError('');setFile(null);setUrl('');
    try {
      const fresh=loadData?await loadData():{parties,transactions};
      const exportParties=fresh.parties.filter(p=>!p.is_deleted).sort((a,b)=>
        (a.created_at||'').localeCompare(b.created_at||'')||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
      const exportParty=exportParties.find(p=>p.id===party.id);
      if(!all&&!exportParty)throw new Error('Party not found');
      const {makeStatementPdf,statementFilename}=await import('../services/statementPdf');
      let output:File;
      if(all){
        const {zipSync}=await import('fflate');
        const files:Record<string,Uint8Array>={};
        for(let i=0;i<exportParties.length;i++){
          setProgress((i+1)+' / '+exportParties.length);
          const p=exportParties[i];
          files[statementFilename(p.name,i+1)]=await makeStatementPdf({party:p,transactions:fresh.transactions,business,bn,shareUrl:p.id===party.id?shareUrl:undefined});
        }
        const bytes=zipSync(files,{level:0});
        output=new File([new Uint8Array(bytes)],'Party_Statements_A4.zip',{type:'application/zip'});
      }else{
        setProgress('1 / 1');
        const bytes=await makeStatementPdf({party:exportParty!,transactions:fresh.transactions,business,bn,shareUrl});
        const index=exportParties.findIndex(p=>p.id===party.id);
        output=new File([new Uint8Array(bytes)],statementFilename(party.name,index<0?1:index+1),{type:'application/pdf'});
      }
      setFile(output);setUrl(URL.createObjectURL(output));
    }catch(e){console.error('Statement export failed',e);setError(l('Could not prepare the file. Please try again.','ফাইল তৈরি হয়নি। আবার চেষ্টা করুন।'));}
    finally{setBusy(false);setProgress('');}
  }
  async function save() {
    if(!file||!url)return;
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(ios&&navigator.canShare?.({files:[file]})&&navigator.share){
      try{await navigator.share({files:[file],title:file.name});return;}
      catch(e){if(e instanceof Error&&e.name==='AbortError')return;}
    }
    const a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  }
  return <div role="dialog" aria-modal="true" aria-label={l('Save statement','স্টেটমেন্ট সেভ')} className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/65 p-4">
    <div className="relative w-full max-w-md space-y-3 rounded-2xl border border-slate-300 bg-white p-5 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-white">
      <button disabled={busy} onClick={onClose} aria-label={l('Close','বন্ধ করুন')} className="absolute right-3 top-3 rounded-lg p-2"><X size={18}/></button>
      <h2 className="pr-10 text-lg font-black">{l('Save statement','স্টেটমেন্ট সেভ করুন')}</h2>
      <p className="text-sm text-slate-500">{l('A4 portrait PDF. Transactions are numbered in date order.','A4 পিডিএফ। তারিখ অনুযায়ী লেনদেন ক্রম নম্বরে থাকবে।')}</p>
      <button disabled={busy} onClick={()=>void prepare(false)} className="w-full rounded-xl border border-slate-400 p-3 text-left text-sm font-bold">{l('Current party','বর্তমান পার্টি')} · {party.name}</button>
      <button disabled={busy||!active.length} onClick={()=>void prepare(true)} className="w-full rounded-xl border border-slate-400 p-3 text-left text-sm font-bold">{l('All parties · separate PDFs in ZIP','সব পার্টি · ZIP-এ আলাদা পিডিএফ')}</button>
      <button disabled={busy} onClick={()=>{onClose();onImage();}} className="w-full rounded-xl border border-slate-300 p-3 text-left text-xs">{l('Original statement image','আগের স্টেটমেন্ট ছবি')}</button>
      {busy&&<p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={16}/>{l('Preparing','তৈরি হচ্ছে')} {progress}</p>}
      {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
      {file&&<button onClick={()=>void save()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 p-3 text-sm font-bold text-white"><Download size={16}/>{l('Save file','ফাইল সেভ করুন')}</button>}
    </div>
  </div>;
}
