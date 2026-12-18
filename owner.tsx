import React from 'react';
import ReactDOM from 'react-dom/client';
import OwnerApp from './components/OwnerApp';
import OwnerDesktopHost from './desktop/OwnerDesktopHost';
import StartupBoundary from './components/StartupBoundary';
import { LanguageProvider } from './contexts/LanguageContext';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Owner Control Center root element is missing.');

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <StartupBoundary>
      <LanguageProvider><OwnerDesktopHost><OwnerApp /></OwnerDesktopHost></LanguageProvider>
    </StartupBoundary>
  </React.StrictMode>
);
