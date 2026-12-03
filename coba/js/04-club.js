// Swimapp - Club dan matriks
    // ============================================================
    // CLUB & MATRIKS
    // ============================================================
    window.renderClubAccounts = function() {
        const container = document.getElementById('clubAccountsContainer');
        if (!container) return;
        if (clubs.length === 0) { container.innerHTML = '<div class="club-empty">Belum ada club terdaftar.</div>'; return; }
        let html = `<table class="club-table"><thead><tr>
            <th>CLUB</th><th>OFFICIAL</th><th>EMAIL LOGIN</th><th>WA</th><th>ATLET</th><th>STATUS</th><th style="text-align:right;">AKSI</th>
        </tr></thead><tbody>`;
        clubs.forEach(c => {
            const totalAtlet = dataPeserta.filter(p => p.ownerClubId === c.id).length;
            html += `<tr>
                <td><div class="club-name">${esc(c.namaClub)}</div><div class="club-meta">Daftar: ${new Date(c.createdAt).toLocaleDateString('id-ID')}</div></td>
                <td>${esc(c.official)}</td>
                <td>${esc(c.username)}</td>
                <td><a href="https://wa.me/${esc(c.wa)}" target="_blank" style="color:#059669; font-weight:800; text-decoration:none;">${esc(c.waOriginal || c.wa)}</a></td>
                <td style="text-align:center; font-weight:900;">${totalAtlet}</td>
                <td>${c.locked ? '<span style="color:#dc2626; font-weight:900;">🔒 TERKUNCI</span>' : '<span style="color:#059669; font-weight:900;">🔓 AKTIF</span>'}</td>
                <td class="actions-cell">
                    <button type="button" class="btn ${c.locked ? 'btn-unlock' : 'btn-lock'} btn-xs" onclick="toggleClubLock('${c.id}')">${c.locked ? '🔓 Buka' : '🔒 Kunci'}</button>
                    <button type="button" class="btn btn-outline btn-xs" onclick="resetClubPassword('${c.id}')">📧 Reset PW</button>
                    <button type="button" class="btn btn-danger btn-xs" onclick="deleteClub('${c.id}')">🗑️</button>
                </td>
            </tr>`;
        });
        html += '</tbody></table>';
        container.innerHTML = html;
    };

    window.toggleClubLock = async function(clubId) {
        const c = clubs.find(x => x.id === clubId);
        if (!c) return;
        const { error } = await sb.from('club').update({ locked: !c.locked }).eq('id', clubId);
        if (error) { alert('❌ Gagal mengubah status club: ' + error.message); return; }
        c.locked = !c.locked;
        renderClubAccounts();
    };

    // Admin tidak bisa melihat/mengganti password club. Yang bisa: kirim email reset ke club.
    window.resetClubPassword = async function(clubId) {
        const c = clubs.find(x => x.id === clubId);
        if (!c) return;
        if (!(await uiConfirm(`Kirim email reset password ke ${c.username} (${c.namaClub})?`, '📧 Kirim', false))) return;
        const { error } = await sb.auth.resetPasswordForEmail(c.username, { redirectTo: appRedirectUrl() });
        alert(error ? '❌ ' + translateAuthError(error) : '✅ Email reset terkirim. Minta pelatih membuka email tersebut.');
    };

    window.deleteClub = async function(clubId) {
        const c = clubs.find(x => x.id === clubId);
        if (!c) return;
        if (!(await uiConfirm(`Hapus profil club "${c.namaClub}"?\n\n• Atlet yang sudah didaftarkan TIDAK terhapus, menjadi data manual admin.\n• Akun login (${c.username}) masih ada di Supabase → Authentication. Hapus di sana jika perlu.`, '🗑️ Hapus club'))) return;
        const { error } = await sb.from('club').delete().eq('id', clubId);
        if (error) { alert('❌ Gagal menghapus club: ' + error.message); return; }
        clubs = clubs.filter(x => x.id !== clubId);
        dataPeserta.forEach(p => { if (p.ownerClubId === clubId) { p.ownerClubId = null; snapPeserta.set(p.id, pesertaSer(p)); } });
        renderClubAccounts();
    };

    window.togglePendaftaran = function(checked) {
        if (!kegiatan) return;
        kegiatan.pendaftaran_dibuka = !!checked;
        saveData();
    };

    window.renderMatrixDashboard = function() {
        const wrap = document.getElementById('matrixWrap');
        const infoDiv = document.getElementById('matrixInfo');
        if (!wrap) return;
        if (!groupEventMatrix) loadMatrix();

        let html = '<table class="matrix-table"><thead><tr>';
        html += '<th class="group-col">GROUP</th>';
        EVENTS.forEach(ev => { html += `<th style="min-width:55px;">${ev.header}</th>`; });
        html += '</tr></thead><tbody>';

        GROUP_LIST.forEach(g => {
            html += `<tr><td class="group-name">${groupName(g)}</td>`;
            EVENTS.forEach(ev => {
                const checked = isEventAllowedForGroup(g, ev.key);
                html += `<td class="check-cell"><label title="${ev.fullName} - ${groupName(g)}"><input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleMatrix('${g}','${ev.key}',this.checked)"></label></td>`;
            });
            html += '</tr>';
        });
        html += `<tr class="row-disabled"><td class="group-name" style="background:#fee2e2; color:#991b1b;">TANPA-GROUP</td>`;
        EVENTS.forEach(ev => { html += `<td class="check-cell" style="background:#fef2f2;"><span style="font-size:10px; color:#991b1b; font-weight:900;">🚫</span></td>`; });
        html += `</tr></tbody></table>`;
        wrap.innerHTML = html;

        if (infoDiv) {
            let infoHtml = '';
            GROUP_LIST.forEach(g => {
                const allowed = EVENTS.filter(ev => isEventAllowedForGroup(g, ev.key)).length;
                let cls = 'partial';
                if (allowed === 0) cls = 'none';
                else if (allowed === EVENTS.length) cls = 'all';
                infoHtml += `<span class="matrix-info-item ${cls}">${groupName(g)}: ${allowed}/${EVENTS.length} nomor</span>`;
            });
            infoDiv.innerHTML = infoHtml;
        }
    };

    window.toggleMatrix = function(groupLabel, evKey, checked) {
        if (!groupEventMatrix) loadMatrix();
        if (!groupEventMatrix[groupLabel]) groupEventMatrix[groupLabel] = {};
        groupEventMatrix[groupLabel][evKey] = !!checked;
        const infoDiv = document.getElementById('matrixInfo');
        if (infoDiv) {
            let infoHtml = '';
            GROUP_LIST.forEach(g => {
                const allowed = EVENTS.filter(ev => isEventAllowedForGroup(g, ev.key)).length;
                let cls = 'partial';
                if (allowed === 0) cls = 'none';
                else if (allowed === EVENTS.length) cls = 'all';
                infoHtml += `<span class="matrix-info-item ${cls}">${groupName(g)}: ${allowed}/${EVENTS.length} nomor</span>`;
            });
            infoDiv.innerHTML = infoHtml;
        }
    };

    window.applyMatrixPresetDefault = async function() {
        if (!(await uiConfirm('Isi matriks sesuai PRESET DEFAULT?\n\n• GROUP 6+ & GROUP 6: 4 nomor dasar\n• GROUP 5-1: 14 nomor umum\n• SENIOR: kosong', 'Terapkan preset', false))) return;
        groupEventMatrix = createPresetMatrix();
        renderMatrixDashboard();
    };
    window.applyMatrixAll = async function() {
        if (!(await uiConfirm('Centang SEMUA nomor untuk semua GROUP?', 'Centang semua', false))) return;
        GROUP_LIST.forEach(g => {
            if (!groupEventMatrix[g]) groupEventMatrix[g] = {};
            EVENTS.forEach(ev => { groupEventMatrix[g][ev.key] = true; });
        });
        renderMatrixDashboard();
    };
    window.applyMatrixNone = async function() {
        if (!(await uiConfirm('Kosongkan SEMUA nomor untuk semua GROUP?', 'Kosongkan'))) return;
        GROUP_LIST.forEach(g => {
            if (!groupEventMatrix[g]) groupEventMatrix[g] = {};
            EVENTS.forEach(ev => { groupEventMatrix[g][ev.key] = false; });
        });
        renderMatrixDashboard();
    };
    window.saveMatrixAndApply = async function() {
        if (!groupEventMatrix) loadMatrix();
        let uncheckCount = 0;
        dataPeserta.forEach(p => {
            EVENTS.forEach(ev => {
                if (p[ev.key] && !isEventAllowedForPeserta(p, ev.key)) uncheckCount++;
            });
        });
        if (uncheckCount > 0) {
            if (!(await uiConfirm(`⚠️ ${uncheckCount} pilihan nomor akan otomatis di-UNCHECK.\n\nLanjutkan?`, 'Simpan & uncheck'))) return;
        }
        let totalUnchecked = 0;
        dataPeserta.forEach(p => {
            EVENTS.forEach(ev => {
                if (p[ev.key] && !isEventAllowedForPeserta(p, ev.key)) {
                    p[ev.key] = false;
                    totalUnchecked++;
                }
            });
        });
        saveMatrix();
        isDirty = true;
        saveData();
        renderTable();
        renderMatrixDashboard();
        const toast = document.getElementById('saveToast');
        if (toast) {
            toast.textContent = totalUnchecked > 0 ? `💾 Tersimpan (${totalUnchecked} di-uncheck)` : '💾 Tersimpan';
            toast.classList.add('show');
            setTimeout(() => { toast.classList.remove('show'); toast.textContent = '💾 Tersimpan'; }, 2500);
        }
    };

    window.doChangePassword = async function() {
        const oldPwd = document.getElementById('inpOldPassword').value || '';
        const newPwd = document.getElementById('inpNewPassword').value || '';
        const confirmPwd = document.getElementById('inpConfirmPassword').value || '';
        if (!oldPwd || !newPwd || !confirmPwd) { alert('❌ Semua kolom harus diisi!'); return; }
        if (newPwd.length < 6) { alert('❌ Password baru minimal 6 karakter!'); return; }
        if (newPwd !== confirmPwd) { alert('❌ Konfirmasi password tidak cocok!'); return; }
        try {
            const { error: e1 } = await sb.auth.signInWithPassword({ email: currentUser.email, password: oldPwd });
            if (e1) { alert('❌ Password lama salah!'); return; }
            const { error: e2 } = await sb.auth.updateUser({ password: newPwd });
            if (e2) throw e2;
            ['inpOldPassword', 'inpNewPassword', 'inpConfirmPassword'].forEach(id => setVal(id, ''));
            hideAllPasswords();
            alert('✅ Password berhasil diubah!');
        } catch (e) { alert('❌ Gagal: ' + translateAuthError(e)); }
    };

