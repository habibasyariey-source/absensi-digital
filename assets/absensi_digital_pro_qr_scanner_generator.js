/**
 * ABSENSI DIGITAL PRO — QR Scanner & Generator (assets/js/qr-scanner.js)
 * Menggunakan library html5-qrcode untuk pemindaian kamera dan qrcode untuk render.
 */
(function (global) {
  'use strict';

  let _scannerInstance = null;

  const ADPQR = {
    /**
     * Render QR Code dinamis ke elemen <canvas> atau container.
     */
    async renderQRCode(canvasEl, tokenValue, size = 240) {
      if (!global.QRCode || typeof global.QRCode.toCanvas !== 'function') {
        throw new Error('Library QRCode belum dimuat.');
      }
      await global.QRCode.toCanvas(canvasEl, String(tokenValue || ''), {
        width: size,
        margin: 2,
        errorCorrectionLevel: (global.ADP_CONFIG && global.ADP_CONFIG.qr.errorCorrectionLevel) || 'M'
      });
      return true;
    },

    /**
     * Mulai pemindaian QR melalui kamera belakang (HP) atau webcam (laptop).
     */
    async startScanner(elementId, onDecoded, onError) {
      if (!global.Html5Qrcode) {
        throw new Error('Library Html5Qrcode belum dimuat.');
      }
      if (_scannerInstance) {
        await this.stopScanner();
      }
      _scannerInstance = new global.Html5Qrcode(elementId);
      const config = { fps: 10, qrbox: { width: 240, height: 240 } };

      try {
        await _scannerInstance.start(
          { facingMode: 'environment' },
          config,
          (decodedText) => {
            if (typeof onDecoded === 'function') onDecoded(decodedText);
          },
          (scanErr) => {
            if (typeof onError === 'function') onError(scanErr);
          }
        );
      } catch (_err) {
        // Fallback ke kamera default jika kamera belakang tidak tersedia (mis. laptop)
        await _scannerInstance.start(
          { facingMode: 'user' },
          config,
          (decodedText) => {
            if (typeof onDecoded === 'function') onDecoded(decodedText);
          },
          (scanErr) => {
            if (typeof onError === 'function') onError(scanErr);
          }
        );
      }
    },

    /**
     * Hentikan kamera scanner QR dengan aman.
     */
    async stopScanner() {
      if (_scannerInstance) {
        try {
          if (_scannerInstance.isScanning) {
            await _scannerInstance.stop();
          }
          _scannerInstance.clear();
        } catch (_err) {
          // Abaikan error saat membersihkan stream kamera
        }
        _scannerInstance = null;
      }
    }
  };

  global.ADP_QR = ADPQR;
})(window);