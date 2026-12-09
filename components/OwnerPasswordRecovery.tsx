import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabaseUrl, supabaseAnonKey } from '../services/supabaseClient';

import { KeyRound } from 'lucide-react';

type Props = { initialEmail: string; onClose: (recoveredEmail?: string) => void };

export default function OwnerPasswordRecovery({ initialEmail, onClose }: Props) {
  // A recovery session must never sign the main Owner portal in.
  const [client] = useState(() => createClient(supabaseUrl, supabaseAnonKey, {
    auth: { storageKey: 'owner-recovery', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }));
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [linkMode, setLinkMode] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  const address = email.trim().toLowerCase();

  async function sendCode() {
    if (Date.now() < retryAt) return;
    const { error } = await client.auth.resetPasswordForEmail(address);
    if (!error || error.status === 429) {
      const sentAt = Date.now();
      setNow(sentAt);
      setRetryAt(sentAt + 60000);
    }
    if (error) throw error;
    setCode('');
    setStep('code');
    setNotice('Check Inbox and Spam for the latest recovery email. If it contains a reset button, copy its link and choose Use email link below.');
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Recovery failed. Please try again.'); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (step === 'email') return sendCode();
    if (step === 'code') {
      let verification: { type: 'recovery'; token_hash: string } | { type: 'recovery'; email: string; token: string };
      if (linkMode) {
        let link: URL;
        try { link = new URL(code.trim()); } catch { throw new Error('Paste the complete link from the reset email.'); }
        const hash = link.searchParams.get('token') || link.searchParams.get('token_hash');
        if (link.origin !== new URL(supabaseUrl).origin || link.pathname !== '/auth/v1/verify' || link.searchParams.get('type') !== 'recovery' || !hash) {
          throw new Error('Use the original Supabase reset link or enter the numeric code.');
        }
        verification = { type: 'recovery', token_hash: hash };
      } else {
        verification = { type: 'recovery', email: address, token: code };
      }
      const { data, error } = await client.auth.verifyOtp(verification);
      if (error) throw error;
      if (!data.user || !data.session || data.user.email?.toLowerCase() !== address) throw new Error('Request a new recovery code.');
      const role = await client.from('billing_admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
      if (role.error || !role.data) {
        await client.auth.signOut({ scope: 'local' });
        throw new Error('Owner access could not be verified.');
      }
      setCode('');
      setStep('password');
      return;
    }
    if (password !== confirmation) throw new Error('The passwords do not match.');
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;
    try { await client.auth.signOut({ scope: 'local' }); }
    finally { onClose(address); }
  }

  const inputStyle = 'mt-2 w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white';
  return <form className="space-y-4 rounded-3xl border border-sky-300/25 bg-gradient-to-br from-slate-700 via-slate-900 to-sky-950 p-5 text-sm shadow-[inset_0_1px_0_#ffffff38,0_5px_0_#05152a,0_18px_32px_#02061780]" onSubmit={event => { event.preventDefault(); void run(submit); }}>
    <div aria-hidden="true" className="mb-4 grid h-12 w-12 -rotate-6 place-items-center rounded-2xl border border-cyan-200/60 bg-gradient-to-br from-cyan-300 via-sky-500 to-indigo-800 text-white shadow-[0_4px_0_#143e75,0_9px_14px_#02061799]"><KeyRound size={24}/></div>
    <fieldset disabled={busy} className="space-y-4">
      <label className="block">Owner email<input className={inputStyle} type="email" autoComplete="email" required readOnly={step !== 'email'} value={email} onChange={e => setEmail(e.target.value)} /></label>
      {step === 'code' && <>
        <label className="block">{linkMode ? 'Reset link from email' : 'Recovery code from email'}
          <input key={String(linkMode)} className={inputStyle + (linkMode ? '' : ' text-center font-mono text-xl tracking-[.28em] shadow-inner shadow-black/60')} type={linkMode ? 'url' : 'text'}
            inputMode={linkMode ? 'url' : 'numeric'} pattern={linkMode ? undefined : '[0-9]{6,10}'}
            autoComplete={linkMode ? 'off' : 'one-time-code'} required value={code} autoFocus
            onChange={e => setCode(linkMode ? e.target.value.trim() : e.target.value.replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6)).replace(/[\\s-]/g, ''))} />
        </label>
        <button type="button" className="text-sky-300 underline" onClick={() => { setLinkMode(!linkMode); setCode(''); setNotice(''); }}>{linkMode ? 'Use numeric code' : 'Use email link'}</button>
      </>}
      {step === 'password' && <>
        <label className="block">New password<input className={inputStyle} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label className="block">Confirm new password<input className={inputStyle} type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      </>}
      {notice && <p role="status">{notice}</p>}
      <button disabled={step === 'email' && remaining > 0} className="w-full rounded-xl border border-sky-300/40 bg-gradient-to-b from-sky-500 to-blue-700 p-3 font-bold shadow-[0_3px_0_#172554] enabled:active:translate-y-px disabled:opacity-60">{busy ? 'Please wait…' : step === 'email' ? (remaining ? 'Try again in ' + remaining + 's' : 'Send recovery code') : step === 'code' ? 'Verify code' : 'Save new password'}</button>
      <div className="flex justify-between text-sky-300">
        <button type="button" onClick={() => onClose()}>Back to sign in</button>
        {step === 'code' && <button type="button" disabled={remaining > 0} onClick={() => void run(sendCode)}>{remaining ? `Resend in ${remaining}s` : 'Resend code'}</button>}
      </div>
    </fieldset>
  </form>;
}
