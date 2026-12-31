/**
 * ABSENSI DIGITAL PRO — Attendance Submission Module (assets/js/attendance.js)
 * Menghubungkan scanner QR, GPS, dan RPC server-side submit_qr_attendance.
 */
(function (global) {
  'use strict';

  const ADPAttendance = {
    /**
     * Submit absensi QR + GPS ke Supabase RPC atomik.
     */
    async submitQrAttendance(tokenHash, options = {}) {
      if (!navigator.onLine) {
        throw new Error('Tidak ada koneksi internet. Absensi memerlukan verifikasi server.');
      }

      const client = global.ADP_CONFIG && global.ADP_CONFIG.getSupabaseClient();
      if (!client) {
        throw new Error('Supabase belum dikonfigurasi.');
      }

      let coords = { latitude: null, longitude: null, accuracy: null };
      const requireGps =
        options.requireGps ??
        (global.ADP_CONFIG && global.ADP_CONFIG.gps && global.ADP_CONFIG.gps.enabledByDefault);

      if (requireGps && global.ADP_GPS) {
        coords = await global.ADP_GPS.getCurrentPosition();
      }

      const { data, error } = await client.rpc('submit_qr_attendance', {
        p_token_hash: String(tokenHash || '').trim(),
        p_latitude: coords.latitude,
        p_longitude: coords.longitude,
        p_accuracy_meters: coords.accuracy
      });

      if (error) throw error;
      return data;
    },

    /**
     * Ambil riwayat absensi terbaru milik pengguna / sekolah sesuai RLS.
     */
    async fetchRecentAttendance(limit = 30) {
      const client = global.ADP_CONFIG && global.ADP_CONFIG.getSupabaseClient();
      if (!client) {
        throw new Error('Supabase belum dikonfigurasi.');
      }
      const { data, error } = await client
        .from('attendance')
        .select('id, attendance_date, check_in_at, check_out_at, status, distance_meters, is_within_geofence')
        .order('attendance_date', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    }
  };

  global.ADP_ATTENDANCE = ADPAttendance;
})(window);