// Swimapp - Cetak lewat jendela baru (untuk aplikasi yang dibuka di dalam iframe, mis. Google Sites)
    // ============================================================
    // Di dalam iframe (Google Sites), window.print() pada halaman sering diblokir browser. Form A3 tetap bisa dicetak
    // karena mencetak lewat jendela baru. Helper ini membuat tab Buku Acara, Result, Sertifikat, Perenang Terbaik,
    // dan Startinglist mencetak dengan cara yang sama: isi tab disalin ke jendela baru lalu dicetak di sana.
    // Kalau aplikasi dibuka langsung (GitHub Pages di tab sendiri), cetak berjalan seperti biasa — tidak ada yang berubah.
    // ============================================================
    function swInIframe() {
        try { return window.self !== window.top; } catch (e) { return true; }   // lintas-origin = pasti di dalam iframe
    }

    // Seluruh CSS halaman (termasuk aturan @media print dan @page) untuk dibawa ke jendela cetak
    function swCollectCss() {
        let css = '';
        for (const sheet of document.styleSheets) {
            try { for (const rule of sheet.cssRules) css += rule.cssText + '\n'; } catch (e) { /* stylesheet lintas-origin: dilewati */ }
        }
        return css;
    }

    // Salinan elemen beserta isi kolom yang sedang terisi (nilai input tidak ikut tersalin kalau hanya cloneNode)
    function swCloneWithState(src) {
        const clone = src.cloneNode(true);
        const from = src.querySelectorAll('input, textarea, select');
        const to = clone.querySelectorAll('input, textarea, select');
        from.forEach((el, i) => {
            const c = to[i];
            if (!c) return;
            if (el.tagName === 'TEXTAREA') c.textContent = el.value;
            else if (el.tagName === 'SELECT') [...c.options].forEach((o, k) => { if (k === el.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
            else if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); }
            else c.setAttribute('value', el.value);
        });
        clone.querySelectorAll('script').forEach(n => n.remove());
        return clone;
    }

    // Cetak isi satu tab (viewId) lewat jendela baru. pageCss (opsional) = aturan @page tambahan, mis. orientasi kertas.
    window.swPrintInWindow = function(viewId, title, pageCss) {
        const view = document.getElementById(viewId);
        if (!view) return;
        const w = window.open('', '_blank');      // harus dipanggil langsung dari klik tombol agar tidak diblokir
        if (!w) { alert('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu klik Print lagi.'); return; }
        const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title || document.title)}</title>
<style>${swCollectCss()}</style>
<style>.no-print { display:none !important; } body { background:#fff; margin:0; }</style>
${pageCss ? `<style>${pageCss}</style>` : ''}
</head><body class="${esc(document.body.className)}">${swCloneWithState(view).outerHTML}</body></html>`;
        w.document.open();
        w.document.write(html);
        w.document.close();
        // Tunggu gambar (mis. logo) selesai dimuat sebelum dialog cetak dibuka
        let tries = 0;
        const go = () => {
            const pending = [...w.document.images].some(im => !im.complete);
            if (pending && tries++ < 20) { setTimeout(go, 150); return; }
            try { w.focus(); w.print(); } catch (e) { /* abaikan */ }
        };
        setTimeout(go, 400);
    };

    function swTitleSuffix() {
        const now = new Date();
        const tanggal = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).split('/').join('-');
        const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/:/g, '.');
        return `${tanggal} ${jam}`;
    }
    function swCleanName() { return String(globalNamaKegiatan || '').replace(/[\\/:*?"<>|]/g, '').trim(); }

    // Tombol Print Sertifikat & Print MVP (Perenang Terbaik)
    window.printSertifikat = function() {
        if (swInIframe()) { swPrintInWindow('view-sertifikat', ['Sertifikat', swCleanName(), swTitleSuffix()].filter(Boolean).join(' - ')); return; }
        window.print();
    };
    window.printMVP = function() {
        if (swInIframe()) { swPrintInWindow('view-bestswimmer', ['Perenang Terbaik', swCleanName(), swTitleSuffix()].filter(Boolean).join(' - ')); return; }
        window.print();
    };
