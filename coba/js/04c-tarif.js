// Swimapp - Kotak tarif pendaftaran
    // ============================================================
    // KOTAK TARIF — hanya tampilan. Admin mengetik isinya, disimpan di tabel terpisah `tarif_info`
    // supaya semua perangkat melihat isi yang sama. TIDAK terhubung ke rumus biaya, kegiatan, atau data atlet.
    // Kalau tabel belum dibuat / gagal dimuat, yang tampil adalah isi bawaan (TARIF_DEFAULT) — aplikasi tetap jalan.
    // ============================================================
    const TARIF_DEFAULT = {
        rows: [
            { label: '1 Nomor', harga: 'Rp 100.000' },
            { label: '2 Nomor', harga: 'Rp 150.000' },
            { label: '3 Nomor', harga: 'Rp 225.000' }
        ],
        catatan: 'Penambahan nomor mengikuti kelipatan berikutnya'
    };
    let tarifData = null;          // isi dari server; null = belum pernah disimpan -> pakai TARIF_DEFAULT
    let tarifTableOk = true;       // false kalau tabel tarif_info belum dibuat
    let tarifEditing = false;
    let tarifRtChannel = null;

    function tarifNormalize(isi) {
        const rows = (isi && Array.isArray(isi.rows) ? isi.rows : [])
            .map(r => ({ label: String((r && r.label) || '').trim().slice(0, 40), harga: String((r && r.harga) || '').trim().slice(0, 40) }))
            .filter(r => r.label || r.harga);
        return { rows, catatan: String((isi && isi.catatan) || '').trim().slice(0, 120) };
    }

    function renderTarifBox() {
        const box = document.getElementById('tarifBox');
        if (!box) return;
        const d = tarifData || TARIF_DEFAULT;
        const admin = isAdmin();

        if (tarifEditing && admin) {
            const rowsHtml = d.rows.map(r => tarifEditRowHtml(r.label, r.harga)).join('');
            box.style.display = '';
            box.classList.add('editing');
            box.innerHTML = `<div class="tarif-edit">
                <div class="tarif-title">✏️ UBAH TARIF PENDAFTARAN</div>
                <div id="tarifEditRows">${rowsHtml}</div>
                <button type="button" class="btn btn-outline btn-xs" onclick="addTarifRow()">➕ Tambah baris</button>
                <input type="text" id="tarifInCatatan" class="tarif-in" placeholder="Catatan (opsional)" maxlength="120" value="${esc(d.catatan)}" style="margin-top:8px; width:100%; box-sizing:border-box;">
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
                    <button type="button" class="btn btn-primary btn-xs" id="btnSaveTarif" onclick="saveTarif()">💾 Simpan</button>
                    <button type="button" class="btn btn-outline btn-xs" onclick="cancelTarifEdit()">Batal</button>
                </div>
            </div>`;
            return;
        }

        box.classList.remove('editing');
        const kosong = !d.rows.length && !d.catatan;
        if (kosong && !admin) { box.style.display = 'none'; return; }
        box.style.display = '';
        const rows = d.rows.map(r => `<div class="tarif-row"><span>${esc(r.label)}</span><b>${esc(r.harga)}</b></div>`).join('');
        box.innerHTML = `<div class="tarif-list"><div class="tarif-title">💰 TARIF PENDAFTARAN</div>${rows || '<div class="tarif-row"><span>(belum ada tarif)</span></div>'}</div>`
            + (d.catatan ? `<div class="tarif-note">${esc(d.catatan)}</div>` : '')
            + (admin ? '<button type="button" class="btn btn-outline btn-xs tarif-edit-btn" onclick="editTarif()">✏️ Ubah</button>' : '');
    }

    function tarifEditRowHtml(label, harga) {
        return `<div class="tarif-edit-row">
            <input type="text" class="tarif-in tarif-in-label" placeholder="1 Nomor" maxlength="40" value="${esc(label)}">
            <input type="text" class="tarif-in tarif-in-harga" placeholder="Rp 100.000" maxlength="40" value="${esc(harga)}">
            <button type="button" class="btn btn-danger btn-xs" onclick="this.parentNode.remove()" title="Hapus baris">✕</button>
        </div>`;
    }

    window.editTarif = function() {
        if (!isAdmin()) return;
        if (!tarifTableOk) { alert('⚠️ Tabel tarif belum dibuat di Supabase. Jalankan sql/tarif-setup.sql dulu.'); return; }
        tarifEditing = true;
        renderTarifBox();
    };
    window.cancelTarifEdit = function() { tarifEditing = false; renderTarifBox(); };
    window.addTarifRow = function() {
        const wrap = document.getElementById('tarifEditRows');
        if (!wrap) return;
        wrap.insertAdjacentHTML('beforeend', tarifEditRowHtml('', ''));
        const inputs = wrap.querySelectorAll('.tarif-in-label');
        if (inputs.length) inputs[inputs.length - 1].focus();
    };

    window.saveTarif = async function() {
        if (!isAdmin() || !kegiatan) return;
        const rows = [...document.querySelectorAll('#tarifEditRows .tarif-edit-row')].map(r => ({
            label: r.querySelector('.tarif-in-label').value,
            harga: r.querySelector('.tarif-in-harga').value
        }));
        const isi = tarifNormalize({ rows, catatan: (document.getElementById('tarifInCatatan') || {}).value });
        const btn = document.getElementById('btnSaveTarif');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }
        const { error } = await sb.from('tarif_info').upsert(
            { kegiatan_id: String(kegiatan.id), isi, updated_at: new Date().toISOString() },
            { onConflict: 'kegiatan_id' }
        );
        if (error) {
            if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan'; }
            const missing = error.code === 'PGRST205' || error.code === '42P01' || error.status === 404;
            alert(missing ? '⚠️ Tabel tarif belum dibuat di Supabase. Jalankan sql/tarif-setup.sql dulu.' : '❌ Gagal menyimpan tarif: ' + translateAuthError(error));
            return;
        }
        tarifData = isi;
        tarifEditing = false;
        renderTarifBox();
        showToast('✅ Tarif disimpan', null, 1800);
    };

    async function loadTarif() {
        if (!sb || !kegiatan) return;
        try {
            const { data, error } = await sb.from('tarif_info').select('isi').eq('kegiatan_id', String(kegiatan.id)).maybeSingle();
            if (error) {
                tarifTableOk = !(error.code === 'PGRST205' || error.code === '42P01' || error.status === 404);
                tarifData = null;
            } else {
                tarifTableOk = true;
                tarifData = data ? tarifNormalize(data.isi) : null;
            }
        } catch (e) { tarifData = null; }
        if (!tarifEditing) renderTarifBox();
    }

    function subscribeTarif() {
        if (!sb || !kegiatan) return;
        if (tarifRtChannel) { try { sb.removeChannel(tarifRtChannel); } catch (e) {} }
        try {
            tarifRtChannel = sb.channel('swimapp-tarif-' + kegiatan.id)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'tarif_info' }, () => { if (!tarifEditing) loadTarif(); })
                .subscribe();
        } catch (e) { tarifRtChannel = null; }
    }

    // Dipanggil sekali setelah login berhasil (lihat bootAfterLogin)
    window.initTarifBox = function() {
        tarifEditing = false;
        renderTarifBox();
        loadTarif();
        subscribeTarif();
    };
    // HP/Safari sering memutus koneksi realtime saat tab di latar belakang -> muat ulang saat kembali dibuka
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && currentUser && !tarifEditing) loadTarif();
    });
