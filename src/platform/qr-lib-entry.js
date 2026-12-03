// 2026-12-03 (Astra prev #2-3): the QR code library is a separate file (assets/vendor/qrcode-<hash>.js), loaded only
// when an invite or result image is made, so people who open an invite do not download it before they can answer.
import QRCode from 'qrcode';

globalThis.__wataQRCode = QRCode;
