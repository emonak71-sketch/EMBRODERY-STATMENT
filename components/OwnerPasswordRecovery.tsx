import React, { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabaseUrl, supabaseAnonKey } from '../services/supabaseClient';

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
  const address = email.trim().toLowerCase();

  async function sendCode() {
    const { error } = await client.auth.resetPasswordForEmail(address);
    if (error) throw error;
    setCode('');
    setStep('code');
    setNotice('Check your inbox or spam folder for the latest recovery code.');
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
      const { data, error } = await client.auth.verifyOtp({ email: address, token: code, type: 'recovery' });
      if (error) throw error;
      if (!data.user || !data.session) throw new Error('Request a new recovery code.');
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
  return <form className="space-y-4 text-sm" onSubmit={event => { event.preventDefault(); void run(submit); }}>
    <fieldset disabled={busy} className="space-y-4">
      <label className="block">Owner email<input className={inputStyle} type="email" autoComplete="email" required readOnly={step !== 'email'} value={email} onChange={e => setEmail(e.target.value)} /></label>
      {step === 'code' && <label className="block">8-digit email code<input className={inputStyle} type="text" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value.trim())} /></label>}
      {step === 'password' && <>
        <label className="block">New password<input className={inputStyle} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label className="block">Confirm new password<input className={inputStyle} type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      </>}
      {notice && <p role="status">{notice}</p>}
      <button className="w-full rounded-xl bg-sky-600 p-3 font-bold">{busy ? 'Please wait…' : step === 'email' ? 'Send recovery code' : step === 'code' ? 'Verify code' : 'Save new password'}</button>
      <div className="flex justify-between text-sky-300">
        <button type="button" onClick={() => onClose()}>Back to sign in</button>
        {step === 'code' && <button type="button" onClick={() => void run(sendCode)}>Resend code</button>}
      </div>
    </fieldset>
  </form>;
}
