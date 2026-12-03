import { test, expect, type Browser } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { KontenPage, type JenisKonten } from './pages/konten.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { FERIZY, bukaWeb, tungguSinkron } from './pages/ferizy.pages';

/**
 * KONTEN WEBSITE — UJI AKSI (butuh ALLOW_WRITE=1)
 * Hanya konten uji milik QA (teks diawali "QA AUTO KONTEN"), dibuat → diubah → publikasi/batal publikasi → DIHAPUS.
 * Data uji SELALU dibersihkan di awal & akhir. Konten asli & "Halaman" (menu sistem) TIDAK disentuh.
 * Gambar Banner/Popup memakai URL gambar (picsum) seperti banner yang sudah ada — tidak mengunggah file.
 * Dibuat 29 Nov 2026. ID: KW-3x FAQ · KW-4x Galeri · KW-5x Artikel · KW-6x Banner · KW-7x Popup · KW-T0x temuan
 */

// Bukan 'serial': satu test gagal tidak menghentikan modul lain. Ketergantungan dalam modul lewat flag `ok` (+ test.skip).
test.describe.configure({ mode: 'default' });

const AWALAN = 'QA AUTO KONTEN';
const U = Date.now().toString(36).slice(-4).toUpperCase();
const FAQ = `${AWALAN} FAQ ${U}?`;
const FAQ_EDIT = `${AWALAN} FAQ ${U} diubah?`;
const GALERI = `${AWALAN} GALERI ${U}`;
const ARTIKEL = `${AWALAN} ARTIKEL ${U}`;
const BANNER = `${AWALAN} BANNER ${U}`;
const POPUP = `${AWALAN} POPUP ${U}`;
const GAMBAR = 'https://picsum.photos/seed/qa-auto-konten/1200/600';
const slugDari = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const ok: Partial<Record<JenisKonten, boolean>> = {};

async function bersihkan(browser: Browser) {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  const page = await ctx.newPage();
  const sisa: string[] = [];
  try {
    for (const j of ['faq', 'galeri', 'blog', 'banner', 'popup'] as JenisKonten[]) {
      const n = await new KontenPage(page, j).hapusSemua(AWALAN).catch(() => -1);
      if (n !== 0) sisa.push(`${j}: ${n}`);
    }
  } finally {
    await ctx.close();
  }
  if (sisa.length) console.log(`[BERSIH] sisa konten QA: ${sisa.join(', ')}`);
}
test.beforeAll(async ({ browser }) => bersihkan(browser));
test.afterAll(async ({ browser }) => bersihkan(browser));

/** Publikasikan ↔ Batalkan Publikasi sesuai status sekarang → status sesudahnya. */
async function balikPublikasi(p: KontenPage, teks: string) {
  const awal = await p.status(teks);
  const item = awal === 'Draf' ? 'Publikasikan' : 'Batalkan Publikasi';
  const toast = await p.aksiDenganKonfirmasi(teks, item);
  if (toast) expect(toast, `${item} "${teks}"`).toMatch(/berhasil/i); // aksi publikasi tidak selalu menampilkan toast
  let akhir = awal;
  await expect.poll(async () => { await p.goto({ search: AWALAN }); return (akhir = await p.status(teks)); }, { timeout: 30_000, message: `${item} → status berubah` }).not.toBe(awal);
  return { awal, akhir };
}

/* =============================== FAQ =============================== */
test.describe('FAQ — siklus konten uji', () => {
  test('[Positif] KW-30 Tambah FAQ (pertanyaan, jawaban, kategori Pemesanan, urutan 999) → muncul di daftar', async ({ page }) => {
    const p = new KontenPage(page, 'faq');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('Pertanyaan').fill(FAQ);
    await p.field('Jawaban').fill('Jawaban uji otomatis QA — akan dihapus.');
    await p.pilih('Kategori', 'Pemesanan');
    await p.field('Urutan').fill('999');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok.faq = true;
    await p.goto();
    expect(await p.totalData()).toBe(total + 1);
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(FAQ)).toHaveCount(1);
    expect(await p.sel2(FAQ, 'Kategori')).toBe('Pemesanan');
    expect(await p.sel2(FAQ, 'Urutan')).toBe('999');
    test.info().annotations.push({ type: 'info', description: `status awal FAQ baru: ${await p.status(FAQ)}` });
  });

  test('[Positif] KW-31 Publikasikan ↔ Batalkan Publikasi → status berganti Draf/Terbit lalu kembali', async ({ page }) => {
    test.skip(!ok.faq, 'KW-30 gagal');
    const p = new KontenPage(page, 'faq');
    await p.goto({ search: AWALAN });
    const a = await balikPublikasi(p, FAQ);
    expect(a.akhir).not.toBe(a.awal);
    expect(['Draf', 'Terbit']).toContain(a.akhir);
    const b = await balikPublikasi(p, FAQ);
    expect(b.akhir).toBe(a.awal);
  });

  test('[Dampak] KW-T04 FAQ uji yang Terbit seharusnya tampil di Pusat Bantuan web; setelah batal publikasi hilang [perlu konfirmasi]', async ({ page, browser }) => {
    test.skip(!ok.faq, 'KW-30 gagal');
    test.setTimeout(240_000);
    const p = new KontenPage(page, 'faq');
    await p.goto({ search: AWALAN });
    if ((await p.status(FAQ)) !== 'Terbit') await balikPublikasi(p, FAQ);
    const { ctx, web } = await bukaWeb(browser);
    let tampil = false;
    try {
      await tungguSinkron(async () => {
        await web.goto(FERIZY + '/pusat-bantuan');
        await web.waitForTimeout(3_000);
        tampil = (await web.locator('body').innerText()).includes(FAQ);
        return tampil;
      }).catch(() => {});
    } finally {
      await ctx.close();
    }
    await balikPublikasi(p, FAQ); // kembalikan ke Draf
    await cekTemuan(page, {
      id: 'KW-T04',
      judul: 'FAQ yang diterbitkan dari CMS tidak tampil di Pusat Bantuan web [perlu konfirmasi]',
      langkah: ['CMS → FAQ → tambah FAQ uji → Publikasikan', `Web Ferizy → ${FERIZY}/pusat-bantuan (tunggu ±1 menit)`],
      ekspektasi: `Pertanyaan "${FAQ}" tampil di Pusat Bantuan`,
      aktual: tampil ? 'tampil' : 'tidak tampil (cek dulu: apakah Pusat Bantuan memakai FAQ CMS atau konten statis)',
      cek: async () => expect(tampil).toBe(true),
    });
  });

  test('[Positif] KW-32 Ubah pertanyaan → daftar ikut berubah', async ({ page }) => {
    test.skip(!ok.faq, 'KW-30 gagal');
    const p = new KontenPage(page, 'faq');
    await p.goto({ search: AWALAN });
    await p.aksiBaris(FAQ, 'Ubah Data');
    await expect(p.field('Pertanyaan')).toHaveValue(FAQ);
    await p.field('Pertanyaan').fill(FAQ_EDIT);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(FAQ_EDIT)).toHaveCount(1);
  });

  test('[Temuan] KW-T05 Urutan negatif (-1) seharusnya ditolak', async ({ page }) => {
    test.skip(!ok.faq, 'KW-30 gagal');
    const p = new KontenPage(page, 'faq');
    await p.goto({ search: AWALAN });
    await p.aksiBaris(FAQ_EDIT, 'Ubah Data');
    await p.field('Urutan').fill('-1');
    const toast = await p.simpan();
    const pesan = await p.pesanForm();
    if (await p.form.isVisible()) await p.batalForm('Close');
    await p.goto({ search: AWALAN });
    const urutan = await p.sel2(FAQ_EDIT, 'Urutan');
    await cekTemuan(page, {
      id: 'KW-T05',
      judul: 'Urutan FAQ negatif (-1) bisa disimpan',
      langkah: ['FAQ → ⋯ → Ubah Data', 'Urutan = -1 → Simpan'],
      ekspektasi: 'Ditolak dengan pesan validasi; urutan tetap 999',
      aktual: `toast "${toast}"; pesan form "${pesan.join(' / ')}"; urutan di tabel ${urutan}`,
      cek: async () => expect(urutan).not.toBe('-1'),
    });
  });

  test('[Positif] KW-35 Hapus FAQ → hilang dari daftar', async ({ page }) => {
    test.skip(!ok.faq, 'KW-30 gagal');
    const p = new KontenPage(page, 'faq');
    await p.goto({ search: AWALAN });
    await p.aksiDenganKonfirmasi(FAQ_EDIT, 'Hapus Data');
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(FAQ_EDIT)).toHaveCount(0);
  });
});

/* =============================== GALERI =============================== */
test.describe('Galeri — siklus konten uji', () => {
  test('[Positif] KW-40 Tambah galeri tanpa slug → slug dibuat otomatis dari nama', async ({ page }) => {
    const p = new KontenPage(page, 'galeri');
    await p.goto();
    await p.bukaTambah();
    await p.field('Nama').fill(GALERI);
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok.galeri = true;
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(GALERI)).toHaveCount(1);
    expect(await p.sel2(GALERI, 'Slug')).toBe(slugDari(GALERI));
    expect(await p.sel2(GALERI, 'Jumlah foto')).toMatch(/^0/);
  });

  test('[Negatif] KW-41 slug berhuruf besar/spasi/simbol ("Slug Salah!") → ditolak, tidak tersimpan', async ({ page }) => {
    const p = new KontenPage(page, 'galeri');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('Nama').fill(`${GALERI} SLUG`);
    await p.field('Slug').fill('Slug Salah!');
    const toast = await p.simpan();
    const pesan = await p.pesanForm();
    if (await p.form.isVisible()) await p.batalForm('Close');
    await p.goto();
    const sesudah = await p.totalData();
    await cekTemuan(page, {
      id: 'KW-T02',
      judul: 'Slug galeri tidak sesuai aturan ("huruf kecil, angka, tanda hubung") tetap bisa disimpan',
      langkah: ['Galeri → Tambah', 'Nama diisi, Slug "Slug Salah!" → Simpan'],
      ekspektasi: 'Ditolak dengan pesan validasi slug',
      aktual: `toast "${toast}"; pesan "${pesan.join(' / ')}"; total ${total} → ${sesudah}`,
      cek: async () => expect(sesudah).toBe(total),
    });
  });

  test('[Negatif] KW-42 slug yang sudah dipakai galeri lain → ditolak', async ({ page }) => {
    test.skip(!ok.galeri, 'KW-40 gagal');
    const p = new KontenPage(page, 'galeri');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('Nama').fill(`${GALERI} DUP`);
    await p.field('Slug').fill(slugDari(GALERI));
    const toast = await p.simpan();
    const pesan = await p.pesanForm();
    if (await p.form.isVisible()) await p.batalForm('Close');
    await p.goto();
    const sesudah = await p.totalData();
    await cekTemuan(page, {
      id: 'KW-T03',
      judul: 'Dua galeri bisa memakai slug yang sama',
      langkah: ['Galeri → Tambah', `Slug "${slugDari(GALERI)}" (sudah dipakai) → Simpan`],
      ekspektasi: 'Ditolak: slug sudah dipakai',
      aktual: `toast "${toast}"; pesan "${pesan.join(' / ')}"; total ${total} → ${sesudah}`,
      cek: async () => expect(sesudah).toBe(total),
    });
  });

  test('[Positif] KW-43 Hapus galeri → hilang dari daftar', async ({ page }) => {
    test.skip(!ok.galeri, 'KW-40 gagal');
    const p = new KontenPage(page, 'galeri');
    expect(await p.hapusSemua(AWALAN)).toBe(0);
  });
});

/* =============================== ARTIKEL =============================== */
test.describe('Blog / Artikel — siklus konten uji', () => {
  test('[Positif] KW-50 Tambah artikel (judul saja, tanpa waktu publikasi) lewat 3 langkah → tersimpan sebagai Draf, slug otomatis', async ({ page }) => {
    const p = new KontenPage(page, 'blog');
    await p.goto();
    await p.bukaTambah();
    await p.field('Judul (Indonesia)').fill(ARTIKEL);
    await p.field('Penulis').fill('QA Automation');
    await p.lanjut();
    await expect(p.langkah()).toHaveText('2/3');
    await p.form.getByRole('textbox', { name: 'Ringkasan (id)' }).fill('Ringkasan uji otomatis.');
    await p.lanjut();
    await expect(p.langkah()).toHaveText('3/3');
    const tombol = (await p.btnForm('Simpan').count()) ? 'Simpan' : 'Simpan Draf';
    expect(await p.simpan(tombol)).toMatch(/berhasil/i);
    ok.blog = true;
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(ARTIKEL)).toHaveCount(1);
    expect(await p.status(ARTIKEL)).toBe('Draf');
    await expect(p.barisTeks(ARTIKEL)).toContainText(slugDari(ARTIKEL));
    expect(await p.sel2(ARTIKEL, 'Penulis')).toBe('QA Automation');
  });

  test('[Positif] KW-51 Publikasikan artikel → Terbit & Tgl Terbit terisi; Batalkan Publikasi → Draf', async ({ page }) => {
    test.skip(!ok.blog, 'KW-50 gagal');
    const p = new KontenPage(page, 'blog');
    await p.goto({ search: AWALAN });
    const a = await balikPublikasi(p, ARTIKEL);
    expect(a).toEqual({ awal: 'Draf', akhir: 'Terbit' });
    expect(await p.sel2(ARTIKEL, 'Tgl Terbit')).not.toBe('-');
    const b = await balikPublikasi(p, ARTIKEL);
    expect(b.akhir).toBe('Draf');
  });

  test('[Positif] KW-52 Hapus artikel → hilang dari daftar', async ({ page }) => {
    test.skip(!ok.blog, 'KW-50 gagal');
    const p = new KontenPage(page, 'blog');
    await p.goto({ search: AWALAN });
    await p.aksiDenganKonfirmasi(ARTIKEL, 'Hapus Data');
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(ARTIKEL)).toHaveCount(0);
  });
});

/* =============================== BANNER =============================== */
test.describe('Banner Promo — siklus konten uji', () => {
  test('[Negatif] KW-60 Tipe tombol "Tautan" dengan alamat tidak valid ("abc") → ditolak', async ({ page }) => {
    const p = new KontenPage(page, 'banner');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('URL Gambar').fill(GAMBAR);
    await p.field('Teks Alternatif').fill(`${BANNER} TAUTAN`);
    await p.pilih('Penempatan', 'Karusel Promo');
    await p.pilih('Platform', 'Web');
    await p.pilih('Tipe Tombol Aksi', 'Tautan');
    await p.field('Tautan Tombol Aksi').fill('abc');
    await p.btnForm('Simpan').click();
    await expect.poll(() => p.pesanForm()).not.toEqual([]);
    await expect(p.form).toBeVisible();
    await p.batalForm('Close');
    await p.goto();
    expect(await p.totalData()).toBe(total);
  });

  test('[Positif] KW-61 Tambah banner (URL gambar, Karusel Promo, Web, urutan 999, tanpa tombol) → muncul di daftar', async ({ page }) => {
    const p = new KontenPage(page, 'banner');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('URL Gambar').fill(GAMBAR);
    await p.field('Teks Alternatif').fill(BANNER);
    await p.pilih('Penempatan', 'Karusel Promo');
    await p.pilih('Platform', 'Web');
    await p.field('Urutan').fill('999');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok.banner = true;
    await p.goto();
    expect(await p.totalData()).toBe(total + 1);
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(BANNER)).toHaveCount(1);
    expect(await p.sel2(BANNER, 'Urutan')).toBe('999');
  });

  test('[Positif] KW-62 Publikasi banner berganti lalu kembali; Hapus → hilang', async ({ page }) => {
    test.skip(!ok.banner, 'KW-61 gagal');
    const p = new KontenPage(page, 'banner');
    await p.goto({ search: AWALAN });
    const a = await balikPublikasi(p, BANNER);
    expect(a.akhir).not.toBe(a.awal);
    const b = await balikPublikasi(p, BANNER);
    expect(b.akhir).toBe(a.awal);
    expect(await p.hapusSemua(AWALAN)).toBe(0);
  });
});

/* =============================== POPUP =============================== */
test.describe('Popup — siklus konten uji', () => {
  test('[Edge] KW-70 Prioritas 1001 → ditolak ("0 sampai 1000"); 1000 (batas atas) → tersimpan', async ({ page }) => {
    const p = new KontenPage(page, 'popup');
    await p.goto();
    const total = await p.totalData();
    await p.bukaTambah();
    await p.field('URL Gambar').fill(GAMBAR);
    await p.field('Teks Alternatif').fill(POPUP);
    await p.pilih('Platform', 'Web');
    await p.pilih('Frekuensi Tampil', 'Sekali sehari');
    await p.field('Layar').fill('qa_auto_tidak_ada');
    await p.field('Pemicu').fill('qa_auto_tidak_ada');
    await p.field('Prioritas').fill('1001');
    await p.btnForm('Simpan').click();
    await expect.poll(() => p.pesanForm()).not.toEqual([]);
    await expect(p.form).toBeVisible();
    await p.field('Prioritas').fill('1000');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok.popup = true;
    await p.goto();
    expect(await p.totalData()).toBe(total + 1);
    await p.goto({ search: AWALAN });
    await expect(p.barisTeks(POPUP)).toHaveCount(1);
    expect(await p.sel2(POPUP, 'Prioritas')).toBe('1000');
  });

  test('[Positif] KW-71 Hapus popup → hilang dari daftar', async ({ page }) => {
    test.skip(!ok.popup, 'KW-70 gagal');
    const p = new KontenPage(page, 'popup');
    expect(await p.hapusSemua(AWALAN)).toBe(0);
  });
});
