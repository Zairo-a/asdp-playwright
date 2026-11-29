import { test, expect, type Browser, type BrowserContextOptions } from '@playwright/test';
import { PelabuhanPage } from '../UI/pages/master-data.pages';
import { KapalPage } from '../UI/pages/kapal.pages';
import { RutePage } from '../UI/pages/rute.pages';
import { FERIZY } from '../UI/pages/ferizy.pages';
import { Narasi, simpanVideo, tunjukkanOpsi } from './pages/narasi';

/**
 * VIDEO ALUR POSITIF — PELABUHAN (butuh ALLOW_WRITE=1, project "video")
 * Tambah → dampak (Kapal: Pelabuhan pangkalan · Rute: Pelabuhan asal · web Ferizy: halaman Pelabuhan)
 * → Ubah nama → dampak → Hapus → dampak. Satu video: hasil/video/pelabuhan-alur-positif.webm
 * Data uji "QA VIDEO PELABUHAN" dibuat & DIHAPUS di video ini; dibersihkan juga sebelum & sesudah.
 * Form Kapal & Rute hanya dibuka untuk melihat pilihan, lalu DITUTUP tanpa menyimpan.
 * Dibuat 29 Nov 2026. ID: VID-PL-01
 */

const AWALAN = 'QA VIDEO PELABUHAN';
const KODE = 'QV' + Date.now().toString(36).slice(-4).toUpperCase();
const NAMA = AWALAN;
const NAMA_EDIT = `${AWALAN} EDIT`;
const KOTA = { kotaCari: 'Cilegon', kota: 'Kota Cilegon' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function bersihkan(browser: Browser) {
  const u = test.info().project.use as BrowserContextOptions;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport, timezoneId: u.timezoneId });
  try {
    await new PelabuhanPage(await ctx.newPage()).hapusSemuaHasilCari(AWALAN);
  } finally {
    await ctx.close();
  }
}
test.beforeAll(async ({ browser }) => bersihkan(browser));
test.afterAll(async ({ browser }) => bersihkan(browser));
test.afterEach(async ({ page }) => {
  await simpanVideo(page, 'pelabuhan-alur-positif');
});

test('[Video] VID-PL-01 Pelabuhan: tambah → muncul di Kapal, Rute & web → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Pelabuhan');
  const p = new PelabuhanPage(page);
  const k = new KapalPage(page);
  const r = new RutePage(page);
  const hasil: string[] = [];

  /** Cek pelabuhan `nama` di pilihan Kapal (Pelabuhan pangkalan) & Rute (Pelabuhan asal) → [diKapal, diRute]. */
  const cekDampak = async (nama: string, harap: boolean) => {
    await n.langkah('Buka menu Kapal → Tambah (form hanya dibuka, tidak disimpan)');
    await k.goto();
    await k.bukaTambah();
    await n.langkah(`Buka pilihan "Pelabuhan pangkalan", ketik "${nama}"`);
    const diKapal = await tunjukkanOpsi(n, k.popover, k.pelabuhan, nama, new RegExp('^' + esc(nama) + '$', 'i'));
    await n.langkah(diKapal ? `✅ "${nama}" ADA di pilihan Pelabuhan pangkalan` : `✅ "${nama}" TIDAK ADA di pilihan Pelabuhan pangkalan`, 2_000);
    await k.batalForm('Close');
    await n.langkah('Buka menu Jadwal Rute → Tambah (form hanya dibuka, tidak disimpan)');
    await r.goto();
    await r.bukaTambah();
    await n.langkah(`Buka pilihan "Pelabuhan asal", ketik "${nama}"`);
    const diRute = await tunjukkanOpsi(n, r.popover, r.asal, nama, new RegExp('^' + esc(nama), 'i'));
    await n.langkah(diRute ? `✅ "${nama}" ADA di pilihan Pelabuhan asal` : `✅ "${nama}" TIDAK ADA di pilihan Pelabuhan asal`, 2_000);
    await r.batalForm('Close');
    expect(diKapal, `Kapal: pelabuhan "${nama}" ${harap ? 'harus ada' : 'tidak boleh ada'}`).toBe(harap);
    expect(diRute, `Rute: pelabuhan "${nama}" ${harap ? 'harus ada' : 'tidak boleh ada'}`).toBe(harap);
  };

  await page.goto('/outlets');
  await n.kartu('Alur Positif · Pelabuhan', [
    'CMS ASDP (dev) · data uji QA, dihapus di akhir video',
    '1 Tambah  →  2 Dampak (Kapal, Rute, web)  →  3 Ubah  →  4 Dampak  →  5 Hapus  →  6 Dampak',
  ]);

  /* ---------------- 1. TAMBAH ---------------- */
  await n.bagian('TAMBAH DATA', 'Menu Master data → Pelabuhan');
  await p.goto();
  const total = await p.totalData();
  await n.sorot(p.ringkasan, 1_500);
  await n.langkah('Klik "Tambah"');
  await p.bukaTambah();
  await n.langkah(`Langkah 1/3 · isi Kode "${KODE}", Nama "${NAMA}", Kota "Kota Cilegon"`);
  await p.isiLangkah1({ kode: KODE, nama: NAMA, ...KOTA, alamat: 'Jl. Uji Video' });
  await n.sorot(p.form, 1_500);
  await p.lanjut();
  await expect(p.langkah()).toHaveText('2/3');
  await n.langkah('Langkah 2/3 · mode kapasitas "Per kapal", kuota gratis 0');
  await p.isiLangkah2({ kuotaGratis: '0' });
  await n.sorot(p.form, 1_200);
  await p.lanjut();
  await expect(p.langkah()).toHaveText('3/3');
  await n.langkah('Langkah 3/3 · tambah 1 dermaga "QA DERMAGA VIDEO"');
  await p.isiLangkah3({ dermaga: ['QA DERMAGA VIDEO'] });
  await n.sorot(p.form, 1_200);
  await n.langkah('Klik "Simpan" → konfirmasi "Simpan"');
  await p.btnForm('Simpan').click();
  await n.sorot(p.konfirmasi, 1_500);
  await p.konfirmasiKlik('Simpan');
  const toastTambah = p.toast.filter({ hasText: 'Pelabuhan berhasil ditambahkan' }).first();
  await expect(toastTambah).toBeVisible({ timeout: 15_000 });
  await n.sorot(toastTambah, 1_800);
  await expect(p.form).toBeHidden();
  await expect.poll(() => p.totalData()).toBe(total + 1);
  await n.langkah(`Total data bertambah: ${total} → ${total + 1}`);
  await n.sorot(p.ringkasan, 1_500);
  await p.cariData(KODE);
  await expect(p.baris(KODE)).toHaveCount(1);
  expect(await p.sel(KODE, 'Nama Pelabuhan')).toBe(NAMA);
  await n.langkah(`✅ Pelabuhan "${NAMA}" muncul di daftar, status Aktif`);
  await n.sorot(p.baris(KODE), 2_200);
  hasil.push('Tambah ✅');

  /* ---------------- 2. DAMPAK TAMBAH ---------------- */
  await n.bagian('DAMPAK KE MODUL LAIN', 'Pelabuhan baru harus bisa dipilih di Kapal & Rute, dan tampil di web');
  await cekDampak(NAMA, true);
  hasil.push('Dampak tambah ke Kapal & Rute ✅');

  await n.langkah('Buka web Ferizy → halaman Pelabuhan (sinkron CMS → web bisa ±1 menit)');
  let diWeb = false;
  for (let i = 0; i < 4 && !diWeb; i++) {
    await page.goto(FERIZY + '/outlets');
    await expect(page.getByText(/pelabuhan ditemukan/)).toBeVisible({ timeout: 30_000 }).catch(() => {});
    await n.jeda(1_500);
    diWeb = (await page.getByText(new RegExp(esc(NAMA), 'i')).count()) > 0;
    if (!diWeb && i < 3) await n.langkah(`Belum tampil, tunggu sinkron… (percobaan ${i + 1}/4)`, 12_000);
  }
  if (diWeb) {
    await n.langkah(`✅ "${NAMA}" tampil di halaman Pelabuhan web`);
    await n.sorot(page.getByText(new RegExp(esc(NAMA), 'i')), 2_500);
  } else {
    await n.langkah(`⚠️ "${NAMA}" BELUM tampil di web setelah ±1 menit (temuan PL-T24)`, 3_000);
  }
  hasil.push(diWeb ? 'Dampak ke web ✅' : 'Dampak ke web ⚠️ belum tampil (PL-T24)');

  /* ---------------- 3. UBAH ---------------- */
  await n.bagian('UBAH DATA', `Ganti nama menjadi "${NAMA_EDIT}"`);
  await p.goto({ search: KODE });
  await n.sorot(p.baris(KODE), 1_200);
  await n.langkah('Menu ⋯ → "Ubah Data"');
  await p.bukaUbah(KODE);
  await n.langkah(`Ganti Nama Pelabuhan → "${NAMA_EDIT}" (kode terkunci)`);
  await p.nama.fill(NAMA_EDIT);
  await n.sorot(p.nama, 1_500);
  await p.lanjut();
  await p.lanjut();
  await n.langkah('Klik "Simpan" → konfirmasi menampilkan perubahan lama → baru');
  await p.btnForm('Simpan').click();
  await expect(p.konfirmasi).toContainText(`${NAMA} → ${NAMA_EDIT}`);
  await n.sorot(p.konfirmasi, 2_500);
  await p.konfirmasiKlik('Simpan');
  const toastUbah = p.toast.filter({ hasText: 'Pelabuhan berhasil diperbarui' }).first();
  await expect(toastUbah).toBeVisible({ timeout: 15_000 });
  await n.sorot(toastUbah, 1_500);
  await p.goto({ search: KODE });
  expect(await p.sel(KODE, 'Nama Pelabuhan')).toBe(NAMA_EDIT);
  await n.langkah(`✅ Nama di daftar sudah "${NAMA_EDIT}"`);
  await n.sorot(p.baris(KODE), 2_000);
  hasil.push('Ubah ✅');

  /* ---------------- 4. DAMPAK UBAH ---------------- */
  await n.bagian('DAMPAK PERUBAHAN', `Nama baru "${NAMA_EDIT}" harus ikut tampil di Kapal & Rute`);
  await cekDampak(NAMA_EDIT, true);
  hasil.push('Dampak ubah ke Kapal & Rute ✅');

  /* ---------------- 5. HAPUS ---------------- */
  await n.bagian('HAPUS DATA', `Hapus pelabuhan "${NAMA_EDIT}"`);
  await p.goto();
  const total2 = await p.totalData();
  await p.goto({ search: KODE });
  await n.langkah('Menu ⋯ → "Hapus Data"');
  await p.aksi(KODE, 'Hapus Data');
  await expect(p.konfirmasi).toContainText('dihapus secara permanen');
  await n.sorot(p.konfirmasi, 2_000);
  await p.konfirmasiKlik('Hapus');
  const toastHapus = p.toast.filter({ hasText: 'Pelabuhan berhasil dihapus' }).first();
  await expect(toastHapus).toBeVisible({ timeout: 15_000 });
  await n.sorot(toastHapus, 1_500);
  await p.goto({ search: KODE });
  expect(await p.totalData()).toBe(0);
  await n.langkah(`✅ Cari "${KODE}" → 0 data`);
  await n.sorot(p.ringkasan, 1_500);
  await p.goto();
  expect(await p.totalData()).toBe(total2 - 1);
  await n.langkah(`Total data kembali: ${total2} → ${total2 - 1}`);
  await n.sorot(p.ringkasan, 1_500);
  hasil.push('Hapus ✅');

  /* ---------------- 6. DAMPAK HAPUS ---------------- */
  await n.bagian('DAMPAK PENGHAPUSAN', 'Pelabuhan yang dihapus tidak boleh bisa dipilih lagi di Kapal & Rute');
  await cekDampak(NAMA_EDIT, false);
  hasil.push('Dampak hapus ke Kapal & Rute ✅');

  await n.kartu('Selesai · Pelabuhan', hasil, 5_000);
  test.info().annotations.push({ type: 'info', description: hasil.join(' · ') });
});
