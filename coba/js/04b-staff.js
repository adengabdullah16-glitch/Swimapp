// Swimapp - Kelola Admin (staff): admin pendaftar & admin cetak
    // ============================================================
    // KELOLA ADMIN — hanya super admin (tabel admins). Akun dibuat/diubah lewat Edge Function "manage-staff"
    // (service role), jadi tidak perlu email aktif dan password tidak pernah disimpan di tabel kita.
    // ============================================================
    const STAFF_LEVEL_LABEL = { pendaftar: '📝 Admin Pendaftar', cetak: '🖨️ Admin Cetak' };
    const STAFF_TAB_LABEL = { form: 'FORM A3', bukuacara: 'BUKU ACARA', startinglist: 'STARTINGLIST', result: 'RESULT', sertifikat: 'SERTIFIKAT', bestswimmer: 'PERENANG TERBAIK', timer: 'TIMER' };
    let staffList = [];
    let staffEditId = null;      // user_id yang sedang diedit (null = mode tambah akun)
    let staffBusy = false;

    function genStaffPassword(len) {
        len = len || 10;
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';   // tanpa 0/O/1/l/I biar tidak salah baca
        const arr = new Uint32Array(len);
        crypto.getRandomValues(arr);
        return Array.from(arr, n => chars[n % chars.length]).join('');
    }

    async function callStaffFn(body) {
        const { data, error } = await sb.functions.invoke('manage-staff', { body });
        if (error) {
            let msg = error.message || 'Gagal memanggil server.';
            try {
                if (error.context && typeof error.context.json === 'function') {
                    const j = await error.context.json();
                    if (j && j.error) msg = j.error;
                }
            } catch (e) { /* abaikan */ }
            if (/not found|Failed to send|FunctionsFetchError|FunctionsRelayError/i.test(msg)) {
                msg = 'Edge Function "manage-staff" belum di-deploy di Supabase (atau jaringan bermasalah).';
            }
            throw new Error(msg);
        }
        if (data && data.error) throw new Error(data.error);
        return data;
    }

    function staffTabChecked() {
        return [...document.querySelectorAll('#staffTabChecks input[type=checkbox]:checked')].map(i => i.value);
    }
    function renderStaffTabChecks(selected) {
        const box = document.getElementById('staffTabChecks');
        if (!box) return;
        const basePool = (typeof STAFF_TAB_POOL !== 'undefined' && Array.isArray(STAFF_TAB_POOL.cetak))
            ? STAFF_TAB_POOL.cetak
            : Object.keys(STAFF_TAB_LABEL).filter(t => t !== 'form');
        const pool = basePool.includes('timer') ? basePool : [...basePool, 'timer'];
        const sel = Array.isArray(selected) && selected.length ? selected : STAFF_CETAK_DEFAULT;
        box.innerHTML = pool.map(t => `<label><input type="checkbox" value="${t}" ${sel.includes(t) ? 'checked' : ''}> ${STAFF_TAB_LABEL[t] || t.toUpperCase()}</label>`).join('');
    }
    window.onStaffLevelChange = function() {
        const lv = val('selStaffLevel');
        const wrap = document.getElementById('staffTabWrap');
        if (wrap) wrap.style.display = lv === 'cetak' ? '' : 'none';
    };
    window.generateStaffPassword = function() { setVal('inpStaffPassword', genStaffPassword(10)); };

    function showStaffCred(judul, login, password) {
        const box = document.getElementById('staffCredBox');
        if (!box) return;
        box.style.display = 'block';
        box.innerHTML = `<div class="staff-cred-title">${esc(judul)}</div>
            <div class="staff-cred-row"><span>Login</span><b>${esc(login)}</b></div>
            <div class="staff-cred-row"><span>Password</span><b>${esc(password)}</b></div>
            <div class="staff-cred-warn">⚠️ Password ini hanya tampil SEKARANG. Salin lalu kirim ke yang bersangkutan. Setelah halaman ditutup/di-refresh tidak bisa dilihat lagi (kalau lupa, gunakan Reset PW).</div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                <button type="button" class="btn btn-primary btn-xs" id="btnCopyStaffCred">📋 Salin Login & Password</button>
                <button type="button" class="btn btn-outline btn-xs" id="btnCloseStaffCred">Tutup</button>
            </div>`;
        const text = 'Login: ' + login + '\nPassword: ' + password;
        document.getElementById('btnCopyStaffCred').onclick = async function() {
            try { await navigator.clipboard.writeText(text); showToast('📋 Disalin', null, 1200); }
            catch (e) { window.prompt('Salin teks berikut:', text); }
        };
        document.getElementById('btnCloseStaffCred').onclick = function() { box.style.display = 'none'; box.innerHTML = ''; };
        box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function resetStaffForm() {
        staffEditId = null;
        setVal('inpStaffNama', ''); setVal('inpStaffLogin', ''); setVal('inpStaffPassword', '');
        setVal('selStaffLevel', 'pendaftar');
        const login = document.getElementById('inpStaffLogin'); if (login) login.disabled = false;
        const pw = document.getElementById('staffPwGroup'); if (pw) pw.style.display = '';
        const btn = document.getElementById('btnSaveStaff'); if (btn) btn.textContent = '➕ BUAT AKUN';
        const cancel = document.getElementById('btnCancelStaffEdit'); if (cancel) cancel.style.display = 'none';
        renderStaffTabChecks(null);
        onStaffLevelChange();
    }

    window.renderStaffAccounts = async function() {
        const container = document.getElementById('staffAccountsContainer');
        if (!container || !isAdmin()) return;
        if (!document.getElementById('staffTabChecks').children.length) renderStaffTabChecks(null);
        onStaffLevelChange();
        const { data, error } = await sb.from('admin_staff').select('*').order('created_at');
        if (error) {
            const missing = error.code === 'PGRST205' || error.code === '42P01' || error.status === 404;
            container.innerHTML = `<div class="club-empty">${missing
                ? '⚠️ Tabel <b>admin_staff</b> belum dibuat. Jalankan <b>sql/staff-setup.sql</b> di Supabase (SQL Editor) dulu.'
                : '❌ Gagal memuat daftar admin: ' + esc(translateAuthError(error))}</div>`;
            return;
        }
        staffList = data || [];
        if (!staffList.length) { container.innerHTML = '<div class="club-empty">Belum ada admin pendaftar / admin cetak.</div>'; return; }
        let html = `<table class="club-table"><thead><tr>
            <th>NAMA</th><th>LOGIN</th><th>LEVEL</th><th>TAB AKSES</th><th>STATUS</th><th style="text-align:right;">AKSI</th>
        </tr></thead><tbody>`;
        staffList.forEach(s => {
            const tabs = staffTabsFor(s.level, s.tab_akses).map(t => STAFF_TAB_LABEL[t] || t).join(', ') || '-';
            html += `<tr>
                <td><div class="club-name">${esc(s.nama || '-')}</div><div class="club-meta">Dibuat: ${new Date(s.created_at).toLocaleDateString('id-ID')}</div></td>
                <td>${esc(s.login || '')}</td>
                <td>${esc(STAFF_LEVEL_LABEL[s.level] || s.level)}</td>
                <td style="font-size:11px;">${esc(tabs)}</td>
                <td>${s.aktif ? '<span style="color:#059669; font-weight:900;">🔓 AKTIF</span>' : '<span style="color:#dc2626; font-weight:900;">⛔ NONAKTIF</span>'}</td>
                <td class="actions-cell">
                    <button type="button" class="btn btn-outline btn-xs" onclick="editStaff('${s.user_id}')">✏️ Edit</button>
                    <button type="button" class="btn btn-outline btn-xs" onclick="resetStaffPassword('${s.user_id}')">🔑 Reset PW</button>
                    <button type="button" class="btn ${s.aktif ? 'btn-lock' : 'btn-unlock'} btn-xs" onclick="toggleStaffActive('${s.user_id}')">${s.aktif ? '⛔ Nonaktifkan' : '🔓 Aktifkan'}</button>
                    <button type="button" class="btn btn-danger btn-xs" onclick="deleteStaff('${s.user_id}')">🗑️</button>
                </td>
            </tr>`;
        });
        container.innerHTML = html + '</tbody></table>';
    };

    window.saveStaff = async function() {
        if (!isAdmin() || staffBusy) return;
        const nama = val('inpStaffNama'), login = val('inpStaffLogin').toLowerCase(), level = val('selStaffLevel');
        let password = document.getElementById('inpStaffPassword').value || '';
        const tabs = level === 'cetak' ? staffTabChecked() : ['form'];
        if (!nama) { alert('❌ Nama wajib diisi.'); return; }
        if (!STAFF_TAB_POOL[level]) { alert('❌ Pilih level admin.'); return; }
        if (level === 'cetak' && !tabs.length) { alert('❌ Pilih minimal 1 tab untuk Admin Cetak.'); return; }
        const btn = document.getElementById('btnSaveStaff');
        staffBusy = true; btn.disabled = true;
        try {
            if (staffEditId) {
                await callStaffFn({ action: 'update', user_id: staffEditId, nama, level, tab_akses: tabs });
                showToast('✅ Perubahan disimpan', null, 1800);
                resetStaffForm();
            } else {
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) { alert('❌ Login harus berformat email, mis. pendaftar1@swimapp.local (tidak harus email aktif).'); return; }
                if (!password) { password = genStaffPassword(10); setVal('inpStaffPassword', password); }
                if (password.length < 6) { alert('❌ Password minimal 6 karakter.'); return; }
                btn.textContent = '⏳ MEMBUAT AKUN...';
                await callStaffFn({ action: 'create', nama, login, password, level, tab_akses: tabs });
                showStaffCred('✅ Akun ' + (STAFF_LEVEL_LABEL[level] || level) + ' berhasil dibuat', login, password);
                resetStaffForm();
            }
            await renderStaffAccounts();
        } catch (e) {
            alert('❌ ' + e.message);
        } finally {
            staffBusy = false; btn.disabled = false;
            btn.textContent = staffEditId ? '💾 SIMPAN PERUBAHAN' : '➕ BUAT AKUN';
        }
    };

    window.editStaff = function(uid) {
        const s = staffList.find(x => x.user_id === uid);
        if (!s) return;
        staffEditId = uid;
        setVal('inpStaffNama', s.nama || ''); setVal('inpStaffLogin', s.login || ''); setVal('selStaffLevel', s.level);
        document.getElementById('inpStaffLogin').disabled = true;
        document.getElementById('staffPwGroup').style.display = 'none';
        renderStaffTabChecks(staffTabsFor(s.level, s.tab_akses));
        onStaffLevelChange();
        document.getElementById('btnSaveStaff').textContent = '💾 SIMPAN PERUBAHAN';
        document.getElementById('btnCancelStaffEdit').style.display = '';
        document.getElementById('inpStaffNama').scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.cancelStaffEdit = function() { resetStaffForm(); };

    window.resetStaffPassword = async function(uid) {
        const s = staffList.find(x => x.user_id === uid);
        if (!s) return;
        const input = window.prompt('Password baru untuk ' + (s.nama || s.login) + '\n(kosongkan = dibuatkan otomatis, min. 6 karakter):', '');
        if (input === null) return;
        const pw = input.trim() || genStaffPassword(10);
        if (pw.length < 6) { alert('❌ Password minimal 6 karakter.'); return; }
        try {
            await callStaffFn({ action: 'reset_password', user_id: uid, password: pw });
            showStaffCred('🔑 Password baru untuk ' + (s.nama || s.login), s.login, pw);
        } catch (e) { alert('❌ ' + e.message); }
    };

    window.toggleStaffActive = async function(uid) {
        const s = staffList.find(x => x.user_id === uid);
        if (!s) return;
        const ke = !s.aktif;
        if (!ke && !(await uiConfirm(`Nonaktifkan akun "${s.nama || s.login}"?\n\nAkun tidak bisa login dan akses datanya langsung ditutup. Bisa diaktifkan lagi kapan saja.`, '⛔ Nonaktifkan', true))) return;
        try {
            await callStaffFn({ action: 'set_active', user_id: uid, aktif: ke });
            showToast(ke ? '🔓 Akun diaktifkan' : '⛔ Akun dinonaktifkan', null, 1800);
            await renderStaffAccounts();
        } catch (e) { alert('❌ ' + e.message); }
    };

    window.deleteStaff = async function(uid) {
        const s = staffList.find(x => x.user_id === uid);
        if (!s) return;
        if (!(await uiConfirm(`Hapus permanen akun "${s.nama || s.login}"?\n\nAkun login-nya ikut terhapus dan tidak bisa dikembalikan. (Kalau hanya ingin menutup akses sementara, pakai Nonaktifkan.)`, '🗑️ Hapus akun', true))) return;
        try {
            await callStaffFn({ action: 'delete', user_id: uid });
            showToast('🗑️ Akun dihapus', null, 1800);
            if (staffEditId === uid) resetStaffForm();
            await renderStaffAccounts();
        } catch (e) { alert('❌ ' + e.message); }
    };
