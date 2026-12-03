// Swimapp - Sertifikat dan MVP
    // ============================================================
    // SERTIFIKAT
    // ============================================================
    window.onSertSearchChange = function() {
        document.getElementById('sertMode').value = 'search';
        renderSertifikat();
    };
    window.onSertModeChange = function() { renderSertifikat(); };

    window.renderSertifikat = function() {
        const container = document.getElementById('sertifikatContainer');
        if (!container) return;
        const mode = document.getElementById('sertMode').value;
        let matched = [];

        if (mode === 'search') {
            const keyword = (document.getElementById('sertSearchNama').value || '').trim().toLowerCase();
            if (!keyword) { container.innerHTML = '<div class="sert-empty">Ketik nama atlet pada kolom pencarian untuk menampilkan sertifikat.</div>'; return; }
            matched = dataPeserta.filter(p => (p.nama || '').toLowerCase().includes(keyword));
            if (matched.length === 0) { container.innerHTML = '<div class="sert-empty">Atlet tidak ditemukan. Coba kata kunci lain.</div>'; return; }
        } else if (mode === 'all') {
            matched = dataPeserta.filter(p => p.nama && p.nama.trim() !== '');
            if (matched.length === 0) { container.innerHTML = '<div class="sert-empty">Belum ada data peserta.</div>'; return; }
        } else if (mode === 'filtered') {
            const fGroup = document.getElementById('sertFilterGroup').value.toUpperCase();
            const fGender = document.getElementById('sertFilterGender').value;
            matched = dataPeserta.filter(p => {
                if (!p.nama || !p.nama.trim()) return false;
                const pGroup = getGroupLabel(p);
                if (fGroup !== 'ALL' && pGroup !== fGroup) return false;
                if (fGender !== 'ALL' && p.jk !== fGender) return false;
                return true;
            });
            if (matched.length === 0) { container.innerHTML = '<div class="sert-empty">Tidak ada peserta sesuai filter.</div>'; return; }
        }

        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
        let html = '';

        matched.forEach((p, pageIdx) => {
            const eventDiikuti = sortedEvents.filter(ev => p[ev.evKey] === true && p.jk === ev.jk);
            let rowsHtml = '';
            if (eventDiikuti.length === 0) {
                rowsHtml = '<tr><td colspan="4" style="text-align:center; color:#94a3b8; font-style:italic;">Tidak ada nomor yang diikuti.</td></tr>';
            } else {
                eventDiikuti.forEach((ev, i) => {
                    let waktu = '-';
                    if (p.hasil && p.hasil[ev.evKey] != null) waktu = formatHasil(p.hasil[ev.evKey]);
                    let ket = '';
                    if (p.statusHasil && p.statusHasil[ev.evKey]) ket = p.statusHasil[ev.evKey];
                    else if (p.ketHasil && p.ketHasil[ev.evKey]) ket = p.ketHasil[ev.evKey];
                    const autoDesc = getAutoDescription(ev.evKey, ev.jk);
                    const fullEventTitle = `${ev.title} - ${autoDesc}`;
                    rowsHtml += `<tr>
                        <td class="c">${i + 1}</td>
                        <td>${esc(fullEventTitle.toUpperCase())}</td>
                        <td class="c">${waktu !== '-' ? waktu : '<span style="color:#94a3b8;">-</span>'}</td>
                        <td style="font-size:10px; color:#475569; text-align:center;">${ket ? esc(ket) : ''}</td>
                    </tr>`;
                });
            }

            const pageLabel = (mode !== 'search') ? `<div style="position:absolute; bottom:6px; right:14px; font-size:9px; color:#94a3b8; font-weight:700;">${pageIdx + 1} / ${matched.length}</div>` : '';
            const gLabel = getGroupLabel(p);
            const ageInfo = hitungGrup(p.tahun);
            const groupStr = gLabel === 'TANPA-GROUP' ? '-' : groupName(gLabel);
            const ageStr = ageInfo ? `${ageInfo.usia} th` : '-';
            const titimangsaHtml = resultMeta.titimangsa ? `<div class="sert-titimangsa">${esc(resultMeta.titimangsa)}</div>` : '';
            const groupBadgeHtml = `<div class="group-badge">${esc(groupStr)} • ${ageStr}</div>`;

            html += `
            <div class="sertifikat-sheet">
                <div class="sert-header">
                    <h1>${esc(globalNamaKegiatan)}</h1>
                    <h2>SERTIFIKAT PESERTA</h2>
                    ${titimangsaHtml}
                </div>
                <div class="sert-athlete">
                    <div class="info">
                        <div class="label">Diberikan kepada:</div>
                        <div class="name">${esc(p.nama)}</div>
                        <div class="club">${esc(p.klub || '-')}</div>
                    </div>
                    <div class="right">
                        <span>L/P: ${p.jk === 'L' ? 'PUTRA' : (p.jk === 'P' ? 'PUTRI' : '-')}</span>
                    </div>
                    ${groupBadgeHtml}
                </div>
                <div class="sert-events-title">Nomor yang Diikuti & Catatan Waktu</div>
                <div class="sert-events-wrap">
                    <table class="sert-table">
                        <colgroup>
                            <col style="width:40px"><col><col style="width:120px"><col style="width:130px">
                        </colgroup>
                        <thead><tr><th class="c">NO</th><th>NOMOR EVENT</th><th class="c">CATATAN WAKTU</th><th class="c">KETERANGAN</th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
                <div class="sert-footer">
                    <div class="ttd">
                        <div class="space-sign"></div>
                        <div class="line">${resultMeta.referee || '....................'}</div>
                    </div>
                </div>
                ${pageLabel}
            </div>`;
        });
        container.innerHTML = html;
    };
    // ============================================================
    // MVP / PERENANG TERBAIK
    // ============================================================
    function hitungMVPData() {
        const fGroup = document.getElementById('bsFilterGroup').value.toUpperCase();
        const fGender = document.getElementById('bsFilterGender').value;
        const scheme = document.getElementById('bsPointScheme').value;
        const pointsMap = {};
        scheme.split('-').forEach((p, idx) => { pointsMap[idx + 1] = parseInt(p); });

        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
        const athleteStats = {};

        sortedEvents.forEach(evConfig => {
            const participants = [];
            dataPeserta.forEach(p => {
                if (!p[evConfig.evKey] || p.jk !== evConfig.jk) return;
                if (!hasValidTahun(p)) return;
                const status = p.statusHasil && p.statusHasil[evConfig.evKey] ? p.statusHasil[evConfig.evKey] : '';
                if (status) return;
                const w = p.hasil ? p.hasil[evConfig.evKey] : null;
                if (w === null || w === undefined || isNaN(Number(w))) return;
                participants.push({ p, timeMs: Number(w) });
            });
            if (participants.length === 0) return;
            participants.sort((a, b) => a.timeMs - b.timeMs);

            const byGroup = {};
            participants.forEach(item => {
                const g = getGroupLabel(item.p);
                if (!byGroup[g]) byGroup[g] = [];
                byGroup[g].push(item);
            });

            Object.keys(byGroup).forEach(groupLabel => {
                byGroup[groupLabel].forEach((item, idx) => {
                    const p = item.p;
                    if (fGroup !== 'ALL' && groupLabel !== fGroup) return;
                    if (fGender !== 'ALL' && evConfig.jk !== fGender) return;
                    const key = `${(p.nama||'').trim().toUpperCase()}|${(p.klub||'').trim().toUpperCase()}`;
                    if (!athleteStats[key]) {
                        athleteStats[key] = {
                            nama: p.nama || '', klub: p.klub || '',
                            group: groupLabel, jk: evConfig.jk,
                            totalPoin: 0, juara1: 0, juara2: 0, juara3: 0,
                            jumlahNomor: 0, totalWaktu: 0
                        };
                    }
                    const stat = athleteStats[key];
                    stat.totalPoin += pointsMap[idx + 1] || 0;
                    stat.jumlahNomor++;
                    stat.totalWaktu += item.timeMs;
                    if (idx + 1 === 1) stat.juara1++;
                    else if (idx + 1 === 2) stat.juara2++;
                    else if (idx + 1 === 3) stat.juara3++;
                });
            });
        });

        const groups = {};
        Object.values(athleteStats).forEach(stat => {
            const gKey = `${stat.group}|${stat.jk}`;
            if (!groups[gKey]) groups[gKey] = [];
            groups[gKey].push(stat);
        });

        const sortedGroupKeys = Object.keys(groups).sort((a, b) => {
            const [gA, jkA] = a.split('|');
            const [gB, jkB] = b.split('|');
            const jOrder = (GROUP_ORDER[gA] || 99) - (GROUP_ORDER[gB] || 99);
            if (jOrder !== 0) return jOrder;
            return jkA === 'L' ? -1 : 1;
        });

        sortedGroupKeys.forEach(gKey => {
            groups[gKey].sort((a, b) => {
                if (b.totalPoin !== a.totalPoin) return b.totalPoin - a.totalPoin;
                if (b.juara1 !== a.juara1) return b.juara1 - a.juara1;
                const avgA = a.jumlahNomor > 0 ? a.totalWaktu / a.jumlahNomor : 999999;
                const avgB = b.jumlahNomor > 0 ? b.totalWaktu / b.jumlahNomor : 999999;
                return avgA - avgB;
            });
        });

        return { groups, sortedGroupKeys, scheme };
    }

    window.renderBestSwimmer = function() {
        const container = document.getElementById('bestSwimmerContainer');
        if (!container) return;
        const { groups, sortedGroupKeys, scheme } = hitungMVPData();

        if (sortedGroupKeys.length === 0) {
            container.innerHTML = '<div class="bs-empty">Belum ada catatan waktu (status OK) yang bisa dihitung. Isi hasil di Buku Acara terlebih dahulu.</div>';
            return;
        }

        let totalAtlet = 0, totalNomor = 0;
        sortedGroupKeys.forEach(gKey => { groups[gKey].forEach(s => { totalAtlet++; totalNomor += s.jumlahNomor; }); });

        let html = `<div class="result-header-title" style="color:#111827;">🏆 PERENANG TERBAIK (MVP) - ${esc(globalNamaKegiatan.toUpperCase())}</div>`;

        html += `<div class="bs-summary">
            <div class="bs-summary-item"><div class="num">${totalAtlet}</div><div class="label">Atlet Dinilai</div></div>
            <div class="bs-summary-item"><div class="num">${totalNomor}</div><div class="label">Total Nomor</div></div>
            <div class="bs-summary-item"><div class="num">${sortedGroupKeys.length}</div><div class="label">Kategori Group</div></div>
            <div class="bs-summary-item"><div class="num">${scheme}</div><div class="label">Skema Poin</div></div>
        </div>`;

        sortedGroupKeys.forEach(gKey => {
            const [groupLabel, jk] = gKey.split('|');
            const group = groups[gKey];
            const mvp = group[0];
            const genderLabel = jk === 'L' ? 'PUTRA' : 'PUTRI';

            html += `<div class="bs-card">
                <div class="bs-card-header">
                    <div class="bs-card-title">🏅 ${groupName(groupLabel)} - ${genderLabel}</div>
                    <div class="bs-mvp-badge">MVP</div>
                </div>
                <div class="bs-mvp-main">
                    <div class="bs-mvp-trophy">🏆</div>
                    <div class="bs-mvp-info">
                        <div class="bs-mvp-name">${esc((mvp.nama || '').toUpperCase())}</div>
                        <div class="bs-mvp-club">${esc((mvp.klub || '-').toUpperCase())}</div>
                        <div class="bs-mvp-meta">🥇 ${mvp.juara1} • 🥈 ${mvp.juara2} • 🥉 ${mvp.juara3} • ${mvp.jumlahNomor} nomor</div>
                    </div>
                    <div class="bs-mvp-points">
                        <div class="num">${mvp.totalPoin}</div>
                        <div class="label">Poin</div>
                    </div>
                </div>
                <table class="bs-table">
                    <thead><tr>
                        <th style="width:40px;">Rank</th>
                        <th>Nama Atlet</th>
                        <th>Klub / Sekolah</th>
                        <th style="width:50px;">🥇</th>
                        <th style="width:50px;">🥈</th>
                        <th style="width:50px;">🥉</th>
                        <th style="width:60px;">Nomor</th>
                        <th style="width:80px;">Total Poin</th>
                    </tr></thead><tbody>`;

            group.forEach((stat, idx) => {
                const rankClass = idx === 0 ? 'rank-1' : (idx === 1 ? 'rank-2' : (idx === 2 ? 'rank-3' : ''));
                html += `<tr class="${rankClass}">
                    <td class="rank-col">${idx + 1}</td>
                    <td class="name">${esc((stat.nama || '').toUpperCase())}</td>
                    <td class="club">${esc((stat.klub || '-').toUpperCase())}</td>
                    <td>${stat.juara1}</td>
                    <td>${stat.juara2}</td>
                    <td>${stat.juara3}</td>
                    <td>${stat.jumlahNomor}</td>
                    <td class="points">${stat.totalPoin}</td>
                </tr>`;
            });
            html += `</tbody></table></div>`;
        });

        html += `<div style="text-align:right; font-size:11px; color:#6b7280; margin-top:20px; font-style:italic;">
            * Perhitungan: poin per ranking per nomor event (per GROUP). Tie-breaker: Juara 1 → rata-rata waktu. Status DQ/DNS/DNF tidak dihitung.
        </div>`;

        container.innerHTML = html;
    };

    document.getElementById('bsPointScheme').addEventListener('change', function() { saveData(); });

