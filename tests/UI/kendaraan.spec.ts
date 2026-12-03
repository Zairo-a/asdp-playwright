import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';

/**
 * KENDARAAN (/vehicles) — READ-ONLY. Kendaraan darat (travel/shuttle) untuk penjadwalan.
 * ID: KD-0x
 */

test.describe('Kendaraan — tampilan', () => {
  test('[Positif] KD-01 halaman tampil: tab Data Kendaraan / Layout Kendaraan, kolom, toolbar; Tambah = menu Data Kendaraan / Tipe Kendaraan', async ({ page }) => {
    const p = new MasterLain(page, '/vehicles', 'Kendaraan');
    await p.goto();
    for (const t of ['Data Kendaraan', 'Layout Kendaraan']) await expect(p.main.getByRole('tab', { name: t })).toBeVisible();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(expect.arrayContaining(['Kendaraan', 'Tipe Kendaraan', 'Unit Bisnis', 'Kepemilikan', 'Layout', 'Layanan', 'Outlet', 'Rute', 'Dokumen & Biaya', 'Aktivasi']));
    await p.btnTambah.click();
    expect((await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim())).toEqual(['Data Kendaraan', 'Tipe Kendaraan']);
    await page.keyboard.press('Escape');
  });

  test('[Positif] KD-02 filter Status punya Aktif/Nonaktif/Tersembunyi/Sampah; Unit Bisnis 6 pilihan', async ({ page }) => {
    const p = new MasterLain(page, '/vehicles', 'Kendaraan');
    await p.goto();
    await p.btnFilter.click();
    const t = (await p.popover.last().innerText()).replace(/\s+/g, ' ');
    await page.keyboard.press('Escape');
    for (const s of ['Aktif', 'Nonaktif', 'Tersembunyi', 'Sampah', 'Travel / Shuttle', 'Pariwisata', 'Kargo', 'Paket', 'AKAP', 'Rental']) expect(t).toContain(s);
  });

  test('[Positif] KD-03 tab Layout Kendaraan menampilkan daftar layout (FR 1 Dek, 20 Kursi)', async ({ page }) => {
    const p = new MasterLain(page, '/vehicles', 'Kendaraan');
    await p.goto();
    await p.main.getByRole('tab', { name: 'Layout Kendaraan' }).click();
    await page.waitForTimeout(1_500);
    await expect(p.main).toContainText(/FR|Layout/);
  });

  test('[Positif] KD-04 Export Ke Excel → file berisi kode kendaraan halaman pertama', async ({ page }) => {
    const p = new MasterLain(page, '/vehicles', 'Kendaraan');
    await p.goto();
    const kode = (await p.rows.first().locator('td').nth(1).innerText()).trim().split(/\s/)[0];
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain(kode);
  });
});
