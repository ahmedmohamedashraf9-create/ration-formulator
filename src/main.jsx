import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// تسجيل Service Worker — في نسخة الإنتاج فقط (معطّل تماماً في وضع التطوير)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* لا نُفشل التطبيق إذا فشل التسجيل */
    });
  });
}
