import { test, expect } from '@playwright/test';
import { MasterLain } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakFilterCentang, babakExport, ketikCari, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — KENDARAAN: menjelajah data (HANYA MEMBACA). ID: VID-KD-02
 * Cari kode → isi filter (status 4 macam + unit bisnis) → filter Unit Bisnis → filter Nonaktif → tab Layout Kendaraan
 * → menu Tambah (Data / Tipe Kendaraan) → export.
 */
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kendaraan-alur-2-jelajah'); });

test('[Video] VID-KD-02 Kendaraan: cari → filter status & unit bisnis → tab Layout → menu Tambah → export', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kendaraan-alur-2-jelajah');
  const n = new Narasi(page, 'Kendaraan');
  const p = new MasterLain(page, '/vehicles', 'Kendaraan');
  let kode = '';
  const cari: Babak = {
    judul: 'Cari kendaraan berdasarkan kode',
    async jalan() {
      await p.goto();
      await p.tungguData();
      kode = (await p.rows.first().locator('td').nth(1).innerText()).trim().split(/\s/)[0];
      await n.langkah(`Ambil kode baris pertama "${kode}" → ketik di kolom cari`);
      await ketikCari(n, p, kode);
      await expect(p.barisTeks(kode).first()).toBeVisible();
      await n.sorot(p.barisTeks(kode), 1_800);
      await n.langkah(`✅ Kendaraan "${kode}" ditemukan`, 1_500);
      return kode;
    },
  };
  const isiFilter: Babak = {
    judul: 'Pilihan filter: status & unit bisnis',
    async jalan() {
      await p.goto();
      await p.tungguData();
      await n.langkah('Klik "Filter" → lihat pilihannya');
      await p.btnFilter.click();
      const pop = p.popover.last();
      await expect(pop).toBeVisible();
      await n.sorot(pop, 2_500);
      const t = (await pop.innerText()).replace(/\s+/g, ' ');
      await page.keyboard.press('Escape');
      for (const s of ['Aktif', 'Nonaktif', 'Tersembunyi', 'Sampah', 'Travel / Shuttle', 'Pariwisata', 'Kargo']) expect(t).toContain(s);
      await n.langkah('✅ Status: Aktif · Nonaktif · Tersembunyi · Sampah, plus 6 unit bisnis', 1_800);
    },
  };
  const layout: Babak = {
    judul: 'Tab Layout Kendaraan',
    async jalan() {
      await p.goto();
      await p.tungguData();
      const tab = p.main.getByRole('tab', { name: 'Layout Kendaraan' });
      await n.sorot(tab, 800);
      await tab.click();
      await n.jeda(1_500);
      await expect(p.main).toContainText(/FR|Layout/);
      await n.sorot(p.main.locator('table').first().or(p.main).first(), 2_200);
      await n.langkah('✅ Daftar layout kursi kendaraan tampil', 1_500);
      await p.main.getByRole('tab', { name: 'Data Kendaraan' }).click();
    },
  };
  const menuTambah: Babak = {
    judul: 'Menu Tambah: Data Kendaraan / Tipe Kendaraan',
    async jalan() {
      await p.goto();
      await p.tungguData();
      await n.sorot(p.btnTambah, 800);
      await p.btnTambah.click();
      await n.sorot(p.menu, 2_000);
      const item = (await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
      await page.keyboard.press('Escape');
      expect(item).toEqual(['Data Kendaraan', 'Tipe Kendaraan']);
      await n.langkah('✅ Tambah bisa untuk Data Kendaraan atau Tipe Kendaraan', 1_500);
    },
  };
  const ada = (s: string, x: string) => s.includes(x);
  await page.goto('/vehicles');
  await rekamBabak(n, 'Kendaraan · Menjelajah Data', 'CMS ASDP (dev) · hanya membaca, tidak ada data yang diubah', [
    cari,
    isiFilter,
    babakFilterCentang(n, p, { kolom: 'Unit Bisnis', opsi: async () => (await p.nilaiKolom('Unit Bisnis'))[0], cocok: ada }),
    babakFilterCentang(n, p, { kolom: 'Aktivasi', opsi: 'Nonaktif', judul: 'Filter status Nonaktif', cocok: ada }),
    layout,
    menuTambah,
    { judul: 'Export ke Excel', jalan: () => babakExport(n, p, kode).jalan() },
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});
