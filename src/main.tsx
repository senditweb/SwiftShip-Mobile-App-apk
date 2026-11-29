import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { isCapacitorNative } from './lib/api';

if (isCapacitorNative()) {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    });
  }
} else {
  registerSW({ immediate: true });
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('Global APK error caught:', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled APK promise rejection:', event.reason);
  });
}

createRoot(document.getElementById('root')!).render(<App />);

