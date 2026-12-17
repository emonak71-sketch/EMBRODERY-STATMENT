import React, {useEffect, useState} from 'react';
import {supabase} from '../services/supabaseClient';
import {useLanguage} from '../contexts/LanguageContext';

type Share = {token:string; expires_at:string};
export const statementUrl=(token:string)=>'https://embroidery-statement.vercel.app/#statement='+token;

export default function StatementShareControls({partyId,businessName,onShare}:{
  partyId:string; businessName:string; onShare:(share:Share|null)=>void;
}) {
  const {ui}=useLanguage();
  const [share,setShare]=useState<Share|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    setShare(null);onShare(null);setConfirm(false);setError('');
    void supabase.rpc('latest_statement_share',{p_party_id:partyId}).then(({data,error})=>{
      if(active&&!error&&data){setShare(data as Share);onShare(data as Share);}
    });
    return ()=>{active=false;};
  },[partyId]);
  const create=async()=>{
    setBusy(true);setError('');
    try{
      const {data,error}=await supabase.rpc('create_statement_share',{p_party_id:partyId,p_business_name:businessName});
      if(error||!data?.token)throw new Error();
      setShare(data as Share);onShare(data as Share);setConfirm(false);
    }catch{setError(ui('Could not create the online statement link.'));}
    finally{setBusy(false);}
  };
  const revoke=async()=>{
    if(!share)return;
    setBusy(true);setError('');
    try{
      const {error}=await supabase.rpc('revoke_statement_share',{p_token:share.token});
      if(error)throw error;
      setShare(null);onShare(null);
    }catch{setError(ui('Could not revoke the online statement link.'));}
    finally{setBusy(false);}
  };
  return <div className="no-print space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={()=>setConfirm(true)} className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white">
        {ui(share?'Refresh online statement QR':'Create online statement QR')}
      </button>
      {share&&<button type="button" disabled={busy} onClick={()=>void revoke()} className="rounded-lg border border-rose-400 px-3 py-2 text-xs font-bold text-rose-600">{ui('Revoke online link')}</button>}
    </div>
    {confirm&&<div role="alertdialog" aria-label={ui('Share statement')} className="space-y-2 rounded-lg border border-amber-400 p-3 text-sm">
      <p>{ui('Anyone with this QR can view this statement snapshot for 7 days. Creating a new link revokes the previous link.')}</p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={()=>void create()} className="rounded-lg bg-sky-700 px-3 py-2 text-white">{ui('Confirm')}</button>
        <button type="button" disabled={busy} onClick={()=>setConfirm(false)} className="rounded-lg border px-3 py-2">{ui('Cancel')}</button>
      </div>
    </div>}
    {share&&<p className="text-xs text-slate-500">{ui('The online QR shows a snapshot. Refresh it after changing the statement.')}</p>}
    {error&&<p role="alert" className="text-xs text-rose-600">{error}</p>}
  </div>;
}
