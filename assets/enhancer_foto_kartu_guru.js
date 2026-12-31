(function () {
  'use strict';

  var guruCache = [];
  var schoolCache = null;
  var isEnhancingTable = false;
  var pendingUploadTarget = null;
  var lastGuruFotoObjectUrl = null;
  var sidebarObserver = null;
  var tableObserver = null;

  var CODE39 = {
    '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
    '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
    '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
    'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
    'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
    'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
    'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
    'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
    'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
    '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
    '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn'
  };

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isSafeUrl(url) {
    if (!url) return false;
    var s = String(url).trim();
    return /^https?:\/\//i.test(s) || /^data:image\//i.test(s);
  }

  function getInitials(name) {
    var clean = String(name || 'G').split(',')[0].replace(/\b(Dr|Ir|H|Hj|Drs|Dra|KH|Ust|Ustadz|Ustadzah)\.?/gi, '').trim();
    var parts = clean.split(/\s+/).filter(Boolean);
    if (!parts.length) return 'G';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getSB() {
    if (window.__SB_CLIENT__) return window.__SB_CLIENT__;
    try {
      var cfg = window.APP_CONFIG || {};
      if (window.supabase && typeof window.supabase.createClient === 'function' && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
        window.__SB_CLIENT__ = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
        return window.__SB_CLIENT__;
      }
    } catch (e) {}
    return null;
  }

  function showToast(message, type) {
    var container = document.getElementById('toastContainer');
    if (!container) return;
    var el = document.createElement('div');
    var bg = type === 'error' ? '#dc2626' : type === 'warning' ? '#d97706' : '#059669';
    el.style.cssText = 'background:' + bg + ';color:#fff;padding:11px 16px;border-radius:12px;font-size:13px;font-weight:600;margin-bottom:8px;max-width:340px;';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3600);
  }

  function openPreviewLightbox(url, title) {
    if (!isSafeUrl(url)) return;
    var modal = document.getElementById('globalFotoModal');
    var img = document.getElementById('globalFotoImg');
    var ttl = document.getElementById('globalFotoTitle');
    if (modal && img) {
      img.src = url;
      if (ttl) ttl.textContent = title || 'Foto Guru';
      modal.classList.add('show');
      modal.style.display = 'flex';
    }
  }

  function buildCode39Svg(text) {
    var clean = String(text || '0').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '') || '0';
    var encoded = '*' + clean + '*';
    var x = 2;
    var rects = [];
    for (var i = 0; i < encoded.length; i++) {
      var pat = CODE39[encoded[i]];
      if (!pat) continue;
      for (var j = 0; j < 9; j++) {
        var w = pat[j] === 'w' ? 3 : 1;
        if (j % 2 === 0) rects.push('<rect x="' + x + '" y="0" width="' + w + '" height="24" fill="#0f172a"/>');
        x += w;
      }
      x += 1;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (x + 2) + ' 24" preserveAspectRatio="none">' + rects.join('') + '</svg>';
  }

  function renderQrInto(el, text) {
    if (!el) return;
    el.innerHTML = '';
    var val = String(text || '-');
    try {
      if (typeof window.QRCode === 'function') {
        new window.QRCode(el, { text: val, width: 112, height: 112, colorDark: '#0f172a', colorLight: '#ffffff' });
      }
    } catch (e) {}
    setTimeout(function () {
      if (!el.querySelector('canvas, img, svg')) {
        var img = document.createElement('img');
        img.alt = 'QR';
        img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=' + encodeURIComponent(val);
        el.appendChild(img);
      }
    }, 60);
  }

  function compressImageToBlob(file, maxWidth, quality) {
    return new Promise(function (resolve, reject) {
      var objUrl = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(objUrl);
        var scale = Math.min(1, maxWidth / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('Gagal mengompres gambar.'));
        }, 'image/jpeg', quality || 0.84);
      };
      img.onerror = function () { URL.revokeObjectURL(objUrl); reject(new Error('File gambar tidak valid.')); };
      img.src = objUrl;
    });
  }

  async function loadSchoolSettings(force) {
    if (schoolCache && !force) return schoolCache;
    var sb = getSB();
    if (!sb) return {};
    try {
      var res = await sb.from('pengaturan_sekolah').select('nama_sekolah, alamat, tahun_ajaran, logo_url, nama_kepsek').limit(1).maybeSingle();
      if (!res.error && res.data) schoolCache = res.data;
    } catch (e) {}
    return schoolCache || {};
  }

  async function loadGuruList(force) {
    if (guruCache.length && !force) return guruCache;
    var sb = getSB();
    if (!sb) return [];
    try {
      var res = await sb.from('guru').select('id, nip, nama, jabatan, foto_url, jadwal_id').order('nama', { ascending: true });
      if (!res.error && Array.isArray(res.data)) {
        guruCache = res.data;
        populateJabatanFilter();
      }
    } catch (e) {}
    return guruCache;
  }

  function findGuruByNipOrName(nip, nama) {
    var cleanNip = String(nip || '').trim();
    var cleanNama = String(nama || '').trim().toLowerCase();
    for (var i = 0; i < guruCache.length; i++) {
      if (cleanNip && String(guruCache[i].nip).trim() === cleanNip) return guruCache[i];
    }
    for (var j = 0; j < guruCache.length; j++) {
      if (cleanNama && String(guruCache[j].nama).trim().toLowerCase() === cleanNama) return guruCache[j];
    }
    return null;
  }

  function findGuruById(id) {
    for (var i = 0; i < guruCache.length; i++) {
      if (String(guruCache[i].id) === String(id)) return guruCache[i];
    }
    return null;
  }

  async function uploadFotoGuruFile(file, guruId, nip) {
    var sb = getSB();
    if (!sb) throw new Error('Koneksi Supabase belum siap.');
    var blob = await compressImageToBlob(file, 480, 0.84);
    var safeNip = String(nip || guruId || 'guru').replace(/[^a-zA-Z0-9_-]/g, '_');
    var fileName = 'guru_' + safeNip + '_' + Date.now() + '.jpg';
    var cfg = window.APP_CONFIG || {};
    var bucket = cfg.FOTO_GURU_BUCKET || 'foto-guru';
    var path = fileName;

    var upRes = await sb.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (upRes.error) {
      bucket = cfg.FOTO_BUCKET || 'foto-siswa';
      path = 'guru/' + fileName;
      var fbRes = await sb.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (fbRes.error) throw new Error(upRes.error.message || fbRes.error.message);
    }

    var publicUrl = sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    var upd = await sb.from('guru').update({ foto_url: publicUrl }).eq('id', guruId);
    if (upd.error) throw new Error(upd.error.message);

    await loadGuruList(true);
    enhanceAdminGuruTable();
    var viewKartuGuru = document.getElementById('view-kartu-guru');
    if (viewKartuGuru && !viewKartuGuru.classList.contains('hidden')) window.renderKartuGuru();
    return publicUrl;
  }

  window.uploadFotoGuruLangsung = function (guruId, nip) {
    pendingUploadTarget = { guruId: guruId, nip: nip };
    var input = document.getElementById('hiddenUploadFotoGuru');
    if (input) { input.value = ''; input.click(); }
  };

  window.lihatSatuKartuGuru = function (guruId) {
    var g = findGuruById(guruId);
    if (typeof window.navigate === 'function') window.navigate('kartu-guru');
    var search = document.getElementById('kartuGuruSearch');
    if (search && g) {
      search.value = g.nip || g.nama || '';
      setTimeout(function () { window.renderKartuGuru(); }, 120);
    }
  };

  function populateJabatanFilter() {
    var sel = document.getElementById('kartuGuruFilterJabatan');
    if (!sel) return;
    var current = sel.value;
    var seen = {};
    var opts = [];
    guruCache.forEach(function (g) {
      var j = String(g.jabatan || '').trim();
      if (j && !seen[j]) { seen[j] = true; opts.push(j); }
    });
    opts.sort();
    sel.innerHTML = '<option value="">Semua Jabatan</option>' + opts.map(function (j) { return '<option value="' + esc(j) + '">' + esc(j) + '</option>'; }).join('');
    if (current && seen[current]) sel.value = current;
  }

  async function enhanceAdminGuruTable() {
    var tbody = document.getElementById('tbodyAdminGuru');
    if (!tbody || isEnhancingTable) return;
    var rows = tbody.querySelectorAll('tr');
    if (!rows.length) return;
    await loadGuruList(false);

    isEnhancingTable = true;
    try {
      rows = tbody.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) {
        var tr = rows[i];
        if (tr.getAttribute('data-foto-enhanced') === '1') continue;
        var tds = tr.querySelectorAll('td');
        if (tds.length === 1 && tds[0].hasAttribute('colspan')) {
          tds[0].setAttribute('colspan', '6');
          tr.setAttribute('data-foto-enhanced', '1');
          continue;
        }
        if (tds.length >= 5) {
          var g = findGuruByNipOrName((tds[0].textContent || '').trim(), (tds[1].textContent || '').trim());
          var tdFoto = document.createElement('td');
          var cell = document.createElement('div');
          cell.className = 'guru-photo-cell';

          var gId = g ? g.id : '';
          var gNip = g ? g.nip : (tds[0].textContent || '').trim();
          var gNama = g ? g.nama : (tds[1].textContent || '').trim();
          var gFoto = g ? g.foto_url : '';

          if (isSafeUrl(gFoto)) {
            var img = document.createElement('img');
            img.src = gFoto; img.alt = gNama; img.className = 'guru-photo-thumb';
            (function (url, nm) { img.addEventListener('click', function () { openPreviewLightbox(url, 'Foto: ' + nm); }); })(gFoto, gNama);
            cell.appendChild(img);
          } else {
            var av = document.createElement('div');
            av.className = 'guru-avatar-fallback'; av.textContent = getInitials(gNama);
            cell.appendChild(av);
          }
          if (gId) {
            var btnUp = document.createElement('button');
            btnUp.type = 'button'; btnUp.className = 'btn-upload-mini'; btnUp.textContent = '📷';
            (function (id, np) { btnUp.addEventListener('click', function () { window.uploadFotoGuruLangsung(id, np); }); })(gId, gNip);
            cell.appendChild(btnUp);
          }
          tdFoto.appendChild(cell);
          tr.insertBefore(tdFoto, tds[0]);

          if (gId) {
            var actionTd = tr.querySelectorAll('td')[tr.querySelectorAll('td').length - 1];
            if (actionTd && !actionTd.querySelector('.btn-kartu-guru-row')) {
              var btnCard = document.createElement('button');
              btnCard.type = 'button'; btnCard.className = 'btn btn-outline btn-sm btn-kartu-guru-row';
              btnCard.style.marginLeft = '4px'; btnCard.textContent = '🪪 Kartu';
              (function (id) { btnCard.addEventListener('click', function () { window.lihatSatuKartuGuru(id); }); })(gId);
              actionTd.appendChild(btnCard);
            }
          }
        }
        tr.setAttribute('data-foto-enhanced', '1');
      }
    } finally {
      isEnhancingTable = false;
    }
  }

  function injectSidebarKartuGuru() {
    var nav = document.getElementById('sidebarNav');
    if (!nav || nav.querySelector('[data-view="kartu-guru"]')) return;
    var buttons = nav.querySelectorAll('button, a');
    if (!buttons.length) return;
    var templateEl = buttons[0];
    var insertAfterEl = null;
    for (var i = 0; i < buttons.length; i++) {
      var txt = (buttons[i].textContent || '').toLowerCase();
      if (txt.indexOf('kartu pelajar') !== -1) { templateEl = buttons[i]; insertAfterEl = buttons[i]; break; }
    }
    var newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = String(templateEl.className || 'nav-item').replace(/\bactive\b/g, '').trim();
    newBtn.setAttribute('data-view', 'kartu-guru');
    newBtn.innerHTML = '<span>🪪 Kartu Guru</span>';
    newBtn.addEventListener('click', function () { if (typeof window.navigate === 'function') window.navigate('kartu-guru'); });
    if (insertAfterEl && insertAfterEl.parentNode) insertAfterEl.parentNode.insertBefore(newBtn, insertAfterEl.nextSibling);
    else nav.appendChild(newBtn);
  }

  window.renderKartuGuru = async function () {
    var grid = document.getElementById('gridKartuGuru');
    if (!grid) return;
    var school = await loadSchoolSettings(false);
    var list = await loadGuruList(false);
    var searchVal = ((document.getElementById('kartuGuruSearch') || {}).value || '').trim().toLowerCase();
    var jabVal = ((document.getElementById('kartuGuruFilterJabatan') || {}).value || '').trim();
    var tema = ((document.getElementById('kartuGuruTema') || {}).value || 'emerald');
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
    document.body.classList.add('printing-kartu-guru');
    window.print();
    setTimeout(function () { document.body.classList.remove('printing-kartu-guru'); }, 1000);
  };

  window.addEventListener('afterprint', function () { document.body.classList.remove('printing-kartu-guru'); });

  function wrapNavigate() {
    if (typeof window.navigate !== 'function' || window.navigate.__guruWrapped) return;
    var origNav = window.navigate;
    window.navigate = function (viewName) {
      if (viewName === 'kartu-guru') {
        document.querySelectorAll('main.content > section[id^="view-"]').forEach(function (s) { s.classList.add('hidden'); });
        var target = document.getElementById('view-kartu-guru');
        if (target) target.classList.remove('hidden');
        var title = document.getElementById('topbarTitle');
        if (title) title.textContent = 'Kartu Identitas Guru';
        if (typeof window.toggleSidebar === 'function') window.toggleSidebar(false);
        loadSchoolSettings(true).then(function () { return loadGuruList(true); }).then(function () { window.renderKartuGuru(); });
        return;
      }
      var kg = document.getElementById('view-kartu-guru');
      if (kg) kg.classList.add('hidden');
      return origNav.apply(this, arguments);
    };
    window.navigate.__guruWrapped = true;
  }

  function bindUploadInputs() {
    var hiddenIn = document.getElementById('hiddenUploadFotoGuru');
    if (hiddenIn) {
      hiddenIn.addEventListener('change', async function () {
        var file = hiddenIn.files && hiddenIn.files[0];
        var target = pendingUploadTarget;
        pendingUploadTarget = null;
        if (!file || !target) return;
        try {
          showToast('Mengunggah foto guru...', 'warning');
          await uploadFotoGuruFile(file, target.guruId, target.nip);
          showToast('Foto guru berhasil disimpan!', 'success');
        } catch (err) {
          showToast('Gagal upload foto: ' + (err.message || err), 'error');
        }
      });
    }

    var modalFotoIn = document.getElementById('inGuruFoto');
    var previewWrap = document.getElementById('previewInGuruFotoWrap');
    var previewImg = document.getElementById('previewInGuruFoto');
    if (modalFotoIn && previewWrap && previewImg) {
      modalFotoIn.addEventListener('change', function () {
        var file = modalFotoIn.files && modalFotoIn.files[0];
        if (lastGuruFotoObjectUrl) { URL.revokeObjectURL(lastGuruFotoObjectUrl); lastGuruFotoObjectUrl = null; }
        if (file && file.type && file.type.indexOf('image/') === 0) {
          lastGuruFotoObjectUrl = URL.createObjectURL(file);
          previewImg.src = lastGuruFotoObjectUrl;
          previewWrap.classList.remove('hidden');
        } else {
          previewWrap.classList.add('hidden');
        }
      });
    }

    var formGuru = document.getElementById('formModalGuru');
    if (formGuru) {
      formGuru.addEventListener('submit', function () {
        var file = modalFotoIn && modalFotoIn.files && modalFotoIn.files[0];
        if (!file) return;
        var editId = ((document.getElementById('guruEditId') || {}).value || '').trim();
        var nipVal = ((document.getElementById('inGuruNip') || {}).value || '').trim();
        var attempts = 0;
        var poll = setInterval(async function () {
          attempts++;
          try {
            var sb = getSB();
            if (!sb) return;
            var q = sb.from('guru').select('id, nip').limit(1);
            q = editId ? q.eq('id', editId) : q.eq('nip', nipVal);
            var res = await q.maybeSingle();
            if (res && !res.error && res.data && res.data.id) {
              clearInterval(poll);
              showToast('Mengunggah foto guru...', 'warning');
              await uploadFotoGuruFile(file, res.data.id, res.data.nip || nipVal);
              showToast('Foto guru berhasil disimpan!', 'success');
              return;
            }
          } catch (e) {}
          if (attempts >= 15) clearInterval(poll);
        }, 350);
      }, true);
    }
  }

  function initObservers() {
    var nav = document.getElementById('sidebarNav');
    if (nav && !sidebarObserver) {
      injectSidebarKartuGuru();
      sidebarObserver = new MutationObserver(injectSidebarKartuGuru);
      sidebarObserver.observe(nav, { childList: true });
    }
    var tbody = document.getElementById('tbodyAdminGuru');
    if (tbody && !tableObserver) {
      enhanceAdminGuruTable();
      tableObserver = new MutationObserver(function () { if (!isEnhancingTable) enhanceAdminGuruTable(); });
      tableObserver.observe(tbody, { childList: true });
    }
  }

  function boot() { wrapNavigate(); bindUploadInputs(); initObservers(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
})();
