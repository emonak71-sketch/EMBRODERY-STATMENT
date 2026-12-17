import React from 'react';
import {createRoot} from 'react-dom/client';
import SubscriptionCheckout from '../components/SubscriptionCheckout';
createRoot(document.getElementById('root')!).render(<SubscriptionCheckout language={location.search.includes('bn')?'bn':'en'} email="test@example.com"/>);
