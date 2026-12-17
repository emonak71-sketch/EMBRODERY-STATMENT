import { useLanguage as useUiLanguage } from '../contexts/LanguageContext';

import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Plus, ReceiptText, Trash2, Download, Loader2, CheckCircle2, Landmark, Phone, Edit2, X, ArrowLeft, MoreVertical } from 'lucide-react';
import { Party, Transaction, User as UserType } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import * as htmlToImage from 'html-to-image';
import TransactionInvoice from './TransactionInvoice';
import { calculateStatement, duplicateMemo, duplicatePayment, matchesTransaction, nextMemo } from '../services/transactionRules';
import type { TransactionSaveResult, TransactionView } from '../services/transactionRules';
import { dhakaDate } from '../desktop/accountingCore';
import { QRCodeSVG } from 'qrcode.react';
import StatementShareControls, { statementUrl } from './StatementShareControls';
import StatementExportDialog from './StatementExportDialog';
import { dbService } from '../services/supabaseService';

const walletMethods = ['bKash', 'Nagad', 'Rocket', 'Upay'];
const paymentMethods = ['Cash', ...walletMethods, 'Bank'];
const banks = ['AB Bank', 'Agrani Bank', 'Bank Asia', 'BRAC Bank', 'City Bank', 'Dhaka Bank', 'Dutch-Bangla Bank', 'Eastern Bank', 'IFIC Bank', 'Islami Bank Bangladesh', 'Janata Bank', 'Mutual Trust Bank', 'Prime Bank', 'Pubali Bank', 'Rupali Bank', 'Sonali Bank', 'Standard Chartered', 'Trust Bank', 'United Commercial Bank'];

const dateForInput = (isoDate: string) => {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return day && month && year ? `${day}/${month}/${year}` : '';
};

const dateForStorage = (input: string) => {
  const parts = input.trim().replace(/-/g, '/').split('/');
  if (parts.length !== 3 || parts.some(part => !/^\d+$/.test(part))) return '';
  const [day, month, year] = parts.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const formatTypedDate = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.length <= 2 ? digits : digits.length <= 4 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

interface LedgerProps {
  setActiveTab?: (tab: string) => void;
  parties: Party[];
  selectedParty: Party | null;
  transactions: Transaction[];
  allTransactions?: Transaction[];
  onSelectParty?: (party: Party) => void;
  user: UserType | null;
  onAddTransaction: (data: Omit<Transaction, 'id' | 'created_at'>, confirmed: boolean) => Promise<TransactionSaveResult>;
  onEditTransaction: (id: string, updates: Partial<Transaction>) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onSendSMS?: (phone: string, message: string) => Promise<{success: boolean, message: string}>;
}

const Ledger: React.FC<LedgerProps> = ({ 
  parties, selectedParty, transactions, allTransactions = transactions, onSelectParty, user,
  onAddTransaction, onEditTransaction, onDeleteTransaction, onSendSMS, setActiveTab
}) => {
  const { ui: translateUi } = useUiLanguage();
  const { t, language } = useLanguage();
  const [date, setDate] = useState(() => dateForInput(dhakaDate()));
  const [billNo, setBillNo] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [entryType, setEntryType] = useState<'work' | 'payment'>('work');
  const [view, setView] = useState<TransactionView>('All');
  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('Cash');
  const [bank, setBank] = useState('');
  const [otherBank, setOtherBank] = useState('');
  const [wallet, setWallet] = useState('');
  const [rememberWallet, setRememberWallet] = useState(false);
  const [note, setNote] = useState('');
  const [entryError, setEntryError] = useState('');
  const [memoConflict, setMemoConflict] = useState<Pick<Transaction, 'party_id' | 'bill_no'>>();
  const [returnEntry, setReturnEntry] = useState<{ party: Party; query: string; view: TransactionView } | null>(null);
  const [confirmPayment, setConfirmPayment] = useState(false);
  const saving = useRef(false);
  const suggestedMemo = nextMemo(allTransactions);
  const walletKey = (name: string) => `statement-wallet:${user?.id}:${name}`;
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showStatementExport, setShowStatementExport] = useState(false);
  const [isSendingSMS, setIsSendingSMS] = useState(false);
  const [showDownloadSuccess, setShowDownloadSuccess] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState('Statement downloaded successfully');
  
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editBillNo, setEditBillNo] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [openTransactionMenu, setOpenTransactionMenu] = useState<string | null>(null);
  const [showQuickEntry, setShowQuickEntry] = useState(false);
  const [invoiceTransaction, setInvoiceTransaction] = useState<Transaction | null>(null);
  const [statementShare,setStatementShare]=useState<{partyId:string;token:string}|null>(null);

  const ledgerRef = useRef<HTMLDivElement>(null);

  const handleTxSubmit = async (confirmed = false) => {
    if (!selectedParty || saving.current) return;
    setEntryError('');
    setMemoConflict(undefined);
    const val = Number(amount);
    const storedDate = dateForStorage(date);
    if (!storedDate || !Number.isFinite(val) || val <= 0) {
      setEntryError(translateUi('Enter a date and a positive amount.'));
      return;
    }
    const isWork = entryType === 'work';
    const memo = billNo.trim() || suggestedMemo;
    if (isWork) {
      const duplicate = duplicateMemo(allTransactions, memo);
      if (duplicate) {
        setMemoConflict(duplicate);
        return;
      }
      if (!/^\d+$/.test(memo)) {
        setEntryError(translateUi('Enter a numeric memo number.'));
        return;
      }
    }
    const bankName = bank === 'Other' ? otherBank.trim() : bank;
    if (!isWork && method === 'Bank' && !bankName) {
        setEntryError(translateUi('Select a bank or enter its name.'));
      return;
    }
    saving.current = true;
    setIsSubmitting(true);
    setConfirmPayment(false);
    
    try {
      const paymentDetails = [`${method} Payment`, method === 'Bank' ? bankName : wallet.trim(), note.trim()]
        .filter(Boolean).join(' · ');
      const result = await onAddTransaction({
        party_id: selectedParty.id,
        date: storedDate,
        bill_no: isWork ? BigInt(memo).toString() : 'N/A',
        details: isWork ? 'Embroidery Work' : paymentDetails,
        pcs: 0,
        rate: 0,
        credit: entryType === 'work' ? val : 0,
        payment: entryType === 'payment' ? val : 0,
      }, confirmed);
      if (result.status === 'duplicate_payment') {
        setConfirmPayment(true);
        return;
      }
      if (result.status === 'duplicate_memo') {
        setMemoConflict(result);
        return;
      }
      if (result.status === 'next_memo') {
        setBillNo(result.memo);
        setEntryError(`The next available memo is ${result.memo}. Check the number and save again.`);
        return;
      }
      
      setAmount('');
      setBillNo('');
      setNote('');
      setMethod('Cash');
      setWallet('');
      setBank('');
      setOtherBank('');
      setRememberWallet(false);
      setShowQuickEntry(false);
      if (!isWork && user && walletMethods.includes(method) && rememberWallet && wallet.trim()) {
        try { localStorage.setItem(walletKey(method), wallet.trim()); } catch { /* Storage may be unavailable. */ }
      }
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Could not save the transaction.');
    } finally {
      saving.current = false;
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setEditDate(dateForInput(tx.date));
    setEditBillNo(tx.credit > 0 && tx.bill_no !== 'N/A' ? tx.bill_no : '');
    setEditAmount(String(tx.credit > 0 ? tx.credit : tx.payment));
  };

  const handleSaveEdit = async (tx: Transaction) => {
    if (editingTxId !== tx.id) return;
    const storedDate = dateForStorage(editDate);
    if (!storedDate) {
      window.alert(translateUi('Enter a valid date as DD/MM/YYYY.'));
      return;
    }
    const newAmount = Number(editAmount);
    if (!Number.isFinite(newAmount) || newAmount <= 0) {
      window.alert(translateUi('Enter a positive amount.'));
      return;
    }
    const updates: Partial<Transaction> = {
      date: storedDate,
      credit: tx.credit > 0 ? newAmount : 0,
      payment: tx.payment > 0 ? newAmount : 0,
    };
    if (tx.credit > 0) {
      const memo = editBillNo.trim();
      if (!/^\d+$/.test(memo)) {
        window.alert(translateUi('Enter a numeric memo number.'));
        return;
      }
      const duplicate = duplicateMemo(allTransactions.filter(other => other.id !== tx.id), memo);
      if (duplicate) {
        const party = parties.find(item => item.id === duplicate.party_id);
        window.alert(`Memo ${memo} already belongs to ${party?.name || 'another party'}.`);
        return;
      }
      updates.bill_no = BigInt(memo).toString();
    }
    if (Number(tx.payment) && storedDate !== tx.date.slice(0, 10) && duplicatePayment(allTransactions, tx.party_id, storedDate, tx.id) &&
      !window.confirm(translateUi('A payment already exists for this party on this date. Save the date change?'))) return;
    try {
      await onEditTransaction(tx.id, updates);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not update the transaction.');
      return;
    }
    setEditingTxId(null);
  };

  const handleDownloadHD = async () => {
    const node = ledgerRef.current;
    if (!node || isDownloading) return;

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // Open a tab inside the original tap gesture; iOS may refuse downloads
    // started after the asynchronous canvas capture finishes.
    const iosPreview = isIOS ? window.open('', '_blank') : null;

    setIsDownloading(true);
    const originalClassName = node.className;
    const originalStyle = node.getAttribute('style');
    try {
      window.getSelection()?.removeAllRanges();

      // Export a predictable landscape-width document even when the app is
      // opened on a narrow mobile viewport.
      const exportWidth = 960;
      node.classList.add('statement-exporting');
      node.style.width = `${exportWidth}px`;
      node.style.minWidth = `${exportWidth}px`;
      node.style.maxWidth = 'none';
      node.style.boxSizing = 'border-box';
      node.style.padding = '40px';
      node.style.margin = '0';
      node.style.transform = 'none';
      node.style.overflow = 'visible';

      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => undefined),
          new Promise<void>(resolve => window.setTimeout(resolve, 2500)),
        ]);
      }
      const imageNodes = node.querySelectorAll('img') as NodeListOf<HTMLImageElement>;
      const imageWaits: Promise<void>[] = [];
      imageNodes.forEach(image => {
        if (image.complete) return;
        imageWaits.push(Promise.race([
          new Promise<void>(resolve => {
            image.addEventListener('load', () => resolve(), { once: true });
            image.addEventListener('error', () => resolve(), { once: true });
          }),
          new Promise<void>(resolve => window.setTimeout(resolve, 2000)),
        ]));
      });
      await Promise.all(imageWaits);
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      const options = {
        quality: 0.95,
        pixelRatio: isIOS ? 2 : 3,
        backgroundColor: '#ffffff',
        cacheBust: true,
        filter: (element: HTMLElement) => !element.hasAttribute?.('data-statement-control'),
        skipFonts: true,
        style: {
          transform: 'none',
          transformOrigin: 'top left',
          width: `${exportWidth}px`,
          minWidth: `${exportWidth}px`,
          maxWidth: 'none',
          margin: '0',
          padding: '40px',
          boxSizing: 'border-box',
          overflow: 'visible',
        },
      };

      let dataUrl: string;
      let fileExtension = 'jpg';
      try {
        // Safari can return a blank first html-to-image capture; warm the
        // renderer once before producing the file on iPhone/iPad.
        if (isIOS) await htmlToImage.toPng(node, { ...options, quality: undefined });
        dataUrl = await htmlToImage.toJpeg(node, options);
      } catch (jpegError) {
        console.warn('JPEG statement export failed; trying PNG fallback.', jpegError);
        dataUrl = await htmlToImage.toPng(node, {
          ...options,
          quality: undefined,
        });
        fileExtension = 'png';
      }

      const safePartyName = (selectedParty?.name || 'Customer')
        .replace(/[\\/:*?"<>|]+/g, '-')
        .trim() || 'Customer';
      const filename = `${safePartyName}_Statement_${date}.${fileExtension}`;
      if (isIOS) {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], filename, { type: fileExtension === 'jpg' ? 'image/jpeg' : 'image/png' });
        if (navigator.canShare?.({ files: [file] }) && navigator.share) {
          try {
            await navigator.share({ files: [file], title: `${safePartyName} statement` });
            iosPreview?.close();
            setDownloadNotice('Statement ready to save or share');
            setShowDownloadSuccess(true);
            window.setTimeout(() => setShowDownloadSuccess(false), 5000);
            return;
          } catch (shareError) {
            if (shareError instanceof DOMException && shareError.name === 'AbortError') {
              iosPreview?.close();
              return;
            }
            console.warn('iOS share sheet could not open; showing the image instead.', shareError);
          }
        }
        if (iosPreview) {
          const previewUrl = URL.createObjectURL(blob);
          iosPreview.location.replace(previewUrl);
          setDownloadNotice('Statement opened. Use Share to save it to Files or Photos.');
          setShowDownloadSuccess(true);
          window.setTimeout(() => setShowDownloadSuccess(false), 6000);
          return;
        }
      }
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();

      setShowDownloadSuccess(true);
      window.setTimeout(() => setShowDownloadSuccess(false), 3000);
    } catch (err) {
      iosPreview?.close();
      console.error('Statement image export failed:', err);
      alert('Could not save the statement image. Please try again, or use CSV export as a backup.');
    } finally {
      node.className = originalClassName;
      if (originalStyle === null) node.removeAttribute('style');
      else node.setAttribute('style', originalStyle);
      setIsDownloading(false);
    }
  };

  const { entries, tCredit, tPayment, finalBalance } = calculateStatement(transactions);
  const visibleEntries = entries.filter(entry => matchesTransaction(entry, selectedParty?.name ?? '', query, view));
  const conflictingParty = parties.find(party => party.id === memoConflict?.party_id);

  const returnToEntry = () => {
    if (!returnEntry) return;
    onSelectParty?.(returnEntry.party);
    setQuery(returnEntry.query);
    setView(returnEntry.view);
    setReturnEntry(null);
    setShowQuickEntry(true);
  };

  const handleSendAlert = async () => {
    if (!selectedParty || !selectedParty.phone || isSendingSMS || !onSendSMS) {
      if (selectedParty && !selectedParty.phone) {
        alert("Please add a phone number for this party to send SMS.");
      }
      return;
    }
    setIsSendingSMS(true);
    const message = `Hello ${selectedParty.name},\nYour current due balance is ৳${finalBalance.toLocaleString('en-IN')}.\nPlease clear the dues as soon as possible.\n- ${user?.business_name || 'Business'}`;
    const res = await onSendSMS(selectedParty.phone, message);
    alert(res.message);
    setIsSendingSMS(false);
  };

  const handleExportCSV = () => {
    if (!selectedParty || visibleEntries.length === 0) return;
    
    const headers = ['Date', 'Bill No', 'Details', 'Credit', 'Payment', 'Balance'];
    const csvContent = [
      headers.join(','),
      ...visibleEntries.map(entry => {
        const d = new Date(entry.date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
        const details = entry.details ? `"${entry.details.replace(/"/g, '""')}"` : '';
        return `${d},"${entry.bill_no}",${details},${entry.credit},${entry.payment},${entry.running_balance}`;
      }),
      `"Statement Summary",,,,${finalBalance}`
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedParty.name}_Ledger_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex min-w-0 w-full max-w-full gap-6 pb-20">
      {/* Main statement and transaction history */}
      <div className="flex-1 min-w-0 w-full">
        {!selectedParty ? (
          <div className="h-40 bg-white dark:bg-slate-900 rounded-[2rem] flex flex-col items-center justify-center p-6 text-center border border-slate-200 dark:border-slate-800">
            <Landmark className="w-8 h-8 text-slate-200 mb-2" />
            <h2 className="text-xs font-black uppercase text-slate-400 tracking-widest">{translateUi("Select a party from the sidebar")}</h2>
          </div>
        ) : (
          <div className="space-y-4">
            {returnEntry && (
              <button type="button" className="no-print p-2 text-primary-600 font-semibold" onClick={returnToEntry}>← Back to unfinished entry for {returnEntry.party.name}</button>
            )}
            <div className="ledger-toolbar flex justify-between items-center gap-2 bg-white dark:bg-slate-900 p-4 rounded-[1.5rem] border border-slate-200 dark:border-slate-800 shadow-md no-print">
              <div className="flex items-center gap-3 truncate">
                {setActiveTab && (
                  <button aria-label={returnEntry ? 'Back to unfinished entry' : 'Back to parties'} onClick={() => returnEntry ? returnToEntry() : setActiveTab('parties')} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-all text-slate-600 dark:text-slate-300">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <div className="truncate">
                  <h2 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">{selectedParty.name}</h2>
                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{translateUi("Statement View")}</p>
                </div>
              </div>
              <div className="ledger-actions flex gap-2">
                <button 
                  disabled={Boolean(returnEntry)}
                  onClick={() => {
                    setEntryType('work');
                    setEntryError('');
                    setMemoConflict(undefined);
                    setShowQuickEntry(true);
                  }}
                  className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all"
                >
                  <Plus className="w-4 h-4" />{' '}{translateUi("Quick Entry")}{' '}</button>

                <button 
                  onClick={handleSendAlert} 
                  disabled={isSendingSMS || !selectedParty.phone}
                  className="flex items-center gap-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 disabled:opacity-50 transition-all"
                >
                  {isSendingSMS ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}{translateUi("Alert")}{' '}</button>
                <button 
                  onClick={handleExportCSV} 
                  className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button 
                  onClick={()=>setShowStatementExport(true)} 
                  disabled={isDownloading}
                  className="flex items-center gap-2 bg-slate-900 dark:bg-primary-600 text-white px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg active:scale-95 disabled:opacity-50 transition-all"
                >
                  {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}{translateUi("Save Statement")}{' '}</button>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              {(['All', 'Payment', 'Credit'] as const).map(option => (
                <button type="button" key={option} aria-pressed={view === option} onClick={() => setView(option)}
                  className={`rounded-lg px-3 py-2 text-sm ${view === option ? 'bg-primary-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{translateUi(option)}</button>
              ))}
              <input type="search" aria-label={translateUi("Search transactions")} placeholder={translateUi("Date, memo or party")} value={query}
                onChange={event => setQuery(event.target.value)} className="rounded-lg border bg-transparent px-3 py-2 text-sm" />
            </div>
            <div key={selectedParty.id}><StatementShareControls partyId={selectedParty.id} businessName={user?.business_name||'Business'}
              onShare={share=>setStatementShare(share?{partyId:selectedParty.id,token:share.token}:null)}/></div>
            <div className="ledger-preview-wrapper w-full min-w-0 no-print bg-white dark:bg-slate-900 rounded-[1.5rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden overflow-x-auto">
              <div 
                ref={ledgerRef}
                className="statement-document bg-white text-slate-800 p-4 md:p-12 min-h-[700px] w-full min-w-0 mx-auto font-sans"
              >
                <div className="statement-document-content w-full min-w-0">
                  {/* Header */}
                  <div className="statement-header flex flex-col sm:flex-row justify-between items-start gap-4 border-b border-slate-200 pb-6 mb-8">
                    <div>
                      <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
                        {user?.business_name || 'Business'}
                      </h1>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mt-1">{translateUi("Hisab Statement Memo")}</p>
                    </div>
                    <div className="statement-date text-left sm:text-right">
                      <p className="text-sm font-medium text-slate-500 mb-1">{t('date')}</p>
                      <p className="text-base font-semibold text-slate-800">
                        {new Date().toLocaleDateString('en-GB')}
                      </p>
                    </div>
                  </div>

                  {/* Customer Info & Summary */}
                  <div className="statement-customer-summary grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 mb-6 sm:mb-10">
                    <div>
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">{translateUi("Billed To")}</p>
                      <h3 className="text-lg font-bold text-slate-800 mb-1">{selectedParty.name}</h3>
                      <p className="text-sm text-slate-600 font-medium">{selectedParty.phone || 'N/A'}</p>
                    </div>
                    <div className="statement-amount-due flex flex-col justify-center items-start sm:items-end text-left sm:text-right">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">{translateUi("Amount Due")}</p>
                      <div className={`text-3xl font-bold tracking-tight leading-none ${finalBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        ৳{finalBalance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {/* Table */}
                  <table className="statement-table w-full">
                    <colgroup>
                      <col style={{ width: '22%' }} />
                      <col style={{ width: '12%' }} />
                      <col style={{ width: '18%' }} />
                      <col style={{ width: '18%' }} />
                      <col style={{ width: '30%' }} />
                    </colgroup>
                    <thead>
                      <tr className="border-y border-slate-200 bg-slate-50/50">
                        <th className="py-3 px-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('date')}</th>
                        <th className="py-3 px-4 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider">{translateUi("Bill")}</th>
                        <th className="py-3 px-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('credit')}</th>
                        <th className="py-3 px-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('payment')}</th>
                        <th className="py-3 px-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('balance')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleEntries.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-16 text-center text-slate-400 font-medium text-sm">{translateUi("No transactions found")}</td>
                        </tr>
                      ) : visibleEntries.map(entry => (
                        <tr key={entry.id} className="text-sm">
                          <td className="py-4 px-4 font-medium text-slate-700">{new Date(entry.date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                          <td className="py-4 px-4 font-medium text-slate-700 text-center">
                            {entry.bill_no}
                          </td>
                          <td className="py-4 px-4 text-right font-medium text-slate-700">{entry.credit > 0 ? entry.credit.toLocaleString() : '-'}</td>
                          <td className="py-4 px-4 text-right font-medium text-slate-700">{entry.payment > 0 ? entry.payment.toLocaleString() : '-'}</td>
                          <td className={`py-4 px-4 text-right font-semibold ${entry.running_balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            <div className="flex items-center justify-end gap-2">
                              <span>{entry.running_balance.toLocaleString()}</span>
                              <div className="relative no-print" data-statement-control>
                                <button type="button" aria-label={`Options for transaction ${entry.bill_no}`} aria-expanded={openTransactionMenu === entry.id}
                                  onClick={() => setOpenTransactionMenu(openTransactionMenu === entry.id ? null : entry.id)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-primary-600"><MoreVertical className="h-4 w-4" /></button>
                                {openTransactionMenu === entry.id && <div role="menu" className="absolute right-0 top-8 z-30 min-w-40 rounded-xl border border-slate-200 bg-white p-1.5 text-left text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">
                                  <button role="menuitem" onClick={() => { setOpenTransactionMenu(null); setInvoiceTransaction(entry); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><ReceiptText className="h-3.5 w-3.5" />{' '}{translateUi("View details")}</button>
                                  <button role="menuitem" onClick={() => { setOpenTransactionMenu(null); handleStartEdit(entry); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"><Edit2 className="h-3.5 w-3.5" />{' '}{translateUi("Edit")}</button>
                                  <button role="menuitem" onClick={() => { setOpenTransactionMenu(null); void onDeleteTransaction(entry.id); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"><Trash2 className="h-3.5 w-3.5" />{' '}{translateUi("Delete")}</button>
                                </div>}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50">
                        <td colSpan={2} className="py-4 px-4 text-sm font-semibold text-slate-700">{translateUi("Statement Summary")}</td>
                        <td className="py-4 px-4 text-right font-semibold text-slate-700">{tCredit.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right font-semibold text-slate-700">{tPayment.toLocaleString()}</td>
                        <td className={`py-4 px-4 text-right text-lg font-bold ${finalBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          ৳{finalBalance.toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Signatures */}
                  <div className="statement-signatures mt-24 flex justify-between gap-12 px-8">
                    <div className="flex-1 border-t border-slate-300 pt-3 text-center">
                      <p className="text-xs font-semibold text-slate-500">{translateUi("Customer Signature")}</p>
                    </div>
                    <div className="flex-1 border-t border-slate-300 pt-3 text-center">
                      <p className="text-xs font-semibold text-slate-500">{translateUi("Authorized Signature")}</p>
                    </div>
                  </div>

                  <div className="mt-16 pt-8 border-t border-slate-100 text-center">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">{translateUi("Generated by Embroidery Statement")}</p>
                    <div className="mt-3 flex flex-wrap justify-center gap-6">
                      <div className="flex flex-col items-center gap-1">
                        <QRCodeSVG value="https://embroidery-statement.vercel.app/download" size={64} level="M" bgColor="#ffffff" fgColor="#0f172a"/>
                        <span className="text-[9px] text-slate-500">{translateUi('App download')}</span>
                      </div>
                      {statementShare?.partyId===selectedParty.id&&<div className="flex flex-col items-center gap-1">
                        <QRCodeSVG value={statementUrl(statementShare.token)} size={88} level="M" bgColor="#ffffff" fgColor="#0f172a"/>
                        <span className="text-[9px] text-slate-500">{translateUi('View statement online')}</span>
                      </div>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {showStatementExport&&selectedParty&&createPortal(
        <StatementExportDialog party={selectedParty} parties={parties} transactions={allTransactions}
          business={user?.business_name||'Business'} bn={language==='bn'}
          loadData={dbService.getStatementExportData}
          shareUrl={statementShare?.partyId===selectedParty.id?statementUrl(statementShare.token):undefined}
          onClose={()=>setShowStatementExport(false)} onImage={()=>void handleDownloadHD()}/>,document.body
      )}
      {showDownloadSuccess && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-8 py-4 rounded-full shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-6">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          <span className="text-[10px] font-black uppercase tracking-widest">{downloadNotice}</span>
        </div>
      )}

      {showQuickEntry && selectedParty && createPortal(
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-entry-title"
        >
          <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-slate-900 p-6 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95">
            <button disabled={isSubmitting} onClick={() => { setConfirmPayment(false); setShowQuickEntry(false); }} aria-label={translateUi("Close Quick Entry")} className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-all">
              <X className="w-5 h-5" />
            </button>
            
            <div className="flex items-center gap-3 mb-6 pr-10">
              <div className="p-3 bg-primary-50 dark:bg-primary-900/30 rounded-xl text-primary-600">
                <ReceiptText className="w-6 h-6" />
              </div>
              <div>
                <h3 id="quick-entry-title" className="font-black text-lg text-slate-900 dark:text-white uppercase tracking-tight">{translateUi("Quick Entry")}</h3>
                <p className="text-xs font-bold text-slate-500">{selectedParty.name}</p>
              </div>
            </div>
            
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!confirmPayment) void handleTxSubmit();
            }} className="space-y-4">
              <fieldset disabled={isSubmitting || confirmPayment} className="space-y-4">
              <div className="flex gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                <button type="button" onClick={() => setEntryType('work')} className={`flex-1 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${entryType === 'work' ? 'bg-white dark:bg-slate-700 shadow-md text-primary-600' : 'text-slate-500'}`}>{translateUi("Work")}</button>
                <button type="button" onClick={() => setEntryType('payment')} className={`flex-1 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${entryType === 'payment' ? 'bg-white dark:bg-slate-700 shadow-md text-emerald-600' : 'text-slate-500'}`}>{t('payment')}</button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input required aria-label={translateUi("Date (DD/MM/YYYY)")} type="text" inputMode="numeric" placeholder={translateUi("DD/MM/YYYY")} value={date} onChange={e => setDate(formatTypedDate(e.target.value))} className="bg-slate-50 dark:bg-slate-800 border-none rounded-xl p-3.5 text-xs font-bold w-full outline-none focus:ring-2 focus:ring-primary-500 transition-all" />
                {entryType === 'work' && <input type="text" inputMode="numeric" aria-label={translateUi("Memo number")} placeholder={suggestedMemo} value={billNo}
                  onChange={e => { setBillNo(e.target.value); setMemoConflict(undefined); }} className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3.5 text-xs font-bold w-full" />}
              </div>
              {entryType === 'payment' && <div className="space-y-2">
                <div className="flex flex-wrap gap-2" aria-label={translateUi("Payment method")}>
                  {paymentMethods.map(option => <button type="button" key={option} aria-pressed={method === option}
                    className={`rounded-lg px-2 py-1 text-sm ${method === option ? 'bg-emerald-700 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
                    onClick={() => {
                      setMethod(option);
                      setRememberWallet(false);
                      let saved = '';
                      if (user && walletMethods.includes(option)) {
                        try { saved = localStorage.getItem(walletKey(option)) || ''; } catch { /* Storage may be unavailable. */ }
                      }
                      setWallet(saved);
                    }}>{translateUi(option)}</button>)}
                </div>
                {method === 'Bank' && <>
                  <select required aria-label={translateUi("Bank")} value={bank} onChange={event => setBank(event.target.value)} className="w-full rounded-lg border bg-transparent p-2">
                    <option value="">{translateUi("Select a bank")}</option>
                    {banks.map(name => <option key={name}>{name}</option>)}
                    <option>{translateUi("Other")}</option>
                  </select>
                  {bank === 'Other' && <input required aria-label={translateUi("Bank name")} value={otherBank} onChange={event => setOtherBank(event.target.value)} className="w-full rounded-lg border bg-transparent p-2" />}
                </>}
                {walletMethods.includes(method) && <>
                  <input type="tel" aria-label={translateUi("Wallet number")} placeholder={translateUi("Wallet number")} value={wallet} onChange={event => setWallet(event.target.value)} className="w-full rounded-lg border bg-transparent p-2" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rememberWallet} onChange={event => setRememberWallet(event.target.checked)} />{' '}{translateUi("Save number on this device")}</label>
                </>}
                <textarea aria-label={translateUi("Note (optional)")} placeholder={translateUi("Note (optional)")} value={note} onChange={event => setNote(event.target.value)} className="w-full rounded-lg border bg-transparent p-2" />
              </div>}
              <input 
                type="number" 
                step="any"
                placeholder={translateUi("Amount (৳)")}
                required
                value={amount} 
                onChange={e => setAmount(e.target.value)} 
                className={`w-full ${entryType === 'work' ? 'bg-primary-50 text-primary-700' : 'bg-emerald-50 text-emerald-700'} dark:bg-slate-800 border-none rounded-xl p-4 text-2xl text-center font-black outline-none focus:ring-2 focus:ring-primary-500 transition-all`} 
              />
              <button type="submit" disabled={isSubmitting} className={`w-full font-black py-4 rounded-xl shadow-lg transition-all active:scale-95 uppercase text-xs tracking-widest ${entryType === 'work' ? 'bg-primary-600 hover:bg-primary-700 shadow-primary-500/20' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'} text-white`}>
                {isSubmitting ? (
                  <span className="flex items-center justify-center gap-2 animate-pulse">
                    <Loader2 className="w-5 h-5 animate-spin" />{' '}{translateUi("SAVING...")}{' '}</span>
                ) : `Save ${entryType}`}
              </button>
              </fieldset>
              {entryError && <p role="alert" className="text-sm text-rose-600">{entryError}</p>}
              {memoConflict && <div role="alert" className="animate-in fade-in zoom-in-95 duration-200 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 shadow-lg dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{translateUi("Memo")}{' '}{memoConflict.bill_no}{' '}{translateUi("already belongs to")}{' '}
                {conflictingParty && onSelectParty ? <button type="button" className="underline font-semibold" onClick={() => {
                  setReturnEntry({ party: selectedParty, query, view });
                  setQuery(memoConflict.bill_no ?? '');
                  setView('Credit');
                  setEditingTxId(null);
                  setInvoiceTransaction(null);
                  setShowQuickEntry(false);
                  onSelectParty(conflictingParty);
                }}>{conflictingParty.name}</button> : 'an existing party'}. Search is set to this memo and matching work is highlighted.
              </div>}
              {confirmPayment && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                <p>{translateUi("This party already has a payment on this date. Save an additional payment?")}</p>
                <div className="mt-2 flex gap-4">
                  <button type="button" className="font-semibold" onClick={() => void handleTxSubmit(true)}>{translateUi("Confirm")}</button>
                  <button type="button" onClick={() => setConfirmPayment(false)}>{translateUi("Cancel")}</button>
                </div>
              </div>}
            </form>
          </div>
        </div>,
        document.body
      )}
      {editingTxId && createPortal(
        (() => {
          const transaction = allTransactions.find(item => item.id === editingTxId);
          if (!transaction) return null;
          return <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="edit-transaction-title" data-statement-control>
            <form onSubmit={event => { event.preventDefault(); void handleSaveEdit(transaction); }} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between"><h3 id="edit-transaction-title" className="text-lg font-bold">{translateUi("Edit transaction")}</h3><button type="button" aria-label={translateUi("Close")} onClick={() => setEditingTxId(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button></div>
              <label className="block space-y-1 text-sm font-medium">{translateUi("Date")}{' '}<span className="text-slate-400">(DD/MM/YYYY)</span><input autoFocus required inputMode="numeric" placeholder={translateUi("DD/MM/YYYY")} value={editDate} onChange={event => setEditDate(formatTypedDate(event.target.value))} className="w-full rounded-xl border bg-transparent p-3 dark:border-slate-700" /></label>
              {transaction.credit > 0 && <label className="block space-y-1 text-sm font-medium">{translateUi("Memo number")}<input required inputMode="numeric" value={editBillNo} onChange={event => setEditBillNo(event.target.value)} className="w-full rounded-xl border bg-transparent p-3 dark:border-slate-700" /></label>}
              <label className="block space-y-1 text-sm font-medium">{translateUi("Amount (৳)")}<input type="number" min="0.01" step="any" required value={editAmount} onChange={event => setEditAmount(event.target.value)} className="w-full rounded-xl border bg-transparent p-3 dark:border-slate-700" /></label>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingTxId(null)} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{translateUi("Cancel")}</button><button type="submit" className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">{translateUi("Save changes")}</button></div>
            </form>
          </div>;
        })(), document.body
      )}
      {invoiceTransaction && selectedParty && (
        <TransactionInvoice
          transaction={invoiceTransaction}
          party={selectedParty}
          businessName={user?.business_name || 'Embroidery Business'}
          runningBalance={entries.find(entry => entry.id === invoiceTransaction.id)?.running_balance ?? 0}
          onClose={() => setInvoiceTransaction(null)}
        />
      )}
    </div>
  );
};

export default Ledger;

