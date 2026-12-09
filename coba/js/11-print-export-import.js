// Swimapp - Print, export Excel, import Excel, heat sheet, master JSON
    // ============================================================
    // PRINT FORM A3
    // ============================================================
    // ============================================================
    // PRINT FORM A3 — langsung cetak, tanpa pop-up pilihan kolom
    // Kolom: tetap + nomor yang dicentang minimal 1 atlet + Seed/Keterangan sesuai Dashboard
    // ============================================================
    function infoClubCetak(rows) {
        if (currentUser?.role === 'club') {
            const c = clubs.find(x => x.id === currentUser.clubId);
            return { nama: c ? c.namaClub : (currentUser.namaClub || ''), official: c ? c.official : (currentUser.official || ''), wa: c ? (c.waOriginal || c.wa || '') : '' };
        }
        const ids = [...new Set(rows.map(p => p.ownerClubId || ''))];
        if (ids.length === 1 && ids[0]) {
            const c = clubs.find(x => x.id === ids[0]);
            if (c) return { nama: c.namaClub, official: c.official, wa: c.waOriginal || c.wa || '' };
        }
        const namaKlub = [...new Set(rows.map(p => (p.klub || '').trim().toUpperCase()))];
        if (rows.length && namaKlub.length === 1 && namaKlub[0]) {
            const pelatih = [...new Set(rows.map(p => (p.namaPelatih || '').trim()).filter(Boolean))];
            const noWa = [...new Set(rows.map(p => (p.noPelatih || '').trim()).filter(Boolean))];
            return { nama: rows[0].klub.trim(), official: pelatih.length === 1 ? pelatih[0] : '', wa: noWa.length === 1 ? noWa[0] : '' };
        }
        return null;   // berarti "Semua Club"
    }

    function titimangsaCetak() {
        const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        const kota = kegSetting('kota', '') || '';
        return (kota.trim() ? kota.trim() + ', ' : '') + tgl;
    }

    window.printFormA3 = function() {
        const rows = currentFilteredData.slice();
        if (rows.length === 0) { alert('Tidak ada data peserta untuk dicetak.'); return; }

        const showSeed = kegSetting('tampil_seed', true) !== false;
        const showKet = kegSetting('tampil_ket', true) !== false;
        const evCols = EVENTS.filter(ev => rows.some(p => p[ev.key]));   // hanya nomor yang terisi

        const cols = [
            { h: 'NO', cell: (p, i) => i + 1 },
            { h: 'NAMA LENGKAP', cls: 'left', cell: p => p.nama || '' },
            { h: 'L/P', cell: p => p.jk || '' },
            { h: 'ASAL SEKOLAH / KLUB', cls: 'left', cell: p => p.klub || '' },
            { h: 'THN LAHIR', cell: p => p.tahun || '' },
            { h: 'GROUP', cell: p => hasValidTahun(p) ? groupName(getGroupLabel(p)) : '-' }
        ];
        if (showSeed) cols.push({ h: 'SEED TIME', cell: p => p.seed || 'NT' });
        const firstEvIdx = cols.length;
        evCols.forEach(ev => cols.push({ h: ev.header, ev: ev.key, cell: p => p[ev.key] ? '✓' : '' }));
        cols.push({ h: 'BIAYA', cls: 'right', cell: p => hitungBiayaRaw(p) > 0 ? formatRupiah(hitungBiayaRaw(p)) : '-' });
        if (showKet) cols.push({ h: 'KETERANGAN', cell: p => p.ket || '' });

        const bodyHtml = rows.map((p, i) => '<tr>' + cols.map(c => {
            const na = c.ev && !p[c.ev] && !isEventAllowedForPeserta(p, c.ev);
            const cls = [c.cls || '', c.ev ? 'ev' : '', na ? 'na' : ''].join(' ').trim();
            return `<td class="${cls}">${esc(String(c.cell(p, i)))}</td>`;
        }).join('') + '</tr>').join('');

        const totalNomor = rows.reduce((n, p) => n + EVENTS.filter(ev => p[ev.key]).length, 0);
        const totalBiaya = rows.reduce((n, p) => n + hitungBiayaRaw(p), 0);
        let footHtml = '<tr>';
        footHtml += `<td colspan="${firstEvIdx}" class="right">JUMLAH :</td>`;
        evCols.forEach(ev => { footHtml += `<td>${rows.filter(p => p[ev.key]).length}</td>`; });
        footHtml += `<td class="right">${esc(formatRupiah(totalBiaya))}</td>`;
        if (showKet) footHtml += '<td></td>';
        footHtml += '</tr>';

        const info = infoClubCetak(rows);
        const infoHtml = info
            ? `<div class="club-info"><span><b>Club:</b> ${esc(info.nama || '-')}</span><span><b>Official:</b> ${esc(info.official || '-')}</span><span><b>No. WA:</b> ${esc(info.wa || '-')}</span></div>`
            : `<div class="club-info"><span><b>Club:</b> Semua Club</span></div>`;
        const note = (kegSetting('catatan_form', '') || '').trim();
        const noteHtml = note ? `<div class="note"><div class="note-title">NOTE</div><div class="note-text">${esc(note)}</div></div>` : '<div></div>';
        const judulFile = ['Form A3', globalNamaKegiatan, info ? info.nama : 'Semua Club'].join(' - ').replace(/[\\/:*?"<>|]/g, '');

        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(judulFile)}</title>
        <style>
            @page { size: A4 landscape; margin: 10mm; }
            * { box-sizing: border-box; }
            body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 6px; font-size: 10pt; }
            h2 { text-align: center; font-size: 14pt; margin: 0 0 3px; text-transform: uppercase; }
            h3 { text-align: center; font-size: 11pt; margin: 0 0 10px; font-weight: normal; text-transform: uppercase; letter-spacing: .5px; }
            .club-info { display: flex; gap: 28px; flex-wrap: wrap; font-size: 10pt; margin: 0 0 8px; padding: 6px 10px; border: 1px solid #94a3b8; border-radius: 4px; }
            table { width: 100%; border-collapse: collapse; font-size: 9pt; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            th { background: #e2e8f0; color: #0f172a; padding: 5px 4px; border: 1px solid #64748b; font-size: 8pt; text-transform: uppercase; }
            td { border: 1px solid #94a3b8; padding: 4px; text-align: center; }
            td.left { text-align: left; } td.right { text-align: right; white-space: nowrap; }
            td.ev { font-weight: bold; font-size: 10pt; }
            td.na { background: #e5e7eb; }
            tfoot td { font-weight: bold; background: #f1f5f9; border-top: 2px solid #334155; }
            .summary { margin-top: 4px; font-size: 9pt; text-align: right; }
            .bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-top: 14px; page-break-inside: avoid; }
            .note { flex: 0 0 55%; }
            .note-title { font-weight: bold; font-size: 9pt; margin-bottom: 4px; }
            .note-text { white-space: pre-wrap; font-size: 9.5pt; line-height: 1.45; }
            .titimangsa { font-size: 10pt; text-align: right; white-space: nowrap; }
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        </style></head><body>
        <h2>${esc(globalNamaKegiatan)}</h2>
        <h3>Form A3 – Daftar Peserta</h3>
        ${infoHtml}
        <table>
            <thead><tr>${cols.map(c => `<th>${esc(c.h)}</th>`).join('')}</tr></thead>
            <tbody>${bodyHtml}</tbody>
            <tfoot>${footHtml}</tfoot>
        </table>
        <div class="summary">Total nomor: <b>${totalNomor}</b> &nbsp;·&nbsp; Total peserta: <b>${rows.length}</b> &nbsp;·&nbsp; Total biaya: <b>${esc(formatRupiah(totalBiaya))}</b></div>
        <div class="bottom">${noteHtml}<div class="titimangsa">${esc(titimangsaCetak())}</div></div>
        </body></html>`;

        const w = window.open('', '_blank');
        if (!w) { alert('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu klik Print Form lagi.'); return; }
        w.document.open();
        w.document.write(html);
        w.document.close();
        setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
    };

    // ============================================================
    // CETAK LEWAT JENDELA BARU (aman dari iframe Google Sites)
    // window.print() di dalam iframe lintas-origin (mis. embed Google Sites) sering diblokir browser.
    // Jadi isi area cetak disalin ke jendela baru (dengan style.css yang sama), lalu dicetak dari sana,
    // sama seperti Print Form A3.
    // ============================================================
    function printAreaInWindow(areaEl, title, extraCss) {
        if (!areaEl) { alert('Tidak ada yang bisa dicetak.'); return; }
        const w = window.open('', '_blank');   // harus dipanggil langsung dari klik tombol (kalau tidak, diblokir pop-up blocker)
        if (!w) { alert('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini, lalu klik Print lagi.'); return; }

        // Salin area; nilai input/select yang sudah diketik ikut disalin (atribut value tidak otomatis ikut)
        const clone = areaEl.cloneNode(true);
        const orig = areaEl.querySelectorAll('input, select, textarea');
        const copy = clone.querySelectorAll('input, select, textarea');
        orig.forEach((f, i) => {
            const c = copy[i];
            if (!c) return;
            if (f.tagName === 'SELECT') {
                [...c.options].forEach((o, j) => { if (j === f.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
            } else if (f.tagName === 'TEXTAREA') {
                c.textContent = f.value;
            } else if (f.type === 'checkbox' || f.type === 'radio') {
                if (f.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked');
            } else {
                c.setAttribute('value', f.value);
            }
        });

        const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('');
        const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${esc(title)}</title>${links}
            <style>body { padding-bottom:0; } ${extraCss || ''}</style></head>
            <body><div class="view active">${clone.outerHTML}</div></body></html>`;
        w.document.open();
        w.document.write(html);
        w.document.close();

        // Tunggu style.css selesai dimuat sebelum membuka dialog cetak
        let done = false;
        const go = () => { if (done) return; done = true; try { w.focus(); w.print(); } catch (e) {} };
        const sheets = [...w.document.querySelectorAll('link[rel="stylesheet"]')];
        let pending = sheets.length;
        if (!pending) setTimeout(go, 300);
        sheets.forEach(l => {
            const fin = () => { if (--pending <= 0) setTimeout(go, 300); };
            l.addEventListener('load', fin);
            l.addEventListener('error', fin);
        });
        setTimeout(go, 3000);   // cadangan kalau event load tidak datang
    }

    function printStampNow() {
        const now = new Date();
        const tanggal = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).split('/').join('-');
        const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/:/g, '.');
        return `${tanggal} ${jam}`;
    }

    // ============================================================
    // PRINT BUKU ACARA, RESULT, SERTIFIKAT, MVP
    // ============================================================
    window.printBukuAcaraWithTitle = function() {
        const fGroups = getGroupFilter('filterGroup');
        const fGender = document.getElementById('filterGenderBuku').value;
        const fHeat = document.getElementById('filterHeat').value;
        let titleParts = ['Buku Acara'];
        titleParts.push(globalNamaKegiatan.replace(/[\\/:*?"<>|]/g, '').trim());
        if (fGroups.length) titleParts.push(groupFilterTitle(fGroups));
        if (fGender !== 'ALL') titleParts.push(fGender === 'L' ? 'PUTRA' : 'PUTRI');
        if (fHeat !== 'ALL') titleParts.push(`Heat ${fHeat}`);
        titleParts.push(printStampNow());
        printAreaInWindow(document.getElementById('bukuAcaraContainer'), titleParts.join(' - '));
    };

    window.printResultWithTitle = function() {
        const fEvent = document.getElementById('resFilterEvent').value;
        const fGroups = getGroupFilter('resFilterGroup');
        const fGender = document.getElementById('resFilterGender').value;
        let titleParts = ['Result'];
        titleParts.push(globalNamaKegiatan.replace(/[\\/:*?"<>|]/g, '').trim());
        if (fEvent !== 'ALL') {
            const evConfig = customEvents.find(ce => `${ce.evKey}_${ce.jk}` === fEvent);
            if (evConfig) { const autoDesc = getAutoDescription(evConfig.evKey, evConfig.jk); titleParts.push(`Nomor ${evConfig.title} ${autoDesc}`); }
        }
        if (fGroups.length) titleParts.push(groupFilterTitle(fGroups));
        if (fGender !== 'ALL') titleParts.push(fGender === 'L' ? 'PUTRA' : 'PUTRI');
        titleParts.push(printStampNow());
        printAreaInWindow(document.getElementById('resultContainer'), titleParts.join(' - '));
    };

    window.printSertifikat = function() {
        const area = document.getElementById('sertifikatContainer');
        if (!area || !area.querySelector('.sertifikat-sheet')) { alert('Belum ada sertifikat yang ditampilkan. Pilih atlet atau mode dulu.'); return; }
        printAreaInWindow(area, ['Sertifikat', globalNamaKegiatan.replace(/[\\/:*?"<>|]/g, '').trim(), printStampNow()].join(' - '));
    };

    window.printMVP = function() {
        const area = document.getElementById('bestSwimmerContainer');
        if (!area || !area.querySelector('.bs-card')) { alert('Belum ada data MVP yang bisa dicetak.'); return; }
        printAreaInWindow(area, ['Perenang Terbaik MVP', globalNamaKegiatan.replace(/[\\/:*?"<>|]/g, '').trim(), printStampNow()].join(' - '));
    };

    // ============================================================
    // EXPORT FORM A3 KE EXCEL
    // ============================================================
    window.exportExcel = function() {
        if (currentFilteredData.length === 0) { alert('Belum ada data untuk di-export.'); return; }
        try {
            const wb = XLSX.utils.book_new();
            const wsData = [];
            let grandTotal = 0;
            currentFilteredData.forEach(p => grandTotal += hitungBiayaRaw(p));
            wsData.push([globalNamaKegiatan, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
            wsData.push(['', '', '', '', '', '', '', '', 'Harga/Nomor:', globalHarga, '', '', '', '', '', '', '', '']);
            wsData.push(['', '', '', '', '', '', '', 'Kickboard', 'Kickboard', 'Fins', 'Gbebas', 'Gbebas', 'Gbebas', 'Gdada', 'Gdada', 'Gdada', 'Gpunggung', 'Gpunggung', 'Gpunggung', 'Gkupu', 'Gkupu', 'Gkupu', 'IM', 'IM', 'Jumlah Total :', grandTotal, '', '']);
            wsData.push(['NO', 'NAMA LENGKAP', 'L/P', 'ASAL SEKOLAH / KLUB', 'THN LAHIR', 'GROUP', 'SEED TIME',
                'KB GB 25M', 'KB GD 25M', 'FINS 25M', 'GB 25M', 'GB 50M', 'GB 100M',
                'GD 25M', 'GD 50M', 'GD 100M', 'GPG 25M', 'GPG 50M', 'GPG 100M',
                'GKP 25M', 'GKP 50M', 'GKP 100M', 'IM 100M', 'IM 200M',
                'BIAYA', 'KETERANGAN', 'NAMA PELATIH/ PEMBINA', 'NO PELATIH/PEMBINA']);
            currentFilteredData.forEach((p, i) => {
                wsData.push([i + 1, p.nama || '', p.jk || '', p.klub || '', p.tahun || '', groupName(getGroupLabel(p)), p.seed || 'NT',
                    p.kbgb25 ? 'V' : '', p.kbgd25 ? 'V' : '', p.fins25 ? 'V' : '',
                    p.gb25 ? 'V' : '', p.gb50 ? 'V' : '', p.gb100 ? 'V' : '',
                    p.gd25 ? 'V' : '', p.gd50 ? 'V' : '', p.gd100 ? 'V' : '',
                    p.gpg25 ? 'V' : '', p.gpg50 ? 'V' : '', p.gpg100 ? 'V' : '',
                    p.gkp25 ? 'V' : '', p.gkp50 ? 'V' : '', p.gkp100 ? 'V' : '',
                    p.im100 ? 'V' : '', p.im200 ? 'V' : '',
                    hitungBiayaRaw(p) > 0 ? hitungBiayaRaw(p) : '-', p.ket || '', p.namaPelatih || '', p.noPelatih || '']);
            });
            const ws = XLSX.utils.aoa_to_sheet(wsData);
            ws['!cols'] = [ { wch: 5 }, { wch: 25 }, { wch: 5 }, { wch: 25 }, { wch: 8 }, { wch: 12 }, { wch: 10 },
                { wch: 10 }, { wch: 10 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 10 },
                { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 11 },
                { wch: 10 }, { wch: 10 }, { wch: 11 }, { wch: 9 }, { wch: 9 },
                { wch: 12 }, { wch: 15 }, { wch: 20 }, { wch: 15 } ];
            XLSX.utils.book_append_sheet(wb, ws, 'Form A3');
            const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            const blob = new Blob([wbout], { type: 'application/octet-stream' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Form_A3_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a); a.click();
            setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
        } catch (err) {
            console.error('Export Error:', err);
            alert('❌ Gagal export ke Excel.');
        }
    };

    // ============================================================
    // EXPORT RESULT EXCEL (per GROUP)
    // ============================================================
    window.exportResultExcel = function() {
        let wsData = []; let hasData = false;
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
        sortedEvents.forEach(evConfig => {
            let participants = dataPeserta.filter(p => p[evConfig.evKey] && p.jk === evConfig.jk && p.hasil && p.hasil[evConfig.evKey] != null && hasValidTahun(p));
            if (participants.length === 0) return;
            hasData = true;
            const byGroup = {};
            participants.forEach(p => {
                const g = getGroupLabel(p);
                if (!byGroup[g]) byGroup[g] = [];
                byGroup[g].push(p);
            });
            const sortedGroups = Object.keys(byGroup).sort((a, b) => (GROUP_ORDER[a] || 99) - (GROUP_ORDER[b] || 99));
            const autoDesc = getAutoDescription(evConfig.evKey, evConfig.jk);
            const fullTitle = `${evConfig.title} - ${autoDesc}`;
            sortedGroups.forEach(groupLabel => {
                const groupList = byGroup[groupLabel].sort((a, b) => Number(a.hasil[evConfig.evKey]) - Number(b.hasil[evConfig.evKey]));
                wsData.push([`${fullTitle.toUpperCase()} — ${groupName(groupLabel)}`]);
                wsData.push(['NO', 'NAMA ATLET', 'KLUB / SEKOLAH', 'GROUP', 'CATATAN WAKTU', 'KETERANGAN']);
                groupList.forEach((p, idx) => {
                    const ketVal = p.ketHasil && p.ketHasil[evConfig.evKey] ? p.ketHasil[evConfig.evKey] : '';
                    wsData.push([idx + 1, (p.nama||'').toUpperCase(), (p.klub||'').toUpperCase(), groupLabel, formatHasil(p.hasil[evConfig.evKey]), ketVal]);
                });
                wsData.push(['']);
            });
        });
        if (!hasData) { alert('Belum ada catatan waktu yang diinput.'); return; }
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:5},{wch:30},{wch:25},{wch:12},{wch:15},{wch:25}];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Result');
        XLSX.writeFile(wb, `Result_Lomba_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    // ============================================================
    // EXPORT MVP EXCEL (per GROUP)
    // ============================================================
    window.exportBestSwimmerExcel = function() {
        const { groups, sortedGroupKeys, scheme } = hitungMVPData();
        if (sortedGroupKeys.length === 0) { alert('Belum ada data MVP yang bisa di-export.'); return; }
        const fGroups = getGroupFilter('bsFilterGroup');
        const fGender = document.getElementById('bsFilterGender').value;
        const wsData = [
            [globalNamaKegiatan], ['PERENANG TERBAIK (MVP)'],
            [`Skema Poin: ${scheme} | Filter: ${fGroups.length ? groupFilterTitle(fGroups) : 'Semua GROUP'} / ${fGender === 'ALL' ? 'Semua' : fGender}`], ['']
        ];
        sortedGroupKeys.forEach(gKey => {
            const [groupLabel, jk] = gKey.split('|');
            const group = groups[gKey];
            wsData.push([`KATEGORI: ${groupName(groupLabel)} - ${jk === 'L' ? 'PUTRA' : 'PUTRI'}`]);
            wsData.push(['RANK', 'NAMA ATLET', 'KLUB / SEKOLAH', 'JUARA 1', 'JUARA 2', 'JUARA 3', 'TOTAL NOMOR', 'TOTAL POIN', 'STATUS']);
            group.forEach((stat, idx) => {
                wsData.push([idx + 1, (stat.nama || '').toUpperCase(), (stat.klub || '-').toUpperCase(),
                    stat.juara1, stat.juara2, stat.juara3, stat.jumlahNomor, stat.totalPoin, idx === 0 ? '⭐ MVP' : '']);
            });
            wsData.push(['']);
        });
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:6},{wch:28},{wch:22},{wch:8},{wch:8},{wch:8},{wch:10},{wch:10},{wch:10}];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'MVP');
        XLSX.writeFile(wb, `MVP_Perenang_Terbaik_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    // ============================================================
    // EXPORT HEAT SHEET EXCEL (group-based)
    // ============================================================
    window.exportHeatSheetExcel = function() {
        const selectedGroups = getGroupFilter('filterGroup');
        const lanesCount = parseInt(document.getElementById('inpLanes').value) || 8;
        let validData = dataPeserta.filter(p => p.nama && p.nama.trim() !== '' && hasValidTahun(p));
        if (selectedGroups.length) validData = validData.filter(p => groupMatch(selectedGroups, getGroupLabel(p)));
        if (validData.length === 0) { alert('Tidak ada data untuk di-export.'); return; }
        let wsData = [[globalNamaKegiatan], ['BUKU ACARA / HEAT SHEET'], ['']];
        const sortedEvents = [...customEvents].sort((a, b) => parseInt(a.title) - parseInt(b.title));
        sortedEvents.forEach(evConfig => {
            let participants = validData.filter(p => p[evConfig.evKey] && p.jk === evConfig.jk);
            if (participants.length === 0) return;
            const autoDesc = getAutoDescription(evConfig.evKey, evConfig.jk);
            const eventName = `${evConfig.title} - ${autoDesc}`;
            wsData.push([eventName.toUpperCase()]);
            const heats = distributeAthletesToHeats(participants, lanesCount);
            const totalHeats = heats.length;
            heats.forEach((chunk, hIdx) => {
                const heatNum = hIdx + 1;
                const laneOrder = getLaneOrder(lanesCount);
                let assignMap = {};
                for (let idx = 0; idx < chunk.length; idx++) assignMap[laneOrder[idx]] = chunk[idx];
                const glabel = chunk.__groupLabel || '';
                wsData.push([`HEAT ${String(heatNum).padStart(2, '0')} / ${totalHeats}${glabel ? ' — ' + groupName(glabel) : ''}`]);
                wsData.push(['Ln', 'Athlete Name', 'Note', 'YoB', 'Group', 'Team Name', 'Seedtime', 'Hasil']);
                for (let lane = 1; lane <= lanesCount; lane++) {
                    let p = assignMap[lane];
                    if (p) {
                        let yob = p.tahun || '';
                        let age = yob ? (COMP_YEAR - parseInt(yob)) : '';
                        let ag = groupName(getGroupLabel(p));
                        let hasilVal = p.hasil && p.hasil[evConfig.evKey] != null ? formatHasil(p.hasil[evConfig.evKey]) : '';
                        let seedVal = p.seed || 'NT';
                        wsData.push([lane, p.nama.toUpperCase(), ag, `${yob} ${age!==''?'('+age+')':''}`, ag, (p.klub||'').toUpperCase(), seedVal, hasilVal]);
                    } else { wsData.push([lane, '<Empty>', '', '', '', '', '', '']); }
                }
                wsData.push(['']);
            });
            wsData.push(['']);
        });
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:5},{wch:30},{wch:12},{wch:12},{wch:12},{wch:30},{wch:10},{wch:12}];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Heat Sheet');
        XLSX.writeFile(wb, `Heat_Sheet_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    // ============================================================
    // PARSE EXCEL FORM A3
    // ============================================================
    function parseExcelFormA3(file, mode, callback) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            try {
                const data = new Uint8Array(evt.target.result);
                const wb = XLSX.read(data, { type: 'array' });
                const sheet = wb.Sheets[wb.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                if (rows.length < 4) { alert('File Excel kosong atau format tidak sesuai.'); callback(null, 0, {}); return; }

                let headerRowIdx = -1;
                for (let i = 0; i < Math.min(15, rows.length); i++) {
                    const rowStr = rows[i].map(c => String(c).toUpperCase().trim());
                    if (rowStr.some(c => c === 'NAMA LENGKAP' || c.includes('NAMA LENGKAP'))) {
                        headerRowIdx = i;
                        break;
                    }
                }
                if (headerRowIdx === -1) { alert('Kolom "NAMA LENGKAP" tidak ditemukan di file Excel.'); callback(null, 0, {}); return; }

                const headerRow = rows[headerRowIdx].map(c => String(c).trim().toUpperCase());
                let combinedHeaderRow = [...headerRow];
                if (headerRowIdx > 0) {
                    const topRow = rows[headerRowIdx - 1].map(c => String(c).trim().toUpperCase());
                    if (topRow.some(c => c && c.length > 0 && !c.includes('NAMA'))) {
                        for (let i = 0; i < combinedHeaderRow.length; i++) {
                            const top = topRow[i] || '';
                            const bot = combinedHeaderRow[i] || '';
                            if (top && bot) combinedHeaderRow[i] = `${top} ${bot}`.trim();
                            else if (top && !bot) combinedHeaderRow[i] = top;
                        }
                    }
                }

                const findCol = (keywords) => {
                    for (let k of keywords) {
                        const idx = combinedHeaderRow.findIndex(h => h.includes(k));
                        if (idx !== -1) return idx;
                    }
                    return -1;
                };
                // Kolom nomor lomba dicocokkan PERSIS (spasi diabaikan) pada baris judul,
                // supaya "GB 25M" tidak terbaca dari kolom "KB GB 25M" (bug versi lama).
                const normH = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                const findEventCol = (ev) => {
                    const wanted = [ev.header, ev.header.replace(/M$/, ''), ev.key].map(normH);
                    return headerRow.findIndex(h => wanted.includes(normH(h)));
                };

                const colMap = {
                    nama: findCol(['NAMA LENGKAP']),
                    jk: findCol(['L/P', 'JENIS KELAMIN']),
                    klub: findCol(['ASAL SEKOLAH', 'KLUB', 'SEKOLAH']),
                    tahun: findCol(['TAHUN LAHIR', 'THN LAHIR', 'YOB']),
                    seed: findCol(['SEED TIME', 'SEEDTIME', 'SEED']),
                    ket: findCol(['KETERANGAN']),
                    pelatih: findCol(['NAMA PELATIH']),
                    nopelatih: findCol(['NO PELATIH'])
                };
                EVENTS.forEach(ev => { colMap[ev.key] = findEventCol(ev); });

                if (colMap.nama === -1) { alert('Kolom "NAMA LENGKAP" tidak terdeteksi.'); callback(null, 0, colMap); return; }

                if (rows[0] && rows[0][0] && String(rows[0][0]).trim()) {
                    const firstCell = String(rows[0][0]).trim();
                    if (firstCell.length > 5 && !/^NO$/i.test(firstCell) && !firstCell.toUpperCase().includes('NAMA LENGKAP')) {
                        if (currentUser?.role === 'admin') {
                            document.getElementById('inpNamaKegiatan').value = firstCell;
                            updateGlobalTitle();
                        }
                    }
                }
                if (currentUser?.role === 'admin') {
                    for (let i = 0; i < Math.min(5, rows.length); i++) {
                        const row = rows[i];
                        if (!row) continue;
                        const idxHarga = row.findIndex(c => String(c).toUpperCase().includes('HARGA/NOMOR'));
                        if (idxHarga !== -1 && row[idxHarga + 1] !== undefined) {
                            globalHarga = parseFloat(row[idxHarga + 1]) || 0;
                            document.getElementById('inpHarga').value = globalHarga;
                            break;
                        }
                    }
                }

                const isV = v => ['V', '✓', '✔', '1', 'TRUE', 'YA', 'YES', 'X'].includes(String(v || '').trim().toUpperCase());
                const newList = [];

                for (let i = headerRowIdx + 1; i < rows.length; i++) {
                    const row = rows[i];
                    if (!row) continue;
                    // (perbaikan) kolom yang tidak ada di file menghasilkan '' — bukan teks "undefined"
                    const get = key => colMap[key] !== -1 ? String(row[colMap[key]] ?? '').trim() : '';
                    const nama = get('nama');
                    if (!nama || nama.toUpperCase() === 'NAMA LENGKAP') continue;
                    const jkRaw = get('jk').toUpperCase();
                    const p = {
                        id: newId(),
                        nama,
                        jk: jkRaw.startsWith('L') ? 'L' : (jkRaw.startsWith('P') ? 'P' : ''),
                        klub: get('klub'),
                        tahun: get('tahun').replace(/\D/g, '').slice(0, 4),
                        seed: get('seed'),
                        ket: get('ket'),
                        namaPelatih: get('pelatih'),
                        noPelatih: get('nopelatih'),
                        hasil: {}, ketHasil: {}, statusHasil: {},
                        ownerClubId: null
                    };
                    EVENTS.forEach(ev => { p[ev.key] = colMap[ev.key] !== -1 && isV(row[colMap[ev.key]]); });
                    newList.push(p);
                }
                callback(newList, newList.length, colMap);
            } catch (err) {
                console.error(err);
                alert('❌ Gagal membaca file Excel: ' + err.message);
                callback(null, 0, {});
            }
        };
        reader.readAsArrayBuffer(file);
    }

    // ============================================================
    // IMPORT FORM A3 (ADMIN)
    // ============================================================
    document.getElementById('fileInput').addEventListener('change', async function(e) {
        const file = e.target.files[0];
        if (!file) return;
        let mode = 'append';
        if (dataPeserta.length > 0) {
            mode = await uiChoice('Sudah ada ' + dataPeserta.length + ' data peserta.\n\nGANTI = hapus semua data lama, isi dengan file ini.\nTAMBAHKAN = data file ini ditambahkan ke data lama.', [
                { label: 'Batal', value: null, cancel: true },
                { label: '➕ Tambahkan', value: 'append', cls: 'primary' },
                { label: '🔁 Ganti semua', value: 'replace', cls: 'danger' }
            ]);
            if (!mode) { e.target.value = ''; return; }
        }
        parseExcelFormA3(file, mode, function(newList, addedCount, colMap) {
            if (!newList) { e.target.value = ''; return; }
            if (mode === 'replace') dataPeserta = newList;
            else dataPeserta = dataPeserta.concat(newList);
            selectedRows.clear();
            isDirty = true;
            renderTable(); saveData();
            const detectedCols = Object.keys(colMap).filter(k => colMap[k] !== -1).length;
            alert(`✅ Import Berhasil (${mode === 'replace' ? 'Replace' : 'Append'})!\nDitambahkan: ${addedCount} peserta.\nKolom terdeteksi: ${detectedCols} dari ${Object.keys(colMap).length}`);
        });
        e.target.value = '';
    });

    // ============================================================
    // IMPORT EXCEL UNTUK PESERTA (OPSI B)
    // ============================================================
    document.getElementById('importPesertaFile').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        if (currentUser?.role !== 'club') { alert('❌ Import hanya untuk peserta/club.'); e.target.value = ''; return; }
        if (checkClubLocked()) { alert('🔒 Pendaftaran sudah dikunci/ditutup oleh panitia.'); e.target.value = ''; return; }
        const myAthletes = dataPeserta.filter(p => p.ownerClubId === currentUser.clubId);
        if (myAthletes.length > 0) {
            alert(`❌ Import hanya bisa dilakukan kalau daftar atlet Anda masih KOSONG.\n\nSaat ini Anda sudah punya ${myAthletes.length} atlet.\nHapus dulu semua atlet jika ingin import ulang, atau hubungi admin.`);
            e.target.value = '';
            return;
        }
        parseExcelFormA3(file, 'append', function(newList, addedCount, colMap) {
            if (!newList) return;
            const clubObj = clubs.find(c => c.id === currentUser.clubId);
            let dropped = 0;
            newList.forEach(p => {
                p.ownerClubId = currentUser.clubId;
                if (!p.klub && clubObj) p.klub = clubObj.namaClub;
                if (!p.namaPelatih && clubObj) p.namaPelatih = clubObj.official;
                if (!p.noPelatih && clubObj) p.noPelatih = clubObj.waOriginal || clubObj.wa;
                // Server menolak nomor yang tidak dibuka untuk group atlet, jadi dilepas di sini dulu
                EVENTS.forEach(ev => { if (p[ev.key] && !isEventAllowedForPeserta(p, ev.key)) { p[ev.key] = false; dropped++; } });
            });
            dataPeserta = dataPeserta.concat(newList);
            selectedRows.clear();
            isDirty = true;
            renderTable(); saveData();
            const detectedCols = Object.keys(colMap).filter(k => colMap[k] !== -1).length;
            alert(`✅ Import Berhasil!\nDitambahkan: ${addedCount} atlet ke club "${clubObj?.namaClub || '-'}".\nKolom terdeteksi: ${detectedCols} dari ${Object.keys(colMap).length}` +
                  (dropped ? `\n\n⚠️ ${dropped} pilihan nomor dilepas karena tidak dibuka untuk group umur atletnya (atau tahun lahir kosong).` : ''));
        });
        e.target.value = '';
    });

    // ============================================================
    // IMPORT HEAT SHEET (isi hasil waktu)
    // ============================================================
    document.getElementById('importHeatFile').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(evt) {
            try {
                const data = new Uint8Array(evt.target.result);
                const wb = XLSX.read(data, { type: 'array' });
                const sheet = wb.Sheets[wb.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                const normName = v => String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');
                let currentEv = null, updates = 0, notFound = 0;
                for (let i = 0; i < rows.length; i++) {
                    const row = rows[i];
                    if (!row || row.length === 0) continue;
                    const firstCol = String(row[0]).trim().toUpperCase();
                    // Judul event di file export: "101 - GAYA BEBAS 25M PUTRA"
                    const evMatch = firstCol.match(/^(\d{2,4})\s*-/);
                    if (evMatch) { currentEv = customEvents.find(ce => String(ce.title).trim() === evMatch[1]) || null; continue; }
                    if (!currentEv || row.length < 8) continue;
                    if (!/^\d{1,2}$/.test(firstCol)) continue;            // baris lintasan saja
                    const namaAtlet = normName(row[1]);
                    if (!namaAtlet || namaAtlet === '<EMPTY>') continue;
                    const ms = parseTimeInput(row[7]);
                    if (ms === null) continue;
                    const p = dataPeserta.find(x => x[currentEv.evKey] && x.jk === currentEv.jk && normName(x.nama) === namaAtlet);
                    if (!p) { notFound++; continue; }
                    if (!p.hasil) p.hasil = {};
                    p.hasil[currentEv.evKey] = ms;
                    updates++;
                }
                isDirty = true;
                saveData();
                renderBukuAcara(); renderResult(); renderSertifikat(); renderBestSwimmer();
                alert(`✅ Import Heat Sheet selesai.\nWaktu diperbarui: ${updates} baris.` + (notFound ? `\n⚠️ ${notFound} nama tidak cocok dengan peserta nomor tersebut.` : ''));
            } catch (err) {
                console.error(err);
                alert('❌ Gagal membaca file Excel Heat Sheet.');
            }
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    });

    // ============================================================
    // MASTER JSON (backup & migrasi dari versi lama)
    // ============================================================
    window.downloadMaster = function() {
        const data = {
            format: 'swimapp-supabase-v1',
            exportedAt: new Date().toISOString(),
            namaKegiatan: globalNamaKegiatan,
            peserta: dataPeserta,
            harga: globalHarga,
            customEvents: customEventsSaved.map(({ title, evKey, jk }) => ({ title, evKey, jk })),
            lanes: getLanes(),
            jamMulai: getJamMulai(),
            durasi: getDurasi(),
            resultMeta: resultMeta,
            groupEventMatrix: groupEventMatrix
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `MASTER_BACKUP_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click();
        setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
    };

    // Impor file master (juga dari versi lama yang masih localStorage) ke database
    document.getElementById('masterInput').addEventListener('change', function(e) {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (!isAdmin()) { alert('❌ Hanya admin yang bisa impor master.'); return; }
        const reader = new FileReader();
        reader.onload = async function(evt) {
            let data;
            try { data = JSON.parse(evt.target.result); } catch (err) { alert('❌ Gagal membaca file. Pastikan file berekstensi .json.'); return; }
            if (!data || !(data.peserta || data.customEvents)) { alert('❌ Format file master tidak valid.'); return; }
            const jml = Array.isArray(data.peserta) ? data.peserta.length : 0;
            if (!(await uiConfirm(`Impor master akan MENGGANTI data di database untuk kegiatan ini:\n\n• ${jml} peserta (peserta lama dihapus)\n• hasil lomba, nomor lomba, matriks group, dan pengaturan\n\nLanjutkan?`, '📂 Ganti dengan master'))) return;
            try {
                const isNew = data.format === 'swimapp-supabase-v1';
                const clubIds = new Set(clubs.map(c => c.id));
                const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                const imported = (data.peserta || []).filter(p0 => p0 && typeof p0 === 'object').map(p0 => {
                    const p = {
                        id: (isNew && uuidRe.test(p0.id || '')) ? p0.id : newId(),
                        nama: String(p0.nama || ''), jk: (p0.jk === 'L' || p0.jk === 'P') ? p0.jk : '',
                        klub: String(p0.klub || ''), tahun: p0.tahun ? String(p0.tahun) : '', seed: String(p0.seed || ''),
                        ket: String(p0.ket || ''), namaPelatih: String(p0.namaPelatih || ''), noPelatih: String(p0.noPelatih || ''),
                        ownerClubId: clubIds.has(p0.ownerClubId) ? p0.ownerClubId : null,
                        hasil: {}, statusHasil: {}, ketHasil: {}
                    };
                    EVENTS.forEach(ev => { p[ev.key] = !!p0[ev.key]; });
                    Object.entries(p0.hasil || {}).forEach(([ev, v]) => {
                        let ms = null;
                        if (isNew) ms = (v === null || v === '') ? null : Number(v);
                        else if (String(v).replace(/\D/g, '').length >= 6) ms = digitsToMs(v);   // format lama: digit mmssmmm
                        if (ms !== null && !isNaN(ms)) p.hasil[ev] = ms;
                    });
                    Object.entries(p0.statusHasil || {}).forEach(([ev, v]) => { if (['DQ', 'DNS', 'DNF'].includes(v)) p.statusHasil[ev] = v; });
                    Object.entries(p0.ketHasil || {}).forEach(([ev, v]) => { if (v) p.ketHasil[ev] = String(v); });
                    return p;
                });

                showToast('⏳ Mengimpor master ke database...', 'pending', 0);
                if (Array.isArray(data.customEvents) && data.customEvents.length) {
                    const evs = data.customEvents
                        .map(ev => ({ title: String(ev.title || '').split(' - ')[0].trim(), evKey: ev.evKey, jk: ev.jk }))
                        .filter(ev => EVENTS.some(x => x.key === ev.evKey) && (ev.jk === 'L' || ev.jk === 'P'));
                    await saveNomorLomba(evs);
                }
                if (data.groupEventMatrix && typeof data.groupEventMatrix === 'object') {
                    const m = createPresetMatrix();
                    GROUP_LIST.forEach(g => EVENTS.forEach(ev => {
                        if (data.groupEventMatrix[g] && data.groupEventMatrix[g][ev.key] !== undefined) m[g][ev.key] = !!data.groupEventMatrix[g][ev.key];
                    }));
                    groupEventMatrix = m;
                    await saveMatrix();
                }
                globalNamaKegiatan = data.namaKegiatan || globalNamaKegiatan;
                globalHarga = Number(data.harga) || 0;
                resultMeta = { titimangsa: (data.resultMeta && data.resultMeta.titimangsa) || '', referee: (data.resultMeta && data.resultMeta.referee) || '' };
                setVal('inpNamaKegiatan', globalNamaKegiatan); setVal('inpHarga', globalHarga);
                setVal('inpTitimangsa', resultMeta.titimangsa); setVal('inpReferee', resultMeta.referee);
                if (data.lanes) setVal('inpLanes', data.lanes);
                if (data.jamMulai) setVal('inpJamMulai', data.jamMulai);
                if (data.durasi) setVal('inpDurasiGlobal', data.durasi);
                updateGlobalTitle();

                dataPeserta = imported;
                selectedRows.clear();
                await flushSync();

                renderTable(); populateResultEvents(); renderBukuAcara(); renderResult(); renderSertifikat(); renderBestSwimmer(); renderClubAccounts(); renderMatrixDashboard();
                const clubNote = (Array.isArray(data.clubs) && data.clubs.length)
                    ? `\n\nℹ️ ${data.clubs.length} akun club dari file lama TIDAK ikut diimpor (login sekarang memakai email). Atlet mereka masuk sebagai data manual admin; club bisa daftar ulang.` : '';
                alert((syncState === 'ok'
                    ? `✅ Master berhasil diimpor ke database: ${imported.length} peserta.`
                    : '⚠️ Data sudah dimuat, tapi sebagian belum tersimpan ke server. Aplikasi akan mencoba lagi otomatis — jangan tutup halaman dulu.') + clubNote);
            } catch (err) {
                console.error(err);
                alert('❌ Gagal impor master: ' + (err.message || err));
            }
        };
        reader.readAsText(file);
    });

