import { test } from '@playwright/test';
import { CabangPage } from '../UI/pages/cabang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakCariKosong, babakFilterCentang, babakFilterStatus, babakSort, babakExport, babakMenuBaris } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — CABANG: menjelajah data (HANYA MEMBACA, tidak mengubah data). ID: VID-CB-02
 * Cari kode → cari kata yang tidak ada → filter Perusahaan → filter Nonaktif → urutkan Nama Cabang → export → menu aksi.
 */
const ADA = process.env.CB_KODE ?? 'TESS65'; // cabang Aktif yang sudah ada

test.afterEach(async ({ page }) => { await simpanVideo(page, 'cabang-alur-2-jelajah'); });

test('[Video] VID-CB-02 Cabang: cari → filter perusahaan & status → urutkan → export → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('cabang-alur-2-jelajah');
  const n = new Narasi(page, 'Cabang');
  const p = new CabangPage(page);
  await page.goto('/branches');
  await rekamBabak(n, 'Cabang · Menjelajah Data', 'CMS ASDP (dev) · hanya membaca, tidak ada data yang diubah', [
    babakCari(n, p, ADA),
    babakCariKosong(n, p),
    babakFilterCentang(n, p, { kolom: 'Perusahaan', labelCari: 'Cari Perusahaan', opsi: async () => (await p.nilaiKolom('Perusahaan'))[0] }),
    babakFilterStatus(n, p, 'Nonaktif'),
    babakSort(n, p, 'Nama Cabang'),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, ['Ubah Data', /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});
