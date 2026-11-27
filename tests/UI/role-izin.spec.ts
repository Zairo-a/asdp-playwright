import { test, expect } from '@playwright/test';
import { MasterLain } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * ROLE (/roles) & IZIN AKSES (/permissions) — READ-ONLY (tidak menyimpan)
 * ID: RL-0x, IZ-0x
 */

const role = (page: import('@playwright/test').Page) => new MasterLain(page, '/roles', 'Role');

test.describe('Role — tampilan', () => {
  test('[Positif] RL-01 halaman tampil: kolom Nama/Level/Daftarkan Perangkat/Google 2FA/Jumlah Pengguna; role SUPERADMIN ada', async ({ page }) => {
    const p = role(page);
    await p.goto();
    expect(await p.header()).toEqual(['Nama', 'Level', 'Daftarkan Perangkat', 'Google 2FA', 'Jumlah Pengguna', 'Actions']);
    await p.goto({ search: 'SUPERADMIN' });
    await expect(p.barisTeks('SUPERADMIN')).toHaveCount(1);
  });

  test('[Positif] RL-02 menu baris: Edit Role, Duplikasi, Permissions, Show Users, Hapus Role; Export berisi nama role', async ({ page }) => {
    const p = role(page);
    await p.goto({ search: 'KEUANGAN' });
    expect(await p.menuBaris('KEUANGAN')).toEqual(['Edit Role', 'Duplikasi', 'Permissions', 'Show Users', 'Hapus Role']);
    await page.keyboard.press('Escape');
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain('KEUANGAN');
  });

  test('[Dampak] RL-03 "Show Users" role DRIVER membuka tab Pengguna terfilter role itu; jumlah baris = kolom Jumlah Pengguna', async ({ page, context }) => {
    const p = role(page);
    await p.goto({ search: 'SUPERADMIN' });
    const jumlah = Number((await p.barisTeks('SUPERADMIN').locator('td').nth(5).innerText()).trim());
    await p.menuBaris('SUPERADMIN');
    const tab = context.waitForEvent('page');
    await p.menu.getByRole('menuitem', { name: 'Show Users' }).click();
    const t = await tab;
    await expect(t).toHaveURL(/\/users\?roles=\d+/);
    const u = new MasterLain(t, '/users', 'Pengguna');
    await u.tungguData();
    let total = -1;
    await expect.poll(async () => (total = await u.totalData()), { timeout: 15_000 }).toBe(jumlah).catch(() => {});
    // Privasi: daftar ini berisi akun CMS asli (nama, username, NRP, telepon) → kaburkan isi tabel
    // sebelum screenshot bukti; teks "Menampilkan X dari Y data" tetap terbaca sebagai bukti.
    await t.addStyleTag({ content: 'table tbody { filter: blur(8px) !important; }' });
    await cekTemuan(t, {
      id: 'RL-T01',
      judul: '"Show Users" sebuah role menampilkan semua pengguna (filter role tidak diterapkan)',
      langkah: ['Role → SUPERADMIN → ⋯ → Show Users', 'Tab Pengguna (?roles=…) terbuka'],
      ekspektasi: `Hanya pengguna ber-role SUPERADMIN (${jumlah}, sesuai kolom Jumlah Pengguna)`,
      aktual: `Menampilkan ${total} data`,
      cek: async () => expect(total).toBe(jumlah),
    });
    await t.close();
  });
});

test.describe('Izin Akses — tampilan', () => {
  test('[Positif] IZ-01 dua tab (Halaman & Aksi / Pembayaran Offline), filter Platform Admin Web / Aplikasi Mobile, tombol Simpan', async ({ page }) => {
    await page.goto('/permissions');
    const m = page.locator('main:not(:has(main))');
    await expect(m.getByRole('button', { name: 'Simpan' })).toBeVisible({ timeout: 40_000 });
    for (const t of ['Halaman & Aksi', 'Pembayaran Offline']) await expect(m.getByRole('tab', { name: t })).toBeVisible();
    await m.getByRole('button', { name: /^Filter/ }).click();
    const f = page.locator('[data-slot="popover-content"]').last();
    await expect(f.getByRole('radio', { name: 'Admin Web' })).toBeChecked();
    await expect(f.getByRole('radio', { name: 'Aplikasi Mobile' })).toBeVisible();
    await page.keyboard.press('Escape');
    for (const g of ['Manajemen Tarif', 'Manajemen Akses Pengguna', 'Konten Website', 'Refund']) await expect(m.getByRole('button', { name: g, exact: true })).toBeVisible();
  });

  test('[Positif] IZ-02 cari "Refund" → hanya grup/izin yang mengandung Refund', async ({ page }) => {
    await page.goto('/permissions');
    const m = page.locator('main:not(:has(main))');
    await expect(m.getByRole('button', { name: 'Simpan' })).toBeVisible({ timeout: 40_000 });
    await m.getByRole('searchbox', { name: 'Cari permission...' }).fill('Refund');
    await page.waitForTimeout(1_500);
    const baris = (await m.locator('table').filter({ has: page.getByRole('columnheader', { name: 'Nama Permission' }) }).locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    expect(baris.length).toBeGreaterThan(0);
    for (const b of baris) expect(b, b).toMatch(/refund/i);
  });
});
