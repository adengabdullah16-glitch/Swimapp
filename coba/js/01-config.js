// Swimapp - Konfigurasi, koneksi Supabase, dialog, kolom, state global
    // ============================================================
    // KONSTANTA & STATE GLOBAL v16.2
    // ============================================================
    // ---------- KONEKSI SUPABASE ----------
    // Publishable key memang aman berada di HTML: akses data dijaga oleh Row Level Security di database.
    const SUPABASE_URL = 'https://xwvglfiwyrocrbbzyaxv.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_gSjXCrVXh4BcPQF0W4hNRQ_avh1wRe_';
    const IS_RECOVERY = /type=recovery/.test(location.hash);
    const sb = (window.supabase && window.supabase.createClient) ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

    // ---------- DIALOG DI DALAM HALAMAN ----------
    // confirm()/alert() bawaan browser bisa diblokir (pratinjau file, browser di dalam WA/IG, "jangan tampilkan dialog lagi").
    // Kalau diblokir, confirm() langsung dianggap "Batal" sehingga tombol terlihat tidak bereaksi.
    let uiDialogChain = Promise.resolve();
    function uiChoice(message, buttons) {
        const run = () => new Promise(resolve => {
            const ov = document.getElementById('uiDialog');
            const box = document.getElementById('uiDialogBtns');
            document.getElementById('uiDialogMsg').textContent = String(message);
            box.innerHTML = '';
            const close = v => { ov.classList.remove('show'); document.removeEventListener('keydown', onKey, true); resolve(v); };
            const onKey = e => {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const c = buttons.find(b => b.cancel); close(c ? c.value : null); }
                else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const pr = buttons.find(b => b.primary) || buttons[buttons.length - 1]; close(pr.value); }
                else if (e.key === ' ') { e.stopPropagation(); }
            };
            buttons.forEach(b => {
                const el = document.createElement('button');
                el.type = 'button';
                el.className = 'ui-dlg-btn ' + (b.cls || '');
                el.textContent = b.label;
                el.onclick = () => close(b.value);
                box.appendChild(el);
            });
            document.addEventListener('keydown', onKey, true);
            ov.classList.add('show');
            setTimeout(() => { const pr = box.querySelector('.primary'); if (pr) pr.focus(); }, 30);
        });
        const pr = uiDialogChain.then(run);
        uiDialogChain = pr.catch(() => {});
        return pr;
    }
    function uiConfirm(message, okLabel, danger) {
        return uiChoice(message, [
            { label: 'Batal', value: false, cancel: true },
            { label: okLabel || 'Ya, lanjutkan', value: true, primary: true, cls: danger === false ? 'primary' : 'danger primary' }
        ]);
    }
    window.alert = function(message) {
        uiChoice(message, [{ label: 'OK', value: true, primary: true, cancel: true, cls: 'primary' }]);
    };

    // ---------- INTIP PASSWORD ----------
    // Setiap kolom password diberi tombol 👁: TAHAN untuk melihat isi, lepas untuk menyembunyikan (supaya tahu kalau salah ketik)
    function setupPasswordToggles() {
        document.querySelectorAll('input[type="password"]').forEach(inp => {
            if (inp.dataset.pwEye) return;
            inp.dataset.pwEye = '1';
            const wrap = document.createElement('div');
            wrap.className = 'pw-wrap';
            inp.parentNode.insertBefore(wrap, inp);
            wrap.appendChild(inp);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pw-eye';
            btn.textContent = '👁️';
            btn.title = 'Tahan untuk melihat password';
            btn.setAttribute('aria-label', 'Tahan untuk melihat password');
            // Tekan-tahan: terlihat selama ditekan, tersembunyi lagi begitu dilepas
            // Ganti tipe kolom tanpa memindahkan kursor ketik (browser memindahkannya ke awal kalau tidak dijaga)
            const setType = t => {
                if (inp.type === t) return;
                let st = null, en = null;
                try { st = inp.selectionStart; en = inp.selectionEnd; } catch (e) {}
                inp.type = t;
                if (st !== null && document.activeElement === inp) {
                    const restore = () => { try { inp.setSelectionRange(st, en); } catch (e) {} };
                    restore();
                    setTimeout(restore, 0);   // sebagian browser memindahkan kursor sesaat setelah tipe berubah
                }
            };
            const show = () => { setType('text'); btn.textContent = '🙈'; btn.classList.add('holding'); };
            const hide = () => { setType('password'); btn.textContent = '👁️'; btn.classList.remove('holding'); };
            btn.addEventListener('pointerdown', e => { e.preventDefault(); show(); });   // preventDefault: fokus tetap di kolom, tanpa menu salin Safari
            ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(ev => btn.addEventListener(ev, hide));
            btn.addEventListener('contextmenu', e => e.preventDefault());
            btn.addEventListener('click', e => e.preventDefault());
            // Keyboard: tahan Spasi/Enter saat tombol difokus
            btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } });
            btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') hide(); });
            wrap.appendChild(btn);
        });
    }
    // Sembunyikan lagi semua password (dipanggil setelah login/daftar/ganti password)
    function hideAllPasswords() {
        document.querySelectorAll('.pw-wrap > input').forEach(inp => { inp.type = 'password'; });
        document.querySelectorAll('.pw-eye').forEach(b => { b.textContent = '👁️'; b.classList.remove('holding'); });
    }

    // Preferensi tampilan per perangkat (tidak perlu disimpan di server)
    const STORAGE_PRINT_COLS = 'ksc_print_cols_v1';
    const STORAGE_HIDDEN_COLS = 'ksc_hidden_cols_v1';

    const EVENTS = [
        { key: 'kbgb25', header: 'KB GB 25M', fullName: 'Kickboard Gaya Bebas 25M' },
        { key: 'kbgd25', header: 'KB GD 25M', fullName: 'Kickboard Gaya Dada 25M' },
        { key: 'fins25', header: 'FINS 25M', fullName: 'Fins 25M' },
        { key: 'gb25',  header: 'GB 25M',  fullName: 'Gaya Bebas 25M' },
        { key: 'gb50',  header: 'GB 50M',  fullName: 'Gaya Bebas 50M' },
        { key: 'gb100', header: 'GB 100M', fullName: 'Gaya Bebas 100M' },
        { key: 'gd25',  header: 'GD 25M',  fullName: 'Gaya Dada 25M' },
        { key: 'gd50',  header: 'GD 50M',  fullName: 'Gaya Dada 50M' },
        { key: 'gd100', header: 'GD 100M', fullName: 'Gaya Dada 100M' },
        { key: 'gpg25',  header: 'GPG 25M',  fullName: 'Gaya Punggung 25M' },
        { key: 'gpg50',  header: 'GPG 50M',  fullName: 'Gaya Punggung 50M' },
        { key: 'gpg100', header: 'GPG 100M', fullName: 'Gaya Punggung 100M' },
        { key: 'gkp25',  header: 'GKP 25M',  fullName: 'Gaya Kupu-kupu 25M' },
        { key: 'gkp50',  header: 'GKP 50M',  fullName: 'Gaya Kupu-kupu 50M' },
        { key: 'gkp100', header: 'GKP 100M', fullName: 'Gaya Kupu-kupu 100M' },
        { key: 'im100', header: 'IM 100M', fullName: 'Individual Medley 100M' },
        { key: 'im200', header: 'IM 200M', fullName: 'Individual Medley 200M' }
    ];

    const GROUP_ORDER = {
        'GROUP 6B': 1, 'GROUP 6A': 2, 'GROUP 5': 3, 'GROUP 4': 4,
        'GROUP 3': 5, 'GROUP 2': 6, 'GROUP 1': 7, 'SENIOR': 8, 'TANPA-GROUP': 99
    };
    const GROUP_LIST = ['GROUP 6B', 'GROUP 6A', 'GROUP 5', 'GROUP 4', 'GROUP 3', 'GROUP 2', 'GROUP 1', 'SENIOR'];
    let COMP_YEAR = 2026;

    const ALL_COLUMNS = [
        { id: 'no', label: 'NO' }, { id: 'nama', label: 'NAMA LENGKAP' }, { id: 'jk', label: 'L/P' },
        { id: 'klub', label: 'ASAL SEKOLAH / KLUB' }, { id: 'tahun', label: 'THN LAHIR' },
        { id: 'ag', label: 'GROUP (Auto)' }, { id: 'seed', label: 'SEED TIME' },
        { id: 'kbgb25', label: 'KB GB 25M' }, { id: 'kbgd25', label: 'KB GD 25M' }, { id: 'fins25', label: 'FINS 25M' },
        { id: 'gb25', label: 'GB 25M' }, { id: 'gb50', label: 'GB 50M' }, { id: 'gb100', label: 'GB 100M' },
        { id: 'gd25', label: 'GD 25M' }, { id: 'gd50', label: 'GD 50M' }, { id: 'gd100', label: 'GD 100M' },
        { id: 'gpg25', label: 'GPG 25M' }, { id: 'gpg50', label: 'GPG 50M' }, { id: 'gpg100', label: 'GPG 100M' },
        { id: 'gkp25', label: 'GKP 25M' }, { id: 'gkp50', label: 'GKP 50M' }, { id: 'gkp100', label: 'GKP 100M' },
        { id: 'im100', label: 'IM 100M' }, { id: 'im200', label: 'IM 200M' },
        { id: 'biaya', label: 'BIAYA' }, { id: 'ket', label: 'KETERANGAN' },
        { id: 'pelatih', label: 'NAMA PELATIH' }, { id: 'nopelatih', label: 'NO PELATIH' }
    ];

    // STATE GLOBAL
    let dataPeserta = [];
    let clubs = [];
    let currentUser = null;
    let globalHarga = 0;
    let customEvents = [];
    let globalNamaKegiatan = 'KSC SWIMMING COMPETITION 2026 (TIME TRIAL)';
    let resultMeta = { titimangsa: '', referee: '' };
    let sortCol = '';
    let sortDir = 1;
    let filterState = {};
    let currentFilteredData = [];
    let isDirty = false;
    let selectedRows = new Set();
    let hiddenCols = new Set();
    let adminTapCount = 0;
    let adminTapTimer = null;
    let groupEventMatrix = null;
    let kegiatan = null;          // baris aktif dari tabel kegiatan
    let customEventsSaved = [];   // salinan nomor lomba terakhir yang tersimpan

