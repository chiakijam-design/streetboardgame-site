// 2026-12-03 (Astra prev #2-3): load the QR code library on first use (see qr-lib-entry.js).
// The page's script policy allows it: scripts from this site, and 'strict-dynamic' for scripts added by a trusted one.
import { QR_CODE_ASSET } from '../generated/lazy-assets.js';

let pending = null;

export function loadQRCode() {
  if (globalThis.__wataQRCode) return Promise.resolve(globalThis.__wataQRCode);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = QR_CODE_ASSET;
      script.async = true;
      script.onload = () => (globalThis.__wataQRCode ? resolve(globalThis.__wataQRCode) : reject(new Error('qr-unavailable')));
      script.onerror = () => reject(new Error('qr-unavailable'));
      document.head.appendChild(script);
    }).catch((error) => {
      pending = null; // a later try may succeed (a dropped connection)
      throw error;
    });
  }
  return pending;
}
