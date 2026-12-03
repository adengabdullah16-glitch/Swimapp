// Swimapp - Helper: group, matriks, biaya, nomor, estimasi waktu
    // ============================================================
    // HITUNG GROUP
    // ============================================================
    function hitungGrup(tahun) {
        if (!tahun) return null;
        const y = parseInt(tahun);
        if (!y || y < 1900 || y > COMP_YEAR) return null;
        const usia = COMP_YEAR - y;
        if (usia < 0) return null;
        if (usia <= 5)  return { kode:'GROUP 6B', usia };
        if (usia <= 7)  return { kode:'GROUP 6A', usia };
        if (usia <= 9)  return { kode:'GROUP 5',  usia };
        if (usia <= 11) return { kode:'GROUP 4',  usia };
        if (usia <= 13) return { kode:'GROUP 3',  usia };
        if (usia <= 15) return { kode:'GROUP 2',  usia };
        if (usia <= 19) return { kode:'GROUP 1',  usia };
        return { kode:'SENIOR', usia };
    }
    // Nama TAMPILAN group. Kode di sistem & database tetap 'GROUP 6B'/'GROUP 6A'.
    const GROUP_DISPLAY = { 'GROUP 6B': 'GROUP 6+', 'GROUP 6A': 'GROUP 6' };
    function groupName(code) { return GROUP_DISPLAY[code] || code || ''; }
    function getGroupLabel(p) {
        const g = hitungGrup(p.tahun);
        return g ? g.kode : 'TANPA-GROUP';
    }
    function hasValidTahun(p) {
        return !!(p.tahun && parseInt(p.tahun) >= 1900 && parseInt(p.tahun) <= COMP_YEAR);
    }

    // ============================================================
    // MATRIKS GROUP × EVENT
    // ============================================================
    function createDefaultMatrix() {
        const m = {};
        GROUP_LIST.forEach(g => {
            m[g] = {};
            EVENTS.forEach(ev => { m[g][ev.key] = true; });
        });
        m['TANPA-GROUP'] = {};
        EVENTS.forEach(ev => { m['TANPA-GROUP'][ev.key] = false; });
        return m;
    }
    function createPresetMatrix() {
        const m = {};
        const nomorDasar = ['kbgb25', 'kbgd25', 'fins25', 'gb25'];
        const nomorUmum = ['gb25','gb50','gb100','gd25','gd50','gd100','gpg25','gpg50','gpg100','gkp25','gkp50','gkp100','im100','im200'];
        ['GROUP 6B','GROUP 6A'].forEach(g => {
            m[g] = {};
            EVENTS.forEach(ev => { m[g][ev.key] = nomorDasar.includes(ev.key); });
        });
        ['GROUP 5','GROUP 4','GROUP 3','GROUP 2','GROUP 1'].forEach(g => {
            m[g] = {};
            EVENTS.forEach(ev => { m[g][ev.key] = nomorUmum.includes(ev.key); });
        });
        m['SENIOR'] = {};
        EVENTS.forEach(ev => { m['SENIOR'][ev.key] = false; });
        m['TANPA-GROUP'] = {};
        EVENTS.forEach(ev => { m['TANPA-GROUP'][ev.key] = false; });
        return m;
    }
    function loadMatrix() {
        if (!groupEventMatrix) groupEventMatrix = createPresetMatrix();
    }
    async function saveMatrix() {
        if (!kegiatan || currentUser?.role !== 'admin') return false;
        const rows = [];
        GROUP_LIST.forEach(g => EVENTS.forEach(ev => rows.push({
            kegiatan_id: kegiatan.id, group_label: g, ev_key: ev.key,
            dibuka: !!(groupEventMatrix[g] && groupEventMatrix[g][ev.key])
        })));
        const { error } = await sb.from('matriks_group').upsert(rows, { onConflict: 'kegiatan_id,group_label,ev_key' });
        if (error) { console.error(error); showToast('⚠️ Gagal menyimpan matriks: ' + error.message, 'error', 5000); return false; }
        return true;
    }
    function isEventAllowedForGroup(groupLabel, evKey) {
        if (!groupEventMatrix) return true;
        const g = groupEventMatrix[groupLabel];
        if (!g) return false;
        return !!g[evKey];
    }
    function isEventAllowedForPeserta(p, evKey) {
        return isEventAllowedForGroup(getGroupLabel(p), evKey);
    }

    // ============================================================
    // HELPER: BIAYA, NOMOR, FORMAT
    // ============================================================
    // ====================================================
    // STEP 2: FUNGSI HARGA BERTINGKAT (DIPERBARUI)
    // ====================================================
    function hitungBiayaRaw(p) {
        let count = 0;
        EVENTS.forEach(ev => { if (p[ev.key]) count++; });
        
        if (count === 0) return 0;
        if (count === 1) return 100000;
        if (count === 2) return 150000;
        
        // Jika 3 nomor atau lebih: 225.000 + (sisa nomor x 75.000)
        return 225000 + ((count - 3) * 75000);
    }
    // ====================================================

    function hitungNomorRaw(p) {
        let count = 0;
        EVENTS.forEach(ev => { if (p[ev.key]) count++; });
        return count;
    }
    function formatRupiah(angka) { return angka > 0 ? 'Rp ' + angka.toLocaleString('id-ID') : '-'; }
    // Waktu disimpan sebagai MILIDETIK (angka). formatHasil(35120) -> "00:35.120"
    function formatHasil(ms) {
        if (ms === null || ms === undefined || ms === '' || isNaN(Number(ms))) return '';
        return formatTimerWaktu(Number(ms));
    }
    // Tampilan saat operator mengetik digit: "003512" -> "00:35.12"
    function formatDigits(val) {
        let raw = String(val || '').replace(/\D/g, '').slice(0, 7);
        if (raw.length < 3) return raw;
        const mm = raw.substring(0, 2), ss = raw.substring(2, 4), mmm = raw.substring(4);
        return mmm.length ? `${mm}:${ss}.${mmm}` : `${mm}:${ss}`;
    }
    // Digit mmssmmm -> milidetik. "003512" = 00:35.120, "0105120" = 01:05.120
    function digitsToMs(val) {
        const d = String(val || '').replace(/\D/g, '').slice(0, 7);
        if (d.length < 3) return null;
        const mm = parseInt(d.substring(0, 2)) || 0;
        const ss = parseInt(d.substring(2, 4)) || 0;
        const frac = (d.substring(4) + '000').substring(0, 3);
        return (mm * 60 + ss) * 1000 + (parseInt(frac) || 0);
    }
    // Isi sel Excel / teks -> milidetik. Menerima "00:35.120", "0:35.12", "003512", atau angka waktu Excel.
    function parseTimeInput(v) {
        if (v === null || v === undefined || v === '') return null;
        if (typeof v === 'number') return (v > 0 && v < 1) ? Math.round(v * 86400000) : null;
        const s = String(v).trim();
        if (!s) return null;
        const m = s.match(/^(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
        if (m) return (parseInt(m[1]) * 60 + parseInt(m[2])) * 1000 + parseInt((m[3] || '0').padEnd(3, '0'));
        const d = s.replace(/\D/g, '');
        return d.length >= 6 ? digitsToMs(d) : null;
    }
    function formatTimerWaktu(ms) {
        const m = Math.floor(ms / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        const mmm = Math.floor(ms % 1000);
        return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(mmm).padStart(3,'0')}`;
    }
    function getLaneOrder(numLanes) {
        let order = [];
        let mid = numLanes / 2;
        if (numLanes % 2 !== 0) mid = Math.ceil(numLanes / 2);
        order.push(mid);
        for (let i = 1; i <= numLanes; i++) {
            if (mid + i <= numLanes) order.push(mid + i);
            if (mid - i >= 1) order.push(mid - i);
        }
        return order;
    }
    function distributeAthletesToHeats(pList, lanesCount) {
        const byGroup = {};
        pList.forEach(p => {
            const gLabel = getGroupLabel(p);
            if (!byGroup[gLabel]) byGroup[gLabel] = [];
            byGroup[gLabel].push(p);
        });
        const sortedGroups = Object.keys(byGroup).sort((a, b) => (GROUP_ORDER[a] || 99) - (GROUP_ORDER[b] || 99));
        const allHeats = [];
        sortedGroups.forEach(groupLabel => {
            const groupAthletes = byGroup[groupLabel];
            const byClub = {};
            groupAthletes.forEach(p => {
                const klub = (p.klub || '-').trim().toUpperCase();
                if (!byClub[klub]) byClub[klub] = [];
                byClub[klub].push(p);
            });
            const clubKeys = Object.keys(byClub).sort((a, b) => byClub[b].length - byClub[a].length);
            let spreadList = [];
            let maxPerClub = clubKeys.reduce((max, c) => Math.max(max, byClub[c].length), 0);
            for (let i = 0; i < maxPerClub; i++) {
                clubKeys.forEach(c => { if (byClub[c][i]) spreadList.push(byClub[c][i]); });
            }
            const groupHeats = [];
            for (let i = 0; i < spreadList.length; i += lanesCount) {
                groupHeats.push(spreadList.slice(i, i + lanesCount));
            }
            groupHeats.forEach(h => {
                h.__groupLabel = groupLabel;
                allHeats.push(h);
            });
        });
        return allHeats;
    }

    // ============================================================
    // v16.2: ESTIMASI WAKTU GLOBAL
    // ============================================================
    function getEstimasiMenit(evKey) {
        const durasiEl = document.getElementById('inpDurasiGlobal');
        const durasi25 = durasiEl ? (parseFloat(durasiEl.value) || 3) : 3; // Default 3 menit
        let multiplier = 1;
        if (evKey === 'gb50' || evKey === 'gd50' || evKey === 'gpg50' || evKey === 'gkp50') multiplier = 2;
        else if (evKey === 'gb100' || evKey === 'gd100' || evKey === 'gpg100' || evKey === 'gkp100' || evKey === 'im100') multiplier = 4;
        else if (evKey === 'im200') multiplier = 8;
        return durasi25 * multiplier;
    }

    function formatJamMulai(jamStr, totalMenitOffset) {
        if (!jamStr) return '-';
        const parts = jamStr.split(':');
        if (parts.length < 2) return '-';
        const startMin = parseInt(parts[0]) * 60 + parseInt(parts[1]);
        const endMin = startMin + Math.round(totalMenitOffset);
        const eh = Math.floor(endMin / 60) % 24;
        const em = endMin % 60;
        return `${String(eh).padStart(2, '0')}.${String(em).padStart(2, '0')}`;
    }

    function getAutoDescription(evKey, jk) {
        const ev = EVENTS.find(e => e.key === evKey);
        if (!ev) return '';
        const gender = jk === 'L' ? 'Putra' : 'Putri';
        let cleanName = ev.fullName.replace(/^\d+\s*Meter\s*/i, '');
        return `${cleanName} ${gender}`;
    }
    function esc(v) {
        if (!v) return '';
        return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function formatWa(val) {
        let s = String(val || '').replace(/\D/g, '');
        if (s.startsWith('0')) s = '62' + s.substring(1);
        return s;
    }
