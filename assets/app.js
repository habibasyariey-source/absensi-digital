(function () {
  'use strict';

  var sb = null;
  var APP_SETTING = null;
  var CURRENT_USER = null;
  var STORAGE_BUCKET = (window.APP_CONFIG && window.APP_CONFIG.STORAGE_BUCKET) || 'selfie-absensi';

  var modeSiswa = 'masuk';
  var modeGuru = 'masuk';
  var html5Scanner = null;
  var jedaScan = false;
  var guruStream = null;
  var gpsWatchId = null;
  var guruLat = null;
  var guruLng = null;
  var guruJarak = null;
  var guruKameraLiveSiap = false;
  var guruFallbackImg = null;

  var cacheRekapGuru = [];
  var cacheRekapSiswa = [];
  var cacheAllSiswa = [];

  // ==================== HELPERS ====================
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function todayISO(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatShortDate(iso) {
    var parts = String(iso).split('-');
    return parts.length === 3 ? (parts[2] + '/' + parts[1]) : iso;
  }

  function getGreetingIndo() {
    var h = new Date().getHours();
    if (h >= 4 && h < 11) return 'Selamat Pagi';
    if (h >= 11 && h < 15) return 'Selamat Siang';
    if (h >= 15 && h < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }

  function getInitials(name) {
    var parts = String(name || '').trim().split(/\s+/);
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      if (parts[i]) {
        out += parts[i].charAt(0).toUpperCase();
        if (out.length >= 2) break;
      }
    }
    return out || 'U';
  }

  function randomToken(prefix) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < 8; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return (prefix || 'SISWA') + '-' + out;
  }

  function hitungJarakJS(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function playBeep(ok) {
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = ok ? 'sine' : 'sawtooth';
      osc.frequency.value = ok ? 920 : 280;
      gain.gain.value = 0.16;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(function () { osc.stop(); ctx.close(); }, ok ? 140 : 280);
    } catch (e) {}
  }

  function ucapkan(teks) {
    var chk = document.getElementById('chkSuaraSiswa');
    if (chk && !chk.checked) return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(teks);
        u.lang = 'id-ID';
        u.rate = 1.05;
        window.speechSynthesis.speak(u);
      } catch (e) {}
    }
  }

  function showNotif(elId, type, msg) {
    var el = document.getElementById(elId);
    if (!el) return;
    el.className = 'alert alert-' + (type === 'success' ? 'success' : (type === 'warning' ? 'warning' : 'error'));
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function getSavedCredentials() {
    var cfgUrl = (window.APP_CONFIG && window.APP_CONFIG.SUPABASE_URL) || (window.ADP_CONFIG && window.ADP_CONFIG.supabase && window.ADP_CONFIG.supabase.url) || '';
    var cfgKey = (window.APP_CONFIG && window.APP_CONFIG.SUPABASE_ANON_KEY) || (window.ADP_CONFIG && window.ADP_CONFIG.supabase && window.ADP_CONFIG.supabase.anonKey) || '';
    var lsUrl = localStorage.getItem('absensi_supa_url') || localStorage.getItem('adp_supabase_url') || '';
    var lsKey = localStorage.getItem('absensi_supa_key') || localStorage.getItem('adp_supabase_key') || '';
    var url = (cfgUrl && cfgUrl.indexOf('GANTI-') === -1 && cfgUrl.indexOf('YOUR_PROJECT_REF') === -1) ? cfgUrl : lsUrl;
    var key = (cfgKey && cfgKey.indexOf('GANTI-') === -1 && cfgKey.indexOf('YOUR_SUPABASE_ANON_KEY') === -1) ? cfgKey : lsKey;
    return { url: url.trim(), key: key.trim() };
  }

  function initSupabaseClient() {
    var creds = getSavedCredentials();
    if (!creds.url || !creds.key || !window.supabase) return false;
    sb = window.supabase.createClient(creds.url, creds.key);
    return true;
  }

  // ==================== UI SHELL CONTROLS ====================
  window.toggleSidebar = function (open) {
    var el = document.getElementById('appSidebar');
    var bd = document.getElementById('sidebarBackdrop');
    if (!el || !bd) return;
    el.classList.toggle('open', Boolean(open));
    bd.classList.toggle('open', Boolean(open));
  };

  window.toggleTheme = function () {
    var html = document.documentElement;
    var next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    try { localStorage.setItem('absensi_theme', next); } catch (e) {}
  };

  window.openFotoModal = function (src, title) {
    var t = document.getElementById('globalFotoTitle');
    var i = document.getElementById('globalFotoImg');
    var m = document.getElementById('globalFotoModal');
    if (t) t.textContent = title || 'Foto Selfie';
    if (i) i.src = src;
    if (m) m.classList.add('open');
  };

  window.closeFotoModal = function () {
    var m = document.getElementById('globalFotoModal');
    if (m) m.classList.remove('open');
  };

  window.copyAppLink = function (btn) {
    var el = document.getElementById('txtAppLink');
    if (!el || !navigator.clipboard) return;
    navigator.clipboard.writeText(el.textContent).then(function () {
      var prev = btn.textContent;
      btn.textContent = 'Tersalin!';
      setTimeout(function () { btn.textContent = prev; }, 1500);
    });
  };

  function startClocks() {
    function tick() {
      var str = new Date().toLocaleTimeString('id-ID', { hour12: false });
      document.querySelectorAll('.live-clock').forEach(function (el) { el.textContent = str; });
    }
    tick();
    setInterval(tick, 1000);
  }

  function stopScannerSiswa() {
    if (html5Scanner) {
      try { html5Scanner.clear(); } catch (e) {}
      html5Scanner = null;
    }
  }

  function stopGuruSensors() {
    if (guruStream) {
      guruStream.getTracks().forEach(function (t) { t.stop(); });
      guruStream = null;
    }
    if (gpsWatchId !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    guruKameraLiveSiap = false;
  }

  var NAV_ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    siswa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>',
    guru: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    rekap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>',
    admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    kartu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>'
  };

  var VIEW_TITLES = {
    dashboard: 'Dashboard Overview',
    siswa: 'Scan Barcode Siswa',
    guru: 'Absensi GPS & Selfie Guru',
    rekap: 'Rekap & Laporan Kehadiran',
    admin: 'Panel Administrator',
    kartu: 'Cetak Kartu Absensi Siswa'
  };

  function renderSidebar(activeView) {
    if (!CURRENT_USER) return;
    var sideSchool = document.getElementById('sideSchoolName');
    if (sideSchool) sideSchool.textContent = (APP_SETTING && APP_SETTING.nama_sekolah) || 'Absensi Sekolah';
    var av = document.getElementById('sideAvatar');
    if (av) av.textContent = getInitials(CURRENT_USER.nama_lengkap);
    var un = document.getElementById('sideUserName');
    if (un) un.textContent = CURRENT_USER.nama_lengkap;
    var ur = document.getElementById('sideUserRole');
    if (ur) ur.textContent = CURRENT_USER.role + ' • ' + CURRENT_USER.username;
    var tt = document.getElementById('topbarTitle');
    if (tt) tt.textContent = VIEW_TITLES[activeView] || 'Dashboard';

    var role = CURRENT_USER.role;
    var mainItems = [{ id: 'dashboard', label: 'Dashboard' }];
    if (role === 'admin' || role === 'piket') mainItems.push({ id: 'siswa', label: 'Scan Barcode Siswa' });
    if (role === 'admin' || role === 'guru') mainItems.push({ id: 'guru', label: 'Absen GPS & Selfie' });
    mainItems.push({ id: 'rekap', label: 'Rekap & Laporan' });

    var html = '<div class="nav-section-label">Menu Utama</div>';
    mainItems.forEach(function (it) {
      html += '<button type="button" class="nav-item nav-item-btn ' + (activeView === it.id ? 'active' : '') + '" onclick="navigate(\'' + it.id + '\')">' + NAV_ICONS[it.id] + '<span>' + it.label + '</span></button>';
    });
    if (role === 'admin') {
      html += '<div class="nav-section-label">Administrasi</div>';
      html += '<button type="button" class="nav-item nav-item-btn ' + (activeView === 'admin' ? 'active' : '') + '" onclick="navigate(\'admin\')">' + NAV_ICONS.admin + '<span>Panel Admin</span></button>';
      html += '<button type="button" class="nav-item nav-item-btn ' + (activeView === 'kartu' ? 'active' : '') + '" onclick="navigate(\'kartu\')">' + NAV_ICONS.kartu + '<span>Cetak Kartu Siswa</span></button>';
    }
    var navEl = document.getElementById('sidebarNav');
    if (navEl) navEl.innerHTML = html;
  }

  async function loadSetting() {
    if (!sb) return;
    var res = await sb.from('pengaturan_sekolah').select('*').limit(1).maybeSingle();
    if (res.data) {
      APP_SETTING = res.data;
      document.title = APP_SETTING.nama_sekolah + ' — ABSENSI DIGITAL PRO';
    }
  }

  window.navigate = async function (viewName) {
    stopScannerSiswa();
    stopGuruSensors();
    toggleSidebar(false);

    var sSetup = document.getElementById('screen-setup');
    var sLogin = document.getElementById('screen-login');
    var shell = document.getElementById('appShell');

    if (sSetup) sSetup.classList.add('hidden');
    if (sLogin) sLogin.classList.add('hidden');
    if (shell) shell.classList.add('hidden');

    if (!sb || viewName === 'setup') {
      if (sSetup) sSetup.classList.remove('hidden');
      return;
    }
    if (!CURRENT_USER || viewName === 'login') {
      if (sLogin) sLogin.classList.remove('hidden');
      return;
    }
    if (shell) shell.classList.remove('hidden');
    ['dashboard', 'siswa', 'guru', 'rekap', 'admin', 'kartu'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.classList.add('hidden');
    });
    renderSidebar(viewName);
    var target = document.getElementById('view-' + viewName);
    if (target) target.classList.remove('hidden');
  };

  window.logoutApp = function () {
    localStorage.removeItem('absensi_supa_user');
    CURRENT_USER = null;
    navigate('login');
  };

  window.bukaAdminTab = function (nama, btn) {
    document.querySelectorAll('.admin-pane').forEach(function (p) { p.classList.add('hidden'); });
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });
    var pane = document.getElementById('admin-tab-' + nama);
    if (pane) pane.classList.remove('hidden');
    if (btn) btn.classList.add('active');
  };

  document.addEventListener('DOMContentLoaded', async function () {
    startClocks();
    if (!initSupabaseClient()) return;
    try { await loadSetting(); } catch (e) {}
    var savedUser = localStorage.getItem('absensi_supa_user');
    if (savedUser) {
      try { CURRENT_USER = JSON.parse(savedUser); } catch (e) { CURRENT_USER = null; }
    }
    if (CURRENT_USER && document.getElementById('appShell')) navigate('dashboard');
  });
})();