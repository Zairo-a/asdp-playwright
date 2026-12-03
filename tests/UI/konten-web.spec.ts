import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { KontenPage, KONTEN, bukaFilter, type JenisKonten } from './pages/konten.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { bacaTeksFile } from './pages/baca-file';

/**
 * KONTEN WEBSITE — Blog/Artikel, Banner Promo, FAQ, Galeri, Popup + Halaman (daftar menu sistem) — BACA SAJA
 * Form Tambah dibuka & diuji validasinya, lalu DITUTUP tanpa menyimpan (jumlah data dicek tidak berubah).
 * "Halaman" (/pages) mengatur menu & akses CMS untuk semua pengguna → TIDAK PERNAH diubah (switch "Tampil" tidak disentuh).
 * Dibuat 29 Nov 2026 dari pemetaan CMS dev.
 * ID: KW-0x (tampilan), KW-1x (filter & cari), KW-2x (validasi form), KW-T0x (temuan)
 */

const KOLOM: Record<JenisKonten, string[]> = {
  blog: ['Sampul', 'Judul', 'Kategori', 'Penulis', 'Status', 'Tgl Terbit', 'Diubah'],
  banner: ['Gambar', 'Deskripsi gambar', 'Aksi saat diklik', 'Penempatan', 'Platform', 'Kategori', 'Urutan', 'Status'],
  faq: ['Pertanyaan', 'Kategori', 'Urutan', 'Status'],
  galeri: ['Sampul', 'Nama', 'Slug', 'Jumlah foto', 'Status', 'Diubah'],
  popup: ['Gambar', 'Deskripsi gambar', 'Prioritas', 'Frekuensi', 'Mulai', 'Selesai', 'Platform', 'Status'],
  halaman: ['ID Halaman', 'URI', 'Nama', 'Deskripsi', 'Grup', 'Urutan', 'Tipe Halaman', 'Tampil', 'Actions'],
};
const KONTEN_WEB: JenisKonten[] = ['blog', 'banner', 'faq', 'galeri', 'popup'];

/** Pesan wajib saat form Tambah dikosongkan lalu Simpan/Selanjutnya. */
const WAJIB: Record<Exclude<JenisKonten, 'halaman'>, { tombol: string; pesan: string[] }> = {
  blog: { tombol: 'Selanjutnya', pesan: ['Judul (Indonesia) wajib diisi'] },
  banner: { tombol: 'Simpan', pesan: ['Unggah gambar atau isi URL gambar', 'Penempatan wajib dipilih', 'Platform wajib dipilih'] },
  faq: { tombol: 'Simpan', pesan: ['Pertanyaan wajib diisi', 'Jawaban wajib diisi'] },
  galeri: { tombol: 'Simpan', pesan: ['Nama wajib diisi'] },
  popup: { tombol: 'Simpan', pesan: ['Unggah gambar atau isi URL gambar', 'Platform wajib dipilih', 'Frekuensi tampil wajib dipilih', 'Layar wajib diisi', 'Pemicu wajib diisi'] },
};

test.describe('Konten Website — tampilan', () => {
  for (const [i, j] of (Object.keys(KOLOM) as JenisKonten[]).entries()) {
    test(`[Positif] KW-0${i + 1} ${KONTEN[j].judul}: judul, toolbar, kolom tabel, ringkasan data`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnTambah]) await expect(b).toBeVisible();
      await expect(p.btnHapusMassal).toBeDisabled(); // aktif hanya setelah memilih baris
      expect(await p.header()).toEqual(KOLOM[j]);
      expect(await p.totalData()).toBeGreaterThanOrEqual(0);
    });
  }

  test('[Positif] KW-07 Blog: tab Artikel & Kategori; tab Kategori berisi kolom Nama/Slug/Urutan/Dipakai', async ({ page }) => {
    const p = new KontenPage(page, 'blog');
    await p.goto();
    await expect(p.main.getByRole('tab', { name: 'Artikel' })).toHaveAttribute('aria-selected', 'true');
    await p.main.getByRole('tab', { name: 'Kategori' }).click();
    await expect(p.main.getByRole('heading', { name: 'Kategori', level: 1 })).toBeVisible();
    // tab Kategori tidak punya ringkasan "Menampilkan …" → tunggu kolom tabelnya
    await expect(p.tabel.getByRole('columnheader', { name: 'Dipakai' })).toBeVisible({ timeout: 30_000 });
    expect(await p.header()).toEqual(['Nama', 'Slug', 'Urutan', 'Dipakai']);
  });

  // 1 Des 2026: dipecah per menu (dulu 1 test untuk semua menu) supaya tiap menu punya .bat sendiri
  for (const j of KONTEN_WEB) {
    test(`[Positif] KW-08 ${KONTEN[j].judul}: menu baris mengikuti status (Draf → "Publikasikan", Terbit → "Batalkan Publikasi") + Ubah & Hapus`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      const n = Math.min(await p.rows.count(), 3);
      const iStatus = await p.idxKolom('Status');
      const dicek: string[] = [];
      for (let r = 0; r < n; r++) {
        const baris = p.rows.nth(r);
        const status = (await baris.locator(`td:nth-child(${iStatus + 1})`).innerText()).trim();
        await baris.getByRole('button', { name: 'Buka menu' }).click();
        await expect(p.menu).toBeVisible();
        const menu = (await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
        await page.keyboard.press('Escape');
        expect(menu, `baris ${r + 1}`).toContain('Ubah Data');
        expect(menu, `baris ${r + 1}`).toContain('Hapus Data');
        if (status === 'Terbit') expect(menu, 'Terbit').toContain('Batalkan Publikasi');
        if (status === 'Draf') expect(menu, 'Draf').toContain('Publikasikan');
        if (j === 'galeri') expect(menu).toContain('Kelola Foto');
        dicek.push(status);
      }
      test.info().annotations.push({ type: 'info', description: `baris dicek: ${dicek.join(', ') || '(daftar kosong)'}` });
    });
  }

  test('[Positif] KW-09 Halaman (menu sistem): menu baris Edit Data/Duplikasi/Sembunyikan/Hapus Data; kolom "Tampil" berupa switch (TIDAK diubah)', async ({ page }) => {
    const p = new KontenPage(page, 'halaman');
    await p.goto();
    await p.rows.first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(p.menu).toBeVisible();
    expect((await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim())).toEqual(['Edit Data', 'Duplikasi', 'Sembunyikan', 'Hapus Data']);
    await page.keyboard.press('Escape');
    await expect(p.rows.first().getByRole('switch')).toBeVisible();
    await expect(p.btnExport).toBeVisible();
  });
});

test.describe('Konten Website — filter & cari', () => {
  const khusus: Partial<Record<JenisKonten, string[]>> = {
    blog: ['Tips Perjalanan', 'Info Layanan'],
    banner: ['web', 'mobile', 'Promo', 'Informasi'],
    faq: ['Pemesanan', 'Pembayaran', 'Keberangkatan'],
    popup: ['web', 'mobile', 'Akan datang', 'Tayang', 'Selesai'],
  };
  for (const j of KONTEN_WEB) {
    test(`[Positif] KW-10 ${KONTEN[j].judul}: filter punya Status Draf & Terbit (+ grup filter khusus menu ini)`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      const pop = await bukaFilter(p);
      for (const st of ['Draf', 'Terbit']) await expect(pop.getByRole('checkbox', { name: st, exact: true }), st).toBeVisible();
      for (const o of khusus[j] ?? []) await expect(pop.getByRole('radio', { name: o, exact: true }), o).toBeVisible();
      await page.keyboard.press('Escape');
    });
  }

  for (const s of ['Terbit', 'Draf'] as const) {
    for (const j of KONTEN_WEB) {
      test(`[Positif] KW-1${s === 'Terbit' ? 1 : 2} ${KONTEN[j].judul}: filter Status "${s}" → semua baris berstatus ${s} (daftar kosong juga sah)`, async ({ page }) => {
        const p = new KontenPage(page, j);
        await p.goto();
        const pop = await bukaFilter(p);
        await p.denganDataBaru(() => pop.getByRole('checkbox', { name: s, exact: true }).click());
        await page.keyboard.press('Escape');
        const status = await p.nilaiKolom('Status');
        // Popup menampilkan periode tayang sebagai status: konten Terbit tampil "Tayang" / "Akan datang" / "Selesai"
        const boleh = s === 'Terbit' && j === 'popup' ? /^(Terbit|Tayang|Akan datang|Selesai)$/ : new RegExp(`^${s}$`);
        for (const x of status) expect(x).toMatch(boleh);
        if (status.length === 0) expect(await p.totalData(), 'tidak ada konten berstatus ini → daftar kosong').toBe(0);
        test.info().annotations.push({ type: 'info', description: `${status.length} baris berstatus ${s}` });
      });
    }
  }

  const kolomCari: Partial<Record<JenisKonten, string>> = { blog: 'Judul', faq: 'Pertanyaan', galeri: 'Nama' };
  for (const [j, kolom] of Object.entries(kolomCari) as [JenisKonten, string][]) {
    test(`[Positif] KW-13 ${KONTEN[j].judul}: cari ${kolom.toLowerCase()} yang ada → baris itu muncul; kata acak → 0 data, tanpa error`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      const isi = (await p.nilaiKolom(kolom))[0];
      if (isi) {
        const kata = isi.split(/\r?\n/)[0].split(/\s+/).slice(0, 2).join(' ');
        await p.cariData(kata);
        expect(await p.totalData(), `cari "${kata}"`).toBeGreaterThan(0);
        for (const x of await p.nilaiKolom(kolom)) expect(x.toLowerCase()).toContain(kata.toLowerCase());
      }
      await p.cariData('zzqx' + Date.now());
      expect(await p.totalData(), 'kata acak').toBe(0);
    });
  }

  test('[Positif] KW-14 Halaman: Export Ke Excel berisi ID halaman yang tampil di tabel', async ({ page }) => {
    const p = new KontenPage(page, 'halaman');
    await p.goto();
    const id = (await p.nilaiKolom('ID Halaman'))[0];
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain(id);
  });
});

test.describe('Konten Website — validasi form Tambah (tidak disimpan)', () => {
  for (const [i, j] of (Object.keys(WAJIB) as (keyof typeof WAJIB)[]).entries()) {
    test(`[Negatif] KW-2${i + 1} ${KONTEN[j].judul}: form kosong → ${WAJIB[j].pesan.length} pesan wajib, tidak tersimpan`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      const total = await p.totalData();
      await p.bukaTambah();
      await p.btnForm(WAJIB[j].tombol).click();
      await expect.poll(() => p.pesanForm()).toEqual(expect.arrayContaining(WAJIB[j].pesan));
      await expect(p.form).toBeVisible(); // tetap di form
      if (j === 'blog') await expect(p.langkah()).toHaveText('1/3');
      await p.batalForm('Close');
      await p.goto();
      expect(await p.totalData(), 'tidak ada data baru').toBe(total);
    });
  }

  test('[Negatif] KW-26 Halaman: form kosong → "Page ID wajib diisi"; ditutup tanpa menyimpan', async ({ page }) => {
    const p = new KontenPage(page, 'halaman');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    const simpan = p.form.getByRole('button', { name: /^(Simpan|Selanjutnya)$/ }).first();
    await simpan.click();
    await expect.poll(() => p.pesanForm()).toContain('Page ID wajib diisi');
    await p.batalForm('Close');
    await p.goto();
    expect(await p.totalData()).toBe(total);
  });

  for (const j of ['banner', 'popup'] as const) {
    test(`[Edge] KW-27 ${KONTEN[j].judul}: Tipe Tombol Aksi "Tanpa tombol" → Tautan nonaktif; "Tautan" → Tautan bisa diisi`, async ({ page }) => {
      const p = new KontenPage(page, j);
      await p.goto();
      await p.bukaTambah();
      expect(await p.opsi('Tipe Tombol Aksi')).toEqual(['Tanpa tombol', 'Tautan']);
      await expect(p.field('Tautan Tombol Aksi')).toBeDisabled();
      await p.pilih('Tipe Tombol Aksi', 'Tautan');
      await expect(p.field('Tautan Tombol Aksi')).toBeEnabled();
      await p.batalForm('Close');
    });
  }

  test('[Positif] KW-28 Blog / Artikel: wizard 3 langkah (Informasi → Isi 2 bahasa → SEO); Kembali tidak menghapus isian', async ({ page }) => {
    const p = new KontenPage(page, 'blog');
    await p.goto();
    await p.bukaTambah();
    await p.field('Judul (Indonesia)').fill('QA tidak disimpan');
    await p.lanjut();
    await expect(p.langkah()).toHaveText('2/3');
    for (const t of ['Bahasa Indonesia', 'Bahasa Inggris']) await expect(p.form.getByRole('tab', { name: t })).toBeVisible();
    await p.lanjut();
    await expect(p.langkah()).toHaveText('3/3');
    await p.btnForm('Kembali').click();
    await p.btnForm('Kembali').click();
    await expect(p.langkah()).toHaveText('1/3');
    await expect(p.field('Judul (Indonesia)')).toHaveValue('QA tidak disimpan');
    await p.batalForm('Close');
  });
});

test.describe('Konten Website — temuan', () => {
  test('[Temuan] KW-T01 label pilihan Banner di form ("Atas Beranda", "Karusel Promo", "Web") seharusnya sama dengan label di filter [perlu konfirmasi]', async ({ page }) => {
    const p = new KontenPage(page, 'banner');
    await p.goto();
    const pop = await bukaFilter(p);
    const filter = (await pop.getByRole('radio').evaluateAll((el) => el.map((e) => e.getAttribute('aria-label') ?? ''))).filter(Boolean);
    const filterTeks = filter.length ? filter : (await pop.innerText()).split('\n').map((x) => x.trim());
    await page.keyboard.press('Escape');
    await p.bukaTambah();
    const form = [...(await p.opsi('Penempatan')), ...(await p.opsi('Platform'))];
    await p.batalForm('Close');
    const beda = form.filter((o) => !filterTeks.includes(o));
    await cekTemuan(page, {
      id: 'KW-T01',
      judul: 'Label Penempatan/Platform Banner berbeda antara form Tambah dan Filter [perlu konfirmasi]',
      langkah: ['Banner Promo → Filter → lihat pilihan Penempatan & Platform', 'Tambah → buka pilihan Penempatan & Platform'],
      ekspektasi: 'Label sama di kedua tempat (mis. "Atas Beranda" di form = "Atas Beranda" di filter)',
      aktual: `Form: ${form.join(', ')} · Filter: ${filterTeks.filter((x) => x && !/^(Filter|Penempatan|Platform|Kategori|Status)$/.test(x)).join(', ')}`,
      cek: async () => expect(beda).toEqual([]),
    });
  });
});
