import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AppearanceSettings from '../components/AppearanceSettings';
import { LanguageProvider, useLanguage } from '../contexts/LanguageContext';
import { useAppearance } from '../desktop/appearance';
import '../index.css';

function Example() {
  const { appearance, setAppearance } = useAppearance();
  const { setLanguage } = useLanguage();
  const [dark, setDark] = useState(false);
  return <div className="app-shell">
    <aside className="app-sidebar">Sidebar</aside>
    <main className="app-main">
      <AppearanceSettings appearance={appearance} onChange={setAppearance} dark={dark} onDarkChange={setDark} />
      <button onClick={() => setLanguage('bn')}>Bangla</button>
      <div id="card" className="bg-white dark:bg-slate-900 text-slate-900">Card</div>
      <button id="primary" className="bg-primary-600 text-white">Action</button>
      <div className="statement-document"><span id="document-text" className="text-slate-900">Statement</span></div>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Example /></LanguageProvider>);
