// Swimapp - Buku acara dan rekap result
    // ============================================================
    // BUKU ACARA v16.3 — EDIT ACARA: 2 DROPDOWN + PENCARIAN
    // Susunan heat diambil dari window.getEventHeatMaps (file anti-clash),
    // sehingga Buku Acara, Edit Acara, dan Timer selalu sama.
    // ============================================================
    let _editAcara = { ev: null, lanes: 8, heatMaps: [], labels: [], participants: [], unplaced: [], slots: [] };

    function findEventByRef(ref) {
        const r = String(ref);
        return (customEvents || []).find(e => `${e.evKey}_${e.jk}` === r) || null;
    }

    function buildEditAcaraState(evConfig, lanesCount) {
        const { heatMaps, labels, participants } = window.getEventHeatMaps(evConfig, lanesCount);
        const placed = {};
        const slots = [];
        heatMaps.forEach((assignMap, hIdx) => {
            const heatNum = hIdx + 1;
            for (let lane = 1; lane <= lanesCount; lane++) {
                const p = assignMap && assignMap[lane];
                if (p) placed[String(p.id)] = true;
                slots.push({
                    key: `${heatNum}:${lane}`,
                    heatNum,
                    lane,
                    athlete: p || null,
                    isEmpty: !p
                });
            }
        });
        const unplaced = participants.filter(p => !placed[String(p.id)]);
        return { ev: evConfig, lanes: lanesCount, heatMaps, labels, participants, unplaced, slots };
    }

    function parseSlotKey(k) {
        if (String(k).startsWith('u:')) return { u: true, id: String(k).slice(2) };
        const parts = String(k).split(':');
        return { u: false, h: parseInt(parts[0], 10) - 1, l: parseInt(parts[1], 10) };
    }

    // Simulasi pemindahan/penukaran. Mengembalikan heatMaps baru, atau null jika tidak valid.
    function applyMoveToMaps(state, srcKey, dstKey) {
        const src = parseSlotKey(srcKey);
        const dst = parseSlotKey(dstKey);
        if (dst.u) return null;
        const maps = state.heatMaps.map(m => Object.assign({}, m));
        if (!maps[dst.h]) return null;
        let srcAth;
        if (src.u) srcAth = state.unplaced.find(p => String(p.id) === src.id);
        else srcAth = maps[src.h] && maps[src.h][src.l];
        if (!srcAth) return null;
        if (!src.u && src.h === dst.h && src.l === dst.l) return null;
        const dstAth = maps[dst.h][dst.l];
        maps[dst.h][dst.l] = srcAth;
        if (!src.u) {
            if (dstAth) maps[src.h][src.l] = dstAth;
            else delete maps[src.h][src.l];
        }
        return maps;
    }

    function slotPosText(s) { return `H${s.heatNum}·Ln${s.lane}`; }

    function slotAthleteLabel(s) {
        const nama = (s.athlete.nama || '').toUpperCase();
        const klub = (s.athlete.klub || '-').toUpperCase();
        return `${nama} (${klub})`;
    }

    function matchSlotQuery(s, q) {
        if (!q) return true;
        const nama = (s.athlete ? s.athlete.nama || '' : '').toUpperCase();
        const klub = (s.athlete ? s.athlete.klub || '' : '').toUpperCase();
        const pos = s.heatNum ? `H${s.heatNum} HEAT ${s.heatNum} LN ${s.lane} LINTASAN ${s.lane}` : '';
        const extra = s.isEmpty ? ' KOSONG EMPTY' : '';
        return nama.includes(q) || klub.includes(q) || (pos + extra).includes(q);
    }

    function renderEditAcaraDropdowns() {
        const srcSelect = document.getElementById('editAcaraSource');
        const dstSelect = document.getElementById('editAcaraTarget');
        if (!srcSelect || !dstSelect) return;

        const qs = String(document.getElementById('editAcaraSearch')?.value || '').trim().toUpperCase();
        const qd = String(document.getElementById('editAcaraSearchTarget')?.value || '').trim().toUpperCase();
        const prevSrc = srcSelect.value;
        const prevDst = dstSelect.value;

        // ---- Dropdown 1: atlet asal ----
        const filledSlots = _editAcara.slots.filter(s => !s.isEmpty && matchSlotQuery(s, qs));
        const unplacedItems = _editAcara.unplaced.filter(p => {
            if (!qs) return true;
            return (p.nama || '').toUpperCase().includes(qs) || (p.klub || '').toUpperCase().includes(qs) || 'BELUM TANPA LINTASAN'.includes(qs);
        });

        let srcHtml = '';
        if (filledSlots.length) {
            srcHtml += filledSlots.map(s => `<option value="${s.key}">${esc(slotAthleteLabel(s))} — ${slotPosText(s)}</option>`).join('');
        }
        if (unplacedItems.length) {
            srcHtml += `<optgroup label="Belum punya lintasan">` + unplacedItems.map(p => {
                const nama = (p.nama || '').toUpperCase();
                const klub = (p.klub || '-').toUpperCase();
                return `<option value="u:${esc(String(p.id))}">${esc(nama)} (${esc(klub)}) — tanpa lintasan</option>`;
            }).join('') + `</optgroup>`;
        }
        srcSelect.innerHTML = srcHtml || '<option value="">-- Atlet tidak ditemukan --</option>';
        if (prevSrc && [...srcSelect.options].some(o => o.value === prevSrc)) srcSelect.value = prevSrc;

        // ---- Dropdown 2: atlet tujuan (swap) atau lintasan kosong ----
        const activeSrcKey = srcSelect.value;
        const targetSlots = _editAcara.slots.filter(s => s.key !== activeSrcKey && matchSlotQuery(s, qd));

        const athleteTargets = targetSlots.filter(s => !s.isEmpty)
            .map(s => `<option value="${s.key}">⇄ Tukar: ${esc(slotAthleteLabel(s))} — ${slotPosText(s)}</option>`);
        const emptyTargets = targetSlots.filter(s => s.isEmpty)
            .map(s => `<option value="${s.key}">◻ Kosong: H${s.heatNum} · Lintasan ${s.lane}</option>`);

        dstSelect.innerHTML = [...athleteTargets, ...emptyTargets].join('') || '<option value="">-- Tidak ada target --</option>';
        if (prevDst && [...dstSelect.options].some(o => o.value === prevDst)) dstSelect.value = prevDst;

        const btnClear = document.getElementById('btnEditAcaraClear');
        if (btnClear) btnClear.disabled = !srcSelect.value || String(srcSelect.value).startsWith('u:');

        updateEditAcaraPreview();
    }

    function updateEditAcaraPreview() {
        const box = document.getElementById('editAcaraPreview');
        const btn = document.getElementById('btnEditAcaraSwap');
        if (!box) return;
        const srcVal = document.getElementById('editAcaraSource')?.value;
        const dstVal = document.getElementById('editAcaraTarget')?.value;
        const lanes = _editAcara.lanes;

        const before = window.findEventClubClashes(_editAcara.heatMaps, lanes).length;
        const maps = srcVal && dstVal ? applyMoveToMaps(_editAcara, srcVal, dstVal) : null;
        if (btn) btn.disabled = !maps;

        if (!maps) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }

        const afterList = window.findEventClubClashes(maps, lanes);
        const after = afterList.length;
        let color = '#334155', bg = '#f1f5f9', border = '#cbd5e1', text;
        if (after === 0 && before === 0) { color = '#065f46'; bg = '#ecfdf5'; border = '#a7f3d0'; text = '✅ Setelah swap: tetap tidak ada bentrok klub.'; }
        else if (after === 0) { color = '#065f46'; bg = '#ecfdf5'; border = '#a7f3d0'; text = `✅ Setelah swap: bentrok klub ${before} → 0.`; }
        else if (after > before) { color = '#991b1b'; bg = '#fef2f2'; border = '#fecaca'; text = `⚠️ Setelah swap bentrok klub bertambah: ${before} → ${after}. ${afterList.map(c => `Heat ${c.heatNum} (${esc(c.club)}: ${c.items.map(i => 'Ln ' + i.lane).join(', ')})`).join(' • ')}`; }
        else if (after < before) { color = '#92400e'; bg = '#fffbeb'; border = '#fde68a'; text = `Bentrok klub berkurang: ${before} → ${after}.`; }
        else { color = '#92400e'; bg = '#fffbeb'; border = '#fde68a'; text = `Bentrok klub tidak berubah: ${after}.`; }

        // peringatan beda group
        const src = parseSlotKey(srcVal), dst = parseSlotKey(dstVal);
        const warns = [];
        const labelOf = h => (_editAcara.labels[h] || '');
        const groupOf = p => (typeof getGroupLabel === 'function' ? getGroupLabel(p) : '');
        const movedToDst = src.u ? _editAcara.unplaced.find(p => String(p.id) === src.id) : _editAcara.heatMaps[src.h]?.[src.l];
        const movedToSrc = src.u ? null : _editAcara.heatMaps[dst.h]?.[dst.l];
        if (movedToDst && labelOf(dst.h) && groupOf(movedToDst) !== labelOf(dst.h)) {
            warns.push(`${esc((movedToDst.nama || '').toUpperCase())} (group ${esc(groupName(groupOf(movedToDst)))}) masuk heat group ${esc(groupName(labelOf(dst.h)))}`);
        }
        if (movedToSrc && labelOf(src.h) && groupOf(movedToSrc) !== labelOf(src.h)) {
            warns.push(`${esc((movedToSrc.nama || '').toUpperCase())} (group ${esc(groupName(groupOf(movedToSrc)))}) masuk heat group ${esc(groupName(labelOf(src.h)))}`);
        }
        const warnHtml = warns.length ? `<div style="margin-top:6px;color:#92400e;">ℹ️ Beda group: ${warns.join('; ')}.</div>` : '';
        box.style.cssText = `display:block;background:${bg};border:1px solid ${border};color:${color};padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;margin-top:4px;`;
        box.innerHTML = text + warnHtml;
    }

    window.filterEditAcaraSource = function() { renderEditAcaraDropdowns(); };
    window.renderEditAcaraDropdowns = renderEditAcaraDropdowns;
    window.updateEditAcaraPreview = updateEditAcaraPreview;

    window.openEditAcaraModal = function(ref) {
        if (!Array.isArray(customEvents) || customEvents.length === 0) return;
        const evConfig = findEventByRef(ref);
        if (!evConfig) { if (typeof showToast === 'function') showToast('Acara tidak ditemukan.', 'error', 2500); return; }
        const lanesCount = parseInt(document.getElementById('inpLanes')?.value, 10) || 8;
        _editAcara = buildEditAcaraState(evConfig, lanesCount);

        const clashes = window.findEventClubClashes(_editAcara.heatMaps, lanesCount);
        const clashHtml = clashes.length
            ? `<div style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;margin-bottom:12px;">
                ⚠️ Terdeteksi ${clashes.length} bentrok klub: ${clashes.map(c => `Heat ${c.heatNum} (${esc(c.club)}: ${c.items.map(i => 'Ln ' + i.lane).join(', ')})`).join(' • ')}
               </div>`
            : `<div style="background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;margin-bottom:12px;">
                ✅ Tidak ada bentrok klub di acara ini.
               </div>`;

        let modal = document.getElementById('modalEditAcara');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modalEditAcara';
            modal.className = 'modal-overlay';
            document.body.appendChild(modal);
        }

        const selStyle = 'padding:10px;border:1.5px solid #cbd5e1;border-radius:8px;font-weight:700;';
        const resetBtn = window.hasHeatLayoutOverride(evConfig)
            ? `<button type="button" class="cancel" onclick="resetEditAcaraToAuto()">↺ Reset ke Otomatis</button>`
            : '';

        modal.innerHTML = `
            <div class="modal-card">
                <div class="modal-head">
                    <h2>✏️ Edit Acara — ${esc(evConfig.title)}</h2>
                    <button type="button" class="modal-close" onclick="closeEditAcaraModal()">✕</button>
                </div>
                <div class="modal-body">
                    ${clashHtml}
                    <div class="dash-input-group">
                        <label>Cari Atlet Asal (Nama / Klub / Heat / Lintasan)</label>
                        <input type="text" id="editAcaraSearch" placeholder="Ketik nama atlet atau klub..." oninput="renderEditAcaraDropdowns()">
                    </div>
                    <div class="dash-input-group">
                        <label>1. Atlet Asal</label>
                        <select id="editAcaraSource" onchange="renderEditAcaraDropdowns()" style="${selStyle}"></select>
                    </div>
                    <div class="dash-input-group">
                        <label>Cari Atlet / Lintasan Tujuan</label>
                        <input type="text" id="editAcaraSearchTarget" placeholder="Nama, klub, H2, atau 'kosong'..." oninput="renderEditAcaraDropdowns()">
                    </div>
                    <div class="dash-input-group">
                        <label>2. Swap Ke Atlet / Lintasan Kosong</label>
                        <select id="editAcaraTarget" onchange="updateEditAcaraPreview()" style="${selStyle}"></select>
                    </div>
                    <div id="editAcaraPreview" style="display:none;"></div>
                </div>
                <div class="modal-actions">
                    ${resetBtn}
                    <button type="button" class="cancel" id="btnEditAcaraClear" onclick="clearEditAcaraSlot()">Kosongkan Slot Asal</button>
                    <button type="button" class="save" id="btnEditAcaraSwap" onclick="applyEditAcaraSwap()">Swap Sekarang</button>
                </div>
            </div>`;
        modal.classList.add('show');
        renderEditAcaraDropdowns();
    };

    window.closeEditAcaraModal = function() {
        const modal = document.getElementById('modalEditAcara');
        if (modal) modal.classList.remove('show');
    };

    function commitEditAcara(maps, toastMsg, toastIcon) {
        window.saveHeatLayoutOverride(_editAcara.ev, maps, _editAcara.labels, _editAcara.lanes, _editAcara.participants);
        isDirty = true;
        if (typeof saveData === 'function') saveData();
        closeEditAcaraModal();
        renderBukuAcara();
        if (typeof showToast === 'function') showToast(toastMsg, 'success', 2500);
    }

    window.applyEditAcaraSwap = function() {
        const srcVal = document.getElementById('editAcaraSource')?.value;
        const dstVal = document.getElementById('editAcaraTarget')?.value;
        if (!_editAcara.ev || !srcVal || !dstVal || srcVal === dstVal) return;
        const maps = applyMoveToMaps(_editAcara, srcVal, dstVal);
        if (!maps) return;
        commitEditAcara(maps, '✅ Swap acara berhasil disimpan.');
    };

    window.clearEditAcaraSlot = function() {
        const srcVal = document.getElementById('editAcaraSource')?.value;
        if (!_editAcara.ev || !srcVal) return;
        const src = parseSlotKey(srcVal);
        if (src.u) return;
        const maps = _editAcara.heatMaps.map(m => Object.assign({}, m));
        if (!maps[src.h] || !maps[src.h][src.l]) return;
        delete maps[src.h][src.l];
        commitEditAcara(maps, '🗑️ Atlet dikeluarkan dari slot. Bisa ditempatkan lagi lewat dropdown Atlet Asal.');
    };

    window.resetEditAcaraToAuto = async function() {
        if (!_editAcara.ev) return;
        const ok = typeof uiConfirm === 'function'
            ? await uiConfirm('Kembalikan susunan heat acara ini ke pembagian otomatis? Semua edit manual acara ini akan hilang.', '↺ Reset ke otomatis')
            : confirm('Kembalikan susunan heat ke otomatis?');
        if (!ok) return;
        window.clearHeatLayoutOverride(_editAcara.ev);
        isDirty = true;
        if (typeof saveData === 'function') saveData();
        closeEditAcaraModal();
        renderBukuAcara();
        if (typeof showToast === 'function') showToast('↺ Susunan heat dikembalikan ke otomatis.', 'success', 2500);
    };

    function renderBukuAcara() {
        const container = document.getElementById('bukuAcaraContainer');
        if (!container) return;
        const fragment = document.createDocumentFragment();

        let globalTotalMenit = 0;
        let globalTotalHeat = 0;

        const printHeaderDiv = document.createElement('div');
        printHeaderDiv.className = 'print-header';
        printHeaderDiv.innerHTML = `<h1 id="printTitleBukuAcara">${esc(globalNamaKegiatan)}</h1><h2>BUKU ACARA / HEAT SHEET</h2>`;
        fragment.appendChild(printHeaderDiv);

        const selectedGroups = getGroupFilter('filterGroup');
        const selectedHeat = document.getElementById('filterHeat').value;
        const selectedGender = document.getElementById('filterGenderBuku').value;
        const lanesCount = parseInt(document.getElementById('inpLanes').value, 10) || 8;

        const showJamHeat = document.getElementById('chkShowJamHeat') ? document.getElementById('chkShowJamHeat').checked : true;

        const hideYob = document.getElementById('chkHideYob').checked;
        const hideTeam = document.getElementById('chkHideTeam').checked;
        const hideSeed = document.getElementById('chkHideSeed').checked;
        const hideKet = document.getElementById('chkHideStatus').checked;

        const jamMulaiEl = document.getElementById('inpJamMulai');
        const jamMulaiGlobal = jamMulaiEl ? jamMulaiEl.value : '08:00';

        let validData = dataPeserta.filter(p => p.nama && p.nama.trim() !== '' && hasValidTahun(p));
        const skipped = dataPeserta.filter(p => p.nama && p.nama.trim() !== '' && !hasValidTahun(p)).length;

        if (validData.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.style.cssText = 'text-align:center; padding:50px; color:#94a3b8;';
            emptyDiv.textContent = skipped > 0 ? `Tidak ada peserta valid. (${skipped} atlet belum isi tahun lahir.)` : 'Tidak ada peserta untuk filter yang dipilih.';
            fragment.appendChild(emptyDiv);
            container.innerHTML = '';
            container.appendChild(fragment);
            const panel = document.getElementById('estimasiPanel');
            if (panel) panel.classList.remove('show');
            return;
        }

        if (skipped > 0) {
            const infoDiv = document.createElement('div');
            infoDiv.style.cssText = 'background:#fef3c7; border:1px solid #fcd34d; color:#78350f; padding:10px 14px; border-radius:8px; margin-bottom:15px; font-size:12px; font-weight:700;';
            infoDiv.textContent = `⚠️ ${skipped} atlet di-skip karena belum mengisi tahun lahir.`;
            fragment.appendChild(infoDiv);
        }

        let hasData = false;
        let shownHeat = 0, shownMenit = 0;
        let shownFirstStart = null, shownLastEnd = null, shownGap = false;
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title, 10) - parseInt(b.title));

        sortedEvents.forEach(evConfig => {
            const showEvent = selectedGender === 'ALL' || evConfig.jk === selectedGender;
            let titleShown = false;

            const { heats, heatMaps } = window.getEventHeatMaps(evConfig, lanesCount);
            if (heatMaps.length === 0) return;

            const autoDesc = getAutoDescription(evConfig.evKey, evConfig.jk);
            const eventName = `${evConfig.title} - ${autoDesc}`;
            const totalHeats = heatMaps.length;
            const estimasiMenitPerHeat = getEstimasiMenit(evConfig.evKey);

            heatMaps.forEach((assignMap, hIdx) => {
                const chunk = heats[hIdx] || [];
                const heatNum = hIdx + 1;
                const jamMulaiStr = formatJamMulai(jamMulaiGlobal, globalTotalMenit);
                const heatStartOffset = globalTotalMenit;
                globalTotalMenit += estimasiMenitPerHeat;
                globalTotalHeat++;
                if (!showEvent) return;
                if (!groupMatch(selectedGroups, chunk.__groupLabel || '')) return;
                if (selectedHeat !== 'ALL' && parseInt(selectedHeat, 10) !== heatNum) return;
                hasData = true;

                shownHeat++;
                shownMenit += estimasiMenitPerHeat;
                if (shownFirstStart === null) shownFirstStart = heatStartOffset;
                else if (heatStartOffset - shownLastEnd > 0.001) shownGap = true;
                shownLastEnd = heatStartOffset + estimasiMenitPerHeat;

                const jamHtml = showJamHeat ? `<span class="heat-text-jam">${jamMulaiStr}</span>` : '';
                const isFirstHeatForEvent = !titleShown;
                titleShown = true;
                const eventRef = `${evConfig.evKey}_${evConfig.jk}`;
                const eventTitleHtml = isFirstHeatForEvent
                    ? `<div class="heat-event-title" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                        <span>${eventName.toUpperCase()}</span>
                        <button type="button" class="btn btn-outline btn-xs no-print" onclick="openEditAcaraModal('${esc(eventRef)}')">✏️ Edit Acara</button>
                       </div>`
                    : '';

                let blockHtml = `<div class="event-block">
                    ${eventTitleHtml}
                    <div class="heat-top-bar">
                        <div class="heat-top-left">
                            <span class="heat-text-heat">HEAT ${String(heatNum).padStart(2, '0')} / ${totalHeats}</span>
                        </div>
                        <div class="heat-top-right">
                            ${jamHtml}
                        </div>
                    </div>
                    <table class="heat-table">
                    <colgroup>
                        <col style="width:40px">
                        <col style="width:30%">
                        <col style="width:80px" class="${hideYob ? 'col-print-hide' : ''}">
                        <col style="width:90px">
                        <col style="width:30%" class="${hideTeam ? 'col-print-hide' : ''}">
                        <col style="width:80px" class="${hideSeed ? 'col-print-hide' : ''}">
                        <col style="width:100px">
                        <col style="width:80px" class="${hideKet ? 'col-print-hide' : ''}">
                    </colgroup>
                    <thead><tr>
                        <th class="c">Ln</th>
                        <th>Athlete Name</th>
                        <th class="c ${hideYob ? 'col-print-hide' : ''}">YoB</th>
                        <th class="c">Group</th>
                        <th class="${hideTeam ? 'col-print-hide' : ''}">Team Name</th>
                        <th class="c ${hideSeed ? 'col-print-hide' : ''}">Seedtime</th>
                        <th class="c">Hasil</th>
                        <th class="c ${hideKet ? 'col-print-hide' : ''}">KET</th>
                    </tr></thead><tbody>`;

                for (let lane = 1; lane <= lanesCount; lane++) {
                    const p = assignMap[lane];
                    if (p) {
                        const yob = p.tahun ? String(p.tahun).trim() : '';
                        const age = yob ? (COMP_YEAR - parseInt(yob, 10)) : '';
                        const ag = groupName(getGroupLabel(p));
                        const hasilVal = p.hasil && p.hasil[evConfig.evKey] != null ? formatHasil(p.hasil[evConfig.evKey]) : '';
                        const originalIdx = p.id;
                        const statusVal = p.statusHasil && p.statusHasil[evConfig.evKey] ? p.statusHasil[evConfig.evKey] : '';
                        const seedVal = p.seed || 'NT';
                        blockHtml += `<tr>
                            <td class="c">${lane}</td>
                            <td>${esc(p.nama.toUpperCase())}</td>
                            <td class="c ${hideYob ? 'col-print-hide' : ''}">${yob} ${age !== '' ? '(' + age + ')' : ''}</td>
                            <td class="c">${ag}</td>
                            <td class="${hideTeam ? 'col-print-hide' : ''}">${esc((p.klub || '').toUpperCase())}</td>
                            <td class="c ${hideSeed ? 'col-print-hide' : ''}">${seedVal}</td>
                            <td class="c"><input type="text" class="hasil-input" data-idx="${originalIdx}" data-ev="${evConfig.evKey}" value="${hasilVal}" maxlength="9" placeholder="--:--.---"></td>
                            <td class="c ${hideKet ? 'col-print-hide' : ''}">
                                <select class="status-select ${statusVal ? statusVal.toLowerCase() : ''}" data-idx="${originalIdx}" data-ev="${evConfig.evKey}" onchange="updateStatusHasil(this)">
                                    <option value="">-</option><option value="DQ" ${statusVal === 'DQ' ? 'selected' : ''}>DQ</option><option value="DNS" ${statusVal === 'DNS' ? 'selected' : ''}>DNS</option><option value="DNF" ${statusVal === 'DNF' ? 'selected' : ''}>DNF</option>
                                </select>
                            </td>
                        </tr>`;
                    } else {
                        blockHtml += `<tr><td class="c">${lane}</td><td class="empty">&lt;Empty&gt;</td><td class="${hideYob ? 'col-print-hide' : ''}"></td><td></td><td class="${hideTeam ? 'col-print-hide' : ''}"></td><td class="${hideSeed ? 'col-print-hide' : ''}"></td><td></td><td class="${hideKet ? 'col-print-hide' : ''}"></td></tr>`;
                    }
                }
                blockHtml += `</tbody></table></div>`;
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = blockHtml;
                while (tempDiv.firstChild) fragment.appendChild(tempDiv.firstChild);
            });
        });

        if (!hasData) {
            const emptyDiv = document.createElement('div');
            emptyDiv.style.cssText = 'text-align:center; padding:50px; color:#94a3b8;';
            emptyDiv.textContent = 'Tidak ada peserta yang memenuhi kriteria filter.';
            fragment.appendChild(emptyDiv);
        }

        container.innerHTML = '';
        container.appendChild(fragment);

        const panel = document.getElementById('estimasiPanel');
        if (panel) {
            if (hasData) {
                panel.classList.add('show');
                const infoTotalHeat = document.getElementById('infoTotalHeat');
                const infoDurasi = document.getElementById('infoDurasi');
                const infoJamMulai = document.getElementById('infoJamMulai');
                const infoJamSelesai = document.getElementById('infoJamSelesai');
                const fmtMenit = v => String(Math.round(v * 10) / 10);
                const jamMulaiTampil = formatJamMulai(jamMulaiGlobal, shownFirstStart || 0);
                const jamSelesaiTampil = formatJamMulai(jamMulaiGlobal, shownLastEnd || 0);
                if (infoTotalHeat) infoTotalHeat.textContent = shownHeat;
                if (infoDurasi) infoDurasi.textContent = fmtMenit(shownMenit) + ' menit';
                if (infoJamMulai) infoJamMulai.textContent = jamMulaiTampil;
                if (infoJamSelesai) infoJamSelesai.textContent = jamSelesaiTampil;

                const note = document.getElementById('infoEstimasiNote');
                if (note) {
                    const filtered = shownHeat < globalTotalHeat;
                    if (!filtered) { note.style.display = 'none'; note.textContent = ''; }
                    else {
                        note.style.display = '';
                        note.textContent = '';
                        if (shownGap) {
                            const w = document.createElement('div');
                            w.textContent = `ℹ️ Rentang ${jamMulaiTampil}–${jamSelesaiTampil} sudah termasuk heat group/nomor lain di antaranya, jadi lebih panjang dari Total Durasi.`;
                            note.appendChild(w);
                        }
                        const t = document.createElement('div');
                        t.textContent = `Seluruh acara: ${globalTotalHeat} heat • ${fmtMenit(globalTotalMenit)} menit • selesai ${formatJamMulai(jamMulaiGlobal, globalTotalMenit)}`;
                        note.appendChild(t);
                    }
                }
            } else {
                panel.classList.remove('show');
            }
        }
    }

    const bukuAcaraEl = document.getElementById('bukuAcaraContainer');
    bukuAcaraEl.addEventListener('input', function(e) {
        if (!e.target.classList.contains('hasil-input')) return;
        e.target.value = formatDigits(e.target.value);
    });
    bukuAcaraEl.addEventListener('change', function(e) {
        if (!e.target.classList.contains('hasil-input')) return;
        const idx = idxById(e.target.dataset.idx);
        if (idx < 0) return;
        const p = dataPeserta[idx];
        const evKey = e.target.dataset.ev;
        const raw = e.target.value.replace(/\D/g, '').slice(0, 7);
        if (!p.hasil) p.hasil = {};
        if (raw.length === 0) delete p.hasil[evKey];
        else if (raw.length < 6) {
            showToast('⚠️ Ketik minimal 6 digit: menit-detik-milidetik, mis. 003512 = 00:35.12', 'error', 4000);
            e.target.value = p.hasil[evKey] != null ? formatHasil(p.hasil[evKey]) : '';
            return;
        } else p.hasil[evKey] = digitsToMs(raw);
        e.target.value = p.hasil[evKey] != null ? formatHasil(p.hasil[evKey]) : '';
        isDirty = true;
        saveData();
    });

    window.updateStatusHasil = function(el) {
        const idx = idxById(el.dataset.idx);
        if (idx < 0) return;
        const evKey = el.dataset.ev;
        const v = el.value;
        if (!dataPeserta[idx].statusHasil) dataPeserta[idx].statusHasil = {};
        if (v) dataPeserta[idx].statusHasil[evKey] = v; else delete dataPeserta[idx].statusHasil[evKey];
        el.className = 'status-select ' + (v ? v.toLowerCase() : '');
        isDirty = true;
        saveData();
    };

    window.clearAllResults = async function() {
        if (!(await uiConfirm('Hapus SEMUA catatan waktu (hasil) di database?', '🗑️ Hapus semua hasil'))) return;
        dataPeserta.forEach(p => { p.hasil = {}; p.ketHasil = {}; p.statusHasil = {}; });
        isDirty = true;
        saveData();
        renderBukuAcara(); renderResult(); renderSertifikat(); renderBestSwimmer();
        alert('Semua catatan waktu berhasil dihapus.');
    };

    // ============================================================
    // RESULT — REKAP PER GROUP
    // ============================================================
    window.populateResultEvents = function() {
        const sel = document.getElementById('resFilterEvent');
        if (!sel) return;
        let html = '<option value="ALL">SEMUA EVENT</option>';
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title, 10) - parseInt(b.title));
        sortedEvents.forEach(ev => {
            const autoDesc = getAutoDescription(ev.evKey, ev.jk);
            html += `<option value="${ev.evKey}_${ev.jk}">${ev.title} - ${autoDesc}</option>`;
        });
        const prev = sel.value;
        sel.innerHTML = html;
        if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
    };

    function renderResult() {
        const container = document.getElementById('resultContainer');
        if (!container) return;
        let htmlContainer = `<div class="result-header-title">RESULT - ${esc(globalNamaKegiatan.toUpperCase())}</div>`;

        const fEvent = document.getElementById('resFilterEvent').value;
        const fGroups = getGroupFilter('resFilterGroup');
        const fGender = document.getElementById('resFilterGender').value;
        const hideYob = document.getElementById('resChkHideYob').checked;
        const hideAG = document.getElementById('resChkHideAG').checked;
        const hideSeed = document.getElementById('resChkHideSeed').checked;
        const hideKlub = document.getElementById('resChkHideKlub').checked;

        let hasData = false;
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title, 10) - parseInt(b.title));

        sortedEvents.forEach(evConfig => {
            if (fEvent !== 'ALL' && fEvent !== `${evConfig.evKey}_${evConfig.jk}`) return;

            const participants = [];
            dataPeserta.forEach(p => {
                const hasTime = p.hasil && p.hasil[evConfig.evKey] != null;
                const hasStatus = p.statusHasil && p.statusHasil[evConfig.evKey];
                if (p[evConfig.evKey] && p.jk === evConfig.jk && (hasTime || hasStatus)) {
                    if (!hasValidTahun(p)) return;
                    const pGroup = getGroupLabel(p);
                    if (!groupMatch(fGroups, pGroup)) return;
                    if (fGender !== 'ALL' && p.jk !== fGender) return;
                    participants.push(p);
                }
            });

            if (participants.length === 0) return;
            hasData = true;

            const byGroup = {};
            participants.forEach(p => {
                const g = getGroupLabel(p);
                if (!byGroup[g]) byGroup[g] = [];
                byGroup[g].push(p);
            });

            const sortedGroups = Object.keys(byGroup).sort((a, b) => (GROUP_ORDER[a] || 99) - (GROUP_ORDER[b] || 99));

            sortedGroups.forEach(groupLabel => {
                const groupParticipants = byGroup[groupLabel];

                const statusPriority = { '': 0, 'DNF': 1, 'DNS': 2, 'DQ': 3 };
                groupParticipants.sort((a, b) => {
                    const statusA = (a.statusHasil && a.statusHasil[evConfig.evKey]) || '';
                    const statusB = (b.statusHasil && b.statusHasil[evConfig.evKey]) || '';
                    const prioA = statusPriority[statusA] !== undefined ? statusPriority[statusA] : 4;
                    const prioB = statusPriority[statusB] !== undefined ? statusPriority[statusB] : 4;
                    if (prioA !== prioB) return prioA - prioB;
                    const timeA = parseInt(a.hasil && a.hasil[evConfig.evKey], 10) || 999999;
                    const timeB = parseInt(b.hasil && b.hasil[evConfig.evKey], 10) || 999999;
                    return timeA - timeB;
                });

                const autoDesc = getAutoDescription(evConfig.evKey, evConfig.jk);
                const fullTitle = `${evConfig.title} - ${autoDesc}`;

                htmlContainer += `<div class="res-group">
                    <div class="res-group-title">
                        ${fullTitle.toUpperCase()}
                        <span class="res-group-badge">📊 ${groupName(groupLabel)}</span>
                    </div>
                    <table class="result-line-style">
                        <thead><tr>
                            <th style="width:50px; text-align:center;">NO</th>
                            <th style="width:30%;">NAMA ATLET</th>
                            <th style="width:22%;" class="${hideKlub ? 'col-print-hide' : ''}">KLUB / SEKOLAH</th>
                            <th style="width:60px; text-align:center;" class="${hideYob ? 'col-print-hide' : ''}">YOB</th>
                            <th style="width:80px; text-align:center;" class="${hideAG ? 'col-print-hide' : ''}">GROUP</th>
                            <th style="width:60px; text-align:center;" class="${hideSeed ? 'col-print-hide' : ''}">SEED</th>
                            <th style="width:110px; text-align:center;">WAKTU</th>
                            <th style="width:120px; text-align:center;" class="no-print">KET</th>
                        </tr></thead><tbody>`;

                groupParticipants.forEach((p, idx) => {
                    const originalIdx = p.id;
                    const ketVal = p.ketHasil && p.ketHasil[evConfig.evKey] ? p.ketHasil[evConfig.evKey] : '';
                    const timeStr = p.hasil && p.hasil[evConfig.evKey] != null ? formatHasil(p.hasil[evConfig.evKey]) : '';
                    const statusVal = p.statusHasil && p.statusHasil[evConfig.evKey] ? p.statusHasil[evConfig.evKey] : '';
                    const yob = p.tahun || '';
                    const gLabel = groupName(getGroupLabel(p));
                    const seed = p.seed || 'NT';

                    let rowClass = ''; let medalIcon = '';
                    if (statusVal === '') {
                        if (idx === 0) { rowClass = 'podium-1'; medalIcon = '🥇 '; }
                        else if (idx === 1) { rowClass = 'podium-2'; medalIcon = '🥈 '; }
                        else if (idx === 2) { rowClass = 'podium-3'; medalIcon = '🥉 '; }
                    } else { rowClass = 'status-' + statusVal.toLowerCase(); }

                    let displayTime = timeStr || '-';
                    let displayKet = ketVal;
                    if (statusVal !== '') {
                        displayTime = statusVal;
                        displayKet = statusVal === 'DQ' ? 'Didiskualifikasi' : (statusVal === 'DNS' ? 'Tidak Ikut Start' : 'Tidak Selesai');
                    }

                    htmlContainer += `<tr class="${rowClass}">
                        <td class="center">${idx + 1}</td>
                        <td style="font-weight:bold;">${medalIcon}${esc((p.nama || '').toUpperCase())}</td>
                        <td class="${hideKlub ? 'col-print-hide' : ''}">${esc((p.klub || '').toUpperCase())}</td>
                        <td class="center ${hideYob ? 'col-print-hide' : ''}">${yob}</td>
                        <td class="center ${hideAG ? 'col-print-hide' : ''}">${gLabel}</td>
                        <td class="center ${hideSeed ? 'col-print-hide' : ''}">${seed}</td>
                        <td class="time">${displayTime}</td>
                        <td class="no-print" style="padding:2px;"><input type="text" class="ket-result-input" style="width:100%;" data-idx="${originalIdx}" data-ev="${evConfig.evKey}" value="${esc(displayKet)}" placeholder="Ket..."></td>
                    </tr>`;
                });
                htmlContainer += `</tbody></table></div>`;
            });
        });

        if (!hasData) htmlContainer += '<div style="text-align:center; padding:50px; color:#94a3b8;">Tidak ada catatan waktu yang diinput / cocok dengan filter.</div>';

        htmlContainer += `
            <div class="res-meta">
                <div class="ttd-box">
                    <div class="title">${resultMeta.titimangsa || '...................., ....................'}</div>
                    <div class="title">Referee,</div>
                    <div class="space-sign"></div>
                    <div class="name">${resultMeta.referee || '...................'}</div>
                </div>
            </div>
        `;

        container.innerHTML = htmlContainer;
    }

    document.getElementById('resultContainer').addEventListener('input', function(e) {
        if (e.target.classList.contains('ket-result-input')) {
            const idx = idxById(e.target.dataset.idx);
            if (idx < 0) return;
            const evKey = e.target.dataset.ev;
            const v = e.target.value;
            if (!dataPeserta[idx].ketHasil) dataPeserta[idx].ketHasil = {};
            if (v) dataPeserta[idx].ketHasil[evKey] = v; else delete dataPeserta[idx].ketHasil[evKey];
            isDirty = true;
            saveData();
        }
    });
