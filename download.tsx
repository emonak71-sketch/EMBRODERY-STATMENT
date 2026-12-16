import React from 'react';
import ReactDOM from 'react-dom/client';
import DownloadPortal from './components/DownloadPortal';
import { LanguageProvider } from './contexts/LanguageContext';

const rootElement=document.getElementById('root');
if(!rootElement)throw new Error('Download portal root element is missing.');
ReactDOM.createRoot(rootElement).render(<React.StrictMode><LanguageProvider><DownloadPortal/></LanguageProvider></React.StrictMode>);
