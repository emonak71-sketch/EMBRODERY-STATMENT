import React, { useEffect, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { useLanguage } from '../contexts/LanguageContext';
import { calculateStatement } from '../services/transactionRules';
import type { Transaction } from '../types';

type Snapshot = {
  business_name: string;
  party: { name: string; phone?: string };
  transactions: Transaction[];
  created_at: string;
};

export default function SharedStatement({token}:{token:string}) {
  const {language,setLanguage,ui} = useLanguage();
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [loading,setLoading] = useState(true);
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try {
        const {data,error}=await supabase.rpc('read_statement_share',{p_token:token});
        if(active){setSnapshot(error?null:data as Snapshot|null);setLoading(false);}
      } catch {if(active){setSnapshot(null);setLoading(false);}}
    })();
    return ()=>{active=false;};
  },[token]);
  const locale=language==='bn'?'bn-BD':'en-GB';
  const number=(n:number)=>n.toLocaleString(locale);
  const date=(s:string)=>new Date(s).toLocaleDateString(locale);
  const statement=snapshot?calculateStatement(snapshot.transactions):null;
  return <main className="min-h-screen bg-slate-100 p-4 text-slate-900 sm:p-8">
    <div className="mx-auto max-w-4xl rounded-2xl bg-white p-4 shadow-sm sm:p-8">
      <div className="mb-6 flex justify-end gap-2">
        <button className="rounded-lg border px-3 py-2" onClick={()=>setLanguage('en')}>English</button>
        <button className="rounded-lg border px-3 py-2" onClick={()=>setLanguage('bn')}>বাংলা</button>
      </div>
      {loading?<p>{ui('Loading…')}</p>:!snapshot||!statement?<p>{ui('This statement link is invalid, expired or revoked.')}</p>:<>
        <h1 className="text-2xl font-bold">{snapshot.business_name}</h1>
        <p className="mt-1 text-sm text-slate-500">{ui('Hisab Statement Memo')}</p>
        <div className="my-6 border-y py-4">
          <p className="text-sm text-slate-500">{ui('Billed To')}</p>
          <h2 className="text-xl font-bold">{snapshot.party.name}</h2>
          <p>{snapshot.party.phone}</p>
          <p className="mt-3 text-sm">{ui('Amount Due')} <strong>৳{number(statement.finalBalance)}</strong></p>
          <p className="mt-2 text-xs text-slate-500">{ui('Statement snapshot')}: {date(snapshot.created_at)}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead><tr>{['Date','Bill','Credit','Payment','Balance'].map(label=><th key={label} className="border-b p-2">{ui(label)}</th>)}</tr></thead>
            <tbody>{statement.entries.map(row=><tr key={row.id}>
              <td className="whitespace-nowrap border-b p-2">{date(row.date)}</td>
              <td className="border-b p-2">{row.bill_no||'—'}</td>
              <td className="border-b p-2">{Number(row.credit)?number(Number(row.credit)):'—'}</td>
              <td className="border-b p-2">{Number(row.payment)?number(Number(row.payment)):'—'}</td>
              <td className="border-b p-2">{number(row.running_balance)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </div>
  </main>;
}
