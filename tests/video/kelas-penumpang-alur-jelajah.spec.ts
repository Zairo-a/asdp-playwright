import { test } from '@playwright/test';
import { KelasPage } from '../UI/pages/penumpang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakFilterStatus, babakSort, babakHalaman, babakExport, babakMenuBaris } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — KELAS PENUMPANG: menjelajah data (HANYA MELIHAT). ID: VID-KK-02
 * Cari kode → cari nama huruf kecil → filter Nonaktif → urutkan Nama → halaman → export → menu aksi.
 */
const ADA = process.env.KK_KODE ?? 'EKS'; // EKSEKUTIF

test.afterEach(async ({ page }) => { await simpanVideo(page, 'kelas-penumpang-alur-2-jelajah'); });

test('[Video] VID-KK-02 Kelas Penumpang: cari kode & nama → filter status → urutkan → halaman → export → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kelas-penumpang-alur-2-jelajah');
  const n = new Narasi(page, 'Kelas Penumpang');
  const p = new KelasPage(page);
  await page.goto('/services');
  await rekamBabak(n, 'Kelas Penumpang · Menjelajah Data', 'CMS ASDP (dev)', [
    babakCari(n, p, ADA),
    babakCari(n, p, 'eksekutif', 'Nama'),
    babakFilterStatus(n, p, 'Nonaktif'),
    babakSort(n, p, 'Nama'),
    babakHalaman(n, p),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, [/^(Ubah|Edit) Data$/, /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});
