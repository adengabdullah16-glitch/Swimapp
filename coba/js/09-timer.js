// Swimapp - Timer operator
    // ============================================================
    // TIMER OPERATOR
    // ============================================================
    let timerRunning = false;
    let timerStartTime = 0;
    let timerElapsed = 0;
    let timerRAF = null;
    let tempHeatData = {};
    let tempHeatLabels = {};
    let timerKeyMap = {};
    const TIMER_KEY_ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

    function getPatentKeyForSlot(heatNum, lane, lanesCount) {
        const h = parseInt(heatNum, 10) || 1;
        const l = parseInt(lane, 10) || 1;
        const count = parseInt(lanesCount, 10) || 8;
        const slotIndex = (h - 1) * count + (l - 1);
        return slotIndex >= 0 && slotIndex < TIMER_KEY_ORDER.length
            ? TIMER_KEY_ORDER[slotIndex]
            : '';
    }

    function setTimerFullscreenBody(enabled) {
        const timerView = document.getElementById('view-timer');
        const active = Boolean(enabled && timerView && timerView.classList.contains('active'));
        document.body.classList.toggle('timer-fullscreen', active);
        const btn = document.getElementById('btnTimerFullscreen');
        if (btn) btn.textContent = active ? '🗗 Keluar Fullscreen' : '⛶ Fullscreen';
    }

    window.toggleTimerFullscreen = function() {
        const next = !document.body.classList.contains('timer-fullscreen');
        setTimerFullscreenBody(next);
        if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
    };

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && document.body.classList.contains('timer-fullscreen')) {
            setTimerFullscreenBody(false);
        }
    });

    function getSelectedTimerHeats() {
        const box = document.getElementById('timerHeatChecks');
        if (box && box.querySelector('input[type=checkbox]')) {
            return [...box.querySelectorAll('input[type=checkbox]:checked')]
                .map(cb => String(cb.value))
                .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
        }
        const selHeat = document.getElementById('timerSelectHeat');
        return selHeat && selHeat.value ? [String(selHeat.value)] : [];
    }

    function syncTimerHeatSelect(selectedHeats) {
        const selHeat = document.getElementById('timerSelectHeat');
        if (!selHeat) return;
        selHeat.value = selectedHeats.length === 1 ? selectedHeats[0] : '';
    }

    function updateHeatChecksLockState() {
        const box = document.getElementById('timerHeatChecks');
        if (!box) return;
        box.querySelectorAll('input[type=checkbox]').forEach(cb => {
            cb.disabled = timerRunning;
            const chip = cb.closest('.timer-heat-chip');
            if (chip) {
                chip.classList.toggle('checked', cb.checked);
                chip.classList.toggle('locked', timerRunning);
            }
        });
    }

    function renderHeatCheckboxes(heats, autoSelectSingle) {
        const box = document.getElementById('timerHeatChecks');
        const selHeat = document.getElementById('timerSelectHeat');
        let heatOptions = '<option value="">-- Pilih Heat --</option>';

        heats.forEach((chunk, hIdx) => {
            const heatNum = hIdx + 1;
            const glabel = chunk.__groupLabel || '';
            const labelText = `HEAT ${String(heatNum).padStart(2, '0')}${glabel ? ' - ' + groupName(glabel) : ''}`;
            tempHeatLabels[heatNum] = labelText;
            heatOptions += `<option value="${heatNum}">${esc(labelText)}</option>`;
        });

        if (selHeat) selHeat.innerHTML = heatOptions;

        if (!box) return;
        if (!heats.length) {
            box.innerHTML = '';
            return;
        }

        box.innerHTML = heats.map((chunk, hIdx) => {
            const heatNum = hIdx + 1;
            const glabel = chunk.__groupLabel || '';
            const shortText = `H${heatNum}${glabel ? ' · ' + groupName(glabel) : ''}`;
            const isChecked = autoSelectSingle && heats.length === 1;
            return `
                <label class="timer-heat-chip ${isChecked ? 'checked' : ''}" title="${esc(tempHeatLabels[heatNum] || '')}">
                    <input type="checkbox" value="${heatNum}" ${isChecked ? 'checked' : ''} onchange="onTimerHeatCheckboxChange()">
                    <span>${esc(shortText)}</span>
                </label>`;
        }).join('');

        syncTimerHeatSelect(autoSelectSingle && heats.length === 1 ? ['1'] : []);
        updateHeatChecksLockState();
    }

    window.onTimerHeatCheckboxChange = function() {
        if (timerRunning) {
            updateHeatChecksLockState();
            return;
        }
        const selected = getSelectedTimerHeats();
        syncTimerHeatSelect(selected);
        updateHeatChecksLockState();
        renderLaneCards();
    };

    window.initTimerTab = function() {
        const selEvent = document.getElementById('timerSelectEvent');
        if (!selEvent) return;
        let html = '<option value="">-- Pilih Nomor Event --</option>';
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title, 10) - parseInt(b.title));
        sortedEvents.forEach(ev => {
            const autoDesc = getAutoDescription(ev.evKey, ev.jk);
            html += `<option value="${ev.id}">${ev.title} - ${autoDesc}</option>`;
        });
        selEvent.innerHTML = html;
        const selHeat = document.getElementById('timerSelectHeat');
        if (selHeat) selHeat.innerHTML = '<option value="">-- Pilih Heat --</option>';
        const box = document.getElementById('timerHeatChecks');
        if (box) box.innerHTML = '';
        timerKeyMap = {};
        document.getElementById('laneGrid').innerHTML = '';
        document.getElementById('splitLog').innerHTML = '<div style="color:#64748b; justify-content:center; font-style:italic;">Belum ada catatan waktu.</div>';
        resetTimer();
    };

    window.loadTimerHeat = function() {
        const evId = document.getElementById('timerSelectEvent').value;
        const box = document.getElementById('timerHeatChecks');
        const selHeat = document.getElementById('timerSelectHeat');
        tempHeatData = {};
        tempHeatLabels = {};
        timerKeyMap = {};

        if (!evId) {
            if (selHeat) selHeat.innerHTML = '<option value="">-- Pilih Heat --</option>';
            if (box) box.innerHTML = '';
            document.getElementById('laneGrid').innerHTML = '';
            resetTimer();
            return;
        }

        const evConfig = customEvents.find(e => String(e.id) === String(evId));
        if (!evConfig) return;

        let validData = dataPeserta.filter(p => p[evConfig.evKey] && p.jk === evConfig.jk && hasValidTahun(p));
        const lanesCount = parseInt(document.getElementById('inpLanes').value, 10) || 8;
        const heats = distributeAthletesToHeats(validData, lanesCount);

        heats.forEach((chunk, hIdx) => {
            let heatNum = hIdx + 1;
            let laneOrder = getLaneOrder(lanesCount);
            let assignMap = {};
            for (let idx = 0; idx < chunk.length; idx++) assignMap[laneOrder[idx]] = chunk[idx];
            tempHeatData[heatNum] = assignMap;
        });

        renderHeatCheckboxes(heats, true);

        if (heats.length === 1) {
            renderLaneCards();
        } else {
            document.getElementById('laneGrid').innerHTML = '';
            resetTimer();
        }
    };

    window.renderLaneCards = function() {
        const evId = document.getElementById('timerSelectEvent').value;
        const selectedHeats = getSelectedTimerHeats().filter(h => tempHeatData[h]);
        const grid = document.getElementById('laneGrid');

        timerKeyMap = {};

        if (!evId || !selectedHeats.length) {
            grid.innerHTML = '';
            resetTimer();
            document.getElementById('splitLog').innerHTML = '<div style="color:#64748b; justify-content:center; font-style:italic;">Belum ada catatan waktu.</div>';
            return;
        }

        const lanesCount = parseInt(document.getElementById('inpLanes').value, 10) || 8;
        const evConfig = customEvents.find(e => String(e.id) === String(evId));
        if (!evConfig) return;

        resetTimer();
        document.getElementById('splitLog').innerHTML = '<div style="color:#64748b; justify-content:center; font-style:italic;">Belum ada catatan waktu.</div>';

        const multiHeat = selectedHeats.length > 1;
        let html = '';

        selectedHeats.forEach(heat => {
            const heatNum = parseInt(heat, 10);
            const assignMap = tempHeatData[heat];
            for (let lane = 1; lane <= lanesCount; lane++) {
                const p = assignMap[lane];
                const slotKey = `${heat}_${lane}`;
                const btnId = `laneBtn_${slotKey}`;
                const keyChar = getPatentKeyForSlot(heatNum, lane, lanesCount);

                if (p) {
                    const originalIdx = p.id;
                    const isRecorded = p.hasil && p.hasil[evConfig.evKey] != null;
                    if (keyChar && !isRecorded) timerKeyMap[keyChar] = btnId;
                    const keyBadge = keyChar ? `Tekan [${keyChar}]` : '';
                    html += `
                        <div class="lane-card ${isRecorded ? 'recorded' : ''}" id="laneCard_${slotKey}" data-heat="${heat}" data-lane="${lane}">
                            <div class="lane-heat-tag">HEAT ${heat}</div>
                            <div class="lane-num">Lintasan ${lane}</div>
                            <div class="lane-name" title="${esc(p.nama)}">${esc(p.nama)}</div>
                            <div class="lane-time" id="laneTime_${slotKey}">${isRecorded ? formatTimerWaktu(Number(p.hasil[evConfig.evKey])) : '00:00.000'}</div>
                            <button type="button" id="${btnId}" onclick="recordLaneTime(${heat}, ${lane}, '${originalIdx}', '${evConfig.evKey}')" ${isRecorded ? 'disabled' : ''}>
                                ${isRecorded ? '✅ Tercatat' : (multiHeat ? `Catat H${heat}·L${lane}` : 'Catat (Spasi)')}
                            </button>
                            ${keyBadge ? `<div class="key-hint">${keyBadge}</div>` : ''}
                        </div>`;
                } else {
                    const emptyBadge = keyChar ? `Slot [${keyChar}]` : '';
                    html += `
                        <div class="lane-card" style="opacity:0.3; border-style:dashed;" data-heat="${heat}" data-lane="${lane}">
                            <div class="lane-heat-tag">HEAT ${heat}</div>
                            <div class="lane-num">Lintasan ${lane}</div>
                            <div class="lane-name">Kosong</div>
                            <div class="lane-time">-</div>
                            ${emptyBadge ? `<div class="key-hint">${emptyBadge}</div>` : ''}
                        </div>`;
                }
            }
        });

        grid.innerHTML = html;
    };

    window.startTimer = function() {
        if (timerRunning) return;
        timerRunning = true;
        updateHeatChecksLockState();
        timerStartTime = performance.now() - timerElapsed;
        document.getElementById('btnTimerStart').disabled = true;
        document.getElementById('btnTimerStop').disabled = false;
        document.getElementById('timerDisplay').classList.add('running');
        const tick = () => {
            timerElapsed = performance.now() - timerStartTime;
            document.getElementById('timerDisplay').textContent = formatTimerWaktu(timerElapsed);
            timerRAF = requestAnimationFrame(tick);
        };
        timerRAF = requestAnimationFrame(tick);
    };

    window.stopTimer = function() {
        if (!timerRunning) return;
        timerRunning = false;
        cancelAnimationFrame(timerRAF);
        updateHeatChecksLockState();
        document.getElementById('btnTimerStart').disabled = false;
        document.getElementById('btnTimerStop').disabled = true;
        document.getElementById('timerDisplay').classList.remove('running');
    };

    window.resetTimer = function() {
        stopTimer();
        timerElapsed = 0;
        const disp = document.getElementById('timerDisplay');
        if (disp) {
            disp.textContent = '00:00.000';
            disp.classList.remove('running');
        }
    };

    window.recordLaneTime = function(heat, lane, pesertaId, evKey) {
        if (typeof pesertaId === 'string' && typeof evKey === 'undefined') {
            evKey = lane;
            pesertaId = heat;
            const selected = getSelectedTimerHeats();
            lane = heat;
            heat = selected[0] || 1;
        }
        if (!timerRunning && timerElapsed === 0) {
            alert('Timer belum berjalan! Klik START terlebih dahulu.');
            return;
        }
        const pIdx = idxById(pesertaId);
        if (pIdx < 0) { alert('Atlet ini sudah tidak ada di data (mungkin baru dihapus).'); return; }
        const clickMs = Math.round(timerRunning ? performance.now() - timerStartTime : timerElapsed);
        const timeStr = formatTimerWaktu(clickMs);
        if (!dataPeserta[pIdx].hasil) dataPeserta[pIdx].hasil = {};
        dataPeserta[pIdx].hasil[evKey] = clickMs;
        isDirty = true;
        saveData();

        const slotKey = `${heat}_${lane}`;
        const card = document.getElementById(`laneCard_${slotKey}`) || document.getElementById(`laneCard_${lane}`);
        const timeEl = document.getElementById(`laneTime_${slotKey}`) || document.getElementById(`laneTime_${lane}`);
        const btn = document.getElementById(`laneBtn_${slotKey}`) || document.getElementById(`laneBtn_${lane}`);
        if (card && timeEl && btn) {
            card.classList.add('recorded');
            timeEl.textContent = timeStr;
            btn.disabled = true;
            btn.textContent = '✅ Tercatat';
        }

        const lanesCount = parseInt(document.getElementById('inpLanes').value, 10) || 8;
        const usedKey = getPatentKeyForSlot(heat, lane, lanesCount);
        if (usedKey && timerKeyMap[usedKey] === (btn ? btn.id : `laneBtn_${slotKey}`)) {
            delete timerKeyMap[usedKey];
        }

        const log = document.getElementById('splitLog');
        if (log.innerHTML.includes('Belum ada')) log.innerHTML = '';
        const name = dataPeserta[pIdx].nama || 'Unknown';
        log.innerHTML += `<div><span>H${heat} · Lane ${lane} - ${esc(name)}</span> <span class="split-time">${timeStr}</span></div>`;
        log.scrollTop = log.scrollHeight;

        setTimeout(() => {
            const buttons = [...document.querySelectorAll('#laneGrid button[id^="laneBtn_"]')];
            const totalFilled = buttons.length;
            const totalRecorded = buttons.filter(b => b.disabled).length;
            if (totalFilled > 0 && totalRecorded === totalFilled) stopTimer();
        }, 50);
    };

    document.addEventListener('keydown', function(e) {
        const timerView = document.getElementById('view-timer');
        if (!timerView || !timerView.classList.contains('active')) return;
        const isInput = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
        if (isInput) return;
        if (e.code === 'Space') {
            e.preventDefault();
            if (timerRunning) stopTimer();
            else startTimer();
            return;
        }
        const mappedBtnId = timerKeyMap[e.key];
        if (mappedBtnId) {
            const btn = document.getElementById(mappedBtnId);
            if (btn && !btn.disabled) {
                e.preventDefault();
                btn.click();
            }
        }
    });
