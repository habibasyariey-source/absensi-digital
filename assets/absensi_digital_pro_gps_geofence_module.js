/**
 * ABSENSI DIGITAL PRO — GPS & Geofence Module (assets/js/gps.js)
 * GPS hanya diminta saat pengguna melakukan absensi (tidak ada tracking terus-menerus).
 */
(function (global) {
  'use strict';

  const ADPGps = {
    /**
     * Hitung jarak dua titik koordinat (meter) menggunakan rumus Haversine.
     */
    haversineMeters(lat1, lon1, lat2, lon2) {
      const toRad = (deg) => (deg * Math.PI) / 180;
      const R = 6371000;
      const dLat = toRad(lat2 - lat1);
      const dLon = toRad(lon2 - lon1);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
          Math.cos(toRad(lat2)) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);
      const c = 2 * Math.asin(Math.min(1, Math.sqrt(a)));
      return R * c;
    },

    /**
     * Minta posisi GPS pengguna sekali pakai saat absensi.
     */
    getCurrentPosition(options = {}) {
      const cfg = (global.ADP_CONFIG && global.ADP_CONFIG.gps) || {};
      const geoOptions = {
        enableHighAccuracy: options.enableHighAccuracy ?? cfg.enableHighAccuracy ?? true,
        timeout: options.timeout ?? cfg.timeoutMs ?? 12000,
        maximumAge: options.maximumAge ?? cfg.maximumAgeMs ?? 0
      };

      return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Browser atau perangkat tidak mendukung Geolocation GPS.'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              timestamp: pos.timestamp
            });
          },
          (err) => {
            const messages = {
              1: 'Izin akses lokasi ditolak. Aktifkan izin lokasi untuk melakukan absensi.',
              2: 'Informasi lokasi GPS tidak tersedia.',
              3: 'Permintaan lokasi GPS melebihi batas waktu.'
            };
            reject(new Error(messages[err.code] || 'Gagal membaca lokasi GPS.'));
          },
          geoOptions
        );
      });
    },

    /**
     * Validasi awal di frontend (validasi utama tetap wajib di RPC backend).
     */
    checkGeofencePreview(userCoords, schoolLat, schoolLon, radiusMeters) {
      const distance = this.haversineMeters(
        userCoords.latitude,
        userCoords.longitude,
        schoolLat,
        schoolLon
      );
      const effectiveDistance = Math.max(0, distance - (userCoords.accuracy || 0));
      return {
        distanceMeters: Math.round(distance * 10) / 10,
        accuracyMeters: Math.round((userCoords.accuracy || 0) * 10) / 10,
        isWithinGeofence: effectiveDistance <= radiusMeters
      };
    }
  };

  global.ADP_GPS = ADPGps;
})(window);