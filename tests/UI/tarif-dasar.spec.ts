import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { TarifDasarPage, RiwayatTarifPage } from './pages/tarif.pages';
import { KategoriPage, KelasPage } from './pages/penumpang.pages';
import { GolonganPage } from './pages/golongan.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { bukaWeb, jadwalWeb, dataJadwalWeb, tglDepan } from './pages/ferizy.pages';
import { fetchUlang } from './pages/jaringan';

/**
 * TARIF — TARIF DASAR (tab di detail rute) & RIWAYAT PERUBAHAN TARIF — READ-ONLY
 * Sel diketik untuk uji validasi tapi TIDAK PERNAH disimpan (halaman dimuat ulang tanpa Simpan).
 * Rute uji: LMB-PGA (route id 82).
 * ID: TR-0x/1x (fungsi), TR-2x (dampak), TR-T0x (temuan)
 */

const RUTE_ID = process.env.TR_RUTE_ID ?? '82';
const RUTE = process.env.TR_RUTE ?? 'LMB-PGA';
// 30 Nov 2026: dipindah dari 'Lansia · BISNIS · Water Taxi · ONLINE' (kini berisi Rp 12.345, TR-T11)
const SEL_KOSONG = process.env.TR_SEL ?? 'Lansia · EKONOMI · Water Taxi · ONLINE';
const bagian = (nama: string) => nama.split(' · ').map((x) => x.trim());

test.describe('Tarif Dasar — tampilan matriks', () => {
  test('[Positif] TR-01 tab Tarif Dasar rute: judul, 3 sub-tab, tombol, tabel segmen & matriks', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    for (const n of ['Pejalan Kaki', 'Kendaraan', 'Barang'] as const) await expect(t.tab(n)).toBeVisible();
    await expect(t.btnUnduh).toBeVisible();
    await expect(t.panel.getByRole('button', { name: 'Unggah (Import)' })).toBeVisible();
    await expect(t.btnSimpan, 'Simpan nonaktif sebelum ada perubahan').toBeDisabled();
    await expect(t.tabelSegmen).toContainText('LEMBAR');
    expect((await t.semuaSel()).length).toBeGreaterThan(0);
  });

  test('[Positif] TR-02 menu "Tarif Dasar" (/tariff-fares): pilih rute dulu, lalu matriks tampil', async ({ page }) => {
    await page.goto('/tariff-fares');
    await expect(page.getByRole('heading', { name: 'Tarif Dasar', level: 1 })).toBeVisible();
    await expect(page.getByText('Pilih rute untuk mengisi tarif dasarnya.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simpan', exact: true })).toBeDisabled();
    const cb = page.getByRole('combobox', { name: 'Rute' });
    await cb.click();
    const pop = page.locator('[data-slot="popover-content"]');
    await expect(pop).toBeVisible();
    if (await pop.locator('input').count()) await pop.locator('input').first().fill(RUTE);
    await page.getByRole('option', { name: new RegExp(RUTE) }).first().click();
    await expect(page.getByRole('textbox', { name: SEL_KOSONG, exact: true })).toBeVisible({ timeout: 30_000 });
  });

  test('[Positif] TR-03 "N sel belum diisi" di tabel segmen = jumlah sel kosong di matriks (per tab)', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    for (const tab of ['Pejalan Kaki', 'Kendaraan'] as const) {
      await t.pilihTab(tab);
      const sel = await t.semuaSel();
      const kosong = sel.filter((s) => s.teks.trim() === '').length; // benar-benar belum diisi
      const nol = sel.filter((s) => s.teks.trim() !== '' && s.nilai === 0).map((s) => s.nama); // diisi Rp 0 (sah, mis. gratis)
      console.log(`TR-03 ${tab}: ${sel.length} sel, kosong ${kosong}, berisi 0: ${nol.length}${nol.length ? ' → ' + nol.slice(0, 5).join(' | ') : ''}`);
      expect(await t.selBelumDiisi(), `tab ${tab} (sel kosong ${kosong}, sel bernilai 0 dianggap terisi: ${nol.length})`).toBe(kosong);
    }
  });

  test('[Positif] TR-04 Unduh Template → file terunduh', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), t.btnUnduh.click()]);
    expect(dl.suggestedFilename()).toMatch(/\.(xlsx|csv)$/i);
  });
});

test.describe('Tarif Dasar — aksi Unggah (Import), TANPA diajukan', () => {
  const dir = path.join(process.cwd(), 'test-results', 'tarif-import');
  async function bukaImport(page: import('@playwright/test').Page) {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    await t.panel.getByRole('button', { name: 'Unggah (Import)' }).click();
    const d = page.getByRole('dialog', { name: 'Import Tarif Dasar' });
    await expect(d).toBeVisible();
    await expect(d.getByRole('combobox', { name: 'Rute' })).toContainText(RUTE);
    await expect(d.getByRole('combobox', { name: 'Rute' })).toBeDisabled();
    return { t, d };
  }
  async function unggah(page: import('@playwright/test').Page, d: import('@playwright/test').Locator, file: string) {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), d.getByRole('button', { name: /Tarik file/ }).click()]);
    expect(await fc.element().getAttribute('accept')).toBe('.xlsx');
    await fc.setFiles(file);
  }

  test('[Negatif] TR-05 unggah file bukan .xlsx (.txt) → "File harus berformat .xlsx.", Berikutnya nonaktif', async ({ page }) => {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'bukan-template.txt');
    fs.writeFileSync(f, 'bukan template');
    const { d } = await bukaImport(page);
    await unggah(page, d, f);
    await expect(d.getByRole('alert')).toContainText('File harus berformat .xlsx.');
    await expect(d.getByRole('button', { name: 'Berikutnya' }).last()).toBeDisabled();
  });

  test('[Negatif] TR-06 unggah .xlsx palsu (isi bukan Excel) → "Gagal memeriksa file", Berikutnya nonaktif', async ({ page }) => {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'palsu.xlsx');
    fs.writeFileSync(f, 'bukan excel');
    const { d } = await bukaImport(page);
    await unggah(page, d, f);
    await expect(d.getByRole('alert')).toContainText('Gagal memeriksa file', { timeout: 15_000 });
    await expect(d.getByRole('button', { name: 'Berikutnya' }).last()).toBeDisabled();
  });

  test('[Edge] TR-07 unggah template hasil Unduh tanpa diubah → diperiksa: Error 0, Berubah 0, Baru 0; "File ini belum bisa diajukan"', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), t.btnUnduh.click()]);
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'template-asli.xlsx');
    await dl.saveAs(f);
    await page.reload();
    const { d } = await bukaImport(page);
    await unggah(page, d, f);
    await expect(d.getByText('template-asli.xlsx')).toBeVisible({ timeout: 20_000 });
    await expect(d.getByRole('tab', { name: 'Error (0)' })).toBeVisible();
    await expect(d.getByRole('tab', { name: 'Berubah (0)' })).toBeVisible();
    await expect(d.getByRole('tab', { name: 'Baru (0)' })).toBeVisible();
    await expect(d.getByRole('tab', { name: /^Semua \(\d+\)$/ })).toBeVisible();
    await expect(d.getByRole('row').filter({ hasText: /^Pejalan kaki/ }).first()).toContainText('Tidak berubah');
    await expect(d.getByText('File ini belum bisa diajukan.')).toBeVisible();
    await expect(d.getByRole('button', { name: 'Berikutnya' }).last()).toBeDisabled();
    await d.getByRole('button', { name: 'Batal' }).click();
  });

  // Phase 3 · TRF-B05 (sumber TC-FRT-01-03 "tarif -1 → ditolak dengan daftar baris yang salah").
  // File hanya DIPERIKSA lalu Batal — tidak pernah diajukan (pengajuan import tidak bisa dibatalkan, lihat TR-T10).
  test('[Negatif] TR-08 unggah template berisi tarif NEGATIF (-1) → baris masuk tab Error, tidak bisa diajukan (TRF-B05)', async ({ page }) => {
    test.setTimeout(240_000); // unduh template + muat ulang + periksa file butuh waktu di server dev
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), t.btnUnduh.click()]);
    fs.mkdirSync(dir, { recursive: true });
    const asli = path.join(dir, 'template-untuk-negatif.xlsx');
    const ubah = path.join(dir, 'template-negatif.xlsx');
    await dl.saveAs(asli);
    const helper = path.join(process.cwd(), 'tests', 'helpers', 'isi-sel-xlsx.py');
    // sel kosong yang sama dengan SEL_KOSONG: Lansia [LNS] · EKONOMI [27] · Water Taxi - ONLINE [5|2]
    const alamat = execFileSync('python', ['-I', helper, asli, ubah, 'Pejalan kaki', '[LNS]', '[27]', '[5|2]', '-1'], { encoding: 'utf8' }).trim();
    console.log(`[INFO] TR-08 sel diubah ke -1: ${alamat}`);
    await page.reload();
    const { d } = await bukaImport(page);
    await unggah(page, d, ubah);
    await expect(d.getByText('template-negatif.xlsx')).toBeVisible({ timeout: 20_000 });
    await expect(d.getByRole('tab', { name: /^Error \([1-9]\d*\)$/ }), 'tarif negatif harus terhitung Error').toBeVisible({ timeout: 20_000 });
    await expect(d.getByRole('button', { name: 'Berikutnya' }).last(), 'file berisi error tidak boleh bisa diajukan').toBeDisabled();
    await d.getByRole('tab', { name: /^Error/ }).click();
    const baris = d.getByRole('row').filter({ hasText: /Lansia/ }).first();
    await expect(baris, 'baris tarif negatif tampil di tab Error').toBeVisible({ timeout: 10_000 });
    console.log(`[INFO] TR-08 baris Error: ${(await baris.innerText()).replace(/\s+/g, ' ').slice(0, 200)}`);
    await d.getByRole('button', { name: 'Batal' }).click();
  });
});

test.describe('Tarif Dasar — isian sel (TIDAK disimpan)', () => {
  test('[Negatif] TR-10 huruf ditolak, tanda minus dibuang; Simpan aktif hanya bila ada perubahan', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const s = t.sel(SEL_KOSONG);
    await expect(s).toHaveValue('');
    await s.fill('abc');
    await expect(s).toHaveValue('');
    await expect(t.btnSimpan).toBeDisabled();
    await s.fill('-5');
    expect(await s.inputValue()).not.toContain('-');
    await expect(t.btnSimpan).toBeEnabled();
    await s.fill('');
    await s.blur();
    await expect(t.btnSimpan, 'dikosongkan lagi → tidak ada perubahan').toBeDisabled();
    await page.reload(); // buang isian (tidak disimpan)
  });

  test('[Edge] TR-11 angka diberi pemisah ribuan otomatis (1000000 → 1.000.000)', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const s = t.sel(SEL_KOSONG);
    await s.fill('1000000');
    await s.blur();
    await expect(s).toHaveValue('1.000.000');
    await page.reload();
  });

  test('[Temuan] TR-T03 tarif berdesimal & sangat besar seharusnya ditolak/dibatasi [perlu konfirmasi]', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const s = t.sel(SEL_KOSONG);
    const hasil: string[] = [];
    for (const v of ['12,5', '999999999']) {
      await s.fill(v);
      await s.blur();
      await page.waitForTimeout(300);
      const pesan = (await t.panel.getByRole('alert').allInnerTexts()).join(' / ');
      hasil.push(`"${v}" → terisi "${await s.inputValue()}", Simpan ${(await t.btnSimpan.isEnabled()) ? 'aktif' : 'nonaktif'}${pesan ? `, pesan: ${pesan}` : ''}`);
    }
    const ditolak = hasil.every((h) => /nonaktif|pesan/.test(h));
    await cekTemuan(page, {
      id: 'TR-T03',
      judul: 'Sel tarif menerima nilai desimal (Rp 12,5) dan sangat besar (Rp 999.999.999) tanpa peringatan',
      langkah: [`Jadwal Rute → ${RUTE} → tab Tarif Dasar → Pejalan Kaki`, `Isi sel "${SEL_KOSONG}" dengan 12,5 lalu 999999999`],
      ekspektasi: 'Tarif rupiah bulat & ada batas wajar (atau peringatan); riwayat #90 berisi Rp 999.999.999 yang lolos',
      aktual: hasil.join('; '),
      cek: async () => expect(ditolak).toBe(true),
      fokus: s,
    });
    await page.reload(); // buang isian
  });
});

test.describe('Tarif Dasar — dampak (konsistensi dengan master)', () => {
  test('[Temuan] TR-T01/T02 baris Pejalan Kaki seharusnya = kategori penumpang AKTIF (termasuk Dewasa); kelas = kelas AKTIF', async ({ page }) => {
    const kg = new KategoriPage(page);
    await kg.goto();
    const kategori = (await kg.semuaBaris()).filter((r) => r.Status === 'Aktif').map((r) => r.Nama);
    const kk = new KelasPage(page);
    await kk.goto();
    await kk.setLimit(50);
    const kelas = [...new Set((await kk.semuaBaris()).filter((r) => r.Status === 'Aktif').map((r) => r.Nama))];
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const sel = await t.semuaSel();
    const katMatriks = [...new Set(sel.map((s) => bagian(s.nama)[0]))];
    const kelasMatriks = [...new Set(sel.map((s) => bagian(s.nama)[1]))];
    const hilang = kategori.filter((k) => !katMatriks.includes(k));
    const asing = katMatriks.filter((k) => !kategori.includes(k));
    const kelasHilang = kelas.filter((k) => !kelasMatriks.includes(k));
    const kelasAsing = kelasMatriks.filter((k) => !kelas.includes(k));
    await cekTemuan(page, {
      id: 'TR-T01',
      judul: 'Baris matriks tarif Pejalan Kaki tidak sesuai master Kategori/Kelas Penumpang (kategori Dewasa tidak bisa diberi tarif)',
      langkah: ['Kategori Penumpang & Kelas Penumpang: catat yang Aktif', `Jadwal Rute → ${RUTE} → tab Tarif Dasar → Pejalan Kaki`],
      ekspektasi: `Baris = kategori Aktif (${kategori.join(', ')}) × kelas Aktif (${kelas.join(', ')})`,
      aktual: `Kategori tidak ada di matriks: ${hilang.join(', ') || '-'}; kategori asing: ${asing.join(', ') || '-'}; kelas tidak ada: ${kelasHilang.join(', ') || '-'}; kelas asing: ${kelasAsing.join(', ') || '-'}`,
      cek: async () => expect([...hilang, ...asing, ...kelasHilang, ...kelasAsing]).toEqual([]),
      fokus: t.matriks,
    });
  });

  test('[Temuan] TR-T08 kategori di matriks Pejalan Kaki seharusnya SAMA setiap kali dibuka (Dewasa selalu ada)', async ({ page }) => {
    test.setTimeout(240_000);
    const t = new TarifDasarPage(page);
    const hasil: string[][] = [];
    const kosong: number[] = [];
    for (let i = 0; i < 4; i++) {
      await t.buka(RUTE_ID);
      hasil.push([...new Set((await t.semuaSel()).map((s) => bagian(s.nama)[0]))]);
      kosong.push(await t.selBelumDiisi());
    }
    const unik = [...new Set(hasil.map((h) => h.join(', ')))];
    const tanpaDewasa = hasil.filter((h) => !h.includes('Dewasa')).length;
    await cekTemuan(page, {
      id: 'TR-T08',
      judul: 'Matriks Tarif Dasar tidak konsisten: kadang baris "Dewasa" hilang dan muncul kategori "tess710" (tidak ada di master); hitungan "sel belum diisi" ikut berubah',
      langkah: [`Jadwal Rute → ${RUTE} → tab Tarif Dasar → Pejalan Kaki`, 'Muat ulang halaman beberapa kali, perhatikan kategori di kolom pertama & angka "sel belum diisi"'],
      ekspektasi: 'Kategori selalu sama (Dewasa, Lansia, Anak, Bayi) dan angka "sel belum diisi" tetap',
      aktual: `${hasil.length}× dibuka: ${unik.map((u) => `[${u}]`).join(' / ')}; Dewasa tidak ada ${tanpaDewasa}×; sel belum diisi: ${kosong.join(', ')}`,
      cek: async () => { expect(unik).toHaveLength(1); expect(tanpaDewasa).toBe(0); },
      fokus: t.matriks,
    });
  });

  test('[Dampak] TR-21 baris tab Kendaraan = golongan kendaraan AKTIF', async ({ page }) => {
    const g = new GolonganPage(page);
    await g.goto();
    await g.setLimit(50);
    const [nama, status] = [await g.nilaiKolom('Nama'), await g.nilaiKolom('Status')];
    const aktif = nama.filter((_, i) => status[i] === 'Aktif');
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    await t.pilihTab('Kendaraan');
    const diMatriks = [...new Set((await t.semuaSel()).map((s) => bagian(s.nama)[0]))];
    const hilang = aktif.filter((n) => !diMatriks.some((m) => m === n || m.endsWith(n)));
    expect(hilang, 'golongan aktif yang tidak ada di matriks').toEqual([]);
    expect(diMatriks.length).toBeGreaterThan(0);
  });

  test('[Temuan] TR-T04 tab Barang: semua kategori barang Aktif seharusnya sudah punya tarif di rute utama', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    await t.pilihTab('Barang');
    const kosong = await t.selBelumDiisi();
    const teks = (await t.tabelSegmen.innerText()).replace(/\s+/g, ' ');
    await cekTemuan(page, {
      id: 'TR-T04',
      judul: `Tarif Barang & Hewan rute ${RUTE} belum diisi sama sekali`,
      langkah: [`Jadwal Rute → ${RUTE} → tab Tarif Dasar → Barang`],
      ekspektasi: 'Kategori barang & hewan yang dijual punya tarif',
      aktual: teks,
      cek: async () => expect(kosong).toBe(0),
      fokus: t.tabelSegmen,
    });
  });

  test('[Dampak] TR-22 harga "Rp … / orang" di kartu web = salah satu tarif ONLINE jenis kapal itu di matriks [perlu konfirmasi aturan]', async ({ page, browser }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const online = (await t.semuaSel()).filter((s) => s.nilai > 0 && bagian(s.nama)[3] === 'ONLINE');
    const perJenis: Record<string, number[]> = {};
    for (const s of online) (perJenis[bagian(s.nama)[2]] ??= []).push(s.nilai);
    const tgl = process.env.KP_TGL_WEB ?? tglDepan(11);
    const { ctx, web } = await bukaWeb(browser);
    try {
      const kartu = await jadwalWeb(web, '49', '67', tgl);
      test.skip(kartu.length === 0, `Tidak ada jadwal di web untuk ${tgl}`);
      const beda: string[] = [];
      for (const k of kartu) {
        const ada = perJenis[k.jenis] ?? [];
        if (!ada.includes(k.harga)) beda.push(`${k.jam} ${k.jenis}: web Rp ${k.harga.toLocaleString('id-ID')}, tarif ONLINE di CMS [${[...new Set(ada)].map((x) => x.toLocaleString('id-ID')).join(', ') || 'kosong'}]`);
      }
      test.info().annotations.push({ type: 'info', description: `Harga web per jenis: ${[...new Set(kartu.map((k) => `${k.jenis} Rp ${k.harga.toLocaleString('id-ID')}`))].join('; ')}` });
      await cekTemuan(web, {
        id: 'TR-T05',
        judul: 'Harga di kartu jadwal web tidak ada di tarif dasar ONLINE CMS untuk jenis kapal itu',
        langkah: [`CMS → ${RUTE} → Tarif Dasar → Pejalan Kaki (kolom ONLINE)`, `Web Ferizy → Lembar → Padang Bai tanggal ${tgl}`],
        ekspektasi: 'Harga "Rp … / orang" sama dengan tarif ONLINE di matriks untuk jenis kapal kartu itu',
        aktual: beda.join('; '),
        cek: async () => expect(beda).toEqual([]),
      });
    } finally {
      await ctx.close();
    }
  });

  /*
   * 4 Des 2026 — menjawab TR-T06 (dibuat atas permintaan user). Hasil penelusuran:
   *  - kartu web menampilkan tarif DEWASA (kode DWS), bukan tarif termurah semua kategori;
   *  - tarif kategori lain (Lansia = LNS, …) tetap dikirim ke web di data jadwal (`tarif_kategori`);
   *  - tarif yang dipakai = kelas yang DIJUAL jadwal itu (kuota kelas di Jadwal & Rute), kanal ONLINE.
   *    Sel uji TR-40 (Lansia · EKONOMI · Water Taxi) tidak dijual jadwal Water Taxi mana pun (15.00 = REGULER)
   *    → itulah sebab TR-T06 muncul (salah rancang test, bukan bug web).
   * Test ini HANYA MEMBACA (CMS lewat API proxy + web sebagai pengunjung).
   */
  test('[Dampak] TR-23 tiap jadwal web: harga kartu = tarif Dewasa; tarif per kategori = matriks CMS (kelas yang dijual, ONLINE)', async ({ page, browser }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    const ambil = async (u: string) => {
      const r = await fetchUlang(page.request, `/api/proxy/cms/${u}`, { headers: { Accept: 'application/json' } });
      return ((await r.json().catch(() => null)) as any)?.result;
    };
    const tabel = (res: any) => ((res?.content ?? []).find((c: any) => c.type === 'table') ?? res?.content?.[0])?.rows ?? [];
    // matriks tarif Pejalan Kaki rute ini (49 → 67)
    const tarif = ((await ambil(`tariff/rates?route_id=${RUTE_ID}&subject_type=pedestrian&pickup_outlet_ids[]=49&dropoff_outlet_ids[]=67`)) ?? []) as any[];
    expect(tarif.length, 'matriks tarif CMS terbaca').toBeGreaterThan(0);
    const jenisKapal = new Map<string, number>(tabel(await ambil('vessel-types?page=1&limit=100')).map((x: any) => [String(x.name).trim().toLowerCase(), Number(x.id)]));
    const jadwalCms = new Map<string, number>(tabel(await ambil(`route/schedule?page=1&limit=100&route_ids[]=${RUTE_ID}`)).map((x: any) => [x.code, Number(x.id)]));

    const tgl = process.env.KP_TGL_WEB ?? tglDepan(11);
    const { ctx, web } = await bukaWeb(browser);
    try {
      const { kartu, produk } = await dataJadwalWeb(web, '49', '67', tgl);
      test.skip(kartu.length === 0 || produk.length === 0, `Tidak ada jadwal di web untuk ${tgl}`);
      const bukanDewasa: string[] = [];
      const bedaKategori: string[] = [];
      const ringkas: string[] = [];
      const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
      for (const k of kartu) {
        const p = produk.find((x) => x.jam_berangkat === k.jam);
        if (!p) continue;
        const nama = `${k.jam} ${p.nama_layanan}`;
        // (1) harga kartu = tarif Dewasa (setelah promo)
        const dws = p.tarif_kategori.find((c) => c.kode === 'DWS');
        if (!dws || dws.tarif !== k.hargaAkhir) bukanDewasa.push(`${nama}: kartu ${rp(k.hargaAkhir)}, Dewasa ${dws ? rp(dws.tarif) : '(tidak ada)'}, termurah ${rp(Math.min(...p.tarif_kategori.map((c) => c.tarif)))}`);
        // (2) tarif normal tiap kategori = sel matriks CMS: kategori · kelas yang dijual jadwal · jenis kapal · ONLINE
        const id = jadwalCms.get(p.kode_produk.replace(':', ''));
        const kelas: number[] = id ? (((await ambil(`route/schedule/${id}`))?.class_quotas ?? []) as any[]).map((c) => Number(c.service_id)) : [];
        const kapalId = jenisKapal.get(p.nama_layanan.trim().toLowerCase());
        if (!kelas.length || kapalId === undefined) {
          ringkas.push(`${nama}: dilewati (${!kelas.length ? 'kelas jadwal tidak terbaca' : 'jenis kapal tidak dikenal'})`);
          continue;
        }
        for (const c of p.tarif_kategori) {
          const cms = tarif.filter((t) => t.subject_code === c.kode && t.ship_type_id === kapalId && t.rate_group_id === 2 && kelas.includes(t.service_id)).map((t) => Number(t.value));
          if (!cms.includes(c.tarif_normal)) bedaKategori.push(`${nama} ${c.kode}: web ${rp(c.tarif_normal)}, CMS (kelas ${kelas.join('/')}, ONLINE) [${cms.map(rp).join(', ') || 'kosong'}]`);
        }
        ringkas.push(`${nama}: ${p.tarif_kategori.map((c) => `${c.kode} ${rp(c.tarif)}`).join(', ')} (kelas ${kelas.join('/')})`);
      }
      test.info().annotations.push({ type: 'info', description: `Tarif per kategori di web ${tgl}: ${ringkas.join('; ')}` });
      await cekTemuan(web, {
        id: 'TR-T12',
        judul: 'Harga "/ orang" di kartu jadwal web bukan tarif Dewasa',
        langkah: [`Web Ferizy → Lembar → Padang Bai tanggal ${tgl} → kartu jadwal`, 'Bandingkan dengan data jadwal web (tarif per kategori)'],
        ekspektasi: 'Harga kartu = tarif Dewasa (DWS) jadwal itu (setelah promo)',
        aktual: bukanDewasa.join('; '),
        cek: async () => expect(bukanDewasa).toEqual([]),
      });
      await cekTemuan(web, {
        id: 'TR-T13',
        judul: 'Tarif per kategori penumpang di web tidak sama dengan matriks Tarif Dasar CMS',
        langkah: [`CMS → ${RUTE} → Tarif Dasar → Pejalan Kaki (kelas yang dijual jadwal, kolom ONLINE)`, `Web Ferizy → Lembar → Padang Bai tanggal ${tgl} → data tarif per kategori`],
        ekspektasi: 'Tarif tiap kategori (Dewasa, Lansia, …) di web = sel matriks CMS untuk kelas yang dijual jadwal itu',
        aktual: bedaKategori.join('; '),
        cek: async () => expect(bedaKategori).toEqual([]),
      });
    } finally {
      await ctx.close();
    }
  });
});

test.describe('Riwayat Perubahan Tarif', () => {
  test('[Positif] TR-30 daftar versi terbaru di atas; detail versi menampilkan tarif lama → baru & arah', async ({ page }) => {
    const r = new RiwayatTarifPage(page);
    await r.buka();
    const daftar = await r.daftar();
    expect(daftar.length).toBeGreaterThan(0);
    const nomor = daftar.map((d) => d.versi);
    expect(nomor, 'urut versi menurun').toEqual([...nomor].sort((a, b) => b - a));
    const det = await r.detail(daftar[0].versi);
    for (const kata of ['Sumber', 'Status', 'Pemohon', 'Perubahan tarif', 'Lama', 'Baru']) expect(det).toContain(kata);
  });

  test('[Positif] TR-31 filter Rute → hanya versi rute itu', async ({ page }) => {
    const r = new RiwayatTarifPage(page);
    await r.buka();
    await page.getByRole('combobox', { name: 'Rute' }).click();
    const pop = page.locator('[data-slot="popover-content"]');
    if (await pop.locator('input').count()) await pop.locator('input').first().fill(RUTE);
    await page.getByRole('option', { name: new RegExp(RUTE) }).first().click();
    await page.waitForTimeout(2_000);
    const daftar = await r.daftar();
    test.skip(daftar.length === 0, `Belum ada versi untuk ${RUTE}`);
    for (const d of daftar) expect(d.teks, `versi #${d.versi}`).toContain(RUTE);
  });
});
