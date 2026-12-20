// Swimapp - Auth (Supabase) dan role UI
    // ============================================================
    // AUTH (SUPABASE)
    // ============================================================
    function val(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
    function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }
    function appRedirectUrl() { return location.origin + location.pathname; }

    function translateAuthError(err) {
        const m = (err && (err.message || String(err))) || '';
        if (/Invalid login credentials/i.test(m)) return 'Email atau password salah.';
        if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Buka email Anda dan klik link konfirmasi.';
        if (/already registered|already been registered/i.test(m)) return 'Email ini sudah terdaftar. Silakan login.';
        if (/rate limit|too many|security purposes/i.test(m)) return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
        if (/Password should be|weak password/i.test(m)) return 'Password terlalu lemah (minimal 6 karakter).';
        if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Tidak ada koneksi ke server. Periksa internet Anda.';
        return m;
    }
    function isNetworkError(err) {
        return /Failed to fetch|NetworkError|Load failed|network|timeout/i.test((err && err.message) || '');
    }

    function switchLoginTab(tab) {
        document.querySelectorAll('.login-tab').forEach(t => t.classList.toggle('active', t.dataset.logintab === tab));
        const map = { login: 'formLogin', register: 'formRegister', recovery: 'formRecovery' };
        Object.values(map).forEach(id => document.getElementById(id).classList.remove('active'));
        document.getElementById(map[tab] || 'formLogin').classList.add('active');
        document.getElementById('loginTabs').style.display = tab === 'recovery' ? 'none' : '';
        ['loginError', 'loginInfo', 'registerError', 'registerSuccess', 'recoveryError'].forEach(id => {
            const el = document.getElementById(id); if (el) el.classList.remove('show');
        });
    }
    window.switchLoginTab = switchLoginTab;

    function showMsg(id, msg) { const el = document.getElementById(id); if (!el) return; el.textContent = msg; el.classList.add('show'); }
    function showLoginError(msg) { document.getElementById('loginInfo').classList.remove('show'); showMsg('loginError', msg); }
    function showRegisterError(msg) { document.getElementById('registerSuccess').classList.remove('show'); showMsg('registerError', msg); }
    function showRegisterSuccess(msg) { document.getElementById('registerError').classList.remove('show'); showMsg('registerSuccess', msg); }
    function setBootStatus(msg) { const el = document.getElementById('bootStatus'); if (el) el.textContent = msg || ''; }

    window.doRegisterPeserta = async function() {
        const namaClub = val('inpRegClub'), official = val('inpRegOfficial'), wa = val('inpRegWa');
        const email = val('inpRegEmail').toLowerCase();
        const pass = document.getElementById('inpRegPassword').value || '';
        const pass2 = document.getElementById('inpRegPassword2').value || '';
        if (!namaClub || !official || !wa || !email || !pass || !pass2) { showRegisterError('❌ Semua field wajib diisi!'); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showRegisterError('❌ Format email tidak valid.'); return; }
        if (pass.length < 6) { showRegisterError('❌ Password minimal 6 karakter!'); return; }
        if (pass !== pass2) { showRegisterError('❌ Konfirmasi password tidak cocok!'); return; }
        if (wa.replace(/\D/g, '').length < 9) { showRegisterError('❌ No. WA tidak valid (min. 9 digit angka).'); return; }

        const btn = document.getElementById('btnRegisterPeserta');
        btn.disabled = true; btn.textContent = '⏳ MEMBUAT AKUN...';
        try {
            const { data, error } = await sb.auth.signUp({
                email, password: pass,
                options: { data: { nama_club: namaClub, official, wa }, emailRedirectTo: appRedirectUrl() }
            });
            if (error) throw error;
            if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                showRegisterError('❌ Email ini sudah terdaftar. Silakan login.');
                return;
            }
            ['inpRegClub', 'inpRegOfficial', 'inpRegWa', 'inpRegEmail', 'inpRegPassword', 'inpRegPassword2'].forEach(id => setVal(id, ''));
            if (data.session) {
                showRegisterSuccess('✅ Akun berhasil dibuat. Memuat aplikasi...');
                await bootAfterLogin(data.user);
            } else {
                showRegisterSuccess('✅ Akun dibuat. Cek email ' + email + ', klik link konfirmasi, lalu login.');
                setVal('inpLoginEmail', email);
            }
        } catch (e) {
            showRegisterError('❌ ' + translateAuthError(e));
        } finally {
            btn.disabled = false; btn.textContent = '📝 BUAT AKUN CLUB';
        }
    };

    window.doLoginPeserta = async function() {
        const email = val('inpLoginEmail').toLowerCase();
        const pass = document.getElementById('inpLoginPassword').value || '';
        if (!email || !pass) { showLoginError('❌ Email & password wajib diisi.'); return; }
        const btn = document.getElementById('btnLoginPeserta');
        btn.disabled = true; btn.textContent = '⏳ MEMPROSES...';
        try {
            const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
            if (error) throw error;
            setVal('inpLoginPassword', '');
            await bootAfterLogin(data.user);
        } catch (e) {
            showLoginError('❌ ' + translateAuthError(e));
        } finally {
            btn.disabled = false; btn.textContent = '🔓 MASUK APLIKASI';
        }
    };

    window.doForgotPassword = async function() {
        const email = val('inpLoginEmail').toLowerCase();
        if (!email) { showLoginError('❌ Isi EMAIL Anda dulu, lalu klik "Lupa password?" lagi.'); return; }
        try {
            const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: appRedirectUrl() });
            if (error) throw error;
            document.getElementById('loginError').classList.remove('show');
            showMsg('loginInfo', '📧 Link reset password dikirim ke ' + email + '. Buka link itu di perangkat ini.');
        } catch (e) { showLoginError('❌ ' + translateAuthError(e)); }
    };

    window.doSetNewPassword = async function() {
        const p1 = document.getElementById('inpRecPass').value || '';
        const p2 = document.getElementById('inpRecPass2').value || '';
        if (p1.length < 6) { showMsg('recoveryError', '❌ Password minimal 6 karakter.'); return; }
        if (p1 !== p2) { showMsg('recoveryError', '❌ Konfirmasi password tidak cocok.'); return; }
        const btn = document.getElementById('btnSetNewPass');
        btn.disabled = true;
        try {
            const { error } = await sb.auth.updateUser({ password: p1 });
            if (error) throw error;
            history.replaceState(null, '', appRedirectUrl());
            const { data } = await sb.auth.getUser();
            switchLoginTab('login');
            showMsg('loginInfo', '✅ Password baru tersimpan.');
            if (data && data.user) await bootAfterLogin(data.user);
        } catch (e) { showMsg('recoveryError', '❌ ' + translateAuthError(e)); }
        finally { btn.disabled = false; }
    };

    // Logout: satu ketuk + konfirmasi di dalam halaman.
    // Sesi dihapus dari perangkat ini saja (scope 'local'), jadi tetap berhasil walau koneksi ke server gagal.
    let loggingOut = false;
    window.doLogout = async function() {
        const pending = syncState !== 'ok' || !!syncTimer || syncing;
        const msg = pending
            ? 'Keluar dari aplikasi?\n\nMasih ada perubahan yang sedang disimpan. Aplikasi akan mencoba menyimpannya dulu (maks. 5 detik).'
            : 'Keluar dari aplikasi?';
        if (!(await uiConfirm(msg, '🚪 Logout'))) return;
        const btn = document.querySelector('.logout-btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Keluar...'; }
        if (pending) { try { await Promise.race([flushSync(), sleep(5000)]); } catch (e) {} }
        loggingOut = true;
        try { if (rtChannel) sb.removeChannel(rtChannel); } catch (e) {}
        try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
        // Jaga-jaga: pastikan token sesi Supabase benar-benar terhapus dari browser
        try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
        location.reload();
    };

    function hideLoginOverlay() { document.getElementById('loginOverlay').classList.add('hidden'); }
    function showLoginOverlay() { document.getElementById('loginOverlay').classList.remove('hidden'); }

    // ============================================================
    // ROLE UI
    // ============================================================
    const TABS_ADMIN = [
        { id: 'dashboard', label: '🏠 DASHBOARD' },
        { id: 'timer', label: '⏱️ TIMER' },
        { id: 'form', label: '📝 FORM A3' },
        { id: 'startinglist', label: '📋 STARTINGLIST' },
        { id: 'bukuacara', label: '📖 BUKU ACARA' },
        { id: 'result', label: '📊 RESULT' },
        { id: 'sertifikat', label: '🏅 SERTIFIKAT' },
        { id: 'bestswimmer', label: '🏆 PERENANG TERBAIK' }
    ];
    const TABS_CLUB = [{ id: 'form', label: '📝 PENDAFTARAN ATLET' }];

    // ----- Staff: ADMIN PENDAFTAR & ADMIN CETAK (diatur super admin di Dashboard > Kelola Admin) -----
    // pendaftar = hanya Form A3 (boleh menulis data atlet); cetak = tab cetak terpilih (hanya baca).
    const STAFF_TAB_POOL = { pendaftar: ['form'], cetak: ['bukuacara', 'startinglist', 'result', 'sertifikat', 'bestswimmer', 'timer'] };
    const STAFF_CETAK_DEFAULT = ['result', 'sertifikat', 'bestswimmer'];
    function staffTabsFor(level, tabAkses) {
        const pool = STAFF_TAB_POOL[level];
        if (!pool) return [];
        if (level === 'pendaftar') return pool.slice();
        const picked = Array.isArray(tabAkses) ? pool.filter(t => tabAkses.includes(t)) : [];
        return picked.length ? picked : STAFF_CETAK_DEFAULT.slice();
    }
    function currentTabs() {
        if (currentUser?.role === 'admin') return TABS_ADMIN;
        if (currentUser?.role === 'staff') return TABS_ADMIN.filter(t => (currentUser.tabs || []).includes(t.id));
        return TABS_CLUB;
    }

    function buildTabs() {
        const container = document.getElementById('sheetTabs');
        const tabs = currentTabs();
        container.innerHTML = tabs.map((t, i) => `<button type="button" class="sheet-tab${i === 0 ? ' active' : ''}" data-sheet="${t.id}">${t.label}</button>`).join('');
        container.querySelectorAll('.sheet-tab').forEach(tab => {
            tab.addEventListener('click', function() {
                container.querySelectorAll('.sheet-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
                this.classList.add('active');
                const v = document.getElementById('view-' + this.dataset.sheet);
                if (v) v.classList.add('active');
                onTabOpen(this.dataset.sheet);
            });
        });
        const firstView = document.getElementById('view-' + tabs[0].id);
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        if (firstView) firstView.classList.add('active');
        onTabOpen(tabs[0].id);
    }

    function onTabOpen(sheetId) {
        const slStyle = document.getElementById('slPageStyle');   // sisa pengaturan kertas Startinglist tidak boleh terbawa ke tab lain
        if (slStyle) slStyle.remove();
        if (sheetId === 'timer') initTimerTab();
        else if (sheetId === 'bukuacara') renderBukuAcara();
        else if (sheetId === 'startinglist') renderStartinglist();
        else if (sheetId === 'result') { populateResultEvents(); renderResult(); }
        else if (sheetId === 'sertifikat') renderSertifikat();
        else if (sheetId === 'bestswimmer') renderBestSwimmer();
        else if (sheetId === 'form') renderTable();
        else if (sheetId === 'dashboard') { renderClubAccounts(); renderMatrixDashboard(); if (typeof renderStaffAccounts === 'function') renderStaffAccounts(); }
    }

    function applyRoleUI() {
        const roleBadge = document.getElementById('roleBadge');
        const subEl = document.getElementById('globalSubtitle');
        if (currentUser?.role === 'admin') {
            roleBadge.textContent = '👑 ADMIN';
            roleBadge.style.background = 'rgba(251,191,36,.3)';
            roleBadge.style.borderColor = '#fbbf24';
        } else if (currentUser?.role === 'staff') {
            roleBadge.textContent = (currentUser.level === 'cetak' ? '🖨️ ADMIN CETAK' : '📝 ADMIN PENDAFTAR');
            roleBadge.style.background = 'rgba(52,211,153,.3)';
            roleBadge.style.borderColor = '#34d399';
        } else if (currentUser?.role === 'club') {
            roleBadge.textContent = '🏊 ' + (currentUser.namaClub || 'CLUB').toUpperCase();
            roleBadge.style.background = 'rgba(255,255,255,.25)';
            roleBadge.style.borderColor = 'rgba(255,255,255,.4)';
        }
        if (subEl) subEl.textContent = globalNamaKegiatan;
        document.body.classList.remove('role-admin','role-club','role-staff');
        document.body.classList.add(currentUser?.role === 'admin' ? 'role-admin' : (currentUser?.role === 'staff' ? 'role-staff' : 'role-club'));
        document.querySelectorAll('.admin-only').forEach(el => { el.style.display = currentUser?.role === 'admin' ? '' : 'none'; });
        document.querySelectorAll('.peserta-only').forEach(el => { el.style.display = currentUser?.role === 'club' ? '' : 'none'; });
        const btnImport = document.getElementById('btnImportPeserta');
        if (btnImport) btnImport.style.display = currentUser?.role === 'club' ? 'inline-flex' : 'none';
        buildTabs();
    }
