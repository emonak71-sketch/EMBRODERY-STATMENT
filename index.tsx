import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './contexts/LanguageContext';
import DesktopHost from './desktop/DesktopHost';
import AndroidUpdateBanner from './components/AndroidUpdateBanner';
import StartupBoundary from './components/StartupBoundary';
import StartupLanguage from './components/StartupLanguage';
import SharedStatement from './components/SharedStatement';

console.log('Mounting Embrodery Statement App...');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to. Ensure <div id='root'></div> exists in index.html");
}

const root = ReactDOM.createRoot(rootElement);
const sharedToken = window.location.hash.match(/^#statement=([a-f0-9]{64})$/)?.[1];
root.render(
  <React.StrictMode>
    {sharedToken
      ? <LanguageProvider><SharedStatement token={sharedToken}/></LanguageProvider>
      : <StartupBoundary><LanguageProvider><AndroidUpdateBanner/><StartupLanguage><DesktopHost><App /></DesktopHost></StartupLanguage></LanguageProvider></StartupBoundary>}
  </React.StrictMode>
);
