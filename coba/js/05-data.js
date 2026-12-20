// Swimapp - Data layer, simpan, realtime, setelah login
    // ============================================================
    // DATA LAYER (SUPABASE)
    // Data di memori tetap berbentuk seperti versi lama (dataPeserta, p.hasil, dst).
    // saveData() membandingkan data sekarang dengan "snapshot" terakhir dari server,
    // lalu hanya mengirim baris yang berubah. Gagal kirim (mis. internet putus) -> dicoba lagi otomatis.
    // ============================================================
    let snapPeserta = new Map();   // id -> JSON baris peserta terakhir yang ada di server
    let snapHasil = new Map();     // "pesertaId|evKey" -> JSON baris hasil terakhir di server
    let snapKegiatan = '';
    let syncTimer = null, syncing = false, syncAgain = false, syncState = 'ok';
    let rejectedInSync = false;   // pesan penolakan jangan tertimpa toast "Tersimpan"
    let rtChannel = null;

    function newId() {
        if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
    }
    function idxById(id) { return dataPeserta.findIndex(p => p.id === id); }
    function isAdmin() { return currentUser?.role === 'admin'; }
    function isStaff() { return currentUser?.role === 'staff'; }
    function isStaffCetak() { return isStaff() && currentUser.level === 'cetak'; }
    function canReadHasil() { return isAdmin() || isStaffCetak(); }   // admin cetak melihat hasil, tanpa hak menulis
    function chunks(arr, n) { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; }
    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
    function getLanes() { return Math.min(10, Math.max(1, parseInt(val('inpLanes')) || 8)); }
    function getJamMulai() { return (val('inpJamMulai') || '08:00').slice(0, 5); }
    function getDurasi() { const v = parseFloat(val('inpDurasiGlobal')); return v > 0 ? Math.min(v, 999) : 3; }
    function cloneEvents(list) { return (list || []).map(e => ({ ...e })); }

    // ---------- PERSISTENSI SWAP / MANUAL HEAT OVERRIDES ----------
    function heatOverrideStorageKey() {
        return 'swimapp_heat_overrides_' + (kegiatan?.id || 'default');
    }
    function readHeatOverridesLocal() {
        const raw = window.manualHeatOverrides;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
        try {
            const txt = localStorage.getItem(heatOverrideStorageKey());
            if (!txt) return {};
            const parsed = JSON.parse(txt);
            return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
        } catch (e) { return {}; }
    }
    function writeHeatOverridesLocal(obj) {
        const clean = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
        window.manualHeatOverrides = clean;
        try { localStorage.setItem(heatOverrideStorageKey(), JSON.stringify(clean)); } catch (e) {}
    }
    function hydrateHeatOverridesFromKegiatan() {
        let fromDb = null;
        const raw = kegiatan && kegiatan.manual_heat_overrides;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) fromDb = raw;
        else if (typeof raw === 'string' && raw.trim()) {
            try { fromDb = JSON.parse(raw); } catch (e) { fromDb = null; }
        }
        if (fromDb && typeof fromDb === 'object' && !Array.isArray(fromDb)) {
            writeHeatOverridesLocal(fromDb);
        } else {
            window.manualHeatOverrides = readHeatOverridesLocal();
        }
    }
    function hasManualHeatOverridesCol() {
        return !!kegiatan && ('manual_heat_overrides' in kegiatan);
    }

    function rowToLocal(r) {
        const p = {
            id: r.id, nama: r.nama || '', jk: r.jk || '', klub: r.klub || '',
            tahun: r.tahun_lahir ? String(r.tahun_lahir) : '', seed: r.seed || '', ket: r.ket || '',
            namaPelatih: r.nama_pelatih || '', noPelatih: r.no_pelatih || '',
            ownerClubId: r.club_id || null,
            hasil: {}, statusHasil: {}, ketHasil: {}
        };
        const nomor = r.nomor || [];
        EVENTS.forEach(ev => { p[ev.key] = nomor.includes(ev.key); });
        return p;
    }
    function localToRow(p) {
        const y = parseInt(p.tahun);
        return {
            id: p.id,
            kegiatan_id: kegiatan.id,
            club_id: p.ownerClubId || null,
            nama: p.nama || '',
            jk: (p.jk === 'L' || p.jk === 'P') ? p.jk : null,
            klub: p.klub || '',
            tahun_lahir: (y >= 1900 && y <= 2100) ? y : null,
            seed: p.seed || '',
            nomor: EVENTS.filter(ev => p[ev.key]).map(ev => ev.key),
            ket: p.ket || '',
            nama_pelatih: p.namaPelatih || '',
            no_pelatih: p.noPelatih || ''
        };
    }
    function pesertaSer(p) { return JSON.stringify(localToRow(p)); }

    function hasilSer(p, ev) {
        const w = p.hasil ? p.hasil[ev] : null;
        const st = (p.statusHasil && p.statusHasil[ev]) || null;
        const k = (p.ketHasil && p.ketHasil[ev]) || '';
        const waktu = (w === null || w === undefined || w === '' || isNaN(Number(w))) ? null : Math.round(Number(w));
        if (waktu === null && !st && !k) return null;
        return JSON.stringify({ peserta_id: p.id, ev_key: ev, waktu_ms: waktu, status: st, ket: k });
    }
    function collectHasil() {
        const m = new Map();
        dataPeserta.forEach(p => {
            const evs = new Set([...Object.keys(p.hasil || {}), ...Object.keys(p.statusHasil || {}), ...Object.keys(p.ketHasil || {})]);
            evs.forEach(ev => { const s = hasilSer(p, ev); if (s) m.set(p.id + '|' + ev, s); });
        });
        return m;
    }
    function applyHasilRow(p, r) {
        if (!p.hasil) p.hasil = {};
        if (!p.statusHasil) p.statusHasil = {};
        if (!p.ketHasil) p.ketHasil = {};
        if (r.waktu_ms === null || r.waktu_ms === undefined) delete p.hasil[r.ev_key]; else p.hasil[r.ev_key] = Number(r.waktu_ms);
        if (r.status) p.statusHasil[r.ev_key] = r.status; else delete p.statusHasil[r.ev_key];
        if (r.ket) p.ketHasil[r.ev_key] = r.ket; else delete p.ketHasil[r.ev_key];
    }
    // Kolom tambahan (migrasi-v2.sql). Hanya dikirim kalau kolomnya sudah ada di database.
    function hasKegiatanV2() { return !!kegiatan && ('catatan_form' in kegiatan); }
    function kegSetting(key, def) { return (kegiatan && kegiatan[key] !== undefined && kegiatan[key] !== null) ? kegiatan[key] : def; }
    function collectKegiatan() {
        const v2 = hasKegiatanV2() ? {
            kota: val('inpKota'),
            catatan_form: (document.getElementById('inpNoteForm') || {}).value || '',
            tampil_seed: !!(document.getElementById('chkTampilSeed') || {}).checked,
            tampil_ket: !!(document.getElementById('chkTampilKet') || {}).checked
        } : {};
        const overrides = readHeatOverridesLocal();
        const extra = hasManualHeatOverridesCol() ? { manual_heat_overrides: overrides } : {};
        return JSON.stringify({
            ...v2,
            ...extra,
            nama: globalNamaKegiatan,
            harga_per_nomor: Math.max(0, Math.round(globalHarga) || 0),
            jumlah_lintasan: getLanes(),
            jam_mulai: getJamMulai(),
            durasi_25m_menit: getDurasi(),
            titimangsa: resultMeta.titimangsa || '',
            referee: resultMeta.referee || '',
            mvp_scheme: val('bsPointScheme') || '5-3-2-1',
            pendaftaran_dibuka: !!kegiatan.pendaftaran_dibuka
        });
    }
    function clubRowToLocal(c) {
        return { id: c.id, namaClub: c.nama_club, official: c.official, wa: formatWa(c.wa), waOriginal: c.wa,
                 username: c.email, createdAt: c.created_at, locked: !!c.locked };
    }
    function rebuildSnapshots() {
        snapPeserta = new Map(dataPeserta.map(p => [p.id, pesertaSer(p)]));
        snapHasil = canReadHasil() ? collectHasil() : new Map();
        snapKegiatan = isAdmin() ? collectKegiatan() : '';
    }

    function applyKegiatanToUI() {
        const k = kegiatan;
        COMP_YEAR = parseInt(k.comp_year) || COMP_YEAR;
        globalNamaKegiatan = k.nama || globalNamaKegiatan;
        globalHarga = Number(k.harga_per_nomor) || 0;
        resultMeta = { titimangsa: k.titimangsa || '', referee: k.referee || '' };
        setVal('inpNamaKegiatan', globalNamaKegiatan);
        setVal('inpHarga', globalHarga);
        setVal('inpTitimangsa', resultMeta.titimangsa);
        setVal('inpReferee', resultMeta.referee);
        setVal('inpLanes', k.jumlah_lintasan || 8);
        setVal('inpJamMulai', String(k.jam_mulai || '08:00').slice(0, 5));
        setVal('inpDurasiGlobal', Number(k.durasi_25m_menit) || 3);
        setVal('bsPointScheme', k.mvp_scheme || '5-3-2-1');
        if (!val('bsPointScheme')) setVal('bsPointScheme', '5-3-2-1');
        const chk = document.getElementById('chkPendaftaranDibuka');
        if (chk) chk.checked = !!k.pendaftaran_dibuka;
        setVal('inpKota', k.kota || '');
        setVal('inpNoteForm', k.catatan_form || '');
        const cs = document.getElementById('chkTampilSeed'); if (cs) cs.checked = kegSetting('tampil_seed', true) !== false;
        const ck = document.getElementById('chkTampilKet'); if (ck) ck.checked = kegSetting('tampil_ket', true) !== false;
        const v2 = hasKegiatanV2();
        const mw = document.getElementById('migrasiWarn'); if (mw) mw.style.display = v2 ? 'none' : 'block';
        ['inpKota', 'inpNoteForm', 'chkTampilSeed', 'chkTampilKet'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = !v2; });
        hydrateHeatOverridesFromKegiatan();
        updateGlobalTitle();
        renderFormNote();
    }

    function defaultCustomEvents() {
        const list = []; let c = 101;
        EVENTS.forEach(ev => {
            if (c % 2 === 0) c++;
            list.push({ title: `${c}`, evKey: ev.key, jk: 'L' }); c++;
            if (c % 2 !== 0) c++;
            list.push({ title: `${c}`, evKey: ev.key, jk: 'P' }); c++;
        });
        return list;
    }

    async function fetchAll(makeQuery) {
        const size = 1000; let from = 0; const out = [];
        while (true) {
            const { data, error } = await makeQuery().range(from, from + size - 1);
            if (error) throw error;
            out.push(...(data || []));
            if (!data || data.length < size) break;
            from += size;
        }
        return out;
    }

    async function loadAll() {
        const { data: kegs, error: eK } = await sb.from('kegiatan').select('*').eq('aktif', true).order('created_at', { ascending: false }).limit(1);
        if (eK) throw eK;
        if (!kegs || !kegs.length) throw new Error('Belum ada kegiatan aktif di database (tabel kegiatan kosong). Jalankan schema.sql dulu.');
        kegiatan = kegs[0];
        applyKegiatanToUI();

        const nomor = await fetchAll(() => sb.from('nomor_lomba').select('*').eq('kegiatan_id', kegiatan.id).order('nomor'));
        customEvents = nomor.map(r => ({ id: r.id, title: String(r.nomor), evKey: r.ev_key, jk: r.jk }));
        if (customEvents.length === 0 && isAdmin()) await saveNomorLomba(defaultCustomEvents());
        customEventsSaved = cloneEvents(customEvents);

        const mat = await fetchAll(() => sb.from('matriks_group').select('*').eq('kegiatan_id', kegiatan.id));
        if (mat.length === 0) {
            groupEventMatrix = createPresetMatrix();
            if (isAdmin()) await saveMatrix();
        } else {
            groupEventMatrix = createDefaultMatrix();
            GROUP_LIST.forEach(g => EVENTS.forEach(ev => { groupEventMatrix[g][ev.key] = false; }));
            mat.forEach(m => {
                if (!groupEventMatrix[m.group_label]) groupEventMatrix[m.group_label] = {};
                groupEventMatrix[m.group_label][m.ev_key] = !!m.dibuka;
            });
        }

        const rows = await fetchAll(() => sb.from('peserta').select('*').eq('kegiatan_id', kegiatan.id).order('created_at').order('id'));
        dataPeserta = rows.map(rowToLocal);

        if (canReadHasil()) {
            const hs = await fetchAll(() => sb.from('hasil')
                .select('peserta_id,ev_key,waktu_ms,status,ket,peserta!inner(kegiatan_id)')
                .eq('peserta.kegiatan_id', kegiatan.id).order('peserta_id').order('ev_key'));
            const byId = new Map(dataPeserta.map(p => [p.id, p]));
            hs.forEach(h => { const p = byId.get(h.peserta_id); if (p) applyHasilRow(p, h); });
        }

        const cl = await fetchAll(() => sb.from('club').select('*').order('created_at'));
        clubs = cl.map(clubRowToLocal);
        selectedRows.clear();
        rebuildSnapshots();
    }

    async function saveNomorLomba(list) {
        const rows = list.map(ev => ({ kegiatan_id: kegiatan.id, nomor: parseInt(ev.title), ev_key: ev.evKey, jk: ev.jk }));
        if (rows.some(r => !r.nomor)) throw new Error('Ada nomor event yang kosong.');
        const dupNum = rows.find((r, i) => rows.findIndex(x => x.nomor === r.nomor) !== i);
        if (dupNum) throw new Error('Nomor ' + dupNum.nomor + ' dipakai lebih dari sekali.');
        const dupEv = rows.find((r, i) => rows.findIndex(x => x.ev_key === r.ev_key && x.jk === r.jk) !== i);
        if (dupEv) throw new Error(`${getAutoDescription(dupEv.ev_key, dupEv.jk)} muncul lebih dari sekali.`);

        const { data: old, error: e0 } = await sb.from('nomor_lomba').select('*').eq('kegiatan_id', kegiatan.id);
        if (e0) throw e0;
        const { error: e1 } = await sb.from('nomor_lomba').delete().eq('kegiatan_id', kegiatan.id);
        if (e1) throw e1;
        const { data: ins, error: e2 } = await sb.from('nomor_lomba').insert(rows).select('*');
        if (e2) {
            if (old && old.length) await sb.from('nomor_lomba').insert(old);   // kembalikan susunan lama
            throw e2;
        }
        customEvents = (ins || []).slice().sort((a, b) => a.nomor - b.nomor)
            .map(r => ({ id: r.id, title: String(r.nomor), evKey: r.ev_key, jk: r.jk }));
        customEventsSaved = cloneEvents(customEvents);
    }

    // ---------- SIMPAN (SINKRON) ----------
    let toastHideTimer = null;
    function showToast(msg, type, ms) {
        const t = document.getElementById('saveToast');
        if (!t) return;
        t.textContent = msg;
        t.classList.remove('error', 'pending');
        if (type) t.classList.add(type);
        t.classList.add('show');
        clearTimeout(toastHideTimer);
        if (ms !== 0) toastHideTimer = setTimeout(() => t.classList.remove('show'), ms || 1500);
    }
    function setSyncState(state, msg) {
        const prev = syncState;
        syncState = state;
        if (state === 'error') showToast('⚠️ Belum tersimpan: ' + (msg || '') + ' — mencoba lagi...', 'error', 0);
        else if (state === 'ok') showToast(prev === 'error' ? '✅ Tersambung lagi, data tersimpan' : '☁️ Tersimpan', null, 1500);
    }

    function saveData() {
        if (!kegiatan || !currentUser || isStaffCetak()) return;   // admin cetak: hanya baca, tidak ada yang disimpan
        if (window.manualHeatOverrides && typeof window.manualHeatOverrides === 'object') {
            writeHeatOverridesLocal(window.manualHeatOverrides);
        }
        isDirty = true;
        clearTimeout(syncTimer);
        syncTimer = setTimeout(syncNow, 600);
        if (syncState !== 'error') syncState = 'pending';
    }
    window.onTampilKolomChange = function() {
        if (kegiatan && hasKegiatanV2()) {
            kegiatan.tampil_seed = document.getElementById('chkTampilSeed').checked;
            kegiatan.tampil_ket = document.getElementById('chkTampilKet').checked;
        }
        saveData();
    };
    function renderFormNote() {
        const box = document.getElementById('formNoteBox');
        if (!box) return;
        const note = (currentUser?.role === 'admin' && document.getElementById('inpNoteForm'))
            ? document.getElementById('inpNoteForm').value : kegSetting('catatan_form', '');
        document.getElementById('formNoteText').textContent = note || '';
        box.style.display = (note && note.trim()) ? 'block' : 'none';
    }
    function saveResultMeta() {
        resultMeta.titimangsa = val('inpTitimangsa');
        resultMeta.referee = val('inpReferee');
        saveData();
    }

    async function syncNow() {
        clearTimeout(syncTimer); syncTimer = null;
        if (!kegiatan || !currentUser || isStaffCetak()) return;
        if (syncing) { syncAgain = true; return; }
        syncing = true;
        let failed = null;
        try {
            await syncPeserta();
            if (isAdmin()) { await syncHasil(); await syncKegiatan(); }
        } catch (e) { failed = e; }
        syncing = false;
        if (failed) {
            console.error(failed);
            setSyncState('error', translateAuthError(failed));
            syncTimer = setTimeout(syncNow, 5000);
            return;
        }
        if (syncAgain) { syncAgain = false; return syncNow(); }
        isDirty = false;
        if (rejectedInSync) { rejectedInSync = false; syncState = 'ok'; }
        else setSyncState('ok');
    }
    async function flushSync() {
        while (syncing) await sleep(150);
        await syncNow();
        while (syncing) await sleep(150);
    }

    async function syncPeserta() {
        const cur = new Map(dataPeserta.map(p => [p.id, pesertaSer(p)]));

        const deletes = [...snapPeserta.keys()].filter(id => !cur.has(id));
        for (const ids of chunks(deletes, 100)) {
            const { data, error } = await sb.from('peserta').delete().in('id', ids).select('id');
            if (error) throw error;
            const gone = new Set((data || []).map(r => r.id));
            ids.forEach(id => snapPeserta.delete(id));
            const refused = ids.filter(id => !gone.has(id));
            if (refused.length) await restorePeserta(refused, 'Atlet tidak bisa dihapus (pendaftaran dikunci/ditutup).');
        }

        const ups = [];
        cur.forEach((s, id) => { if (snapPeserta.get(id) !== s) ups.push([id, s]); });
        for (const part of chunks(ups, 200)) {
            const { error } = await sb.from('peserta').upsert(part.map(([, s]) => JSON.parse(s)));
            if (!error) { part.forEach(([id, s]) => snapPeserta.set(id, s)); continue; }
            if (isNetworkError(error)) throw error;
            // Satu baris ditolak server -> kirim satu per satu supaya baris lain tetap tersimpan
            for (const [id, s] of part) {
                const { error: e1 } = await sb.from('peserta').upsert(JSON.parse(s));
                if (!e1) { snapPeserta.set(id, s); continue; }
                if (isNetworkError(e1)) throw e1;
                await restorePeserta([id], e1.message);
            }
        }
    }

    // Kembalikan baris ke versi server setelah ditolak (mis. nomor tidak dibuka untuk group, club dikunci)
    async function restorePeserta(ids, reason) {
        const { data, error } = await sb.from('peserta').select('*').in('id', ids);
        if (error) throw error;
        const found = new Map((data || []).map(r => [r.id, r]));
        ids.forEach(id => {
            const i = idxById(id);
            const r = found.get(id);
            if (r) {
                const fresh = rowToLocal(r);
                if (i >= 0) {
                    const old = dataPeserta[i];
                    fresh.hasil = old.hasil; fresh.statusHasil = old.statusHasil; fresh.ketHasil = old.ketHasil;
                    dataPeserta[i] = fresh;
                } else dataPeserta.push(fresh);
                snapPeserta.set(id, pesertaSer(fresh));
            } else {
                if (i >= 0) dataPeserta.splice(i, 1);
                snapPeserta.delete(id);
                selectedRows.delete(id);
            }
        });
        rejectedInSync = true;
        showToast('⚠️ Ditolak server: ' + reason, 'error', 6000);
        scheduleRerender(true);
    }

    async function syncHasil() {
        const cur = collectHasil();
        const curP = new Set([...cur.keys()].map(k => k.split('|')[0]));

        const byP = new Map();
        [...snapHasil.keys()].filter(k => !cur.has(k)).forEach(k => {
            const [pid, ev] = k.split('|');
            if (!byP.has(pid)) byP.set(pid, []);
            byP.get(pid).push(ev);
        });
        const wholeP = [];
        for (const [pid, evs] of byP) {
            if (!curP.has(pid)) { wholeP.push(pid); continue; }
            const { error } = await sb.from('hasil').delete().eq('peserta_id', pid).in('ev_key', evs);
            if (error) throw error;
            evs.forEach(ev => snapHasil.delete(pid + '|' + ev));
        }
        for (const ids of chunks(wholeP, 100)) {
            const { error } = await sb.from('hasil').delete().in('peserta_id', ids);
            if (error) throw error;
            ids.forEach(pid => byP.get(pid).forEach(ev => snapHasil.delete(pid + '|' + ev)));
        }

        const ups = [];
        cur.forEach((s, k) => { if (snapHasil.get(k) !== s) ups.push([k, s]); });
        for (const part of chunks(ups, 300)) {
            const { error } = await sb.from('hasil').upsert(part.map(([, s]) => JSON.parse(s)), { onConflict: 'peserta_id,ev_key' });
            if (!error) { part.forEach(([k, s]) => snapHasil.set(k, s)); continue; }
            if (isNetworkError(error)) throw error;
            for (const [k, s] of part) {
                const { error: e1 } = await sb.from('hasil').upsert(JSON.parse(s), { onConflict: 'peserta_id,ev_key' });
                if (e1 && isNetworkError(e1)) throw e1;
                if (e1) { rejectedInSync = true; showToast('⚠️ Hasil ditolak server: ' + e1.message, 'error', 6000); }
                snapHasil.set(k, s);   // jangan diulang terus-menerus
            }
        }
    }

    async function syncKegiatan() {
        const s = collectKegiatan();
        if (s === snapKegiatan) return;
        const { error } = await sb.from('kegiatan').update(JSON.parse(s)).eq('id', kegiatan.id);
        if (error) throw error;
        snapKegiatan = s;
        Object.assign(kegiatan, JSON.parse(s));
    }

    // ---------- REALTIME (perubahan dari perangkat lain) ----------
    function subscribeRealtime() {
        if (!kegiatan) return;
        if (rtChannel) { try { sb.removeChannel(rtChannel); } catch (e) {} }
        const flt = 'kegiatan_id=eq.' + kegiatan.id;
        rtChannel = sb.channel('swimapp-' + kegiatan.id)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'peserta', filter: flt }, onPesertaChange)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'peserta', filter: flt }, onPesertaChange)
            .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'peserta' }, onPesertaChange);
        if (canReadHasil()) rtChannel = rtChannel.on('postgres_changes', { event: '*', schema: 'public', table: 'hasil' }, onHasilChange);
        rtChannel.subscribe();
    }

    function onPesertaChange(payload) {
        if (payload.eventType === 'DELETE') {
            const id = payload.old && payload.old.id;
            const i = idxById(id);
            if (i < 0) return;
            if (pesertaSer(dataPeserta[i]) !== snapPeserta.get(id)) return;   // ada perubahan lokal yang belum tersimpan
            dataPeserta.splice(i, 1);
            snapPeserta.delete(id);
            selectedRows.delete(id);
            scheduleRerender();
            return;
        }
        const r = payload.new;
        if (!r || r.kegiatan_id !== kegiatan.id) return;
        const incoming = rowToLocal(r);
        const incomingSer = pesertaSer(incoming);
        const i = idxById(r.id);
        if (i >= 0) {
            const local = dataPeserta[i];
            const localSer = pesertaSer(local);
            if (localSer !== snapPeserta.get(r.id)) return;   // perubahan lokal menang sampai tersimpan
            if (localSer === incomingSer) { snapPeserta.set(r.id, incomingSer); return; }
            const keep = { hasil: local.hasil, statusHasil: local.statusHasil, ketHasil: local.ketHasil };
            Object.assign(local, incoming, keep);
        } else {
            dataPeserta.push(incoming);
        }
        snapPeserta.set(r.id, incomingSer);
        scheduleRerender();
    }

    function onHasilChange(payload) {
        const r = payload.eventType === 'DELETE' ? payload.old : payload.new;
        if (!r || !r.peserta_id) return;
        const i = idxById(r.peserta_id);
        if (i < 0) return;
        const p = dataPeserta[i];
        const k = r.peserta_id + '|' + r.ev_key;
        if ((hasilSer(p, r.ev_key) || null) !== (snapHasil.get(k) || null)) return;
        if (payload.eventType === 'DELETE') {
            applyHasilRow(p, { ev_key: r.ev_key, waktu_ms: null, status: null, ket: '' });
            snapHasil.delete(k);
        } else {
            applyHasilRow(p, r);
            const s = hasilSer(p, r.ev_key);
            if (s) snapHasil.set(k, s); else snapHasil.delete(k);
        }
        scheduleRerender();
    }

    let rerenderTimer = null, rerenderPending = false;
    function scheduleRerender(now) {
        clearTimeout(rerenderTimer);
        rerenderTimer = setTimeout(doRerender, now ? 0 : 300);
    }
    function doRerender() {
        const active = document.querySelector('.sheet-tab.active')?.dataset.sheet;
        if (!active || active === 'timer') return;   // jangan ganggu operator timer
        const view = document.getElementById('view-' + active);
        const ae = document.activeElement;
        if (ae && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ae.tagName) && view && view.contains(ae)) { rerenderPending = true; return; }
        rerenderPending = false;
        if (active === 'form') renderTable();
        else if (active === 'bukuacara') renderBukuAcara();
        else if (active === 'startinglist') renderStartinglist();
        else if (active === 'result') renderResult();
        else if (active === 'sertifikat') renderSertifikat();
        else if (active === 'bestswimmer') renderBestSwimmer();
        else if (active === 'dashboard') renderClubAccounts();
    }
    document.addEventListener('focusout', () => { if (rerenderPending) setTimeout(doRerender, 80); });

    // ---------- SETELAH LOGIN ----------
    // Baris staff (admin pendaftar / cetak). Kalau tabel admin_staff belum dibuat -> dianggap bukan staff,
    // jadi login admin & club tidak terpengaruh.
    async function fetchStaffRow(uid) {
        const { data, error } = await sb.from('admin_staff').select('*').eq('user_id', uid).maybeSingle();
        if (error) {
            if (error.code === 'PGRST205' || error.code === '42P01' || error.status === 404 || /admin_staff/i.test(error.message || '')) return null;
            throw error;
        }
        return data;
    }
    async function bootAfterLogin(user) {
        if (!user) return;
        setBootStatus('⏳ Memuat data dari server...');
        try {
            const { data: adm, error: eA } = await sb.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
            if (eA) throw eA;
            const stf = adm ? null : await fetchStaffRow(user.id);
            if (stf) {
                const tabs = staffTabsFor(stf.level, stf.tab_akses);
                if (!stf.aktif || !tabs.length) {
                    await sb.auth.signOut();
                    currentUser = null;
                    showLoginOverlay();
                    showLoginError(!stf.aktif ? '❌ Akun ini dinonaktifkan oleh super admin.' : '❌ Akun ini belum diberi akses tab. Hubungi super admin.');
                    return;
                }
                currentUser = { role: 'staff', level: stf.level, tabs, nama: stf.nama || '', id: user.id, email: user.email };
            } else if (adm) {
                currentUser = { role: 'admin', id: user.id, email: user.email };
            } else {
                const { data: c, error: eC } = await sb.from('club').select('*').eq('id', user.id).maybeSingle();
                if (eC) throw eC;
                if (!c) {
                    await sb.auth.signOut();
                    currentUser = null;
                    showLoginOverlay();
                    showLoginError('❌ Akun ini belum terdaftar sebagai club maupun admin. Hubungi panitia.');
                    return;
                }
                currentUser = { role: 'club', id: user.id, clubId: c.id, namaClub: c.nama_club, official: c.official, email: user.email };
            }
            await loadAll();
            hideAllPasswords();
            hideLoginOverlay();
            applyRoleUI();
            subscribeRealtime();
            if (typeof initTarifBox === 'function') initTarifBox();
            if (typeof initStartinglist === 'function') initStartinglist();
        } catch (e) {
            console.error(e);
            currentUser = null;
            showLoginOverlay();
            showLoginError('❌ Gagal memuat data: ' + translateAuthError(e));
        } finally {
            setBootStatus('');
        }
    }
