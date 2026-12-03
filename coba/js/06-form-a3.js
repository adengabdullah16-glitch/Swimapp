// Swimapp - Form A3: judul, filter, bulk select, render tabel, listener
    // ============================================================
    // GLOBAL TITLE & HARGA
    // ============================================================
    window.updateHargaGlobal = function(val) {
        globalHarga = parseFloat(val) || 0;
        isDirty = true;
        renderTable();
        saveData();
    };

    function updateGlobalTitle() {
        const titleEl = document.getElementById('inpNamaKegiatan');
        const title = (titleEl ? titleEl.value : '') || 'KSC SWIMMING COMPETITION 2026 (TIME TRIAL)';
        globalNamaKegiatan = title;
        const sub = document.getElementById('globalSubtitle');
        if (sub) sub.textContent = title;
        const titleBuku = document.getElementById('printTitleBukuAcara');
        if (titleBuku) titleBuku.textContent = title;
    }

    function updateDashboard() {
        let totalHarga = 0, totalNomor = 0;
        currentFilteredData.forEach(p => {
            totalHarga += hitungBiayaRaw(p);
            totalNomor += hitungNomorRaw(p);
        });
        const elTotal = document.getElementById('inpTotal');
        const elNomor = document.getElementById('inpTotalNomor');
        if (elTotal) elTotal.value = formatRupiah(totalHarga);
        if (elNomor) elNomor.value = totalNomor + ' Nomor';
        
        // ====================================================
        // STEP 3: UBAH LABEL HARGA PESERTA MENJADI "SESUAI PAKET"
        // ====================================================
        const hp = document.getElementById('hargaPesertaView');
        if (hp) hp.textContent = "Sesuai Paket"; 
        // ====================================================
    }

    // ============================================================
    // FILTER & HIDDEN COLUMNS
    // ============================================================
    window.handleFilter = function(el) {
        filterState[el.dataset.filter] = el.value;
        renderTable();
    };

    window.toggleHiddenPanel = function() {
        const panel = document.getElementById('hiddenPanel');
        if (!panel) return;
        panel.classList.toggle('show');
        if (panel.classList.contains('show')) renderHiddenPanelList();
    };

    function renderHiddenPanelList() {
        const list = document.getElementById('hiddenPanelList');
        if (!list) return;
        list.innerHTML = ALL_COLUMNS.map(c => {
            const isVisible = !hiddenCols.has(c.id);
            return `<label class="hidden-panel-item">
                <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleColumn('${c.id}', this.checked)">
                <span>${c.label}</span>
            </label>`;
        }).join('');
    }

    window.toggleColumn = function(colId, isVisible) {
        if (isVisible) hiddenCols.delete(colId);
        else hiddenCols.add(colId);
        localStorage.setItem(STORAGE_HIDDEN_COLS, JSON.stringify([...hiddenCols]));
        applyHiddenColumns();
    };

    window.showAllColumns = function() {
        hiddenCols.clear();
        localStorage.setItem(STORAGE_HIDDEN_COLS, JSON.stringify([]));
        renderHiddenPanelList();
        applyHiddenColumns();
    };

    // Seed Time / Keterangan disembunyikan dari CLUB kalau dimatikan di Dashboard admin
    function forcedHiddenCols() {
        const set = new Set();
        if (currentUser?.role === 'club') {
            if (!kegSetting('tampil_seed', true)) set.add('seed');
            if (!kegSetting('tampil_ket', true)) set.add('ket');
        }
        return set;
    }
    function applyHiddenColumns() {
        const table = document.getElementById('sheetTable');
        if (!table) return;
        const colIndexMap = {
            'no': 1, 'nama': 2, 'jk': 3, 'klub': 4, 'tahun': 5, 'ag': 6, 'seed': 7,
            'kbgb25': 8, 'kbgd25': 9, 'fins25': 10, 'gb25': 11, 'gb50': 12, 'gb100': 13,
            'gd25': 14, 'gd50': 15, 'gd100': 16, 'gpg25': 17, 'gpg50': 18, 'gpg100': 19,
            'gkp25': 20, 'gkp50': 21, 'gkp100': 22, 'im100': 23, 'im200': 24,
            'biaya': 25, 'ket': 26, 'pelatih': 27, 'nopelatih': 28
        };
        const allThs = table.querySelectorAll('thead tr:first-child th');
        const allFilterThs = table.querySelectorAll('thead tr.filter-row th');
        const allRows = table.querySelectorAll('tbody tr');
        Object.keys(colIndexMap).forEach(colId => {
            const idx = colIndexMap[colId];
            const isHidden = hiddenCols.has(colId) || forcedHiddenCols().has(colId);
            const th = allThs[idx];
            const filterTh = allFilterThs[idx];
            if (th) th.classList.toggle('hidden-col', isHidden);
            if (filterTh) filterTh.classList.toggle('hidden-col', isHidden);
            allRows.forEach(tr => {
                const td = tr.children[idx];
                if (td) td.classList.toggle('hidden-col', isHidden);
            });
        });
    }

    // ============================================================
    // BULK SELECT
    // ============================================================
    // selectedRows berisi ID peserta (bukan index), supaya aman saat data berubah dari perangkat lain
    window.toggleSelectAll = function(chk) {
        if (chk.checked) currentFilteredData.forEach(p => selectedRows.add(p.id));
        else selectedRows.clear();
        renderTable();
    };

    window.toggleRowSelect = function(chk) {
        const id = chk.dataset.rowidx;
        if (chk.checked) selectedRows.add(id);
        else selectedRows.delete(id);
        updateBulkButtons();
    };

    window.clearRowSelection = function() {
        selectedRows.clear();
        renderTable();
    };

    function updateBulkButtons() {
        const count = selectedRows.size;
        const btnDel = document.getElementById('btnBulkDelete');
        const btnNomor = document.getElementById('btnHapusNomor');
        const btnClear = document.getElementById('btnClearSelection');
        if (btnDel) { btnDel.disabled = count === 0; btnDel.style.opacity = count === 0 ? '.5' : '1'; btnDel.textContent = `🗑️ Hapus Baris (${count})`; }
        if (btnNomor) { btnNomor.disabled = count === 0; btnNomor.style.opacity = count === 0 ? '.5' : '1'; btnNomor.textContent = `✖️ Hapus Nomor (${count})`; }
        if (btnClear) { btnClear.disabled = count === 0; btnClear.style.opacity = count === 0 ? '.5' : '1'; }
        const chkAll = document.getElementById('chkSelectAll');
        if (chkAll) chkAll.checked = count > 0 && count === currentFilteredData.length;
    }

    function selectedPeserta() { return dataPeserta.filter(p => selectedRows.has(p.id)); }

    window.deleteSelectedRows = async function() {
        const chosen = selectedPeserta();
        if (chosen.length === 0) return;
        if (currentUser?.role === 'club') {
            if (chosen.some(p => p.ownerClubId !== currentUser.clubId)) { alert('❌ Anda hanya bisa menghapus atlet milik club Anda sendiri.'); return; }
            if (checkClubLocked()) { alert('🔒 Pendaftaran sudah dikunci/ditutup oleh panitia.'); return; }
        }
        if (!(await uiConfirm(`Hapus ${chosen.length} peserta (seluruh baris)?\n\nData atlet beserta hasil lombanya ikut terhapus dari database.`, `🗑️ Hapus ${chosen.length} baris`))) return;
        dataPeserta = dataPeserta.filter(p => !selectedRows.has(p.id));
        selectedRows.clear();
        isDirty = true;
        renderTable();
        saveData();
        showToast(`🗑️ ${chosen.length} peserta dihapus`, null, 2000);
    };

    window.hapusNomorTerpilih = async function() {
        const chosen = selectedPeserta();
        if (chosen.length === 0) return;
        if (currentUser?.role === 'club') {
            if (chosen.some(p => p.ownerClubId !== currentUser.clubId)) { alert('❌ Anda hanya bisa mengubah atlet milik club Anda sendiri.'); return; }
            if (checkClubLocked()) { alert('🔒 Pendaftaran sudah dikunci/ditutup oleh panitia.'); return; }
        }
        if (!(await uiConfirm(`Hapus semua NOMOR dari ${chosen.length} peserta terpilih?\n\nNama atlet tetap ada, hanya centang nomor lomba yang dilepas.`, '✖️ Hapus nomor'))) return;
        let totalUncheck = 0;
        chosen.forEach(p => EVENTS.forEach(ev => { if (p[ev.key]) { p[ev.key] = false; totalUncheck++; } }));
        selectedRows.clear();
        isDirty = true;
        renderTable();
        saveData();
        showToast(`✖️ ${totalUncheck} nomor dihapus`, null, 2000);
    };

    // ============================================================
    // RENDER TABLE FORM A3
    // ============================================================
    function getDataForCurrentUser() {
        if (currentUser?.role === 'club') {
            return dataPeserta.filter(p => p.ownerClubId === currentUser.clubId);
        }
        return dataPeserta;
    }

    function checkClubLocked() {
        if (currentUser?.role !== 'club') return false;
        const club = clubs.find(c => c.id === currentUser.clubId);
        return !!club?.locked || !!(kegiatan && !kegiatan.pendaftaran_dibuka);
    }

    function renderTable() {
        const tbody = document.getElementById('tbody');
        const tfoot = document.getElementById('tbodyFoot');
        if (!tbody) return;

        [...selectedRows].forEach(id => { if (idxById(id) < 0) selectedRows.delete(id); });

        const baseData = getDataForCurrentUser();

        let filtered = baseData.filter(p => {
            for (let key in filterState) {
                const val = (filterState[key] || '').toLowerCase().trim();
                if (!val) continue;
                let cellVal = '';
                if (key === 'biaya') cellVal = formatRupiah(hitungBiayaRaw(p));
                else if (key === 'pelatih') cellVal = p.namaPelatih || '';
                else if (key === 'nopelatih') cellVal = p.noPelatih || '';
                else if (key === 'ag') cellVal = groupName(getGroupLabel(p));
                else if (key === 'no') {
                    const idx = baseData.indexOf(p) + 1;
                    if (!String(idx).includes(val)) return false;
                    continue;
                }
                else cellVal = String(p[key] || '');
                if (EVENTS.some(ev => ev.key === key)) cellVal = p[key] ? 'V' : '';
                if (!cellVal.toLowerCase().includes(val)) return false;
            }
            return true;
        });

        if (sortCol) {
            filtered.sort((a, b) => {
                let valA, valB;
                if (sortCol === 'biaya') { valA = hitungBiayaRaw(a); valB = hitungBiayaRaw(b); }
                else if (sortCol === 'pelatih') { valA = (a.namaPelatih || '').toLowerCase(); valB = (b.namaPelatih || '').toLowerCase(); }
                else if (sortCol === 'nopelatih') { valA = (a.noPelatih || '').toLowerCase(); valB = (b.noPelatih || '').toLowerCase(); }
                else if (sortCol === 'no') { valA = baseData.indexOf(a); valB = baseData.indexOf(b); }
                else if (EVENTS.some(ev => ev.key === sortCol)) { valA = a[sortCol] ? 1 : 0; valB = b[sortCol] ? 1 : 0; }
                else { valA = String(a[sortCol] || '').toLowerCase(); valB = String(b[sortCol] || '').toLowerCase(); }
                if (valA < valB) return -1 * sortDir;
                if (valA > valB) return 1 * sortDir;
                return 0;
            });
        }

        currentFilteredData = filtered;
        updateDashboard();

        const invalidTahun = filtered.filter(p => p.nama && p.nama.trim() !== '' && !hasValidTahun(p));
        const warnBanner = document.getElementById('warnBannerTahun');
        const warnText = document.getElementById('warnBannerTahunText');
        if (warnBanner && warnText) {
            if (invalidTahun.length > 0) {
                warnBanner.classList.add('show');
                warnText.textContent = `⚠️ ${invalidTahun.length} atlet belum mengisi tahun lahir. Lengkapi agar muncul di Buku Acara.`;
            } else {
                warnBanner.classList.remove('show');
            }
        }

        const locked = checkClubLocked();
        const lockBanner = document.getElementById('lockBanner');
        if (lockBanner) lockBanner.classList.toggle('show', locked);
        const lockText = document.getElementById('lockBannerText');
        if (lockText && locked) lockText.textContent = clubs.find(c => c.id === currentUser?.clubId)?.locked
            ? 'Pendaftaran club Anda sudah dikunci oleh panitia.' : 'Pendaftaran sudah ditutup oleh panitia.';
        document.querySelectorAll('#view-form input, #view-form select, #view-form button.del-btn').forEach(el => {
            if (locked && currentUser?.role === 'club') el.disabled = true;
        });
        const btnTambah = document.getElementById('btnTambahPeserta');
        if (btnTambah) btnTambah.disabled = locked && currentUser?.role === 'club';
        const btnImportP = document.getElementById('btnImportPeserta');
        if (btnImportP) btnImportP.disabled = locked && currentUser?.role === 'club';

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="32" style="padding:30px;text-align:center;color:#94a3b8;">Belum ada data atlet. Klik <b>➕ Tambah Atlet</b> untuk mulai mendaftarkan.</td></tr>`;
        } else {
            let html = '';
            filtered.forEach((p, idx) => {
                const originalIdx = p.id;
                const isSelected = selectedRows.has(originalIdx);
                const isOwnedByOther = currentUser?.role === 'club' && p.ownerClubId !== currentUser.clubId;
                const tahunValid = hasValidTahun(p);
                const rowClass = isSelected ? 'row-selected' : (p.nama && !tahunValid ? 'row-invalid' : '');

                let cbHtml = '';
                EVENTS.forEach(ev => {
                    const allowed = isEventAllowedForPeserta(p, ev.key);
                    const disabled = isOwnedByOther || !allowed;
                    const title = !allowed ? 'Nomor ini tidak dibuka untuk group atlet' : '';
                    cbHtml += `<td class="cb-cell" title="${title}"><label style="${!allowed ? 'opacity:0.35; cursor:not-allowed; background:#f1f5f9;' : ''}"><input type="checkbox" data-idx="${originalIdx}" data-field="${ev.key}" ${p[ev.key] ? 'checked' : ''} ${disabled ? 'disabled' : ''}></label></td>`;
                });
                const agData = hitungGrup(p.tahun);
                const agStr = agData ? groupName(agData.kode) : (p.nama ? '⚠️ -' : '-');

                html += `<tr class="${rowClass}">
                    <td class="row-select-cell no-print"><input type="checkbox" data-rowidx="${originalIdx}" ${isSelected ? 'checked' : ''} onchange="toggleRowSelect(this)"></td>
                    <td class="col-no-cell">${idx + 1}</td>
                    <td class="col-nama-cell"><input type="text" class="cell nama" data-idx="${originalIdx}" data-field="nama" value="${esc(p.nama)}" placeholder="Nama..." ${isOwnedByOther ? 'readonly' : ''}></td>
                    <td><select class="cell" data-idx="${originalIdx}" data-field="jk" ${isOwnedByOther ? 'disabled' : ''}><option value=""></option><option value="L" ${p.jk === 'L' ? 'selected' : ''}>L</option><option value="P" ${p.jk === 'P' ? 'selected' : ''}>P</option></select></td>
                    <td><input type="text" class="cell" data-idx="${originalIdx}" data-field="klub" value="${esc(p.klub)}" placeholder="Klub..." ${isOwnedByOther ? 'readonly' : ''}></td>
                    <td class="col-yob-cell"><input type="number" class="cell" data-idx="${originalIdx}" data-field="tahun" value="${p.tahun || ''}" placeholder="2010" min="1900" max="${COMP_YEAR}" ${isOwnedByOther ? 'readonly' : ''} ${!tahunValid && p.nama ? 'style="border:2px solid #dc2626; background:#fef2f2;"' : ''}></td>
                    <td class="ag-cell">${agStr}</td>
                    <td class="seed-cell"><input type="text" class="cell" data-idx="${originalIdx}" data-field="seed" value="${esc(p.seed || '')}" placeholder="NT" style="font-family:Consolas,monospace;" ${isOwnedByOther ? 'readonly' : ''}></td>
                    ${cbHtml}
                    <td><input type="text" class="cell biaya-auto" value="${formatRupiah(hitungBiayaRaw(p))}" readonly tabindex="-1"></td>
                    <td><input type="text" class="cell" data-idx="${originalIdx}" data-field="ket" value="${esc(p.ket)}" placeholder="Lunas/Belum" ${isOwnedByOther ? 'readonly' : ''}></td>
                    <td><input type="text" class="cell" data-idx="${originalIdx}" data-field="namaPelatih" value="${esc(p.namaPelatih || '')}" placeholder="Nama Pelatih..." ${isOwnedByOther ? 'readonly' : ''}></td>
                    <td><input type="text" class="cell" data-idx="${originalIdx}" data-field="noPelatih" value="${esc(p.noPelatih || '')}" placeholder="No Pelatih..." ${isOwnedByOther ? 'readonly' : ''}></td>
                    <td class="del-cell no-print">${isOwnedByOther ? '' : `<button type="button" class="del-btn" data-del="${originalIdx}">✕</button>`}</td>
                </tr>`;
            });
            tbody.innerHTML = html;
        }

        let totalPeserta = filtered.length, totalNomor = 0, totalBiaya = 0;
        filtered.forEach(p => { totalNomor += hitungNomorRaw(p); totalBiaya += hitungBiayaRaw(p); });

        if (tfoot) {
            tfoot.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:right; padding-right:10px;">JUMLAH :</td>
                    <td colspan="17" style="text-align:center; background:#e0f2fe; color:#0369a1;">${totalNomor} Nomor</td>
                    <td style="text-align:right; background:#dcfce7; color:#166534;">${formatRupiah(totalBiaya)}</td>
                    <td colspan="4" style="text-align:center; background:#f8fafc; color:#475569;">👤 ${totalPeserta} Peserta</td>
                </tr>
            `;
        }

        updateBulkButtons();
        applyHiddenColumns();
    }

    // ============================================================
    // TAMBAH PESERTA / CLEAR ALL
    // ============================================================
    window.tambahPesertaBaru = function() {
        if (currentUser?.role === 'club' && checkClubLocked()) {
            alert('🔒 Pendaftaran sudah dikunci oleh panitia.');
            return;
        }
        document.querySelectorAll('.filter-row input').forEach(i => i.value = '');
        filterState = {};
        const clubObj = currentUser?.role === 'club' ? clubs.find(c => c.id === currentUser.clubId) : null;
        const newP = {
            id: newId(),
            nama: '', jk: '', klub: clubObj ? clubObj.namaClub : '', tahun: '', seed: '',
            kbgb25: false, kbgd25: false, fins25: false,
            gb25: false, gb50: false, gb100: false,
            gd25: false, gd50: false, gd100: false,
            gpg25: false, gpg50: false, gpg100: false,
            gkp25: false, gkp50: false, gkp100: false,
            im100: false, im200: false,
            ket: '', namaPelatih: clubObj ? clubObj.official : '', noPelatih: clubObj ? (clubObj.waOriginal || clubObj.wa) : '',
            hasil: {}, ketHasil: {}, statusHasil: {},
            ownerClubId: currentUser?.role === 'club' ? currentUser.clubId : null
        };
        dataPeserta.push(newP);
        isDirty = true;
        renderTable();
        saveData();
        setTimeout(() => {
            const rows = document.querySelectorAll('#tbody tr');
            if (rows.length > 0) {
                const lastRow = rows[rows.length - 1];
                const inputName = lastRow.querySelector('input.nama');
                if (inputName) { inputName.focus(); const scroll = document.getElementById('sheetScroll'); if (scroll) scroll.scrollTop = scroll.scrollHeight; }
            }
        }, 100);
    };

    window.clearAll = async function() {
        if (currentUser?.role !== 'admin') { alert('❌ Hanya admin yang bisa reset semua data.'); return; }
        if (dataPeserta.length === 0) return;
        if (!(await uiConfirm('Hapus SEMUA data peserta?\n\nTindakan ini menghapus seluruh atlet dan hasil dari database, dan tidak bisa dibatalkan.', '🗑️ Hapus semua'))) return;
        dataPeserta = [];
        globalHarga = 0;
        const h = document.getElementById('inpHarga'); if (h) h.value = '0';
        selectedRows.clear();
        document.querySelectorAll('.filter-row input').forEach(i => i.value = '');
        filterState = {};
        sortCol = ''; sortDir = 1;
        isDirty = true;
        renderTable(); saveData();
    };

    // ============================================================
    // EVENT LISTENERS FORM A3
    // ============================================================
    document.getElementById('tbody').addEventListener('input', function(e) {
        const target = e.target;
        if (target.tagName === 'INPUT' && (target.type === 'text' || target.type === 'number') && !target.readOnly && target.dataset.idx) {
            const idx = idxById(target.dataset.idx);
            const field = target.dataset.field;
            if (idx < 0 || !field) return;
            if (currentUser?.role === 'club' && dataPeserta[idx]?.ownerClubId !== currentUser.clubId) return;
            dataPeserta[idx][field] = target.value;
            isDirty = true;
            saveData();
            if (field === 'tahun') {
                const row = target.closest('tr');
                if (row) {
                    const agCell = row.querySelector('.ag-cell');
                    const agData = hitungGrup(target.value);
                    const nama = dataPeserta[idx].nama || '';
                    if (agCell) agCell.textContent = agData ? groupName(agData.kode) : (nama ? '⚠️ -' : '-');
                    // Perbarui checkbox nomor sesuai group baru (sebelumnya tetap disabled sampai halaman di-render ulang)
                    const pRow = dataPeserta[idx];
                    row.querySelectorAll('td.cb-cell input[type=checkbox]').forEach(cb => {
                        const ev = cb.dataset.field;
                        const allowed = isEventAllowedForPeserta(pRow, ev);
                        cb.disabled = !allowed;
                        const lbl = cb.closest('label');
                        if (lbl) lbl.style.cssText = allowed ? '' : 'opacity:0.35; cursor:not-allowed; background:#f1f5f9;';
                        cb.closest('td').title = allowed ? '' : 'Nomor ini tidak dibuka untuk group atlet';
                        if (!allowed && pRow[ev]) { pRow[ev] = false; cb.checked = false; }
                    });
                    const biayaRow = row.querySelector('.biaya-auto');
                    if (biayaRow) biayaRow.value = formatRupiah(hitungBiayaRaw(pRow));
                    updateDashboard();
                    const valid = hasValidTahun(dataPeserta[idx]);
                    if (nama && !valid) {
                        target.style.border = '2px solid #dc2626';
                        target.style.background = '#fef2f2';
                    } else {
                        target.style.border = '';
                        target.style.background = '';
                    }
                }
            }
        }
    });

    document.getElementById('tbody').addEventListener('change', function(e) {
        const target = e.target;
        if (target.type === 'checkbox' && target.dataset.field) {
            const idx = idxById(target.dataset.idx);
            if (idx < 0) return;
            if (currentUser?.role === 'club' && dataPeserta[idx]?.ownerClubId !== currentUser.clubId) return;
            if (target.checked && !isEventAllowedForPeserta(dataPeserta[idx], target.dataset.field)) {
                target.checked = false;
                alert('❌ Nomor ini tidak dibuka untuk group atlet tersebut.');
                return;
            }
            dataPeserta[idx][target.dataset.field] = target.checked;
            isDirty = true;
            const row = target.closest('tr');
            if (row) {
                const biayaInput = row.querySelector('.biaya-auto');
                if (biayaInput) biayaInput.value = formatRupiah(hitungBiayaRaw(dataPeserta[idx]));
            }
            updateDashboard();
            saveData();
        }
        else if (target.tagName === 'SELECT' && target.dataset.idx) {
            const idx = idxById(target.dataset.idx);
            if (idx < 0) return;
            if (currentUser?.role === 'club' && dataPeserta[idx]?.ownerClubId !== currentUser.clubId) return;
            dataPeserta[idx][target.dataset.field] = target.value;
            isDirty = true;
            saveData();
        }
    });

    document.getElementById('tbody').addEventListener('click', async function(e) {
        if (e.target.classList.contains('del-btn')) {
            const delId = e.target.dataset.del;
            const p0 = dataPeserta[idxById(delId)];
            if (!p0) return;
            if (currentUser?.role === 'club' && p0.ownerClubId !== currentUser.clubId) { alert('❌ Bukan atlet Anda.'); return; }
            if (await uiConfirm(`Hapus peserta "${p0.nama || '(tanpa nama)'}"?`, '🗑️ Hapus')) {
                const idx = idxById(delId);   // cari ulang: data bisa berubah selama dialog terbuka
                if (idx < 0) return;
                dataPeserta.splice(idx, 1);
                selectedRows.clear();
                isDirty = true;
                renderTable();
                saveData();
            }
        }
    });

    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', function() {
            const col = this.dataset.sort;
            document.querySelectorAll('th.sortable').forEach(t => { t.classList.remove('active'); const si = t.querySelector('.sort-icon'); if (si) si.textContent = '↕'; });
            if (sortCol === col) { sortDir *= -1; } else { sortCol = col; sortDir = 1; }
            this.classList.add('active');
            const si = this.querySelector('.sort-icon');
            if (si) si.textContent = sortDir === 1 ? '↑' : '↓';
            renderTable();
        });
    });
