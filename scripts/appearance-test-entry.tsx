import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '../contexts/LanguageContext';
import { useAppearance } from '../desktop/appearance';
import AppearanceSettings from '../components/AppearanceSettings';
import About from '../components/About';
import Sidebar from '../components/Sidebar';
import type { TabType } from '../types';

function Fixture() {
  const { appearance, setAppearance } = useAppearance();
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<TabType>('settings');
  const noop = async () => {};
  return <>
    <Sidebar activeTab={tab} setActiveTab={setTab} parties={[]} selectedParty={null}
      setSelectedParty={() => {}} isDarkMode={dark} toggleDarkMode={() => setDark(!dark)}
      onLogout={() => {}} onAddParty={noop} onEditParty={noop} onDeleteParty={noop}
      onRestoreParty={noop} onPermanentDeleteParty={noop} />
    <main className="app-main">{tab === 'about' ? <About /> : tab === 'settings' ?
      <AppearanceSettings appearance={appearance} onChange={setAppearance} dark={dark} onDarkChange={setDark} /> :
      <p>{tab}</p>}</main>
  </>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Fixture /></LanguageProvider>);
