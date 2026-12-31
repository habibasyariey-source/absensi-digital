function showModalEl(modal) {
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('show');
    modal.style.display = 'flex';
  }

  function hideModalEl(modal) {
    if (!modal) return;
    modal.classList.remove('show');
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }

  window.openModalKelas = function (kelasData) {
    var modal = document.getElementById('modalKelas');
    if (!modal) return;
    var isEdit = !!(kelasData && (kelasData.nama || kelasData.kelas));
    var titleEl = document.getElementById('titleModalKelas');
    if (titleEl) titleEl.textContent = isEdit ? 'Edit Kelas & Wali Kelas' : 'Tambah Kelas';

    var nama = isEdit ? (kelasData.nama || kelasData.kelas || '') : '';
    var oldEl = document.getElementById('kelasEditOldName');
    var idEl = document.getElementById('kelasEditId');
    var namaEl = document.getElementById('inKelasNama');
    var waliEl = document.getElementById('inKelasWali');
    var nipEl = document.getElementById('inKelasNipWali');

    if (oldEl) oldEl.value = nama;
    if (idEl) idEl.value = (kelasData && kelasData.id) ? String(kelasData.id) : '';
    if (namaEl) namaEl.value = nama;
    if (waliEl) waliEl.value = (kelasData && (kelasData.wali_kelas || kelasData.wali)) || '';
    if (nipEl) nipEl.value = (kelasData && kelasData.nip_wali) || '';

    populateJadwalSelectForKelas(kelasData && (kelasData.jadwal_id || ''));
    showModalEl(modal);
    if (namaEl) setTimeout(function () { namaEl.focus(); }, 50);
  };

  window.editKelasJadwal = async function (namaKelas) {
    var cleanNama = String(namaKelas || '').trim();
    var tbody = document.getElementById('tbodyKelasJadwal');
    var jadwalId = '';
    var wali = '';
    var nipWali = '';

    if (tbody && cleanNama) {
      var rows = tbody.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) {
        var cells = rows[i].querySelectorAll('td');
        var firstText = cells.length ? (cells[0].textContent || '').trim() : '';
        if (firstText === cleanNama || (rows[i].textContent || '').indexOf(cleanNama) !== -1) {
          var sel = rows[i].querySelector('select');
          var textInputs = rows[i].querySelectorAll('input[type="text"]');
          if (sel) jadwalId = sel.value;
          if (textInputs.length) wali = textInputs[0].value;
          if (textInputs.length > 1) nipWali = textInputs[1].value;
          break;
        }
      }
    }

    var sb = getSB();
    if (sb && cleanNama) {
      try {
        var kj = await sb.from('kelas_jadwal').select('kelas, jadwal_id, wali_kelas, nip_wali').eq('kelas', cleanNama).maybeSingle();
        if (!kj.error && kj.data) {
          jadwalId = kj.data.jadwal_id || jadwalId;
          wali = kj.data.wali_kelas || wali;
          nipWali = kj.data.nip_wali || nipWali;
        }
      } catch (e) {}
    }

    window.openModalKelas({
      kelas: cleanNama,
      jadwal_id: jadwalId,
      wali_kelas: wali,
      nip_wali: nipWali
    });
  };

  function refreshKelasViewAfterSave() {
    var fns = ['loadJadwal', 'loadMasterJadwal', 'loadKelasJadwal', 'loadAdminData', 'loadDashboard'];
    for (var i = 0; i < fns.length; i++) {
      if (typeof window[fns[i]] === 'function') {
        try { window[fns[i]](); } catch (e) {}
      }
    }
    setTimeout(enhanceKelasJadwalTable, 250);
    setTimeout(enhanceKelasJadwalTable, 800);
  }

  function bindKelasForm() {
    var form = document.getElementById('formModalKelas');
    if (!form || form.__bound) return;
    form.__bound = true;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var oldName = String((document.getElementById('kelasEditOldName') || {}).value || '').trim();
      var newName = String((document.getElementById('inKelasNama') || {}).value || '').trim();
      var jadwalRaw = String((document.getElementById('inKelasJadwal') || {}).value || '').trim();
      var jadwalId = jadwalRaw ? Number(jadwalRaw) : null;
      var wali = String((document.getElementById('inKelasWali') || {}).value || '').trim();
      var nipWali = String((document.getElementById('inKelasNipWali') || {}).value || '').trim();
      if (!newName) return;

      var sb = getSB();
      var btn = document.getElementById('btnSimpanKelas');
      if (btn) btn.disabled = true;

      try {
        if (sb) {
          var rpcRes = await sb.rpc('rpc_upsert_kelas_jadwal', {
            p_old_kelas: oldName,
            p_new_kelas: newName,
            p_jadwal_id: jadwalId,
            p_wali_kelas: wali,
            p_nip_wali: nipWali
          });
          if (rpcRes.error) {
            if (oldName && oldName !== newName) {
              await sb.from('siswa').update({ kelas: newName }).eq('kelas', oldName);
              await sb.from('kelas_jadwal').delete().eq('kelas', oldName);
            }
            var payload = { kelas: newName, jadwal_id: jadwalId, wali_kelas: wali, nip_wali: nipWali };
            var upRes = await sb.from('kelas_jadwal').upsert(payload, { onConflict: 'kelas' });
            if (upRes.error) throw upRes.error;
          }
        }
        showToast('Kelas "' + newName + '" berhasil disimpan.', 'success');
        var modal = document.getElementById('modalKelas');
        if (typeof window.closeModal === 'function') {
          try { window.closeModal('modalKelas'); } catch (e) {}
        }
        hideModalEl(modal);
        refreshKelasViewAfterSave();
      } catch (err) {
        showToast('Gagal menyimpan kelas: ' + (err.message || err), 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  function enhanceKelasJadwalTable() {
    var tbody = document.getElementById('tbodyKelasJadwal');
    if (!tbody) return;
    var rows = tbody.querySelectorAll('tr');
    for (var i = 0; i < rows.length; i++) {
      var tr = rows[i];
      var cells = tr.querySelectorAll('td');
      if (cells.length < 2) continue;
      var namaKelas = (cells[0].textContent || '').trim();
      if (!namaKelas) continue;
      var lastCell = cells[cells.length - 1];
      if (lastCell.querySelector('.btn-edit-kelas-row')) {
        tr.setAttribute('data-kelas-enhanced', '1');
        continue;
      }
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-outline btn-sm btn-edit-kelas-row';
      editBtn.textContent = 'Edit';
      editBtn.style.marginLeft = '6px';
      editBtn.addEventListener('click', (function (k) {
        return function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          window.editKelasJadwal(k);
        };
      })(namaKelas));
      lastCell.appendChild(editBtn);
      tr.setAttribute('data-kelas-enhanced', '1');
    }
  }

  window.renderKartuGuru = async function () {
    var grid = document.getElementById('gridKartuGuru');
    if (!grid) return;

    // Pastikan grid guru tidak tersembunyi saat dirender
    grid.classList.remove('hidden');
    grid.style.display = 'grid';

    var school = await loadSchoolSettings(false);
    var list = await loadGuruList(true);

    var searchVal = ((document.getElementById('kartuGuruSearch') || {}).value || '').trim().toLowerCase();
    var jabVal = ((document.getElementById('kartuGuruFilterJabatan') || {}).value || '').trim();
    var tema = ((document.getElementById('kartuGuruTema') || {}).value || 'indigo');
    var showBarcode = ((document.getElementById('kartuGuruBarcodeFooter') || {}).value || 'ya') === 'ya';

    var filtered = (Array.isArray(list) ? list : []).filter(function (g) {
      var matchJab = !jabVal || String(g.jabatan || '').trim() === jabVal;
      var hay = (String(g.nama || '') + ' ' + String(g.nip || '') + ' ' + String(g.jabatan || '')).toLowerCase();
      var matchSearch = !searchVal || hay.indexOf(searchVal) !== -1;
      return matchJab && matchSearch;
    });

    if (!filtered.length) {
      grid.innerHTML =
        '<div class="card" style="grid-column:1 / -1; width:100%; text-align:center; padding:32px; color:var(--text-muted);">' +
        'Belum ada data guru yang cocok. Tambahkan data guru di menu <strong>Panel Admin -> Data Guru</strong>.' +
        '</div>';
      return;
    }

    var schoolName = school.nama_sekolah || 'Sekolah';
    var schoolAddr = school.alamat || '';
    var tahunAjaran = school.tahun_ajaran || '2026/2027';
    var logoHtml = isSafeUrl(school.logo_url)
      ? '<img src="' + esc(school.logo_url) + '" alt="Logo">'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="2.2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>';

    grid.innerHTML = filtered.map(function (g, idx) {
      var photoHtml = isSafeUrl(g.foto_url)
        ? '<img src="' + esc(g.foto_url) + '" alt="' + esc(g.nama) + '">'
        : '<div class="gid-photo-initials">' + esc(getInitials(g.nama)) + '</div>';

      var jadwalLabel = g.jadwal_nama || 'Reguler Pagi';
      var footerRight = showBarcode
        ? '<div class="gid-barcode-wrap">' + buildCode39Svg(g.nip) + '</div>'
        : '<div class="gid-foot-note">TA ' + esc(tahunAjaran) + '</div>';

      return '' +
        '<article class="guru-id-card theme-' + esc(tema) + '">' +
          '<div class="gid-head">' +
            '<div class="gid-logo">' + logoHtml + '</div>' +
            '<div class="gid-head-text">' +
              '<div class="gid-doc-title">KARTU GURU &amp; PRESENSI</div>' +
              '<div class="gid-school">' + esc(schoolName) + '</div>' +
              '<div class="gid-addr">' + esc(schoolAddr || ('Tahun Ajaran ' + tahunAjaran)) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="gid-body">' +
            '<div class="gid-photo-box">' + photoHtml + '</div>' +
            '<div class="gid-info">' +
              '<div class="gid-name">' + esc(g.nama) + '</div>' +
              '<span class="gid-role-tag">' + esc(g.jabatan || 'Guru') + '</span>' +
              '<div class="gid-meta-row"><span class="gid-meta-lbl">NIP</span><span class="gid-meta-val">: ' + esc(g.nip) + '</span></div>' +
              '<div class="gid-meta-row"><span class="gid-meta-lbl">Jadwal</span><span class="gid-meta-val">: ' + esc(jadwalLabel) + '</span></div>' +
            '</div>' +
            '<div class="gid-qr-col">' +
              '<div class="gid-qr-box" id="gid-qr-' + idx + '" data-qr-val="' + esc(g.nip) + '"></div>' +
              '<div class="gid-qr-caption">' + esc(g.nip) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="gid-foot">' +
            '<div class="gid-foot-note">Scan saat masuk &amp; pulang sekolah</div>' +
            footerRight +
          '</div>' +
        '</article>';
    }).join('');

    var qrNodes = grid.querySelectorAll('.gid-qr-box');
    for (var i = 0; i < qrNodes.length; i++) {
      renderQrInto(qrNodes[i], qrNodes[i].getAttribute('data-qr-val'));
    }
  };

  window.editKelasJadwal = async function (namaKelas) {
    var tbody = document.getElementById('tbodyKelasJadwal');
    var jadwalId = '';
    var wali = '';
    var nipWali = '';

    if (tbody) {
      var rows = tbody.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) {
        var cells = rows[i].querySelectorAll('td');
        var firstText = cells.length ? (cells[0].textContent || '').trim() : '';
        if (firstText === namaKelas || (rows[i].textContent || '').indexOf(namaKelas) !== -1) {
          var sel = rows[i].querySelector('select');
          var textInputs = rows[i].querySelectorAll('input[type="text"]');
          if (sel) jadwalId = sel.value;
          if (textInputs.length) wali = textInputs[0].value;
          if (textInputs.length > 1) nipWali = textInputs[1].value;
          break;
        }
      }
    }

    var sb = getSB();
    if (sb && namaKelas) {
      try {
        var kj = await sb.from('kelas_jadwal').select('kelas, jadwal_id, wali_kelas, nip_wali').eq('kelas', namaKelas).maybeSingle();
        if (!kj.error && kj.data) {
          jadwalId = kj.data.jadwal_id || jadwalId;
          wali = kj.data.wali_kelas || wali;
          nipWali = kj.data.nip_wali || nipWali;
        }
      } catch (e) {}
    }

    window.openModalKelas({
      kelas: namaKelas,
      jadwal_id: jadwalId,
      wali_kelas: wali,
      nip_wali: nipWali
    });
  };

  function bindKelasForm() {
    var form = document.getElementById('formModalKelas');
    if (!form || form.__bound) return;
    form.__bound = true;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var oldName = String(document.getElementById('kelasEditOldName').value || '').trim();
      var newName = String(document.getElementById('inKelasNama').value || '').trim();
      var jadwalRaw = String(document.getElementById('inKelasJadwal').value || '').trim();
      var jadwalId = jadwalRaw ? Number(jadwalRaw) : null;
      var wali = String(document.getElementById('inKelasWali').value || '').trim();
      var nipWali = String(document.getElementById('inKelasNipWali').value || '').trim();
      if (!newName) return;

      var sb = getSB();
      try {
        if (sb) {
          var rpcRes = await sb.rpc('rpc_upsert_kelas_jadwal', {
            p_old_kelas: oldName,
            p_new_kelas: newName,
            p_jadwal_id: jadwalId,
            p_wali_kelas: wali,
            p_nip_wali: nipWali
          });
          if (rpcRes.error) {
            if (oldName && oldName !== newName) {
              await sb.from('siswa').update({ kelas: newName }).eq('kelas', oldName);
              await sb.from('kelas_jadwal').delete().eq('kelas', oldName);
            }
            var payload = { kelas: newName, jadwal_id: jadwalId, wali_kelas: wali, nip_wali: nipWali };
            var upRes = await sb.from('kelas_jadwal').upsert(payload, { onConflict: 'kelas' });
            if (upRes.error) throw upRes.error;
          }
        }
        showToast('Kelas "' + newName + '" berhasil disimpan.', 'success');
        var modal = document.getElementById('modalKelas');
        if (typeof window.closeModal === 'function') window.closeModal('modalKelas');
        if (modal) {
          modal.classList.remove('show');
          modal.style.display = 'none';
        }
        if (typeof window.loadJadwal === 'function') window.loadJadwal();
        if (typeof window.loadMasterJadwal === 'function') window.loadMasterJadwal();
      } catch (err) {
        showToast('Gagal menyimpan kelas: ' + (err.message || err), 'error');
      }
    });
  }

  function enhanceKelasJadwalTable() {
    var tbody = document.getElementById('tbodyKelasJadwal');
    if (!tbody) return;
    var rows = tbody.querySelectorAll('tr');
    for (var i = 0; i < rows.length; i++) {
      var tr = rows[i];
      if (tr.getAttribute('data-kelas-enhanced')) continue;
      var cells = tr.querySelectorAll('td');
      if (cells.length < 2) continue;
      var namaKelas = (cells[0].textContent || '').trim();
      if (!namaKelas) continue;
      var lastCell = cells[cells.length - 1];
      if (lastCell.querySelector('.btn-edit-kelas-row')) {
        tr.setAttribute('data-kelas-enhanced', '1');
        continue;
      }
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-outline btn-sm btn-edit-kelas-row';
      editBtn.textContent = '✏️ Edit';
      editBtn.style.marginLeft = '6px';
      editBtn.onclick = (function (k) {
        return function () { window.editKelasJadwal(k); };
      })(namaKelas);
      lastCell.appendChild(editBtn);
      tr.setAttribute('data-kelas-enhanced', '1');
    }
  }
// ... existing code ...
  function initObservers() {
    var nav = document.getElementById('sidebarNav');
    if (nav && !sidebarObserver) {
      injectSidebarKartuGuru();
      sidebarObserver = new MutationObserver(function () {
        injectSidebarKartuGuru();
      });
      sidebarObserver.observe(nav, { childList: true });
    }

    var tbody = document.getElementById('tbodyAdminGuru');
    if (tbody && !tableObserver) {
      enhanceAdminGuruTable();
      tableObserver = new MutationObserver(function () {
        if (!isEnhancingTable) enhanceAdminGuruTable();
      });
      tableObserver.observe(tbody, { childList: true });
    }

    var tbodyKelas = document.getElementById('tbodyKelasJadwal');
    if (tbodyKelas && !tbodyKelas.__kelasObserver) {
      enhanceKelasJadwalTable();
      tbodyKelas.__kelasObserver = new MutationObserver(function () {
        enhanceKelasJadwalTable();
      });
      tbodyKelas.__kelasObserver.observe(tbodyKelas, { childList: true });
    }
  }

  function boot() {
    wrapNavigate();
    bindUploadInputs();
    initObservers();
    hookScanBarcodeGuru();
    bindKelasForm();
    enhanceKelasJadwalTable();
  }
// ... existing code ...
