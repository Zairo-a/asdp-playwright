import { test, expect } from '@playwright/test';
import { JenisKapalPage } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakCariKosong, babakExport, babakMenuBaris, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — JENIS KAPAL: menjelajah data (HANYA MELIHAT). ID: VID-JK-02
 * Cari "FERRY" → cari kata yang tidak ada → kolom "Dipakai" (RoPax Reguler dipakai kapal) → export → menu aksi.
 */
test.afterEach(async ({ page }) => { await simpanVideo(page, 'jenis-kapal-alur-2-jelajah'); });

test('[Video] VID-JK-02 Jenis Kapal: cari → kolom Dipakai → export → menu aksi', async ({ page }) => {
  test.setTimeout(8 * 60_000);
  namaVideo('jenis-kapal-alur-2-jelajah');
  const n = new Narasi(page, 'Jenis Kapal');
  const p = new JenisKapalPage(page);
  const dipakai: Babak = {
    judul: 'Kolom "Dipakai": jumlah kapal per jenis',
    async jalan() {
      await p.goto({ search: 'ROPAX_REG' });
      await p.tungguData();
      const r = p.barisTeks('ROPAX_REG');
      await expect(r).toContainText(/\d+ kapal/);
      await n.sorot(r, 2_200);
      const t = (await r.innerText()).match(/\d+ kapal/)?.[0] ?? '';
      await n.langkah(`✅ RoPax Reguler dipakai ${t} — jenis yang dipakai kapal tidak boleh asal dihapus`, 2_000);
      return t;
    },
  };
  await page.goto('/vessel-types');
  await rekamBabak(n, 'Jenis Kapal · Menjelajah Data', 'CMS ASDP (dev)', [
    babakCari(n, p, 'FERRY'),
    babakCariKosong(n, p),
    dipakai,
    babakExport(n, p, 'FERRY', 'FAST_FERRY'),
    babakMenuBaris(n, p, 'FAST_FERRY', ['Ubah Data', /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, export) — tidak ada data yang diubah' });
});
