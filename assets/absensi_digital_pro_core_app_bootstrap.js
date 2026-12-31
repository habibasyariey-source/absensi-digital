/**
 * ABSENSI DIGITAL PRO — Core Application Bootstrap (assets/js/app.js)
 * Mendaftarkan Service Worker PWA dan menyinkronkan identitas sekolah.
 */
(function (global) {
  'use strict';

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker
        .register('assets/service-worker.js')
        .catch((err) => console.warn('[PWA] Gagal mendaftarkan Service Worker:', err));
    }
  }

  async function syncSchoolIdentity() {
    if (!global.ADP_CONFIG) return;
    const school = global.ADP_CONFIG.school;
    const titleEl = document.getElementById('splitSchoolTitle');
    const authSchoolEl = document.getElementById('authSchoolName');
    const opEl = document.getElementById('splitOperationalInfo');
    if (titleEl) titleEl.textContent = school.name;
    if (authSchoolEl) authSchoolEl.textContent = school.name;
    if (opEl) {
      opEl.textContent =
        'Jam Operasional: ' +
        school.operationalStart +
        ' – ' +
        school.operationalEnd +
        ' • Radius GPS: ' +
        global.ADP_CONFIG.gps.defaultRadiusMeters +
        'm';
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    registerServiceWorker();
    syncSchoolIdentity();
  });
})(window);