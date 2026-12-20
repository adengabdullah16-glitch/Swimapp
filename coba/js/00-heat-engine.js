// Swimapp - Anti-clash heat distribution & manual Buku Acara overrides
window.manualHeatOverrides = window.manualHeatOverrides || {}; // { [evKey]: { [heatNum]: { [lane]: athleteId } } }

function heatOverrideStorageKey() {
    const kegId = (typeof kegiatan !== 'undefined' && kegiatan && kegiatan.id) ? kegiatan.id : 'default';
    return 'swimapp_heat_overrides_' + kegId;
}

window.loadManualHeatOverrides = function(fromDbValue) {
    let parsed = null;
    if (fromDbValue && typeof fromDbValue === 'object' && !Array.isArray(fromDbValue)) {
        parsed = fromDbValue;
    } else if (typeof fromDbValue === 'string' && fromDbValue.trim()) {
        try { parsed = JSON.parse(fromDbValue); } catch (e) { parsed = null; }
    }
    if (!parsed) {
        try {
            const raw = localStorage.getItem(heatOverrideStorageKey());
            if (raw) parsed = JSON.parse(raw);
        } catch (e) { parsed = null; }
    }
    const clean = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    window.manualHeatOverrides = clean;
    try { localStorage.setItem(heatOverrideStorageKey(), JSON.stringify(clean)); } catch (e) {}
    return clean;
};

window.setManualHeatOverride = function(evKey, heatNum, lane, athleteId, persist = true) {
    if (!evKey || !heatNum || !lane) return;
    const store = window.loadManualHeatOverrides(window.manualHeatOverrides);
    if (!store[evKey]) store[evKey] = {};
    if (!store[evKey][heatNum]) store[evKey][heatNum] = {};

    if (athleteId === null || athleteId === undefined || athleteId === '') {
        delete store[evKey][heatNum][lane];
        if (!Object.keys(store[evKey][heatNum]).length) delete store[evKey][heatNum];
        if (!Object.keys(store[evKey]).length) delete store[evKey];
    } else {
        store[evKey][heatNum][lane] = athleteId;
    }

    window.manualHeatOverrides = store;
    try { localStorage.setItem(heatOverrideStorageKey(), JSON.stringify(store)); } catch (e) {}
    if (persist && typeof saveData === 'function') saveData();
};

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

window.applyManualHeatOverrides = function(evKey, heats, lanesCount) {
    const count = parseInt(lanesCount, 10) || 8;
    const evMap = window.manualHeatOverrides && window.manualHeatOverrides[evKey];
    const laneOrder = window.getLaneOrder(count);

    const maps = heats.map(chunk => {
        const assignMap = {};
        for (let idx = 0; idx < chunk.length; idx++) assignMap[laneOrder[idx]] = chunk[idx];
        return assignMap;
    });

    if (!evMap || typeof dataPeserta === 'undefined') return maps;

    Object.keys(evMap).forEach(hStr => {
        const hIdx = parseInt(hStr, 10) - 1;
        if (hIdx < 0) return;
        while (maps.length <= hIdx) maps.push({});

        const laneMap = evMap[hStr] || {};
        Object.keys(laneMap).forEach(lStr => {
            const lane = parseInt(lStr, 10);
            if (lane < 1 || lane > count) return;
            const athleteId = laneMap[lStr];
            if (athleteId === null || athleteId === '') {
                delete maps[hIdx][lane];
            } else {
                const found = dataPeserta.find(p => String(p.id) === String(athleteId));
                if (found) maps[hIdx][lane] = found;
            }
        });
    });

    return maps;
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
