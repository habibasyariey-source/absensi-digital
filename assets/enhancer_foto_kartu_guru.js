// ... existing code ...
  function isSafeUrl(url) {
    if (!url || typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (!trimmed) return false;
    try {
      var parsed = new URL(trimmed, window.location.origin);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (e) {
      return false;
    }
  }

  function showToast(message, type) {
// ... existing code ...
  function injectSidebarKartuGuru() {
    // Disatukan ke dalam menu Kartu Pelajar (switchKartuMode('guru'))
    var nav = document.getElementById('sidebarNav');
    if (!nav) return;
    var existing = nav.querySelector('[data-view="kartu-guru"]');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  window.renderKartuGuru = async function () {
    var grid = document.getElementById('gridKartuGuru');
    if (!grid) return;
    var school = await loadSchoolSettings(false);
    var list = await loadGuruList(false);
    var searchVal = ((document.getElementById('kartuGuruSearch') || {}).value || '').trim().toLowerCase();
    var jabVal = ((document.getElementById('kartuGuruFilterJabatan') || {}).value || '').trim();
    var tema = ((document.getElementById('kartuGuruTema') || {}).value || 'indigo');
    var showBarcode = ((document.getElementById('kartuGuruBarcodeFooter') || {}).value || 'ya') === 'ya';

    var filtered = list.filter(function (g) {
      var matchJab = !jabVal || String(g.jabatan || '').trim() === jabVal;
      var hay = (String(g.nama || '') + ' ' + String(g.nip || '') + ' ' + String(g.jabatan || '')).toLowerCase();
      return matchJab && (!searchVal || hay.indexOf(searchVal) !== -1);
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="card" style="grid-column:1 / -1; width:100%; text-align:center; padding:28px;">Belum ada data guru yang cocok.</div>';
      return;
    }

    var schoolName = school.nama_sekolah || 'Sekolah';
    var schoolAddr = school.alamat || '';
    var tahunAjaran = school.tahun_ajaran || '2026/2027';
    var kepsek = school.nama_kepsek || 'Kepala Sekolah';
    var logoHtml = isSafeUrl(school.logo_url) ? '<img src="' + esc(school.logo_url) + '" alt="Logo">' : '';

    grid.innerHTML = filtered.map(function (g, idx) {
      var photoHtml = isSafeUrl(g.foto_url)
        ? '<img src="' + esc(g.foto_url) + '" alt="' + esc(g.nama) + '">'
        : '<div class="gid-photo-initials">' + esc(getInitials(g.nama)) + '</div>';
      var footerLeft = showBarcode
        ? '<div class="gid-barcode-wrap">' + buildCode39Svg(g.nip) + '<div class="gid-barcode-text">' + esc(g.nip) + '</div></div>'
        : '<div style="font-size:6.5px; color:#475569; font-weight:700;">Berlaku s.d. ' + esc(tahunAjaran) + '</div>';

      return '' +
        '<article class="guru-id-card theme-' + esc(tema) + '">' +
          '<div class="gid-head"><div class="gid-logo">' + logoHtml + '</div><div class="gid-head-text"><div class="gid-school">' + esc(schoolName) + '</div><div class="gid-addr">' + esc(schoolAddr) + '</div></div><div class="gid-doc-pill">ID GURU</div></div>' +
          '<div class="gid-body">' +
            '<div class="gid-photo-box">' + photoHtml + '</div>' +
            '<div class="gid-info">' +
              '<span class="gid-role-tag">Pendidik &amp; Tendik</span>' +
              '<div class="gid-name">' + esc(g.nama) + '</div>' +
              '<div class="gid-meta-row"><span class="gid-meta-lbl">NIP</span><span class="gid-meta-val">: ' + esc(g.nip) + '</span></div>' +
              '<div class="gid-meta-row"><span class="gid-meta-lbl">Jabatan</span><span class="gid-meta-val">: ' + esc(g.jabatan || 'Guru') + '</span></div>' +
              '<div class="gid-meta-row"><span class="gid-meta-lbl">Th. Ajar</span><span class="gid-meta-val">: ' + esc(tahunAjaran) + '</span></div>' +
            '</div>' +
            '<div class="gid-qr-col"><div class="gid-qr-box" id="gid-qr-' + idx + '" data-qr-val="' + esc(g.nip) + '"></div><div class="gid-qr-caption">SCAN ID</div></div>' +
          '</div>' +
          '<div class="gid-foot">' + footerLeft + '<div class="gid-sign">Kepala Sekolah<strong>' + esc(kepsek) + '</strong></div></div>' +
        '</article>';
    }).join('');

    var qrNodes = grid.querySelectorAll('.gid-qr-box');
    for (var i = 0; i < qrNodes.length; i++) renderQrInto(qrNodes[i], qrNodes[i].getAttribute('data-qr-val'));
  };

  window.refreshKartuGuru = async function () {
    await Promise.all([loadSchoolSettings(true), loadGuruList(true)]);
    await window.renderKartuGuru();
    showToast('Kartu Guru diperbarui.', 'success');
  };

  window.cetakKartuGuru = function () {
    var grid = document.getElementById('gridKartuGuru');
    if (grid && (!grid.innerHTML.trim() || grid.querySelector('.card'))) {
      window.renderKartuGuru();
    }
    document.body.classList.add('printing-kartu-guru');
    setTimeout(function () {
      window.print();
      setTimeout(function () { document.body.classList.remove('printing-kartu-guru'); }, 1000);
    }, 120);
  };

  // Auto-rekap presensi guru saat barcode/QR NIP guru di-scan di halaman Scan Barcode
  async function catatAbsenGuruDariBarcode(guru) {
    var sb = getSB();
    if (!sb || !guru) return false;
    var mode = (window.modeScanSiswa === 'pulang' || window.modeSiswa === 'pulang') ? 'pulang' : 'masuk';
    var today = new Date().toISOString().slice(0, 10);
    var nowTime = new Date().toTimeString().slice(0, 8);

    try {
      var existing = await sb.from('absensi_guru')
        .select('id, jam_masuk, jam_pulang, status')
        .eq('guru_id', guru.id)
        .eq('tanggal', today)
        .maybeSingle();

      if (existing && existing.data) {
        var patch = mode === 'pulang'
          ? { jam_pulang: existing.data.jam_pulang || nowTime }
          : { jam_masuk: existing.data.jam_masuk || nowTime };
        var upd = await sb.from('absensi_guru').update(patch).eq('id', existing.data.id);
        if (upd.error) throw upd.error;
      } else {
        var statusLabel = nowTime > '07:15:00' ? 'Terlambat' : 'Hadir';
        var ins = await sb.from('absensi_guru').insert([{
          guru_id: guru.id,
          tanggal: today,
          jam_masuk: mode === 'pulang' ? null : nowTime,
          jam_pulang: mode === 'pulang' ? nowTime : null,
          status: mode === 'pulang' ? 'Pulang' : statusLabel,
          keterangan: 'Scan Barcode/QR Kartu Guru'
        }]);
        if (ins.error) throw ins.error;
      }

      showToast('Presensi guru (' + mode + ') tercatat: ' + guru.nama, 'success');
      if (typeof window.loadLaporanGuru === 'function') window.loadLaporanGuru();
      if (typeof window.loadDashboard === 'function') window.loadDashboard();
      return true;
    } catch (err) {
      showToast('Gagal mencatat presensi guru: ' + (err.message || err), 'error');
      return false;
    }
  }

  function hookScanBarcodeGuru() {
    var form = document.getElementById('formScanManual');
    var input = document.getElementById('inputBarcodeSiswa');
    if (!form || !input || form.__guruScanHooked) return;
    form.__guruScanHooked = true;

    form.addEventListener('submit', async function (e) {
      var code = String(input.value || '').trim();
      if (!code) return;
      var list = await loadGuruList(false);
      var matched = list.find(function (g) {
        return String(g.nip || '').trim().toLowerCase() === code.toLowerCase();
      });
      if (!matched) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      input.value = '';
      await catatAbsenGuruDariBarcode(matched);
      input.focus();
    }, true);
  }

  window.addEventListener('afterprint', function () { document.body.classList.remove('printing-kartu-guru'); });
// ... existing code ...
  function boot() { wrapNavigate(); bindUploadInputs(); initObservers(); hookScanBarcodeGuru(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
})();
