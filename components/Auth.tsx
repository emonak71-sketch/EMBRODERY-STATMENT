import { useLanguage as useUiLanguage } from '../contexts/LanguageContext';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Loader2, AlertCircle, ShieldCheck, Mail,
  KeyRound, Eye, EyeOff, Languages, LockKeyhole, Building2
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import OtpKeyInput from './OtpKeyInput';

type AuthMode = 'login' | 'login-verify' | 'signup' | 'signup-verify' | 'forgot' | 'verify' | 'reset';
interface AuthResult { success: boolean; message?: string; requiresVerification?: boolean; }
interface AuthProps {
  onLogin: (email: string, pass: string) => Promise<AuthResult>;
  onVerifyLoginCode: (email: string, code: string) => Promise<AuthResult>;
  onResendLoginCode: (email: string) => Promise<AuthResult>;
  onSignup: (email: string, pass: string, biz: string) => Promise<AuthResult>;
  onVerifySignupCode: (email: string, code: string) => Promise<AuthResult>;
  onResendSignupCode: (email: string) => Promise<AuthResult>;
  onResetPassword: (email: string) => Promise<AuthResult>;
  onVerifyResetCode: (email: string, code: string) => Promise<AuthResult>;
  onUpdatePassword: (pass: string) => Promise<AuthResult>;
  isResetting?: boolean;
}

const Auth: React.FC<AuthProps> = ({
  onLogin, onVerifyLoginCode, onResendLoginCode, onSignup, onVerifySignupCode, onResendSignupCode, onResetPassword, onVerifyResetCode, onUpdatePassword,
  isResetting = false
}) => {
  const { ui: translateUi } = useUiLanguage();
  const { language, setLanguage } = useLanguage();
  const bn = language === 'bn';
  const tr = (bangla: string, english: string) => bn ? bangla : english;
  // The backend can return Bengali feedback even while the UI is set to English.
  const localizedMessage = (message: string | undefined, bangla: string, english: string) => {
    if (message === 'EMAIL_CONFIRMATION_REQUIRED') {
      return tr(
        'নতুন অ্যাকাউন্টের ৮ সংখ্যার OTP চালু করতে Supabase Auth-এ Confirm Email চালু করুন এবং Email OTP Length 8 সেট করুন।',
        'Email confirmation is disabled. Enable Confirm Email and set Email OTP Length to 8 in Supabase Auth settings.'
      );
    }
    if (!message?.trim()) return tr(bangla, english);
    const messageIsBengali = /[\u0980-\u09FF]/.test(message);
    return messageIsBengali === bn ? message : tr(bangla, english);
  };
  // Email OTP is configured as exactly eight digits for this application.
  const validOtp = (code: string) => /^\d{8}$/.test(code);

  const [mode, setMode] = useState<AuthMode>(isResetting ? 'reset' : 'login');
  const [email, setEmail] = useState(() => localStorage.getItem('saved_email') || '');
  const [pass, setPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [otp, setOtp] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [otpFailed, setOtpFailed] = useState(false);
  const [transitionPhase, setTransitionPhase] = useState<'idle' | 'out' | 'in'>('idle');
  const transitionTimer = useRef<number | null>(null);

  useEffect(() => { if (isResetting) setMode('reset'); }, [isResetting]);
  useEffect(() => () => { if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current); }, []);

  const cleanEmail = email.trim().toLowerCase();
  const clearMessages = () => { setErrorMsg(null); setInfoMsg(null); };
  const switchMode = (next: AuthMode) => {
    if (next === mode) return;
    clearMessages();
    setOtp('');
    setPass('');
    setConfirmPass('');
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
    setTransitionPhase('out');
    transitionTimer.current = window.setTimeout(() => {
      setMode(next);
      setTransitionPhase('in');
      transitionTimer.current = window.setTimeout(() => setTransitionPhase('idle'), 760);
    }, 180);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    clearMessages();
    try {
      if (mode === 'login') {
        const result = await onLogin(cleanEmail, pass);
        if (!result.success) setErrorMsg(result.message === 'LOGIN_CODE_SEND_FAILED'
          ? tr('লগইন কোড পাঠানো যায়নি। কিছুক্ষণ পর চেষ্টা করুন।', 'Could not send the sign-in code. Please try again later.')
          : localizedMessage(result.message, 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', 'The email or password is incorrect.'));
        else if (result.requiresVerification) {
          localStorage.setItem('saved_email', cleanEmail);
          setPass('');
          setMode('login-verify');
          setInfoMsg(tr('আপনার ইমেইলে পাঠানো ৮ সংখ্যার কোড লিখুন।', 'Enter the 8-digit code sent to your email.'));
        }
      } else if (mode === 'login-verify') {
        if (!validOtp(otp)) {
          setErrorMsg(tr('৮ সংখ্যার কোড লিখুন।', 'Enter the 8-digit code.'));
          return;
        }
        const result = await onVerifyLoginCode(cleanEmail, otp);
        if (!result.success) {
          setOtpFailed(true);
          setErrorMsg(tr('কোড ভুল অথবা মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।', 'The code is invalid or expired. Try again.'));
        }
      } else if (mode === 'signup') {
        if (pass.length < 8) {
          setErrorMsg(tr('পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।', 'Password must be at least 8 characters.'));
          return;
        }
        if (pass !== confirmPass) {
          setErrorMsg(tr('দুটি পাসওয়ার্ড মিলছে না।', 'The passwords do not match.'));
          return;
        }
        const result = await onSignup(cleanEmail, pass, businessName.trim());
        if (!result.success) setErrorMsg(localizedMessage(result.message, 'অ্যাকাউন্ট তৈরি করা যায়নি।', 'Could not create the account.'));
        else if (result.requiresVerification !== false) {
          localStorage.setItem('saved_email', cleanEmail);
          switchMode('signup-verify');
          setInfoMsg(localizedMessage(result.message, 'আপনার Gmail-এ ৮ সংখ্যার যাচাইকরণ কোড পাঠানো হয়েছে। অ্যাকাউন্ট চালু করতে কোডটি লিখুন।', 'An 8-digit verification code has been sent to your email. Enter it to activate your account.'));
        } else {
          localStorage.setItem('saved_email', cleanEmail);
          setInfoMsg(localizedMessage(result.message, 'অ্যাকাউন্ট তৈরি হয়েছে।', 'Your account has been created.'));
        }
      } else if (mode === 'signup-verify') {
        const code = otp.replace(/\D/g, '');
        if (!validOtp(code)) {
          setErrorMsg(tr('ইমেইলে পাওয়া সঠিক ৮ সংখ্যার কোডটি লিখুন।', 'Enter the exact 8-digit code sent to your email.'));
          return;
        }
        const result = await onVerifySignupCode(cleanEmail, code);
        if (!result.success) setErrorMsg(localizedMessage(result.message, 'কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে। নতুন কোড নিন।', 'The code is invalid or has expired. Request a new code.'));
        else setInfoMsg(localizedMessage(result.message, 'ইমেইল যাচাই সফল হয়েছে। আপনার অ্যাকাউন্টে প্রবেশ করা হচ্ছে।', 'Email verified. Signing you in.'));
      } else if (mode === 'forgot') {
        const result = await onResetPassword(cleanEmail);
        if (!result.success) setErrorMsg(localizedMessage(result.message, 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।', 'Could not send the code. Please try again.'));
        else {
          setMode('verify');
          setOtp('');
          setInfoMsg(localizedMessage(result.message, 'এই Gmail-এ অ্যাকাউন্ট থাকলে ৮ সংখ্যার রিসেট কোড পাঠানো হবে। Inbox/Spam দেখুন।', 'If an account exists for this Gmail, an 8-digit reset code will be sent. Check Inbox/Spam.'));
        }
      } else if (mode === 'verify') {
        const code = otp.replace(/\D/g, '');
        if (!validOtp(code)) {
          setErrorMsg(tr('ইমেইলে পাওয়া সঠিক ৮ সংখ্যার কোডটি লিখুন।', 'Enter the exact 8-digit code sent to your email.'));
          return;
        }
        const result = await onVerifyResetCode(cleanEmail, code);
        if (!result.success) setErrorMsg(localizedMessage(result.message, 'কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে।', 'The code is invalid or has expired.'));
        else {
          setMode('reset');
          setPass('');
          setConfirmPass('');
          setInfoMsg(tr('কোড যাচাই হয়েছে। এখন নতুন পাসওয়ার্ড দিন।', 'Code verified. Set your new password.'));
        }
      } else if (mode === 'reset') {
        if (pass.length < 8) {
          setErrorMsg(tr('নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।', 'New password must be at least 8 characters.'));
          return;
        }
        if (pass !== confirmPass) {
          setErrorMsg(tr('নতুন পাসওয়ার্ড দুটি মিলছে না।', 'The new passwords do not match.'));
          return;
        }
        const result = await onUpdatePassword(pass);
        if (!result.success) setErrorMsg(localizedMessage(result.message, 'পাসওয়ার্ড আপডেট করা যায়নি।', 'Could not update the password.'));
        else setInfoMsg(localizedMessage(result.message, 'পাসওয়ার্ড পরিবর্তন হয়েছে।', 'Your password has been updated.'));
      }
    } catch (error) {
      console.error('Authentication flow failed:', error);
      setErrorMsg(tr('একটি সমস্যা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Something went wrong. Please try again shortly.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!cleanEmail || resending) return;
    setResending(true);
    clearMessages();
    try {
      const result = mode === 'login-verify' ? await onResendLoginCode(cleanEmail) : mode === 'signup-verify'
        ? await onResendSignupCode(cleanEmail)
        : await onResetPassword(cleanEmail);
      if (!result.success) setErrorMsg(localizedMessage(result.message, 'নতুন কোড পাঠানো যায়নি।', 'Could not send a new code.'));
      else if (mode === 'login-verify' || mode === 'signup-verify') {
        setOtp(''); setOtpFailed(false);
        setInfoMsg(tr('নতুন ৮ সংখ্যার কোড পাঠানো হয়েছে।', 'A new 8-digit code has been requested.'));
      }
      else setInfoMsg(tr('এই Gmail-এ অ্যাকাউন্ট থাকলে রিসেট কোড পাঠানো হবে। Inbox/Spam দেখুন।', 'If an account exists for this Gmail, a reset code will be sent. Check Inbox/Spam.'));
    } catch {
      setErrorMsg(tr('কোড পুনরায় পাঠানো যায়নি। আবার চেষ্টা করুন।', 'Could not resend the code. Please try again.'));
    } finally {
      setResending(false);
    }
  };

  const title: Record<AuthMode, string> = {
    login: tr('আপনার অ্যাকাউন্টে প্রবেশ করুন', 'Welcome back'),
    'login-verify': tr('লগইন কোড লিখুন', 'Enter your code'),
    signup: tr('নতুন অ্যাকাউন্ট তৈরি করুন', 'Create your account'),
    'signup-verify': tr('ইমেইল যাচাই করুন', 'Verify your email'),
    forgot: tr('পাসওয়ার্ড রিসেট করুন', 'Reset your password'),
    verify: tr('ইমেইল কোড যাচাই করুন', 'Verify your email code'),
    reset: tr('নতুন পাসওয়ার্ড সেট করুন', 'Set a new password')
  };
  const subtitle: Record<AuthMode, string> = {
    login: tr('আপনার Embroidery ব্যবসার হিসাব নিরাপদে পরিচালনা করুন।', 'Sign in to manage your embroidery business workspace.'),
    'login-verify': tr('ইমেইলে পাঠানো ৮ সংখ্যার কোড দিয়ে যাচাই করুন।', 'Verify with the 8-digit code sent to your email.'),
    signup: tr('আপনার ব্যবসার জন্য নিরাপদ Workspace তৈরি করুন।', 'Create a secure workspace for your business.'),
    'signup-verify': tr('আপনার Gmail-এ পাঠানো ৮ সংখ্যার যাচাইকরণ কোড লিখুন।', 'Enter the 8-digit verification code sent to your email.'),
    forgot: tr('আপনার অ্যাকাউন্টের ইমেইল দিন। আমরা ৮ সংখ্যার যাচাইকরণ কোড পাঠাব।', 'Enter your account email. We will send an 8-digit verification code.'),
    verify: tr('ইমেইলে পাওয়া ৮ সংখ্যার কোডটি এখানে লিখুন।', 'Enter the 8-digit code sent to your email.'),
    reset: tr('যাচাইকরণ সম্পন্ন হয়েছে। এখন নতুন পাসওয়ার্ড তৈরি করুন।', 'Verification complete. Create a new password.')
  };
  const buttonText: Record<AuthMode, string> = {
    login: tr('নিরাপদে লগ-ইন করুন', 'Sign in securely'),
    'login-verify': tr('কোড যাচাই করুন', 'Verify code'),
    signup: tr('অ্যাকাউন্ট তৈরি করুন', 'Create account'),
    'signup-verify': tr('ইমেইল যাচাই করুন', 'Verify email'),
    forgot: tr('৮ সংখ্যার কোড পাঠান', 'Send 8-digit code'),
    verify: tr('কোড যাচাই করুন', 'Verify code'),
    reset: tr('নতুন পাসওয়ার্ড সংরক্ষণ করুন', 'Save new password')
  };

  const showEmail = mode !== 'reset';
  const showPasswordField = mode === 'login' || mode === 'signup' || mode === 'reset';

  return (
    <main className="auth-shell min-h-screen flex items-center justify-center px-4 py-8 sm:px-6 font-sans">
      <div className="auth-ambient auth-ambient-one" aria-hidden="true" />
      <div className="auth-ambient auth-ambient-two" aria-hidden="true" />
      <div className="auth-grid" aria-hidden="true" />
      <div className="auth-layout relative z-10 w-full max-w-[480px]">
        <header className="auth-brand-enter mb-5 text-center">
          <div className="auth-logo-halo mx-auto mb-3">
            <img src="/embroidery-statement-blue-logo.jpg?v=1" alt="Embroidery Statement" className="auth-logo" style={{objectFit: "contain"}} fetchPriority="high" />
          </div>
          <div className="auth-wordmark">EMBROIDERY <span>STATEMENT</span></div>
          <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.28em] text-slate-400 sm:text-xs">{translateUi("BUSINESS MANAGEMENT WORKSPACE")}</p>
        </header>

        <section className="auth-panel auth-liquid-glass auth-panel-enter relative rounded-[2rem] p-6 sm:p-8">
          <div className="auth-language-switch" role="group" aria-label={translateUi("Choose language")}>
            <Languages className="h-4 w-4 text-blue-600" />
            <button type="button" onClick={() => setLanguage('en')} className={bn ? '' : 'active'} aria-pressed={!bn}>EN</button>
            <span aria-hidden="true" />
            <button type="button" onClick={() => setLanguage('bn')} className={bn ? 'active' : ''} aria-pressed={bn}>বাংলা</button>
          </div>

          <div key={mode} className={`auth-mode-content ${transitionPhase === 'out' ? 'is-exiting' : transitionPhase === 'in' ? 'is-entering' : ''} ${mode === 'signup' || mode === 'signup-verify' ? 'is-signup' : 'is-login'}`}>
          <div className="mb-6 pt-5 text-center">
            <div className="auth-icon mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl">
              {mode === 'verify' || mode === 'signup-verify' ? <KeyRound className="h-6 w-6" /> : mode === 'forgot' || mode === 'reset' ? <ShieldCheck className="h-6 w-6" /> : <LockKeyhole className="h-6 w-6" />}
            </div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-blue-600">{tr('নিরাপদ ব্যবসায়িক অ্যাক্সেস', 'SECURE BUSINESS ACCESS')}</p>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-[1.85rem]">{title[mode]}</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">{subtitle[mode]}</p>
          </div>

          {(mode === 'login' || mode === 'signup') && (
            <div className="auth-mode-switch mb-5 grid grid-cols-2 rounded-2xl p-1">
              <button type="button" onClick={() => switchMode('login')} className={mode === 'login' ? 'active' : ''}>{tr('লগ-ইন', 'Sign in')}</button>
              <button type="button" onClick={() => switchMode('signup')} className={mode === 'signup' ? 'active' : ''}>{tr('নতুন অ্যাকাউন্ট', 'Sign up')}</button>
            </div>
          )}

          {errorMsg && <div role="alert" className="auth-message auth-message-error mb-4 flex items-start gap-3 rounded-2xl p-3 text-sm font-semibold"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><span>{errorMsg}</span></div>}
          {infoMsg && <div role="status" className="auth-message auth-message-info mb-4 flex items-start gap-3 rounded-2xl p-3 text-sm font-semibold"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" /><span>{infoMsg}</span></div>}
          {mode === 'signup' && <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold leading-relaxed text-sky-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200"><b>{translateUi("15-day free trial.")}</b>{' '}{translateUi("Use all app features free for 15 days from account creation. After the trial, choose a subscription to continue.")}</div>}

          <form onSubmit={handleSubmit} className="auth-form-stage space-y-4">
            {mode === 'signup' && (
              <label className="auth-field block space-y-2">
                <span><Building2 className="inline h-4 w-4" /> {tr('ব্যবসার নাম', 'Business name')}</span>
                <input type="text" required autoComplete="organization" value={businessName} onChange={event => setBusinessName(event.target.value)} className="auth-input" placeholder={tr('যেমন: Emon Embroidery', 'e.g. Emon Embroidery')} />
              </label>
            )}

            {showEmail && (
              <label className="auth-field block space-y-2">
                <span><Mail className="inline h-4 w-4" /> {tr('ইমেইল ঠিকানা', 'Email address')}</span>
                <input type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} readOnly={mode === 'verify' || mode === 'signup-verify' || mode === 'login-verify'} onChange={event => setEmail(event.target.value)} className="auth-input" placeholder={tr('আপনার ইমেইল লিখুন', 'name@example.com')} />
              </label>
            )}

            {(mode === 'verify' || mode === 'signup-verify' || mode === 'login-verify') && (
              <div className="auth-field">
                <p className="mb-2"><KeyRound className="inline h-4 w-4" /> {tr('৮ সংখ্যার যাচাইকরণ কোড', '8-digit verification code')}</p>
                <OtpKeyInput value={otp} label={tr('৮ সংখ্যার যাচাইকরণ কোড', '8-digit verification code')} failed={otpFailed}
                  onChange={value => { setOtp(value); setOtpFailed(false); setErrorMsg(null); }} />
              </div>
            )}

            {showPasswordField && (
              <>
                <label className="auth-field block space-y-2">
                  <span><LockKeyhole className="inline h-4 w-4" /> {mode === 'reset' ? tr('নতুন পাসওয়ার্ড', 'New password') : tr('পাসওয়ার্ড', 'Password')}</span>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} required minLength={mode === 'login' ? 6 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={pass} onChange={event => setPass(event.target.value)} className="auth-input pr-12" placeholder={tr('আপনার পাসওয়ার্ড লিখুন', 'Enter your password')} />
                    <button type="button" className="auth-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? tr('পাসওয়ার্ড লুকান', 'Hide password') : tr('পাসওয়ার্ড দেখান', 'Show password')}>
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </label>
                {(mode === 'signup' || mode === 'reset') && (
                  <label className="auth-field block space-y-2">
                    <span><LockKeyhole className="inline h-4 w-4" /> {tr('পাসওয়ার্ড নিশ্চিত করুন', 'Confirm password')}</span>
                    <input type={showPassword ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={confirmPass} onChange={event => setConfirmPass(event.target.value)} className="auth-input" placeholder={tr('আবার পাসওয়ার্ড লিখুন', 'Re-enter your password')} />
                  </label>
                )}
              </>
            )}

            {mode === 'login' && (
              <div className="flex justify-end">
                <button type="button" onClick={() => switchMode('forgot')} className="auth-link">{tr('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}</button>
              </div>
            )}

            <button type="submit" disabled={loading} className="auth-submit">
              {loading ? <><Loader2 className="h-5 w-5 animate-spin" /> {tr('অপেক্ষা করুন...', 'Please wait...')}</> : <>{buttonText[mode]} <ArrowRight className="h-5 w-5" /></>}
            </button>
          </form>

          {(mode === 'verify' || mode === 'signup-verify' || mode === 'login-verify') && (
            <button type="button" onClick={handleResendCode} disabled={resending || loading} className="auth-link mt-4 w-full text-center disabled:opacity-50">
              {resending ? tr('কোড পাঠানো হচ্ছে...', 'Sending code...') : tr('কোড পাননি? আবার পাঠান', 'Did not receive a code? Resend')}
            </button>
          )}

          <div className="mt-6 border-t border-slate-200/80 pt-5 text-center">
            {mode === 'reset' ? (
              <p className="text-xs font-semibold text-slate-500">{tr('নতুন পাসওয়ার্ড সংরক্ষণ হলে আপনি অ্যাপে প্রবেশ করতে পারবেন।', 'You can sign in after saving your new password.')}</p>
            ) : mode === 'forgot' || mode === 'verify' || mode === 'signup-verify' || mode === 'login-verify' ? (
              <button type="button" onClick={() => switchMode('login')} className="auth-back-link"><ArrowLeft className="h-4 w-4" /> {tr('লগ-ইন-এ ফিরে যান', 'Back to sign in')}</button>
            ) : (
              <p className="text-xs font-medium text-slate-500">{tr('আপনার তথ্য এনক্রিপ্টেড ও সুরক্ষিত থাকে।', 'Your account information stays protected.')}</p>
            )}
          </div>
          </div>
        </section>

        <footer className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          {tr('নিরাপদ Supabase Authentication', 'Secure Supabase Authentication')}
        </footer>
      </div>
    </main>
  );
};

export default Auth;
