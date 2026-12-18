// Swimapp - Anti-clash heat distribution & manual Buku Acara overrides
window.manualHeatOverrides = window.manualHeatOverrides || {}; // { [evKey]: { [heatNum]: { [lane]: athleteId } } }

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
    return String((p && p.klub) || '').trim().toUpperCase().replace(/\s+/g, ' ');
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

    return heats;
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
