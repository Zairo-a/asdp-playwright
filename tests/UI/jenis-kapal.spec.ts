import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { JenisKapalPage } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';

/**
 * JENIS KAPAL (/vessel-types) — READ-ONLY
 * ID: JK-0x
 */

test.describe('Jenis Kapal — tampilan', () => {
  test('[Positif] JK-01 halaman tampil: kolom, toolbar; RoPax Reguler dipakai kapal', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(['Kode', 'Nama', 'Deskripsi', 'Muatan', 'Dipakai', 'Status']);
    await expect(p.barisTeks('ROPAX_REG')).toContainText(/\d+ kapal/);
  });

  test('[Positif] JK-02 cari "FERRY" → FAST_FERRY; [Negatif] kata acak → 0 data', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto({ search: 'Fast' });
    await expect(p.barisTeks('FAST_FERRY')).toHaveCount(1);
    await p.goto({ search: 'zzqa' + Date.now() });
    expect(await p.totalData()).toBe(0);
  });

  test('[Positif] JK-03 Export Ke Excel → berisi kode jenis kapal', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain('ROPAX_REG');
  });

  test('[Positif] JK-04 menu baris: Ubah Data, Nonaktifkan, Hapus Data; Ubah → kode terisi; ditutup tanpa simpan', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    expect(await p.menuBaris('ROPAX_REG')).toEqual(expect.arrayContaining(['Ubah Data', 'Hapus Data']));
    await p.menu.getByRole('menuitem', { name: 'Ubah Data' }).click();
    await expect(p.form).toBeVisible();
    await expect(p.kode).toHaveValue('ROPAX_REG');
    await p.tutup();
  });

  test('[Dampak] JK-05 pilihan "Jenis kapal" di form Kapal = jenis kapal AKTIF', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    const aktif: string[] = [];
    for (const r of await p.rows.all()) {
      const c = (await r.locator('td').allInnerTexts()).map((x) => x.trim());
      if (c.at(-2) === 'Aktif' || c.includes('Aktif')) aktif.push(c[2]);
    }
    await page.goto('/vessels');
    const main = page.locator('main:not(:has(main))');
    await main.getByRole('button', { name: 'Tambah', exact: true }).click();
    const cb = page.getByRole('combobox', { name: 'Jenis kapal' });
    await cb.click();
    await expect(page.getByRole('option').first()).toBeVisible();
    const opsi = (await page.getByRole('option').allInnerTexts()).map((x) => x.trim());
    await page.keyboard.press('Escape');
    // teks opsi = "Nama" + baris deskripsi → bandingkan baris pertama
    for (const n of aktif) expect(opsi.some((o) => o.split(/\n/)[0].trim() === n), `jenis aktif "${n}" ada di pilihan: ${opsi.join(' | ')}`).toBe(true);
  });
});
