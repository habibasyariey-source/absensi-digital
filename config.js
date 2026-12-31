/**
 * ABSENSI DIGITAL PRO — Global Configuration (config.js)
 * ------------------------------------------------------
 * PENTING:
 * Jangan pernah menyimpan Service Role Key, token WhatsApp API,
 * atau kredensial rahasia server lainnya di file frontend ini.
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    supabaseUrl: 'https://pacurxqrzckqrmsnawjh.supabase.co',
    supabaseAnonKey: 'sb_publishable_tghZJHQRcLu1rQ87ePWcwg_0OGnb553',
    theme: 'adp_theme',
    rememberSession: 'adp_remember_session'
  };

  function readStorage(key, fallback = '') {
    try {
      return global.localStorage.getItem(key) || fallback;
    } catch (_err) {
      return fallback;
    }
  }

  const APP_CONFIG = {
    appName: 'ABSENSI DIGITAL PRO',
    version: '1.0.0',
    environment: 'production',
    locale: 'id-ID',
    timezone: 'Asia/Jakarta',

    // Koneksi Supabase (diisi lewat Pengaturan Koneksi Supabase di UI atau nilai default di bawah)
    supabase: {
      url: readStorage(STORAGE_KEYS.supabaseUrl, 'https://YOUR_PROJECT_REF.supabase.co'),
      anonKey: readStorage(STORAGE_KEYS.supabaseAnonKey, 'YOUR_SUPABASE_ANON_KEY'),
      options: {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true
        },
        realtime: {
          params: {
            eventsPerSecond: 10
          }
        }
      }
    },

    // Identitas Default Sekolah (akan diperbarui otomatis dari tabel public.schools saat login)
    school: {
      npsn: '20500001',
      name: 'SMA Negeri Digital Pro',
      address: 'Jl. Pendidikan No. 1, Indonesia',
      phone: '021-5550199',
      email: 'info@absensidigitalpro.sch.id',
      principalName: 'Drs. H. Ahmad Fauzi, M.Pd',
      operationalStart: '06:00',
      operationalEnd: '15:00'
    },

    // Pengaturan QR Code Dinamis
    qr: {
      tokenTtlSeconds: 60,
      singleUse: true,
      refreshIntervalSeconds: 45,
      sizePx: 260,
      errorCorrectionLevel: 'M'
    },

    // Pengaturan Geofence GPS
    gps: {
      enabledByDefault: true,
      defaultRadiusMeters: 150,
      maxAllowedAccuracyMeters: 50,
      enableHighAccuracy: true,
      timeoutMs: 12000,
      maximumAgeMs: 0
    },

    // Pengaturan Notifikasi Frontend (pengiriman WhatsApp wajib lewat Supabase Edge Functions)
    notifications: {
      realtimeEnabled: true,
      toastDurationMs: 3200,
      whatsappEdgeFunctionName: 'send-whatsapp-notification'
    },

    // Pengaturan Tema & UI
    ui: {
      defaultTheme: readStorage(STORAGE_KEYS.theme, 'light'),
      supportedPortals: ['admin', 'teacher', 'student'],
      pageSize: 20
    },

    // Kunci penyimpanan browser
    storageKeys: STORAGE_KEYS
  };

  /**
   * Cek apakah konfigurasi Supabase sudah diisi dengan kredensial nyata.
   */
  APP_CONFIG.isSupabaseConfigured = function () {
    const url = (this.supabase.url || '').trim();
    const key = (this.supabase.anonKey || '').trim();
    return Boolean(
      url &&
      key &&
      url.startsWith('https://') &&
      !url.includes('YOUR_PROJECT_REF') &&
      !key.includes('YOUR_SUPABASE_ANON_KEY')
    );
  };

  /**
   * Inisialisasi klien Supabase yang aman dan tunggal (singleton).
   */
  let _clientInstance = null;
  APP_CONFIG.getSupabaseClient = function () {
    if (_clientInstance) return _clientInstance;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      console.warn('[ABSENSI DIGITAL PRO] Library @supabase/supabase-js belum dimuat.');
      return null;
    }
    if (!this.isSupabaseConfigured()) {
      console.info('[ABSENSI DIGITAL PRO] Supabase belum dikonfigurasi. Buka Pengaturan Koneksi Supabase.');
      return null;
    }
    try {
      _clientInstance = global.supabase.createClient(
        this.supabase.url,
        this.supabase.anonKey,
        this.supabase.options
      );
      return _clientInstance;
    } catch (err) {
      console.error('[ABSENSI DIGITAL PRO] Gagal membuat klien Supabase:', err);
      return null;
    }
  };

  /**
   * Perbarui kredensial Supabase secara dinamis dari modal Pengaturan Koneksi.
   */
  APP_CONFIG.updateSupabaseCredentials = function (url, anonKey) {
    const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(anonKey || '').trim();
    this.supabase.url = cleanUrl;
    this.supabase.anonKey = cleanKey;
    try {
      global.localStorage.setItem(STORAGE_KEYS.supabaseUrl, cleanUrl);
      global.localStorage.setItem(STORAGE_KEYS.supabaseAnonKey, cleanKey);
    } catch (_err) {
      // Abaikan jika storage diblokir
    }
    _clientInstance = null;
    return this.getSupabaseClient();
  };

  global.ADP_CONFIG = APP_CONFIG;
})(window);