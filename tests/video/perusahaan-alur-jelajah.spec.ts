import { test } from '@playwright/test';
import { PerusahaanPage } from '../UI/pages/perusahaan.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakFilterStatus, babakSort, babakHalaman, babakExport, babakMenuBaris } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — PERUSAHAAN: menjelajah data (HANYA MEMBACA). ID: VID-PR-02
 * Cari kode → cari nama huruf kecil → filter Nonaktif → urutkan Nama → pindah halaman → export → menu aksi.
 */
const ADA = process.env.PR_KODE ?? 'DLU'; // PT. Dharma Lautan Utama

test.afterEach(async ({ page }) => { await simpanVideo(page, 'perusahaan-alur-2-jelajah'); });

test('[Video] VID-PR-02 Perusahaan: cari kode & nama → filter status → urutkan → halaman → export → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('perusahaan-alur-2-jelajah');
  const n = new Narasi(page, 'Perusahaan');
  const p = new PerusahaanPage(page);
  await page.goto('/companies');
  await rekamBabak(n, 'Perusahaan · Menjelajah Data', 'CMS ASDP (dev) · hanya membaca, tidak ada data yang diubah', [
    babakCari(n, p, ADA),
    babakCari(n, p, 'dharma', 'Nama Perusahaan'),
    babakFilterStatus(n, p, 'Nonaktif'),
    babakSort(n, p, 'Nama Perusahaan'),
    babakHalaman(n, p),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, ['Ubah Data', /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});
