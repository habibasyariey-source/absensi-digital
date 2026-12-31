// ... existing code ...
    grid.innerHTML = filtered.map(function (g, idx) {
      var photoHtml = isSafeUrl(g.foto_url)
        ? '<img src="' + esc(g.foto_url) + '" alt="' + esc(g.nama) + '">'
        : '<div class="gid-photo-initials">' + esc(getInitials(g.nama)) + '</div>';
      var jadwalLabel = g.jadwal_nama || g.nama_jadwal || 'Reguler Pagi';
      var footerRight = showBarcode
        ? '<div class="gid-barcode-wrap">' + buildCode39Svg(g.nip) + '<div class="gid-barcode-text">' + esc(g.nip) + '</div></div>'
        : '<div style="font-size:6.8px; color:#475569; font-weight:700;">Th. Ajaran ' + esc(tahunAjaran) + '</div>';

      return '' +
        '<article class="guru-id-card theme-' + esc(tema) + '">' +
          '<div class="gid-head">' +
            '<div class="gid-logo">' + logoHtml + '</div>' +
            '<div class="gid-head-text">' +
              '<div class="gid-doc-title">KARTU GURU &amp; PRESENSI</div>' +
              '<div class="gid-school">' + esc(schoolName) + '</div>' +
              '<div class="gid-addr">Tahun Ajaran ' + esc(tahunAjaran) + (schoolAddr ? ' • ' + esc(schoolAddr) : '') + '</div>' +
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
    for (var i = 0; i < qrNodes.length; i++) renderQrInto(qrNodes[i], qrNodes[i].getAttribute('data-qr-val'));
  };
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
  };

  window.editKelasJadwal = function (namaKelas) {
    var tbody = document.getElementById('tbodyKelasJadwal');
    var jadwalId = '';
    var wali = '';
    if (tbody) {
      var rows = tbody.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) {
        var rowText = rows[i].textContent || '';
        if (rowText.indexOf(namaKelas) !== -1) {
          var sel = rows[i].querySelector('select');
          var inp = rows[i].querySelector('input[type="text"]');
          if (sel) jadwalId = sel.value;
          if (inp) wali = inp.value;
          break;
        }
      }
    }
    window.openModalKelas({ nama: namaKelas, jadwal_id: jadwalId, wali_kelas: wali });
  };

  function bindKelasForm() {
    var form = document.getElementById('formModalKelas');
    if (!form || form.__bound) return;
    form.__bound = true;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var oldName = String(document.getElementById('kelasEditOldName').value || '').trim();
      var newName = String(document.getElementById('inKelasNama').value || '').trim();
      var jadwalId = String(document.getElementById('inKelasJadwal').value || '').trim() || null;
      var wali = String(document.getElementById('inKelasWali').value || '').trim();
      var nipWali = String(document.getElementById('inKelasNipWali').value || '').trim();
      if (!newName) return;

      var sb = getSB();
      try {
        if (sb) {
          if (oldName && oldName !== newName) {
            await sb.from('siswa').update({ kelas: newName }).eq('kelas', oldName);
          }
          var payload = { nama: newName, jadwal_id: jadwalId, wali_kelas: wali };
          if (nipWali) payload.nip_wali = nipWali;
          var res = await sb.from('kelas_jadwal').upsert(payload, { onConflict: 'nama' });
          if (res.error) {
            // Fallback ke tabel kelas bila nama tabel berbeda
            await sb.from('kelas').upsert({ nama: newName, jadwal_id: jadwalId, wali_kelas: wali }, { onConflict: 'nama' });
          }
        }
        showToast('Data kelas "' + newName + '" tersimpan.', 'success');
        if (typeof window.closeModal === 'function') window.closeModal('modalKelas');
        else document.getElementById('modalKelas').classList.remove('show');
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
      if (cells.length < 4) continue;
      var namaKelas = (cells[0].textContent || '').trim();
      if (!namaKelas) continue;
      var lastCell = cells[cells.length - 1];
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-outline btn-sm';
      editBtn.textContent = '✏️ Edit';
      editBtn.style.marginLeft = '6px';
      editBtn.onclick = (function (k) {
        return function () { window.editKelasJadwal(k); };
      })(namaKelas);
      lastCell.appendChild(editBtn);
      tr.setAttribute('data-kelas-enhanced', '1');
    }
  }

  window.addEventListener('afterprint', function () { document.body.classList.remove('printing-kartu-guru'); });
// ... existing code ...
  function boot() { wrapNavigate(); bindUploadInputs(); initObservers(); hookScanBarcodeGuru(); bindKelasForm(); enhanceKelasJadwalTable(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
})();
