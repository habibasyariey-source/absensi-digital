// ... existing code ...
  async function loadGuruList(force) {
    if (guruCache.length && !force) return guruCache;
    var sb = getSB();
    if (!sb) return [];
    try {
      // Utamakan RPC agar jadwal_nama efektif dari server ikut terbawa
      var rpcRes = await sb.rpc('rpc_get_guru_kartu');
      if (!rpcRes.error && rpcRes.data) {
        var payload = rpcRes.data;
        if (typeof payload === 'string') {
          try { payload = JSON.parse(payload); } catch (e) {}
        }
        var rows = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.data) ? payload.data : null);
        if (rows) {
          guruCache = rows;
          populateJabatanFilter();
          return guruCache;
        }
      }

      var res = await sb
        .from('guru')
        .select('id, nip, nama, jabatan, foto_url, jadwal_id')
        .order('nama', { ascending: true });
      if (!res.error && Array.isArray(res.data)) {
        guruCache = res.data;
        populateJabatanFilter();
        return guruCache;
      }
    } catch (e) {}
    return guruCache;
  }
// ... existing code ...
  function populateJadwalSelectForKelas(selectedId) {
    var sel = document.getElementById('inKelasJadwal');
    var src = document.getElementById('selectDefaultJadwalGuru') || document.getElementById('inGuruJadwal');
    if (!sel) return;
    var html = '<option value="">Default / Belum Diatur</option>';
    if (src && src.options && src.options.length) {
      for (var i = 0; i < src.options.length; i++) {
        var val = src.options[i].value;
        var txt = src.options[i].text;
        if (!val) continue;
        html += '<option value="' + esc(val) + '">' + esc(txt) + '</option>';
      }
    }
    sel.innerHTML = html;
    if (selectedId !== undefined && selectedId !== null) sel.value = String(selectedId);

    // Muat ulang daftar master jadwal langsung dari Supabase jika select sumber masih kosong
    var sb = getSB();
    if (sb && sel.options.length <= 1) {
      sb.from('jadwal').select('id, nama_jadwal').order('id', { ascending: true }).then(function (r) {
        if (r && !r.error && Array.isArray(r.data) && r.data.length) {
          var nextHtml = '<option value="">Default / Belum Diatur</option>' + r.data.map(function (j) {
            return '<option value="' + esc(j.id) + '">' + esc(j.nama_jadwal) + '</option>';
          }).join('');
          sel.innerHTML = nextHtml;
          if (selectedId !== undefined && selectedId !== null) sel.value = String(selectedId);
        }
      });
    }
  }

  window.openModalKelas = function (kelasData) {
    var modal = document.getElementById('modalKelas');
    if (!modal) return;
    var isEdit = !!(kelasData && (kelasData.nama || kelasData.kelas));
    var titleEl = document.getElementById('titleModalKelas');
    if (titleEl) titleEl.textContent = isEdit ? '✏️ Edit Kelas & Wali Kelas' : '➕ Tambah Kelas';

    var nama = isEdit ? (kelasData.nama || kelasData.kelas || '') : '';
    document.getElementById('kelasEditOldName').value = nama;
    document.getElementById('kelasEditId').value = (kelasData && kelasData.id) ? String(kelasData.id) : '';
    document.getElementById('inKelasNama').value = nama;
    document.getElementById('inKelasWali').value = (kelasData && (kelasData.wali_kelas || kelasData.wali)) || '';
    document.getElementById('inKelasNipWali').value = (kelasData && kelasData.nip_wali) || '';
    populateJadwalSelectForKelas(kelasData && (kelasData.jadwal_id || ''));

    modal.classList.add('show');
    modal.style.display = 'flex';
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
