// Swimapp - Filter GROUP multi-pilih (centang), dipakai Buku Acara, Result, Sertifikat, Perenang Terbaik
    // ============================================================
    // Cara pakai di HTML:  <div id="filterGroup" data-gf-change="renderBukuAcara"></div>
    // Aturan: tidak ada yang dicentang ATAU semua dicentang = SEMUA group (sama seperti pilihan "SEMUA GROUP" dulu).
    // Di JS: getGroupFilter('filterGroup') -> array kode group ([] = semua), groupMatch(array, labelGroup) -> boolean.
    // ============================================================
    const GF_GROUPS = [
        { v: 'GROUP 6B', l: 'GROUP 6+ (≤5 th)',   s: '6+' },
        { v: 'GROUP 6A', l: 'GROUP 6 (6-7 th)',   s: '6' },
        { v: 'GROUP 5',  l: 'GROUP 5 (8-9 th)',   s: '5' },
        { v: 'GROUP 4',  l: 'GROUP 4 (10-11 th)', s: '4' },
        { v: 'GROUP 3',  l: 'GROUP 3 (12-13 th)', s: '3' },
        { v: 'GROUP 2',  l: 'GROUP 2 (14-15 th)', s: '2' },
        { v: 'GROUP 1',  l: 'GROUP 1 (16-19 th)', s: '1' },
        { v: 'SENIOR',   l: 'SENIOR (>19 th)',    s: 'Senior' }
    ];
    // Urutan tampil di ringkasan/judul: kecil -> besar (GROUP 1, 2, 3 ... Senior)
    const GF_DISPLAY_ORDER = ['GROUP 1', 'GROUP 2', 'GROUP 3', 'GROUP 4', 'GROUP 5', 'GROUP 6A', 'GROUP 6B', 'SENIOR'];

    window.getGroupFilter = function(id) {
        const el = document.getElementById(id);
        if (!el) return [];
        const picked = [...el.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value);
        return picked.length >= GF_GROUPS.length ? [] : picked;
    };
    window.groupMatch = function(selected, label) {
        return !selected.length || selected.includes(String(label || '').toUpperCase());
    };
    function gfShortNames(selected) {
        return GF_DISPLAY_ORDER.filter(v => selected.includes(v)).map(v => GF_GROUPS.find(g => g.v === v).s);
    }
    // Teks pada tombol filter
    window.groupFilterText = function(selected) {
        if (!selected.length) return 'Semua group';
        const n = gfShortNames(selected);
        return n.length > 4 ? n.length + ' group dipilih' : 'Group ' + n.join(', ');
    };
    // Untuk judul file cetak / keterangan export, mis. "GROUP 1, 2, 3"
    window.groupFilterTitle = function(selected) {
        if (!selected.length) return '';
        const n = gfShortNames(selected);
        return n.length > 4 ? n.length + ' GROUP' : 'GROUP ' + n.join(', ').toUpperCase();
    };

    function gfCloseAll() {
        document.querySelectorAll('.gf-panel').forEach(p => { p.hidden = true; });
        document.querySelectorAll('.gf-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
    }

    function gfBuild(el) {
        if (el.dataset.gfReady) return;
        el.dataset.gfReady = '1';
        el.classList.add('gf');
        el.innerHTML = `<button type="button" class="gf-btn" aria-haspopup="true" aria-expanded="false"><span class="gf-text">Semua group</span><span class="gf-caret">▾</span></button>
            <div class="gf-panel" hidden>
                <button type="button" class="gf-all">✓ Semua group</button>
                ${GF_GROUPS.map(g => `<label class="gf-item"><input type="checkbox" value="${g.v}"><span>${g.l}</span></label>`).join('')}
            </div>`;
        const btn = el.querySelector('.gf-btn');
        const panel = el.querySelector('.gf-panel');
        const refresh = () => {
            const sel = getGroupFilter(el.id);
            el.querySelector('.gf-text').textContent = groupFilterText(sel);
            el.classList.toggle('gf-active', sel.length > 0);
        };
        const fire = () => {
            refresh();
            const fn = window[el.dataset.gfChange];
            if (typeof fn === 'function') fn();
        };
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const willOpen = panel.hidden;
            gfCloseAll();
            if (!willOpen) return;
            panel.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            // Jaga agar panel tidak keluar dari layar (HP)
            panel.style.left = '0px';
            const r = panel.getBoundingClientRect();
            const over = r.right - (window.innerWidth - 8);
            if (over > 0) panel.style.left = (-over) + 'px';
        });
        panel.addEventListener('click', e => e.stopPropagation());
        panel.addEventListener('change', e => { if (e.target.matches('input[type=checkbox]')) fire(); });
        el.querySelector('.gf-all').addEventListener('click', () => {
            el.querySelectorAll('input[type=checkbox]').forEach(i => { i.checked = false; });
            fire();
        });
        refresh();
    }

    function gfInitAll() { document.querySelectorAll('[data-gf-change]').forEach(gfBuild); }
    document.addEventListener('click', gfCloseAll);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') gfCloseAll(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', gfInitAll);
    else gfInitAll();
