// Swimapp - Inisialisasi aplikasi (harus dimuat paling akhir)
    // ============================================================
    // INIT APLIKASI
    // ============================================================
    (async function initApp() {
        setupPasswordToggles();
        try { const rawHidden = localStorage.getItem(STORAGE_HIDDEN_COLS); if (rawHidden) hiddenCols = new Set(JSON.parse(rawHidden)); } catch (e) {}
        groupEventMatrix = createPresetMatrix();

        const namaKegiatanEl = document.getElementById('inpNamaKegiatan');
        if (namaKegiatanEl) {
            namaKegiatanEl.addEventListener('input', function() {
                updateGlobalTitle();
                isDirty = true;
                saveData();
            });
        }

        showLoginOverlay();
        if (!sb) {
            showLoginError('❌ Library Supabase gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.');
            return;
        }
        sb.auth.onAuthStateChange((event) => {
            if (event === 'PASSWORD_RECOVERY') { showLoginOverlay(); switchLoginTab('recovery'); }
        });
        if (IS_RECOVERY) { switchLoginTab('recovery'); return; }

        setBootStatus('⏳ Memeriksa sesi login...');
        try {
            const { data } = await sb.auth.getSession();
            setBootStatus('');
            if (data && data.session) await bootAfterLogin(data.session.user);
        } catch (e) {
            setBootStatus('');
            showLoginError('❌ ' + translateAuthError(e));
        }
    })();

    // Coba kirim ulang begitu internet kembali
    window.addEventListener('online', () => { if (syncState !== 'ok') syncNow(); });

    window.addEventListener('beforeunload', function(e) {
        if (loggingOut) return;
        if (syncState !== 'ok' || syncTimer || syncing) {
            syncNow();
            e.preventDefault();
            e.returnValue = 'Ada data yang belum tersimpan ke server. Yakin ingin keluar?';
            return e.returnValue;
        }
    });

