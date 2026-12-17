import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '../contexts/LanguageContext';
import Auth from '../components/Auth';
import '../index.css';

function Fixture() {
  const [verified, setVerified] = useState(false);
  const ok = async () => ({ success: true });
  return verified ? <p>Verified session</p> : <Auth
    onLogin={async (email, pass) => ({ success: email === 'test@example.com' && pass === 'password', requiresVerification: true })}
    onVerifyLoginCode={async (_email, code) => {
      if (code === '12345678') { setVerified(true); return { success: true }; }
      return { success: false };
    }}
    onResendLoginCode={ok} onSignup={ok} onVerifySignupCode={ok} onResendSignupCode={ok}
    onResetPassword={ok} onVerifyResetCode={ok} onUpdatePassword={ok} />;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Fixture /></LanguageProvider>);
