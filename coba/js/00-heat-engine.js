// Swimapp - Anti-clash heat distribution & manual Buku Acara overrides (v2)
//
// Format override (per acara, kunci = "<evKey>_<jk>"):
//   window.manualHeatOverrides[key] = {
//       lanes:  8,                       // jumlah lintasan saat disimpan
//       heats:  [ { 1: 'idAtlet', 4: 'idAtlet', ... }, ... ],   // SUSUNAN LENGKAP semua heat
//       labels: [ 'KU 1', 'KU 1', ... ], // label group tiap heat
//       excluded: [ 'idAtlet', ... ]     // atlet yang sengaja dikeluarkan dari heat
//   }
// Begitu satu acara diedit, seluruh susunan heat-nya disimpan (snapshot), jadi
// penambahan/penghapusan atlet sesudahnya tidak menggeser atlet lain.
window.manualHeatOverrides = window.manualHeatOverrides || {};

const MANUAL_HEAT_STORAGE_KEY = 'swimapp_manualHeatOverrides_v1';

// ---------- Persistensi ----------
window.loadManualHeatOverrides = function() {
    try {
        const raw = localStorage.getItem(MANUAL_HEAT_STORAGE_KEY);
        if (!raw) return;
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') window.manualHeatOverrides = obj;
    } catch (e) { /* abaikan */ }
};

window.persistManualHeatOverrides = function() {
    try {
        localStorage.setItem(MANUAL_HEAT_STORAGE_KEY, JSON.stringify(window.manualHeatOverrides || {}));
    } catch (e) { /* abaikan */ }
};

// Untuk digabung ke saveData()/load data utama aplikasi (mis. Supabase / file JSON):
window.getManualHeatOverridesForSave = function() {
    return JSON.parse(JSON.stringify(window.manualHeatOverrides || {}));
};
window.setManualHeatOverridesFromSave = function(obj) {
    if (obj && typeof obj === 'object') {
        window.manualHeatOverrides = obj;
        window.persistManualHeatOverrides();
    }
};

window.loadManualHeatOverrides();

// ---------- Urutan lintasan ----------
if (typeof window.getLaneOrder !== 'function') {
    window.getLaneOrder = function(lanesCount) {
        const count = parseInt(lanesCount, 10) || 8;
        const order = [];
        const mid = Math.ceil(count / 2);
        let left = mid;
        let right = mid + 1;
        while (order.length < count) {
            if (left >= 1) order.push(left--);
            if (order.length < count && right <= count) order.push(right++);
        }
        return order;
    };
}

function normalizeClubKey(p) {
    return String((p && p.klub) || '')
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function countHeatClashes(heats) {
    let clashes = 0;
    heats.forEach(heat => {
        const seen = {};
        heat.forEach(p => {
            const k = normalizeClubKey(p);
            if (!k) return;
            seen[k] = (seen[k] || 0) + 1;
            if (seen[k] > 1) clashes++;
        });
    });
    return clashes;
}

function refineHeatsAntiClash(heats, maxIterations = 80) {
    if (!Array.isArray(heats) || heats.length < 2) return heats;
    let bestClashes = countHeatClashes(heats);
    if (bestClashes === 0) return heats;

    for (let iter = 0; iter < maxIterations; iter++) {
        let improved = false;

        for (let h1 = 0; h1 < heats.length; h1++) {
            for (let i = 0; i < heats[h1].length; i++) {
                for (let h2 = h1 + 1; h2 < heats.length; h2++) {
                    for (let j = 0; j < heats[h2].length; j++) {
                        const a = heats[h1][i];
                        const b = heats[h2][j];
                        if (normalizeClubKey(a) === normalizeClubKey(b)) continue;

                        heats[h1][i] = b;
                        heats[h2][j] = a;

                        const nextClashes = countHeatClashes(heats);
                        if (nextClashes < bestClashes) {
                            bestClashes = nextClashes;
                            improved = true;
                            if (bestClashes === 0) return heats;
                        } else {
                            heats[h1][i] = a;
                            heats[h2][j] = b;
                        }
                    }
                }
            }
        }

        if (!improved) break;
    }

    return heats;
}

function distributeGroupAntiClash(list, lanesCount) {
    if (!list.length) return [];
    const heatCount = Math.max(1, Math.ceil(list.length / lanesCount));
    const heats = Array.from({ length: heatCount }, () => []);
    const clubCountsPerHeat = Array.from({ length: heatCount }, () => ({}));

    const byClub = {};
    list.forEach((p, idx) => {
        const key = normalizeClubKey(p) || `__NO_CLUB_${idx}`;
        if (!byClub[key]) byClub[key] = [];
        byClub[key].push(p);
    });
    const orderedClubs = Object.values(byClub).sort((a, b) => b.length - a.length);

    const queue = [];
    const maxLen = Math.max(...orderedClubs.map(g => g.length));
    for (let i = 0; i < maxLen; i++) {
        orderedClubs.forEach(g => { if (g[i]) queue.push(g[i]); });
    }

    queue.forEach(p => {
        const clubKey = normalizeClubKey(p);
        let bestIdx = -1;
        let bestScore = Infinity;

        for (let h = 0; h < heatCount; h++) {
            if (heats[h].length >= lanesCount) continue;
            const clash = clubKey ? (clubCountsPerHeat[h][clubKey] || 0) : 0;
            const score = clash * 1000 + heats[h].length * 10 + h;
            if (score < bestScore) {
                bestScore = score;
                bestIdx = h;
            }
        }

        if (bestIdx === -1) {
            heats.push([p]);
            const extra = {};
            if (clubKey) extra[clubKey] = 1;
            clubCountsPerHeat.push(extra);
        } else {
            heats[bestIdx].push(p);
            if (clubKey) clubCountsPerHeat[bestIdx][clubKey] = (clubCountsPerHeat[bestIdx][clubKey] || 0) + 1;
        }
    });

    return refineHeatsAntiClash(heats);
}

window.distributeAthletesToHeats = function(athletes, lanesCount) {
    const count = parseInt(lanesCount, 10) || 8;
    const byGroup = {};
    athletes.forEach(p => {
        const g = typeof getGroupLabel === 'function' ? getGroupLabel(p) : 'ALL';
        if (!byGroup[g]) byGroup[g] = [];
        byGroup[g].push(p);
    });

    const groupOrder = typeof GROUP_ORDER === 'object' && GROUP_ORDER ? GROUP_ORDER : {};
    const groups = Object.keys(byGroup).sort((a, b) => (groupOrder[a] || 99) - (groupOrder[b] || 99));
    const result = [];

    groups.forEach(g => {
        const chunks = distributeGroupAntiClash(byGroup[g], count);
        chunks.forEach(chunk => {
            chunk.__groupLabel = g;
            result.push(chunk);
        });
    });

    return result;
};

// ---------- Override manual ----------
window.eventOverrideKey = function(evConfig) {
    return `${evConfig.evKey}_${evConfig.jk}`;
};

// Susunan akhir (otomatis + override). Mengembalikan { heatMaps, labels }.
function buildHeatLayout(key, autoHeats, count) {
    const laneOrder = window.getLaneOrder(count);

    const autoMaps = autoHeats.map(chunk => {
        const m = {};
        for (let idx = 0; idx < chunk.length; idx++) m[laneOrder[idx]] = chunk[idx];
        return m;
    });
    const autoLabels = autoHeats.map(c => c.__groupLabel || '');

    const snap = window.manualHeatOverrides && window.manualHeatOverrides[key];
    if (!snap || !Array.isArray(snap.heats)) return { heatMaps: autoMaps, labels: autoLabels };

    // Hanya atlet yang MASIH peserta sah acara ini yang boleh muncul.
    const pool = {};
    autoHeats.forEach(c => c.forEach(p => { pool[String(p.id)] = p; }));

    const placed = {};
    const maps = [];
    const labels = [];

    snap.heats.forEach((laneMap, hIdx) => {
        const m = {};
        Object.keys(laneMap || {}).forEach(lStr => {
            const lane = parseInt(lStr, 10);
            if (!(lane >= 1 && lane <= count)) return;
            const id = String(laneMap[lStr] == null ? '' : laneMap[lStr]);
            if (!id || !pool[id] || placed[id]) return;
            m[lane] = pool[id];
            placed[id] = true;
        });
        maps.push(m);
        labels.push((snap.labels && snap.labels[hIdx]) || '');
    });

    // Atlet baru / atlet yang lintasannya kini tidak ada -> taruh di slot kosong terbaik.
    // Atlet yang sengaja dikeluarkan operator (excluded) tidak dimasukkan lagi.
    const excluded = {};
    (snap.excluded || []).forEach(id => { excluded[String(id)] = true; });
    const unplaced = [];
    autoHeats.forEach(c => c.forEach(p => {
        const id = String(p.id);
        if (!placed[id] && !excluded[id]) unplaced.push(p);
    }));

    unplaced.forEach(p => {
        const label = typeof getGroupLabel === 'function' ? getGroupLabel(p) : '';
        const club = normalizeClubKey(p);
        let best = null;

        maps.forEach((m, hIdx) => {
            const freeLane = laneOrder.find(l => !m[l]);
            if (!freeLane) return;
            let clash = 0;
            if (club) laneOrder.forEach(l => { if (m[l] && normalizeClubKey(m[l]) === club) clash++; });
            const score = (labels[hIdx] === label ? 0 : 10000) + clash * 100 + hIdx;
            if (!best || score < best.score) best = { score, hIdx, lane: freeLane };
        });

        if (best) {
            maps[best.hIdx][best.lane] = p;
        } else {
            maps.push({ [laneOrder[0]]: p });
            labels.push(label);
        }
    });

    // Buang heat yang sudah kosong total.
    const outMaps = [];
    const outLabels = [];
    maps.forEach((m, i) => {
        if (Object.keys(m).length) { outMaps.push(m); outLabels.push(labels[i]); }
    });

    return { heatMaps: outMaps, labels: outLabels };
}

// Kompatibel dengan pemanggil lama: mengembalikan hanya heatMaps.
window.applyManualHeatOverrides = function(key, heats, lanesCount) {
    const count = parseInt(lanesCount, 10) || 8;
    return buildHeatLayout(key, heats, count).heatMaps;
};

// Satu-satunya sumber susunan heat. Dipakai Buku Acara, Edit Acara, dan Timer
// supaya nomor heat selalu sama di semua tab.
window.getEventHeatMaps = function(evConfig, lanesCount) {
    const count = parseInt(lanesCount, 10) || 8;
    const validData = (typeof dataPeserta !== 'undefined' ? dataPeserta : [])
        .filter(p => p && p.nama && p.nama.trim() !== '' && hasValidTahun(p));
    const participants = validData.filter(p => p[evConfig.evKey] && p.jk === evConfig.jk);
    const autoHeats = window.distributeAthletesToHeats(participants, count);
    const { heatMaps, labels } = buildHeatLayout(window.eventOverrideKey(evConfig), autoHeats, count);

    const laneOrder = window.getLaneOrder(count);
    const heats = heatMaps.map((m, i) => {
        const arr = [];
        laneOrder.forEach(l => { if (m[l]) arr.push(m[l]); });
        arr.__groupLabel = labels[i] || '';
        return arr;
    });
    return { heats, heatMaps, labels, participants };
};

// Simpan susunan lengkap hasil edit manual.
// `participants` = semua atlet sah acara ini; yang tidak punya lintasan dicatat
// sebagai excluded (sengaja dikeluarkan) agar tidak otomatis masuk lagi.
window.saveHeatLayoutOverride = function(evConfig, heatMaps, labels, lanesCount, participants) {
    const count = parseInt(lanesCount, 10) || 8;
    const heats = [];
    const outLabels = [];
    const placed = {};
    heatMaps.forEach((m, i) => {
        const laneMap = {};
        let any = false;
        for (let lane = 1; lane <= count; lane++) {
            if (m && m[lane]) { laneMap[lane] = m[lane].id; placed[String(m[lane].id)] = true; any = true; }
        }
        if (any) { heats.push(laneMap); outLabels.push((labels && labels[i]) || ''); }
    });
    const excluded = (participants || [])
        .filter(p => !placed[String(p.id)])
        .map(p => p.id);
    window.manualHeatOverrides = window.manualHeatOverrides || {};
    window.manualHeatOverrides[window.eventOverrideKey(evConfig)] = { lanes: count, heats, labels: outLabels, excluded };
    window.persistManualHeatOverrides();
};

window.clearHeatLayoutOverride = function(evConfig) {
    if (window.manualHeatOverrides) delete window.manualHeatOverrides[window.eventOverrideKey(evConfig)];
    window.persistManualHeatOverrides();
};

window.hasHeatLayoutOverride = function(evConfig) {
    return !!(window.manualHeatOverrides && window.manualHeatOverrides[window.eventOverrideKey(evConfig)]);
};

window.findEventClubClashes = function(heatMaps, lanesCount) {
    const count = parseInt(lanesCount, 10) || 8;
    const clashes = [];
    heatMaps.forEach((assignMap, hIdx) => {
        const byClub = {};
        for (let lane = 1; lane <= count; lane++) {
            const p = assignMap && assignMap[lane];
            if (!p) continue;
            const key = normalizeClubKey(p);
            if (!key) continue;
            if (!byClub[key]) byClub[key] = [];
            byClub[key].push({ lane, athlete: p });
        }
        Object.keys(byClub).forEach(key => {
            if (byClub[key].length > 1) {
                clashes.push({
                    heatNum: hIdx + 1,
                    club: byClub[key][0].athlete.klub || key,
                    items: byClub[key]
                });
            }
        });
    });
    return clashes;
};
