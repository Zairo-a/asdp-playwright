import { test } from '@playwright/test';
import { BarangPage } from '../UI/pages/barang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakFilterCentang, babakFilterStatus, babakSort, babakExport, babakMenuBaris } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — KATEGORI BARANG & HEWAN: menjelajah data (HANYA MELIHAT). ID: VID-KB-02
 * Cari kode → filter Tipe Hewan → filter Tipe Barang → filter Aktif → urutkan Nama → export → menu aksi.
 */
const ADA = process.env.KB_KODE ?? 'PK'; // Paket kiriman

test.afterEach(async ({ page }) => { await simpanVideo(page, 'kategori-barang-alur-2-jelajah'); });

test('[Video] VID-KB-02 Kategori Barang: cari → filter tipe Hewan/Barang & status → urutkan → export → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kategori-barang-alur-2-jelajah');
  const n = new Narasi(page, 'Kategori Barang & Hewan');
  const p = new BarangPage(page);
  await page.goto('/cargo-categories');
  await rekamBabak(n, 'Kategori Barang & Hewan · Menjelajah Data', 'CMS ASDP (dev)', [
    babakCari(n, p, ADA),
    babakFilterCentang(n, p, { kolom: 'Tipe', opsi: 'Hewan', judul: 'Filter tipe Hewan' }),
    babakFilterCentang(n, p, { kolom: 'Tipe', opsi: 'Barang', judul: 'Filter tipe Barang' }),
    babakFilterStatus(n, p, 'Aktif'),
    babakSort(n, p, 'Nama Kategori'),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, ['Ubah Data', /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});
