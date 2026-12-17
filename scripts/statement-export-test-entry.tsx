import React from 'react';
import {createRoot} from 'react-dom/client';
import StatementExportDialog from '../components/StatementExportDialog';
import type {Party,Transaction} from '../types';
const parties:Party[]=[{id:'a',name:'প্রথম পার্টি',phone:'01700000000',created_at:'2026-01-01T00:00:00Z'},{id:'b',name:'Second Party',phone:'',created_at:'2026-01-02T00:00:00Z'}];
const transactions:Transaction[]=[
  ...Array.from({length:45},(_,i)=>({id:'a'+i,party_id:'a',date:'2026-01-'+String(i%28+1).padStart(2,'0'),bill_no:String(i+1),credit:100,payment:0})),
  {id:'b1',party_id:'b',date:'2026-02-01',bill_no:'46',credit:200,payment:0}
];
createRoot(document.getElementById('root')!).render(<StatementExportDialog party={parties[0]} parties={parties} transactions={transactions} business="Test Business" bn={false} onClose={()=>{}} onImage={()=>{}}/>);
