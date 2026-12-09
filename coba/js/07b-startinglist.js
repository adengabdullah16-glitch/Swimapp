// Swimapp - Tab STARTINGLIST
    // ============================================================
    // STARTINGLIST — daftar atlet per nomor lomba, diambil dari data Form A3 (dataPeserta).
    // Satu baris = satu atlet x satu nomor yang diikuti. Kolom Ket sengaja kosong (diisi manual setelah cetak).
    // Logo kiri/kanan disimpan di tabel terpisah `startinglist_setting` (hanya super admin yang boleh mengubah).
    // ============================================================
    let slFilter = {};                 // filter kolom: event, nama, lahir, ku, tim, nomor
    let slSortCol = null, slSortDir = 1;
    let slLogos = { kiri: '', kanan: '' };
    let slSettingOk = true;            // false kalau tabel startinglist_setting belum dibuat

    function slIsMissingTable(err) {
        return !!err && (err.code === 'PGRST205' || err.code === '42P01' || err.status === 404);
    }

    // ---------- DATA ----------
    function slSortedEvents() {
        return [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
    }

    function slBuildRows() {
        const rows = [];
        const evs = slSortedEvents();
        dataPeserta.forEach((p, ai) => {
            if (!p.nama || p.nama.trim() === '') return;
            const valid = hasValidTahun(p);
            const lahir = valid ? `${String(p.tahun).trim()} (${COMP_YEAR - parseInt(p.tahun)})` : '-';
            const ku = valid ? groupName(getGroupLabel(p)) : '-';
            evs.forEach(ev => {
                if (!(p[ev.evKey] && p.jk === ev.jk)) return;
                rows.push({
                    ai,
                    evId: ev.evKey + '|' + ev.jk,
                    eventNum: parseInt(ev.title) || 0,
                    event: String(ev.title),
                    nama: p.nama.trim().toUpperCase(),
                    lahir,
                    tahunNum: valid ? parseInt(p.tahun) : 0,
                    ku,
                    groupLabel: getGroupLabel(p),
                    tim: (p.klub || '').toUpperCase(),
                    nomor: getAutoDescription(ev.evKey, ev.jk).toUpperCase(),
                    jk: p.jk,
                    invalid: !valid
                });
            });
        });
        return rows;
    }

    function slPopulateEvents() {
        const sel = document.getElementById('slFilterEvent');
        if (!sel) return;
        const evs = slSortedEvents();
        const sig = evs.map(e => e.evKey + e.jk + e.title).join('|');
        if (sel.dataset.sig === sig) return;
        const cur = sel.value;
        sel.dataset.sig = sig;
        sel.innerHTML = '<option value="ALL">SEMUA</option>' + evs.map(ev =>
            `<option value="${esc(ev.evKey + '|' + ev.jk)}">${esc(ev.title)} - ${esc(getAutoDescription(ev.evKey, ev.jk).toUpperCase())}</option>`).join('');
        sel.value = [...sel.options].some(o => o.value === cur) ? cur : 'ALL';
    }

    // ---------- RENDER ----------
    window.renderStartinglist = function() {
        const body = document.getElementById('slBody');
        if (!body) return;
        slPopulateEvents();
        const title = document.getElementById('slNamaKegiatan');
        if (title) title.textContent = String(globalNamaKegiatan || '').toUpperCase();

        const all = slBuildRows();
        const selGroups = getGroupFilter('slFilterGroup');
        const fEvent = (document.getElementById('slFilterEvent') || {}).value || 'ALL';
        const fGender = (document.getElementById('slFilterGender') || {}).value || 'ALL';
        const order = (document.getElementById('slOrder') || {}).value || 'atlet';

        let rows = all.filter(r => {
            if (!groupMatch(selGroups, r.groupLabel)) return false;
            if (fEvent !== 'ALL' && r.evId !== fEvent) return false;
            if (fGender !== 'ALL' && r.jk !== fGender) return false;
            for (const key in slFilter) {
                const v = (slFilter[key] || '').toLowerCase().trim();
                if (v && !String(r[key] || '').toLowerCase().includes(v)) return false;
            }
            return true;
        });

        const groupIdx = v => { const i = GF_DISPLAY_ORDER.indexOf(v); return i < 0 ? 99 : i; };
        if (slSortCol) {
            rows.sort((a, b) => {
                let x, y;
                if (slSortCol === 'event') { x = a.eventNum; y = b.eventNum; }
                else if (slSortCol === 'lahir') { x = a.tahunNum; y = b.tahunNum; }
                else if (slSortCol === 'ku') { x = groupIdx(a.groupLabel); y = groupIdx(b.groupLabel); }
                else { x = String(a[slSortCol] || ''); y = String(b[slSortCol] || ''); }
                if (x < y) return -1 * slSortDir;
                if (x > y) return 1 * slSortDir;
                return 0;
            });
        } else if (order === 'event') {
            rows.sort((a, b) => (a.eventNum - b.eventNum) || (groupIdx(a.groupLabel) - groupIdx(b.groupLabel)) || a.nama.localeCompare(b.nama));
        }
        // order === 'atlet' -> urutan data Form A3 (sudah per atlet, nomor menaik)

        body.innerHTML = rows.length
            ? rows.map(r => `<tr>
                <td class="c">${esc(r.event)}</td>
                <td>${esc(r.nama)}</td>
                <td class="c">${esc(r.lahir)}</td>
                <td class="c">${esc(r.ku)}</td>
                <td>${esc(r.tim)}</td>
                <td>${esc(r.nomor)}</td>
                <td class="c"></td>
            </tr>`).join('')
            : '<tr><td colspan="7" class="sl-empty">Tidak ada data yang cocok.</td></tr>';

        document.querySelectorAll('#view-startinglist .sl-sort').forEach(s => {
            s.textContent = (slSortCol && s.dataset.for === slSortCol) ? (slSortDir === 1 ? ' ↑' : ' ↓') : '';
        });

        const athletes = new Set(rows.map(r => r.ai)).size;
        const events = new Set(rows.map(r => r.evId)).size;
        const invalidAthletes = new Set(rows.filter(r => r.invalid).map(r => r.ai)).size;
        const info = document.getElementById('slInfo');
        if (info) {
            info.textContent = '';
            const line = document.createElement('div');
            line.textContent = `${rows.length} baris • ${athletes} atlet • ${events} nomor` + (rows.length !== all.length ? ` (dari ${all.length} baris)` : '');
            info.appendChild(line);
            if (invalidAthletes > 0) {
                const w = document.createElement('div');
                w.className = 'sl-warn';
                w.textContent = `⚠️ ${invalidAthletes} atlet belum mengisi tahun lahir (ditandai "-").`;
                info.appendChild(w);
            }
        }
        slRenderLogos();
    };

    window.slSetFilter = function(key, value) { slFilter[key] = value; renderStartinglist(); };
    window.slSort = function(col) {
        if (slSortCol === col) slSortDir = -slSortDir; else { slSortCol = col; slSortDir = 1; }
        renderStartinglist();
    };
    window.resetStartinglistFilter = function() {
        slFilter = {}; slSortCol = null; slSortDir = 1;
        document.querySelectorAll('#view-startinglist .sl-filter-row input').forEach(i => { i.value = ''; });
        ['slFilterEvent', 'slFilterGender'].forEach(id => { const e = document.getElementById(id); if (e) e.value = 'ALL'; });
        const gfAll = document.querySelector('#slFilterGroup .gf-all');
        if (gfAll) gfAll.click();          // mengosongkan centang group lalu render ulang
        else renderStartinglist();
    };

    // ---------- LOGO ----------
    function slSafeImg(src) { return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(src || '') ? src : ''; }

    function slRenderLogos() {
        const admin = isAdmin();
        [['kiri', 'slLogoKiri'], ['kanan', 'slLogoKanan']].forEach(([side, id]) => {
            const box = document.getElementById(id);
            if (!box) return;
            const src = slSafeImg(slLogos[side]);
            let html = '';
            if (src) html += `<img src="${src}" alt="Logo ${side}"${admin ? ` onclick="slPickLogo('${side}')" title="Klik untuk ganti logo" style="cursor:pointer;"` : ''}>`;
            if (admin) html += src
                ? `<button type="button" class="sl-logo-del no-print" onclick="slRemoveLogo('${side}')" title="Hapus logo">✕</button>`
                : `<button type="button" class="sl-logo-add no-print" onclick="slPickLogo('${side}')">＋ Logo ${side}</button>`;
            box.innerHTML = html;
        });
    }

    window.slPickLogo = function(side) {
        if (!isAdmin()) return;
        const input = document.getElementById(side === 'kiri' ? 'slFileKiri' : 'slFileKanan');
        if (input) { input.value = ''; input.click(); }
    };

    // Kecilkan gambar (maks 320 px) agar ringan disimpan: PNG dulu (transparan), turun ke JPEG kalau terlalu besar
    function slResizeImage(file) {
        return new Promise((resolve, reject) => {
            if (!/^image\//.test(file.type)) return reject(new Error('File harus berupa gambar.'));
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Gagal membaca file.'));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error('Gambar tidak bisa dibuka.'));
                img.onload = () => {
                    const tries = file.type === 'image/jpeg'
                        ? [[320, 'jpeg', 0.9], [240, 'jpeg', 0.8], [160, 'jpeg', 0.75]]
                        : [[320, 'png', 1], [320, 'jpeg', 0.9], [240, 'jpeg', 0.8], [160, 'jpeg', 0.75]];
                    for (const [side, fmt, q] of tries) {
                        const scale = Math.min(1, side / Math.max(img.width, img.height));
                        const c = document.createElement('canvas');
                        c.width = Math.max(1, Math.round(img.width * scale));
                        c.height = Math.max(1, Math.round(img.height * scale));
                        const ctx = c.getContext('2d');
                        if (fmt === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
                        ctx.drawImage(img, 0, 0, c.width, c.height);
                        const url = c.toDataURL('image/' + fmt, q);
                        if (url.length <= 300000) return resolve(url);
                    }
                    reject(new Error('Gambar terlalu besar. Gunakan logo yang lebih sederhana.'));
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    async function slSaveLogo(side, dataUrl) {
        if (!sb || !kegiatan) return false;
        if (!slSettingOk) { alert('⚠️ Tabel pengaturan startinglist belum dibuat di Supabase. Jalankan sql/startinglist-setup.sql dulu.'); return false; }
        const row = { kegiatan_id: String(kegiatan.id), updated_at: new Date().toISOString() };
        row[side === 'kiri' ? 'logo_kiri' : 'logo_kanan'] = dataUrl || null;   // hanya kolom yang berubah
        const { error } = await sb.from('startinglist_setting').upsert(row, { onConflict: 'kegiatan_id' });
        if (error) {
            if (slIsMissingTable(error)) slSettingOk = false;
            alert(slIsMissingTable(error)
                ? '⚠️ Tabel pengaturan startinglist belum dibuat di Supabase. Jalankan sql/startinglist-setup.sql dulu.'
                : '❌ Gagal menyimpan logo: ' + translateAuthError(error));
            return false;
        }
        slLogos[side] = dataUrl || '';
        slRenderLogos();
        return true;
    }

    window.slLogoSelected = async function(side, input) {
        const file = input && input.files && input.files[0];
        if (!file || !isAdmin()) return;
        try {
            const url = await slResizeImage(file);
            if (await slSaveLogo(side, url)) showToast('✅ Logo disimpan', null, 1600);
        } catch (e) { alert('❌ ' + e.message); }
    };

    window.slRemoveLogo = async function(side) {
        if (!isAdmin()) return;
        if (!(await uiConfirm('Hapus logo ' + side + '?', '🗑️ Hapus', true))) return;
        if (await slSaveLogo(side, '')) showToast('🗑️ Logo dihapus', null, 1600);
    };

    async function slLoadSetting() {
        if (!sb || !kegiatan) return;
        try {
            const { data, error } = await sb.from('startinglist_setting').select('logo_kiri,logo_kanan').eq('kegiatan_id', String(kegiatan.id)).maybeSingle();
            if (error) { if (slIsMissingTable(error)) slSettingOk = false; }
            else { slSettingOk = true; slLogos.kiri = (data && data.logo_kiri) || ''; slLogos.kanan = (data && data.logo_kanan) || ''; }
        } catch (e) { /* jaringan: pakai yang sudah ada */ }
        slRenderLogos();
    }

    // ---------- CETAK ----------
    window.printStartinglist = function() {
        const orient = (document.getElementById('slOrient') || {}).value === 'landscape' ? 'landscape' : 'portrait';
        const pageCss = `@page { size: A4 ${orient}; margin: 10mm; }`;

        const now = new Date();
        const tanggal = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).split('/').join('-');
        const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/:/g, '.');
        const fGroups = getGroupFilter('slFilterGroup');
        const fGender = (document.getElementById('slFilterGender') || {}).value || 'ALL';
        const parts = ['Startinglist', String(globalNamaKegiatan || '').replace(/[\\/:*?"<>|]/g, '').trim()];
        if (fGroups.length) parts.push(groupFilterTitle(fGroups));
        if (fGender !== 'ALL') parts.push(fGender === 'L' ? 'PUTRA' : 'PUTRI');
        parts.push(`${tanggal} ${jam}`);
        const fullTitle = parts.filter(Boolean).join(' - ');

        if (swInIframe()) { swPrintInWindow('view-startinglist', fullTitle, pageCss); return; }   // Google Sites / iframe

        const old = document.getElementById('slPageStyle');
        if (old) old.remove();
        const style = document.createElement('style');
        style.id = 'slPageStyle';
        style.textContent = pageCss;
        document.head.appendChild(style);
        const originalTitle = document.title;
        document.title = fullTitle;
        const cleanup = () => { style.remove(); document.title = originalTitle; window.removeEventListener('afterprint', cleanup); };
        window.addEventListener('afterprint', cleanup);
        setTimeout(() => window.print(), 100);
    };

    // Dipanggil setelah login (lihat bootAfterLogin)
    window.initStartinglist = function() { slLoadSetting(); renderStartinglist(); };

    // HP/Safari: muat ulang logo saat tab dibuka kembali
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && currentUser && document.getElementById('view-startinglist')?.classList.contains('active')) slLoadSetting();
    });
