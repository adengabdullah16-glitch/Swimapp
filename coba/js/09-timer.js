// Swimapp - Timer operator
    // ============================================================
    // TIMER OPERATOR
    // ============================================================
    let timerRunning = false;
    let timerStartTime = 0;
    let timerElapsed = 0;
    let timerRAF = null;
    let tempHeatData = {};

    // ---------- BUNYI TIMER (Web Audio, tanpa file audio) ----------
    // START   : keras & panjang  -> tanda perlombaan dimulai (sekaligus hitungan waktu mulai)
    // LINTASAN: pendek, nada sedikit lebih rendah, volume ± 55% dari START -> tanda waktu lintasan sudah dicatat
    const TIMER_BEEP = {
        start: { freq: 1000, dur: 0.7,  vol: 0.9, type: 'square' },
        lane:  { freq: 800,  dur: 0.15, vol: 0.5, type: 'square' }
    };
    let timerAudioCtx = null;

    function timerAudio() {
        try {
            if (!timerAudioCtx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                timerAudioCtx = new AC();
            }
            if (timerAudioCtx.state === 'suspended') timerAudioCtx.resume();   // browser mewajibkan ada sentuhan/tombol dulu
            return timerAudioCtx;
        } catch (e) { return null; }
    }

    // Membunyikan beep; mengembalikan jeda (ms) sampai bunyi benar-benar terdengar (0 kalau tidak ada suara)
    function timerBeep(kind, lead) {
        const ctx = timerAudio();
        if (!ctx) return 0;
        try {
            const c = TIMER_BEEP[kind];
            const lag = lead || 0;
            const t0 = ctx.currentTime + lag;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = c.type;
            osc.frequency.value = c.freq;
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(c.vol, t0 + 0.004);
            g.gain.setValueAtTime(c.vol, t0 + c.dur - 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + c.dur);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + c.dur + 0.02);
            const hw = Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0);   // jeda perangkat keras (lebih besar di Bluetooth)
            return (lag + hw) * 1000;
        } catch (e) { return 0; }
    }

    window.initTimerTab = function() {
        const selEvent = document.getElementById('timerSelectEvent');
        if (!selEvent) return;
        let html = '<option value="">-- Pilih Nomor Event --</option>';
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
        sortedEvents.forEach(ev => {
            const autoDesc = getAutoDescription(ev.evKey, ev.jk);
            html += `<option value="${ev.id}">${ev.title} - ${autoDesc}</option>`;
        });
        selEvent.innerHTML = html;
        document.getElementById('timerSelectHeat').innerHTML = '<option value="">-- Pilih Heat --</option>';
        document.getElementById('laneGrid').innerHTML = '';
        document.getElementById('splitLog').innerHTML = '<div style="color:#64748b; justify-content:center; font-style:italic;">Belum ada catatan waktu.</div>';
        resetTimer();
    };

    window.loadTimerHeat = function() {
        const evId = document.getElementById('timerSelectEvent').value;
        const selHeat = document.getElementById('timerSelectHeat');
        if (!evId) {
            selHeat.innerHTML = '<option value="">-- Pilih Heat --</option>';
            document.getElementById('laneGrid').innerHTML = '';
            return;
        }
        const evConfig = customEvents.find(e => String(e.id) === String(evId));
        if (!evConfig) return;
        let validData = dataPeserta.filter(p => p[evConfig.evKey] && p.jk === evConfig.jk && hasValidTahun(p));
        const lanesCount = parseInt(document.getElementById('inpLanes').value) || 8;
        const heats = distributeAthletesToHeats(validData, lanesCount);
        tempHeatData = {};
        let heatOptions = '<option value="">-- Pilih Heat --</option>';
        heats.forEach((chunk, hIdx) => {
            let heatNum = hIdx + 1;
            let laneOrder = getLaneOrder(lanesCount);
            let assignMap = {};
            for (let idx = 0; idx < chunk.length; idx++) assignMap[laneOrder[idx]] = chunk[idx];
            tempHeatData[heatNum] = assignMap;
            const glabel = chunk.__groupLabel || '';
            heatOptions += `<option value="${heatNum}">HEAT ${String(heatNum).padStart(2, '0')}${glabel ? ' - ' + groupName(glabel) : ''}</option>`;
        });
        selHeat.innerHTML = heatOptions;
        if (heats.length === 1) { selHeat.value = "1"; renderLaneCards(); }
        else { document.getElementById('laneGrid').innerHTML = ''; }
    };

    window.renderLaneCards = function() {
        const evId = document.getElementById('timerSelectEvent').value;
        const heat = document.getElementById('timerSelectHeat').value;
        const grid = document.getElementById('laneGrid');
        if (!evId || !heat || !tempHeatData[heat]) { grid.innerHTML = ''; return; }
        const lanesCount = parseInt(document.getElementById('inpLanes').value) || 8;
        const assignMap = tempHeatData[heat];
        const evConfig = customEvents.find(e => String(e.id) === String(evId));
        resetTimer();
        document.getElementById('splitLog').innerHTML = '<div style="color:#64748b; justify-content:center; font-style:italic;">Belum ada catatan waktu.</div>';
        let html = '';
        for (let lane = 1; lane <= lanesCount; lane++) {
            let p = assignMap[lane];
            if (p) {
                const originalIdx = p.id;
                const isRecorded = p.hasil && p.hasil[evConfig.evKey] != null;
                html += `
                    <div class="lane-card ${isRecorded ? 'recorded' : ''}" id="laneCard_${lane}">
                        <div class="lane-num">Lintasan ${lane}</div>
                        <div class="lane-name" title="${esc(p.nama)}">${esc(p.nama)}</div>
                        <div class="lane-time" id="laneTime_${lane}">${isRecorded ? formatTimerWaktu(Number(p.hasil[evConfig.evKey])) : '00:00.000'}</div>
                        <button type="button" id="laneBtn_${lane}" onclick="recordLaneTime(${lane}, '${originalIdx}', '${evConfig.evKey}')" ${isRecorded ? 'disabled' : ''}>
                            ${isRecorded ? '✅ Tercatat' : 'Catat (Spasi)'}
                        </button>
                        <div class="key-hint" style="font-size:10px; color:#64748b; margin-top:4px;">Tekan [${lane}]</div>
                    </div>`;
            } else {
                html += `
                    <div class="lane-card" style="opacity:0.3; border-style:dashed;">
                        <div class="lane-num">Lintasan ${lane}</div>
                        <div class="lane-name">Kosong</div>
                        <div class="lane-time">-</div>
                    </div>`;
            }
        }
        grid.innerHTML = html;
    };

    window.startTimer = function() {
        if (timerRunning) return;
        timerRunning = true;
        // Beep START hanya pada start baru (bukan saat melanjutkan setelah STOP).
        // Hitungan waktu dimulai tepat saat bunyi terdengar, jadi waktu atlet tidak ikut menanggung jeda speaker.
        const startDelayMs = (timerElapsed === 0) ? timerBeep('start', 0.02) : 0;
        timerStartTime = performance.now() + startDelayMs - timerElapsed;
        document.getElementById('btnTimerStart').disabled = true;
        document.getElementById('btnTimerStop').disabled = false;
        document.getElementById('timerDisplay').classList.add('running');
        const tick = () => {
            timerElapsed = Math.max(0, performance.now() - timerStartTime);
            document.getElementById('timerDisplay').textContent = formatTimerWaktu(timerElapsed);
            timerRAF = requestAnimationFrame(tick);
        };
        timerRAF = requestAnimationFrame(tick);
    };

    window.stopTimer = function() {
        if (!timerRunning) return;
        timerRunning = false;
        cancelAnimationFrame(timerRAF);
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

    window.recordLaneTime = function(lane, pesertaId, evKey) {
        if (!timerRunning && timerElapsed === 0) {
            alert('Timer belum berjalan! Klik START terlebih dahulu.');
            return;
        }
        const pIdx = idxById(pesertaId);
        if (pIdx < 0) { alert('Atlet ini sudah tidak ada di data (mungkin baru dihapus).'); return; }
        // Kalau timer sudah di-STOP, pakai waktu saat berhenti (sebelumnya waktu terus bertambah)
        const clickMs = Math.max(0, Math.round(timerRunning ? performance.now() - timerStartTime : timerElapsed));
        timerBeep('lane');   // tanda waktu lintasan ini sudah dihentikan/dicatat
        const timeStr = formatTimerWaktu(clickMs);
        if (!dataPeserta[pIdx].hasil) dataPeserta[pIdx].hasil = {};
        dataPeserta[pIdx].hasil[evKey] = clickMs;
        isDirty = true;
        saveData();
        const card = document.getElementById(`laneCard_${lane}`);
        const timeEl = document.getElementById(`laneTime_${lane}`);
        const btn = document.getElementById(`laneBtn_${lane}`);
        if (card && timeEl && btn) {
            card.classList.add('recorded');
            timeEl.textContent = timeStr;
            btn.disabled = true;
            btn.textContent = '✅ Tercatat';
        }
        const log = document.getElementById('splitLog');
        if (log.innerHTML.includes('Belum ada')) log.innerHTML = '';
        const name = dataPeserta[pIdx].nama || 'Unknown';
        log.innerHTML += `<div><span>Lane ${lane} - ${esc(name)}</span> <span class="split-time">${timeStr}</span></div>`;
        log.scrollTop = log.scrollHeight;
        setTimeout(() => {
            const lanesCount = parseInt(document.getElementById('inpLanes').value) || 8;
            let totalFilled = 0, totalRecorded = 0;
            for (let i = 1; i <= lanesCount; i++) {
                const b = document.getElementById(`laneBtn_${i}`);
                if (b) { totalFilled++; if (b.disabled) totalRecorded++; }
            }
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
        }
        if (e.key >= '1' && e.key <= '9') {
            const lane = parseInt(e.key);
            const btn = document.getElementById(`laneBtn_${lane}`);
            if (btn && !btn.disabled) btn.click();
        }
        if (e.key === '0') {
            const btn = document.getElementById('laneBtn_10');
            if (btn && !btn.disabled) btn.click();
        }
    });

