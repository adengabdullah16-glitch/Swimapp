// Swimapp - Modal konfigurasi event
    // ============================================================
    // EVENT CONFIG MODAL
    // ============================================================
    window.openEventConfigModal = function() {
        customEvents = cloneEvents(customEventsSaved);   // mulai dari versi yang tersimpan
        if (customEvents.length > 0) {
            const firstTitle = String(customEvents[0].title).replace(/\D/g, '');
            document.getElementById('inpStartEventNum').value = firstTitle || '101';
        }
        renderEventConfig();
        document.getElementById('eventConfigModal').classList.add('show');
    };
    // Batal = buang perubahan yang belum disimpan
    window.closeEventConfigModal = function() {
        document.getElementById('eventConfigModal').classList.remove('show');
        customEvents = cloneEvents(customEventsSaved);
    };

    window.renderEventConfig = function() {
        const container = document.getElementById('eventConfigList');
        if (!container) return;
        container.innerHTML = customEvents.map((ev, index) => {
            const numTitle = String(ev.title).replace(/\D/g, '');
            const autoDesc = getAutoDescription(ev.evKey, ev.jk);
            return `
                <div class="config-row">
                    <div class="row-top">
                        <input type="number" value="${numTitle}" onchange="updateEventNumber(${index}, this.value)" placeholder="Contoh: 101" title="Nomor Event">
                        <button type="button" class="del-btn" onclick="deleteEventConfig(${index})">✕</button>
                    </div>
                    <div class="row-bottom">
                        <select onchange="updateEventField(${index}, 'evKey', this.value)">
                            ${EVENTS.map(e => `<option value="${e.key}" ${ev.evKey === e.key ? 'selected' : ''}>${e.header}</option>`).join('')}
                        </select>
                        <select onchange="updateEventField(${index}, 'jk', this.value)">
                            <option value="L" ${ev.jk === 'L' ? 'selected' : ''}>Putra</option>
                            <option value="P" ${ev.jk === 'P' ? 'selected' : ''}>Putri</option>
                        </select>
                    </div>
                    <div class="auto-desc">🔄 Deskripsi Otomatis: ${autoDesc}</div>
                </div>`;
        }).join('');
    };

    window.updateEventNumber = function(index, v) {
        let num = parseInt(v) || 101;
        if (customEvents[index].jk === 'L' && num % 2 === 0) num++;
        if (customEvents[index].jk === 'P' && num % 2 !== 0) num++;
        customEvents[index].title = num.toString();
        renderEventConfig();
    };

    window.updateEventField = function(index, field, v) {
        customEvents[index][field] = v;
        let num = parseInt(customEvents[index].title) || 101;
        if (field === 'jk') {
            if (v === 'L' && num % 2 === 0) num++;
            if (v === 'P' && num % 2 !== 0) num++;
            customEvents[index].title = num.toString();
        }
        renderEventConfig();
    };

    window.addEventConfig = function() {
        let lastNum = 100; let nextJk = 'L';
        if (customEvents.length > 0) {
            const lastEvent = customEvents[customEvents.length - 1];
            const match = String(lastEvent.title).match(/\d+/);
            if (match) lastNum = parseInt(match[0]);
            nextJk = lastEvent.jk === 'L' ? 'P' : 'L';
        }
        let nextNum = lastNum + 1;
        if (nextJk === 'L' && nextNum % 2 === 0) nextNum++;
        if (nextJk === 'P' && nextNum % 2 !== 0) nextNum++;
        customEvents.push({
            id: 'baru-' + newId(),
            title: `${nextNum}`,
            evKey: customEvents.length > 0 ? customEvents[customEvents.length - 1].evKey : EVENTS[0].key,
            jk: nextJk
        });
        renderEventConfig();
        const modalBody = document.querySelector('#eventConfigModal .modal-body');
        if (modalBody) modalBody.scrollTop = modalBody.scrollHeight;
    };

    window.deleteEventConfig = async function(index) {
        if (await uiConfirm('Hapus event ini?', 'Hapus')) { customEvents.splice(index, 1); renderEventConfig(); }
    };

    window.regenerateAllEvents = function() {
        let startNum = parseInt(document.getElementById('inpStartEventNum').value) || 101;
        customEvents.forEach((ev) => {
            if (ev.jk === 'L' && startNum % 2 === 0) startNum++;
            if (ev.jk === 'P' && startNum % 2 !== 0) startNum++;
            ev.title = startNum.toString();
            startNum++;
        });
        renderEventConfig();
    };

    window.saveEventConfig = async function() {
        const btn = document.querySelector('#eventConfigModal .modal-actions .save');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }
        try {
            await saveNomorLomba(customEvents.map(ev => ({ ...ev, title: String(ev.title).trim() })));
            closeEventConfigModal();
            renderBukuAcara(); populateResultEvents(); renderResult(); renderSertifikat(); renderBestSwimmer();
            showToast('☁️ Nomor lomba tersimpan', null, 1500);
        } catch (e) {
            console.error(e);
            alert('❌ Gagal menyimpan nomor lomba: ' + (e.message || e));
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Terapkan'; }
        }
    };

