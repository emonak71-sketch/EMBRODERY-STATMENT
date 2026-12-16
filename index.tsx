import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './contexts/LanguageContext';
import DesktopHost from './desktop/DesktopHost';
import AndroidUpdateBanner from './components/AndroidUpdateBanner';
import StartupBoundary from './components/StartupBoundary';
import StartupLanguage from './components/StartupLanguage';

console.log('Mounting Embrodery Statement App...');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to. Ensure <div id='root'></div> exists in index.html");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <StartupBoundary><LanguageProvider><AndroidUpdateBanner/><StartupLanguage><DesktopHost><App /></DesktopHost></StartupLanguage></LanguageProvider></StartupBoundary>
  </React.StrictMode>
);
