// =========================================================================
// ABSEN SMART v2.0 — LOGIKA APLIKASI FRONTEND (app.js)
// Terhubung ke Supabase Database, Storage & RPC Functions
// =========================================================================

const DEFAULT_SUPABASE_URL = '';
const DEFAULT_SUPABASE_KEY = '';

let sb = null;
let currentUser = null;
let schoolSettings = null;
let allSiswa = [];
let allGuru = [];
let allJadwal = [];
let scanMode = 'masuk';
let html5QrScanner = null;
let lastScanCode = '';
let lastScanTime = 0;
let currentGps = { lat: null, lng: null, jarak: null };
let selfieBlob = null;
let selfieStream = null;

// =========================================================================
// 1. INISIALISASI KONEKSI SUPABASE
// =========================================================================
function getSupabaseCreds() {
  return {
    url: localStorage.getItem('sb_url') || DEFAULT_SUPABASE_URL,
    key: localStorage.getItem('sb_key') || DEFAULT_SUPABASE_KEY
  };
}

function initSupabase() {
  const { url, key } = getSupabaseCreds();
  const cfgUrlEl = document.getElementById('cfg-url');
  const cfgKeyEl = document.getElementById('cfg-key');
  if (cfgUrlEl) cfgUrlEl.value = url;
  if (cfgKeyEl) cfgKeyEl.value = key;

  const banner = document.getElementById('db-status-banner');
  if (!url || !key) {
    if (banner) {
      banner.className = 'mb-5 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between';
      banner.innerHTML = '<span><i class="fa-solid fa-triangle-exclamation mr-1"></i> URL & Anon Key Supabase belum diatur.</span><button onclick="openModal(\'modal-config\')" class="underline font-bold ml-2">Atur Sekarang</button>';
    }
    return false;
  }

  try {
    sb = window.supabase.createClient(url, key);
    if (banner) {
      banner.className = 'mb-5 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between';
      banner.innerHTML = '<span><i class="fa-solid fa-circle-check mr-1"></i> Terhubung ke Cloud Supabase</span><button onclick="openModal(\'modal-config\')" class="underline font-semibold ml-2">Ubah</button>';
    }
    return true;
  } catch (e) {
    showToast('Gagal menginisialisasi Supabase: ' + e.message, 'error');
    return false;
  }
}

function saveSupabaseConfig() {
  const url = document.getElementById('cfg-url').value.trim();
  const key = document.getElementById('cfg-key').value.trim();
  if (!url || !key) {
    showToast('URL dan Anon Key wajib diisi.', 'error');
    return;
  }
  localStorage.setItem('sb_url', url);
  localStorage.setItem('sb_key', key);
  closeModal('modal-config');
  if (initSupabase()) {
    showToast('Konfigurasi Supabase tersimpan.', 'success');
  }
}

// =========================================================================
// 2. UTILITAS UI, TOAST, MODAL & EFEK SUARA (TONE.JS)
// =========================================================================
function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    success: 'bg-emerald-600 text-white border-emerald-700',
    error: 'bg-rose-600 text-white border-rose-700',
    warning: 'bg-amber-500 text-white border-amber-600',
    info: 'bg-slate-800 text-white border-slate-900'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-lg border text-xs font-medium flex items-center justify-between gap-3 transition-all ${colors[type] || colors.info}`;
  el.innerHTML = `<span>${msg}</span><button onclick="this.parentElement.remove()" class="opacity-80 hover:opacity-100"><i class="fa-solid fa-xmark"></i></button>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function playBeep(ok = true) {
  try {
    if (window.Tone) {
      const synth = new Tone.Synth().toDestination();
      synth.triggerAttackRelease(ok ? 'C6' : 'A3', '16n');
    }
  } catch (_) {}
}

function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('flex');
}

function updateClock() {
  const now = new Date();
  const opts = {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  };
  const el = document.getElementById('nav-clock');
  if (el) el.textContent = now.toLocaleDateString('id-ID', opts);
}

// =========================================================================
// 3. AUTENTIKASI & NAVIGASI BERBASIS ROLE
// =========================================================================
async function handleLogin(e) {
  e.preventDefault();
  if (!sb && !initSupabase()) return;
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;
  const btn = document.getElementById('btn-login');
  btn.disabled = true;

  try {
    const { data, error } = await sb.rpc('rpc_login', { p_username: username, p_password: password });
    if (error) throw error;
    if (data.status !== 'success') {
      showToast(data.message || 'Login gagal.', 'error');
      return;
    }
    currentUser = data.user;
    sessionStorage.setItem('absen_user', JSON.stringify(currentUser));
    enterApp();
  } catch (err) {
    showToast('Error login: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function enterKioskMode() {
  if (!sb && !initSupabase()) return;
  currentUser = { id: 0, username: 'gerbang', nama_lengkap: 'Mode Gerbang Scan', role: 'piket', guru_id: null };
  enterApp();
  switchTab('scan');
}

function logout() {
  stopQrScanner();
  stopSelfieCamera();
  currentUser = null;
  sessionStorage.removeItem('absen_user');
  document.getElementById('view-app').classList.add('hidden');
  document.getElementById('view-login').classList.remove('hidden');
}

async function submitChangePassword() {
  const p1 = document.getElementById('inp-new-pass').value;
  const p2 = document.getElementById('inp-conf-pass').value;
  if (p1 !== p2) {
    showToast('Konfirmasi password tidak cocok.', 'error');
    return;
  }
  const { data, error } = await sb.rpc('rpc_change_password', { p_user_id: currentUser.id, p_new_password: p1 });
  if (error || data.status !== 'success') {
    showToast(error?.message || data?.message || 'Gagal mengganti password.', 'error');
    return;
  }
  showToast(data.message, 'success');
  closeModal('modal-password');
}

function enterApp() {
  document.getElementById('view-login').classList.add('hidden');
  document.getElementById('view-app').classList.remove('hidden');
  document.getElementById('nav-role-badge').textContent = currentUser.role.toUpperCase();

  const tabsByRole = {
    admin: [
      { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
      { id: 'scan', label: 'Scan Siswa', icon: 'fa-qrcode' },
      { id: 'absen-guru', label: 'Absen Guru', icon: 'fa-camera-retro' },
      { id: 'siswa', label: 'Data Siswa & Kartu', icon: 'fa-id-card' },
      { id: 'guru', label: 'Guru & Jadwal', icon: 'fa-chalkboard-user' },
      { id: 'pengaturan', label: 'Pengaturan & WA', icon: 'fa-sliders' }
    ],
    piket: [
      { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
      { id: 'scan', label: 'Scan Siswa', icon: 'fa-qrcode' },
      { id: 'absen-guru', label: 'Absen Guru', icon: 'fa-camera-retro' }
    ],
    guru: [
      { id: 'absen-guru', label: 'Presensi GPS & Selfie', icon: 'fa-location-dot' },
      { id: 'dashboard', label: 'Rekap Hari Ini', icon: 'fa-list-check' }
    ]
  };

  const menu = tabsByRole[currentUser.role] || tabsByRole.piket;
  const navContainer = document.getElementById('nav-tabs');
  navContainer.innerHTML = menu.map(t => `
    <button data-tab="${t.id}" onclick="switchTab('${t.id}')" class="tab-btn px-3.5 py-2 rounded-xl font-semibold text-slate-600 hover:bg-white hover:text-indigo-600 transition flex items-center gap-1.5">
      <i class="fa-solid ${t.icon}"></i> <span>${t.label}</span>
    </button>
  `).join('');

  loadInitialMasterData().then(() => {
    switchTab(menu[0].id);
  });
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.remove('bg-indigo-600', 'text-white', 'shadow-sm');
    b.classList.add('text-slate-600');
  });

  const panel = document.getElementById('tab-' + tabId);
  if (panel) panel.classList.remove('hidden');

  const activeBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
  if (activeBtn) {
    activeBtn.classList.remove('text-slate-600');
    activeBtn.classList.add('bg-indigo-600', 'text-white', 'shadow-sm');
  }

  if (tabId === 'dashboard') loadDashboardData();
  if (tabId === 'absen-guru') {
    detectGpsLocation();
    const wrapSel = document.getElementById('wrap-select-guru');
    if (currentUser.role === 'guru' && currentUser.guru_id) {
      wrapSel.classList.add('hidden');
    } else {
      wrapSel.classList.remove('hidden');
    }
  }
  if (tabId === 'pengaturan' && currentUser.role === 'admin') loadWaSettings();
}

// =========================================================================
// 4. MUAT DATA MASTER & DASHBOARD HARIAN
// =========================================================================
async function loadInitialMasterData() {
  try {
    const [setRes, jadRes, sisRes, grRes] = await Promise.all([
      sb.from('pengaturan_sekolah').select('*').limit(1).single(),
      sb.from('jadwal').select('*').order('id'),
      sb.from('siswa').select('*').order('kelas').order('nama'),
      sb.from('guru').select('*').order('nama')
    ]);

    if (setRes.data) {
      schoolSettings = setRes.data;
      document.getElementById('nav-school-name').textContent = schoolSettings.nama_sekolah;
      document.getElementById('stat-radius').textContent = (schoolSettings.radius_meter || 100) + ' m';
      document.getElementById('stat-ta').textContent = 'TA ' + (schoolSettings.tahun_ajaran || '2026/2027');
      if (schoolSettings.logo_url) document.getElementById('nav-logo').src = schoolSettings.logo_url;

      document.getElementById('set-nama').value = schoolSettings.nama_sekolah || '';
      document.getElementById('set-alamat').value = schoolSettings.alamat || '';
      document.getElementById('set-ta').value = schoolSettings.tahun_ajaran || '';
      document.getElementById('set-radius').value = schoolSettings.radius_meter || 100;
      document.getElementById('set-lat').value = schoolSettings.latitude || '';
      document.getElementById('set-lng').value = schoolSettings.longitude || '';
      document.getElementById('set-kepsek').value = schoolSettings.nama_kepsek || '';
      document.getElementById('set-nip-kepsek').value = schoolSettings.nip_kepsek || '';
    }

    allJadwal = jadRes.data || [];
    allSiswa = sisRes.data || [];
    allGuru = grRes.data || [];

    document.getElementById('stat-total-siswa').textContent = allSiswa.length;
    document.getElementById('stat-total-guru').textContent = allGuru.length;

    const jadOptions = allJadwal.map(j => `<option value="${j.id}">${j.nama_jadwal} (${j.jam_masuk.slice(0, 5)} - ${j.jam_pulang.slice(0, 5)})</option>`).join('');
    document.getElementById('gr-jadwal').innerHTML = '<option value="">Ikuti Jadwal Default Guru</option>' + jadOptions;
    document.getElementById('kls-jadwal').innerHTML = jadOptions;
    document.getElementById('sel-absen-guru-id').innerHTML = allGuru.map(g => `<option value="${g.id}">${g.nama} (${g.nip})</option>`).join('');

    renderSiswaTable();
    renderGuruTable();
  } catch (err) {
    showToast('Gagal memuat data master: ' + err.message, 'error');
  }
}

async function loadDashboardData() {
  const today = new Date().toISOString().slice(0, 10);
  const [absSis, absGr] = await Promise.all([
    sb.from('absensi_siswa').select('*, siswa(nama, kelas)').eq('tanggal', today).order('id', { ascending: false }),
    sb.from('absensi_guru').select('*, guru(nama, jabatan)').eq('tanggal', today).order('id', { ascending: false })
  ]);

  const listSis = absSis.data || [];
  const listGr = absGr.data || [];

  document.getElementById('stat-hadir-siswa').textContent = listSis.length + ' hadir hari ini';
  document.getElementById('stat-telat-siswa').textContent = listSis.filter(x => x.status === 'Terlambat').length;
  document.getElementById('stat-hadir-guru').textContent = listGr.length + ' hadir hari ini';

  document.getElementById('dash-siswa-list').innerHTML = listSis.length ? listSis.map(r => `
    <tr>
      <td class="py-2.5 px-3 font-semibold text-slate-800">${r.siswa?.nama || '-'}</td>
      <td class="py-2.5 px-3 text-slate-500">${r.siswa?.kelas || '-'}</td>
      <td class="py-2.5 px-3 font-mono">${r.waktu_masuk || '-'}</td>
      <td class="py-2.5 px-3 font-mono">${r.waktu_pulang || '-'}</td>
      <td class="py-2.5 px-3">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'Terlambat' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${r.status}</span>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="5" class="py-6 text-center text-slate-400">Belum ada presensi siswa hari ini.</td></tr>';

  document.getElementById('dash-guru-list').innerHTML = listGr.length ? listGr.map(r => `
    <tr>
      <td class="py-2.5 px-3 font-semibold text-slate-800">${r.guru?.nama || '-'}</td>
      <td class="py-2.5 px-3 font-mono">${r.waktu_masuk || '-'}</td>
      <td class="py-2.5 px-3 font-mono">${r.waktu_pulang || '-'}</td>
      <td class="py-2.5 px-3 text-slate-500">${r.jarak_masuk != null ? r.jarak_masuk + 'm' : '-'}</td>
      <td class="py-2.5 px-3">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'Terlambat' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${r.status}</span>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="5" class="py-6 text-center text-slate-400">Belum ada presensi guru hari ini.</td></tr>';
}

// =========================================================================
// 5. SCANNER QR / BARCODE SISWA
// =========================================================================
function setScanMode(mode) {
  scanMode = mode;
  const btnIn = document.getElementById('btn-mode-masuk');
  const btnOut = document.getElementById('btn-mode-pulang');
  if (mode === 'masuk') {
    btnIn.className = 'px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white shadow-sm transition';
    btnOut.className = 'px-4 py-2 rounded-lg text-xs font-bold text-slate-600 transition';
  } else {
    btnOut.className = 'px-4 py-2 rounded-lg text-xs font-bold bg-sky-600 text-white shadow-sm transition';
    btnIn.className = 'px-4 py-2 rounded-lg text-xs font-bold text-slate-600 transition';
  }
}

function startQrScanner() {
  if (html5QrScanner) return;
  html5QrScanner = new Html5Qrcode('qr-reader');
  html5QrScanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    (decodedText) => {
      const now = Date.now();
      if (decodedText === lastScanCode && now - lastScanTime < 3500) return;
      lastScanCode = decodedText;
      lastScanTime = now;
      processSiswaToken(decodedText);
    },
    () => {}
  ).catch(err => showToast('Kamera tidak dapat diakses: ' + err, 'error'));
}

function stopQrScanner() {
  if (html5QrScanner) {
    html5QrScanner.stop().then(() => {
      html5QrScanner.clear();
      html5QrScanner = null;
    }).catch(() => { html5QrScanner = null; });
  }
}

function handleManualScan(e) {
  e.preventDefault();
  const inp = document.getElementById('inp-scan-token');
  const val = inp.value.trim();
  if (!val) return;
  inp.value = '';
  processSiswaToken(val);
}

async function processSiswaToken(token) {
  const box = document.getElementById('scan-result-box');
  try {
    const { data, error } = await sb.rpc('rpc_absen_siswa', { p_token: token, p_mode: scanMode });
    if (error) throw error;

    box.classList.remove('hidden');
    if (data.status === 'success') {
      playBeep(true);
      box.className = 'mt-5 p-4 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-900 text-xs';
      const waInfo = data.wa?.wa_status === 'queued' ? ` | WA Ortu terkirim ke ${data.wa.phone}` : '';
      box.innerHTML = `<p class="font-bold text-sm mb-1"><i class="fa-solid fa-circle-check text-emerald-600 mr-1"></i> ${data.message}</p><p class="text-emerald-700">Status: ${data.ket_status}${waInfo}</p>`;
      showToast(data.message, 'success');
    } else if (data.status === 'warning') {
      playBeep(false);
      box.className = 'mt-5 p-4 rounded-2xl border bg-amber-50 border-amber-200 text-amber-900 text-xs';
      box.innerHTML = `<p class="font-bold"><i class="fa-solid fa-triangle-exclamation text-amber-600 mr-1"></i> ${data.message}</p>`;
    } else {
      playBeep(false);
      box.className = 'mt-5 p-4 rounded-2xl border bg-rose-50 border-rose-200 text-rose-900 text-xs';
      box.innerHTML = `<p class="font-bold"><i class="fa-solid fa-circle-xmark text-rose-600 mr-1"></i> ${data.message}</p>`;
    }
  } catch (err) {
    playBeep(false);
    showToast('Gagal memproses scan: ' + err.message, 'error');
  }
}

// =========================================================================
// 6. ABSENSI GPS & SELFIE GURU
// =========================================================================
function haversineClient(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function detectGpsLocation() {
  const titleEl = document.getElementById('gps-status-title');
  const coordEl = document.getElementById('gps-status-coord');
  if (!navigator.geolocation) {
    titleEl.textContent = 'Browser tidak mendukung GPS.';
    return;
  }
  titleEl.textContent = 'Mengambil titik koordinat satelit...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      currentGps.lat = pos.coords.latitude;
      currentGps.lng = pos.coords.longitude;
      if (schoolSettings) {
        currentGps.jarak = haversineClient(schoolSettings.latitude, schoolSettings.longitude, currentGps.lat, currentGps.lng);
        const dalamRadius = currentGps.jarak <= (schoolSettings.radius_meter || 100);
        titleEl.innerHTML = dalamRadius
          ? `<span class="text-emerald-600"><i class="fa-solid fa-circle-check"></i> Dalam Area Sekolah (${currentGps.jarak}m)</span>`
          : `<span class="text-rose-600"><i class="fa-solid fa-triangle-exclamation"></i> Di Luar Radius (${currentGps.jarak}m / maks ${schoolSettings.radius_meter}m)</span>`;
      } else {
        titleEl.textContent = 'Koordinat GPS terkunci';
      }
      coordEl.textContent = `Lat: ${currentGps.lat.toFixed(6)}, Lng: ${currentGps.lng.toFixed(6)}`;
    },
    (err) => {
      titleEl.textContent = 'Gagal membaca GPS: ' + err.message;
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

async function startSelfieCamera() {
  try {
    const video = document.getElementById('selfie-video');
    const preview = document.getElementById('selfie-preview');
    preview.classList.add('hidden');
    video.classList.remove('hidden');
    selfieStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    video.srcObject = selfieStream;
  } catch (err) {
    showToast('Tidak dapat membuka kamera selfie: ' + err.message, 'error');
  }
}

function stopSelfieCamera() {
  if (selfieStream) {
    selfieStream.getTracks().forEach(t => t.stop());
    selfieStream = null;
  }
}

function captureSelfie() {
  const video = document.getElementById('selfie-video');
  const canvas = document.getElementById('selfie-canvas');
  const preview = document.getElementById('selfie-preview');
  if (!video.srcObject) {
    showToast('Klik "Buka Kamera" terlebih dahulu.', 'warning');
    return;
  }
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob((blob) => {
    selfieBlob = blob;
    preview.src = URL.createObjectURL(blob);
    preview.classList.remove('hidden');
    video.classList.add('hidden');
    stopSelfieCamera();
    showToast('Foto selfie siap dikirim.', 'success');
  }, 'image/jpeg', 0.8);
}

async function submitAbsenGuru(mode) {
  const guruId = (currentUser.role === 'guru' && currentUser.guru_id)
    ? currentUser.guru_id
    : Number(document.getElementById('sel-absen-guru-id').value);

  if (!guruId) {
    showToast('Data guru belum dipilih.', 'error');
    return;
  }
  if (currentGps.lat === null || currentGps.lng === null) {
    showToast('Koordinat GPS belum didapatkan. Klik Cek GPS.', 'error');
    return;
  }
  if (!selfieBlob) {
    showToast('Ambil foto selfie terlebih dahulu.', 'error');
    return;
  }

  const dinasLuar = document.getElementById('chk-dinas-luar').checked;
  const ket = document.getElementById('inp-ket-guru').value.trim();

  try {
    const fileName = `guru_${guruId}_${Date.now()}.jpg`;
    const { error: upErr } = await sb.storage.from('selfie-absensi').upload(fileName, selfieBlob, { contentType: 'image/jpeg' });
    if (upErr) throw upErr;

    const { data: pub } = sb.storage.from('selfie-absensi').getPublicUrl(fileName);
    const { data, error } = await sb.rpc('rpc_absen_guru', {
      p_guru_id: guruId,
      p_mode: mode,
      p_lat: currentGps.lat,
      p_lng: currentGps.lng,
      p_foto_url: pub.publicUrl,
      p_dinas_luar: dinasLuar,
      p_keterangan: ket
    });

    if (error) throw error;
    showToast(data.message, data.status === 'success' ? 'success' : 'warning');
    if (data.status === 'success') {
      selfieBlob = null;
      document.getElementById('selfie-preview').classList.add('hidden');
    }
  } catch (err) {
    showToast('Gagal menyimpan presensi guru: ' + err.message, 'error');
  }
}

// =========================================================================
// 7. MANAJEMEN SISWA, GURU, KELAS & PENGATURAN
// =========================================================================
async function handleAddSiswa(e) {
  e.preventDefault();
  const nisn = document.getElementById('sis-nisn').value.trim();
  const nama = document.getElementById('sis-nama').value.trim();
  const kelas = document.getElementById('sis-kelas').value.trim();
  const hp = document.getElementById('sis-hp').value.trim();
  const fileInput = document.getElementById('sis-foto');
  const token = 'SISWA-' + Math.random().toString(36).substring(2, 9).toUpperCase();
  let fotoUrl = '';

  try {
    if (fileInput.files && fileInput.files[0]) {
      const f = fileInput.files[0];
      const fname = `siswa_${nisn}_${Date.now()}.jpg`;
      const { error: upErr } = await sb.storage.from('foto-siswa').upload(fname, f);
      if (!upErr) {
        fotoUrl = sb.storage.from('foto-siswa').getPublicUrl(fname).data.publicUrl;
      }
    }

    const { error } = await sb.from('siswa').insert({
      nisn, nama, kelas, no_hp_ortu: hp, barcode_token: token, foto_url: fotoUrl
    });
    if (error) throw error;

    e.target.reset();
    showToast('Data siswa berhasil ditambahkan.', 'success');
    loadInitialMasterData();
  } catch (err) {
    showToast('Gagal menambah siswa: ' + err.message, 'error');
  }
}

function renderSiswaTable() {
  const q = (document.getElementById('filter-siswa-q')?.value || '').toLowerCase();
  const filtered = allSiswa.filter(s =>
    s.nama.toLowerCase().includes(q) || s.nisn.toLowerCase().includes(q) || s.kelas.toLowerCase().includes(q)
  );

  document.getElementById('table-siswa-body').innerHTML = filtered.map(s => `
    <tr>
      <td class="py-2.5 px-3">
        <img src="${s.foto_url || 'https://placehold.co/64x64/e2e8f0/475569?text=Siswa'}" onerror="this.src='https://placehold.co/64x64/e2e8f0/475569?text=Siswa'" class="w-9 h-9 rounded-xl object-cover">
      </td>
      <td class="py-2.5 px-3 font-mono">${s.nisn}</td>
      <td class="py-2.5 px-3 font-semibold text-slate-800">${s.nama}</td>
      <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-semibold">${s.kelas}</span></td>
      <td class="py-2.5 px-3">${s.no_hp_ortu || '-'}</td>
      <td class="py-2.5 px-3 font-mono text-[11px]">${s.barcode_token}</td>
      <td class="py-2.5 px-3 text-right">
        <button onclick="deleteSiswa(${s.id})" class="p-2 rounded-lg text-rose-600 hover:bg-rose-50"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>
  `).join('');

  const grid = document.getElementById('print-cards-grid');
  grid.innerHTML = filtered.map(s => `
    <div class="card-cr80 bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-900 text-white rounded-2xl p-4 shadow-md flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <img src="${s.foto_url || 'https://placehold.co/80x100/e2e8f0/334155?text=FOTO'}" onerror="this.src='https://placehold.co/80x100/e2e8f0/334155?text=FOTO'" class="w-14 h-16 rounded-xl object-cover border-2 border-white/30 shrink-0">
        <div class="min-w-0">
          <p class="text-[9px] uppercase tracking-wider text-indigo-200 font-bold">Kartu Pelajar Digital</p>
          <h4 class="font-bold text-sm truncate">${s.nama}</h4>
          <p class="text-xs text-indigo-100 font-mono">NISN: ${s.nisn}</p>
          <span class="inline-block mt-1 px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-semibold">Kelas ${s.kelas}</span>
        </div>
      </div>
      <div id="qr-card-${s.id}" class="bg-white p-1.5 rounded-xl shrink-0"></div>
    </div>
  `).join('');

  filtered.forEach(s => {
    const el = document.getElementById(`qr-card-${s.id}`);
    if (el && window.QRCode) {
      new QRCode(el, { text: s.barcode_token, width: 58, height: 58 });
    }
  });
}

async function deleteSiswa(id) {
  const { error } = await sb.from('siswa').delete().eq('id', id);
  if (error) {
    showToast('Gagal menghapus siswa: ' + error.message, 'error');
    return;
  }
  showToast('Siswa dihapus.', 'success');
  loadInitialMasterData();
}

async function handleAddGuru(e) {
  e.preventDefault();
  const nip = document.getElementById('gr-nip').value.trim();
  const nama = document.getElementById('gr-nama').value.trim();
  const jabatan = document.getElementById('gr-jabatan').value.trim();
  const password = document.getElementById('gr-pass').value.trim() || 'guru123';
  const jadVal = document.getElementById('gr-jadwal').value;

  const { data, error } = await sb.rpc('rpc_add_guru', {
    p_nip: nip,
    p_nama: nama,
    p_jabatan: jabatan,
    p_password: password,
    p_jadwal_id: jadVal ? Number(jadVal) : null
  });
  if (error || data.status !== 'success') {
    showToast(error?.message || data?.message || 'Gagal menambah guru.', 'error');
    return;
  }
  e.target.reset();
  showToast(data.message, 'success');
  loadInitialMasterData();
}

function renderGuruTable() {
  document.getElementById('table-guru-body').innerHTML = allGuru.map(g => `
    <tr>
      <td class="py-2.5 px-3 font-mono">${g.nip}</td>
      <td class="py-2.5 px-3 font-semibold text-slate-800">${g.nama}</td>
      <td class="py-2.5 px-3 text-slate-500">${g.jabatan}</td>
      <td class="py-2.5 px-3 font-mono text-[11px]">${g.barcode_token || '-'}</td>
      <td class="py-2.5 px-3 text-right">
        <button onclick="deleteGuru(${g.id})" class="p-2 rounded-lg text-rose-600 hover:bg-rose-50"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

async function deleteGuru(id) {
  const { error } = await sb.from('guru').delete().eq('id', id);
  if (error) {
    showToast('Gagal menghapus guru: ' + error.message, 'error');
    return;
  }
  showToast('Data guru dihapus.', 'success');
  loadInitialMasterData();
}

async function handleSaveKelas(e) {
  e.preventDefault();
  const kelas = document.getElementById('kls-nama').value.trim();
  const jadwalId = Number(document.getElementById('kls-jadwal').value);
  const wali = document.getElementById('kls-wali').value.trim();
  const nipWali = document.getElementById('kls-nip-wali').value.trim();

  const { data, error } = await sb.rpc('rpc_rename_kelas', {
    p_old_kelas: kelas,
    p_new_kelas: kelas,
    p_jadwal_id: jadwalId,
    p_wali_kelas: wali,
    p_nip_wali: nipWali
  });
  if (error || data.status !== 'success') {
    showToast(error?.message || data?.message || 'Gagal menyimpan kelas.', 'error');
    return;
  }
  e.target.reset();
  showToast(data.message, 'success');
}

function useCurrentGpsForSchool() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(pos => {
    document.getElementById('set-lat').value = pos.coords.latitude;
    document.getElementById('set-lng').value = pos.coords.longitude;
    showToast('Koordinat GPS saat ini diisi ke form sekolah.', 'success');
  });
}

async function handleSaveSchoolSettings(e) {
  e.preventDefault();
  const payload = {
    nama_sekolah: document.getElementById('set-nama').value.trim(),
    alamat: document.getElementById('set-alamat').value.trim(),
    tahun_ajaran: document.getElementById('set-ta').value.trim(),
    radius_meter: Number(document.getElementById('set-radius').value),
    latitude: Number(document.getElementById('set-lat').value),
    longitude: Number(document.getElementById('set-lng').value),
    nama_kepsek: document.getElementById('set-kepsek').value.trim(),
    nip_kepsek: document.getElementById('set-nip-kepsek').value.trim(),
    updated_at: new Date().toISOString()
  };
  const { error } = await sb.from('pengaturan_sekolah').update(payload).eq('id', schoolSettings?.id || 1);
  if (error) {
    showToast('Gagal menyimpan profil sekolah: ' + error.message, 'error');
    return;
  }
  showToast('Profil & koordinat sekolah berhasil disimpan.', 'success');
  loadInitialMasterData();
}

async function loadWaSettings() {
  const { data, error } = await sb.rpc('rpc_get_wa_settings');
  if (error || data.status !== 'success') return;
  const w = data.data;
  document.getElementById('wa-enabled').checked = !!w.is_enabled;
  document.getElementById('wa-provider').value = w.provider || 'fonnte';
  document.getElementById('wa-rule').value = w.send_rule || 'semua';
  document.getElementById('wa-url').value = w.api_url || 'https://api.fonnte.com/send';
  document.getElementById('wa-tpl-masuk').value = w.template_masuk || '';
  document.getElementById('wa-tpl-pulang').value = w.template_pulang || '';
  document.getElementById('wa-token-badge').textContent = w.has_token ? `(Tersimpan: ${w.token_masked})` : '(Belum ada token)';
}

async function handleSaveWaSettings(e) {
  e.preventDefault();
  const { data, error } = await sb.rpc('rpc_save_wa_settings', {
    p_admin_id: currentUser.id,
    p_is_enabled: document.getElementById('wa-enabled').checked,
    p_provider: document.getElementById('wa-provider').value,
    p_api_url: document.getElementById('wa-url').value.trim(),
    p_api_token: document.getElementById('wa-token').value.trim(),
    p_send_rule: document.getElementById('wa-rule').value,
    p_template_masuk: document.getElementById('wa-tpl-masuk').value,
    p_template_pulang: document.getElementById('wa-tpl-pulang').value
  });
  if (error || data.status !== 'success') {
    showToast(error?.message || data?.message || 'Gagal menyimpan pengaturan WA.', 'error');
    return;
  }
  document.getElementById('wa-token').value = '';
  showToast(data.message, 'success');
  loadWaSettings();
}

async function handleTestWa() {
  const phone = document.getElementById('wa-test-phone').value.trim();
  if (!phone) {
    showToast('Masukkan nomor WhatsApp tujuan uji coba.', 'warning');
    return;
  }
  const { data, error } = await sb.rpc('rpc_test_wa', { p_admin_id: currentUser.id, p_phone: phone, p_message: '' });
  if (error || data.status !== 'success') {
    showToast(error?.message || data?.message || 'Gagal mengirim pesan uji coba.', 'error');
    return;
  }
  showToast(data.message, 'success');
}

// =========================================================================
// 8. BOOTSTRAP SAAT HALAMAN DIMUAT
// =========================================================================
window.addEventListener('DOMContentLoaded', () => {
  setInterval(updateClock, 1000);
  updateClock();
  const connected = initSupabase();
  const savedUser = sessionStorage.getItem('absen_user');
  if (connected && savedUser) {
    try {
      currentUser = JSON.parse(savedUser);
      enterApp();
    } catch (_) {}
  }
});
