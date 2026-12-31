/**
 * ABSENSI DIGITAL PRO — Authentication & RBAC Helper (assets/js/auth.js)
 */
(function (global) {
  'use strict';

  const ADPAuth = {
    async signInWithPortal(identifier, password, portalRole) {
      const client = global.ADP_CONFIG && global.ADP_CONFIG.getSupabaseClient();
      if (!client) {
        throw new Error('Supabase belum dikonfigurasi. Klik "Pengaturan Koneksi Supabase" terlebih dahulu.');
      }

      // Login email langsung untuk Admin atau email terdaftar
      const email = String(identifier || '').trim();
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;

      // Verifikasi role di tabel user_roles sesuai portal yang dipilih
      const { data: roles, error: roleErr } = await client
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);

      if (roleErr) throw roleErr;

      const userRoles = (roles || []).map((r) => r.role);
      if (portalRole && !userRoles.includes(portalRole)) {
        await client.auth.signOut();
        throw new Error('Akun ini tidak memiliki hak akses untuk portal ' + portalRole.toUpperCase() + '.');
      }

      return { user: data.user, session: data.session, roles: userRoles };
    },

    async sendPasswordReset(email) {
      const client = global.ADP_CONFIG && global.ADP_CONFIG.getSupabaseClient();
      if (!client) {
        throw new Error('Supabase belum dikonfigurasi.');
      }
      const { error } = await client.auth.resetPasswordForEmail(String(email || '').trim());
      if (error) throw error;
      return true;
    },

    async signOut() {
      const client = global.ADP_CONFIG && global.ADP_CONFIG.getSupabaseClient();
      if (client) {
        await client.auth.signOut();
      }
    }
  };

  global.ADP_AUTH = ADPAuth;
})(window);