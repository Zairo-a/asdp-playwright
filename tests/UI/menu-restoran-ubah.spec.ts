import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MenuRestoranPage } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * MENU RESTORAN (/restaurants) — tampilan, validasi & percobaan simpan
 * BLOCKED (25 Nov 2026): pilihan "Nama Restoran" kosong → menu tidak bisa dibuat; Ubah/Hapus belum bisa diuji (MR-T01).
 * MR-20 mencoba Simpan tanpa restoran: kalau ternyata tersimpan, dicatat & LANGSUNG dihapus.
 * ID: MR-0x/1x/2x
 */

const NAMA = `QA Menu ${Date.now().toString(36).slice(-4).toUpperCase()}`;

test.describe('Menu Restoran — tampilan & validasi', () => {
  test('[Positif] MR-01 halaman tampil: kolom Nama | Restoran | Harga, toolbar; daftar kosong "Belum ada data menu"', async ({ page }) => {
    const p = new MenuRestoranPage(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(['Nama', 'Restoran', 'Harga']);
    if ((await p.totalData()) === 0) await expect(p.tabel).toContainText('Belum ada data menu');
  });

  test('[Negatif] MR-10 Simpan kosong → pesan wajib Nama menu, Restoran, Harga', async ({ page }) => {
    const p = new MenuRestoranPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    const pesan = await p.pesan();
    await p.tutup();
    expect(pesan.length, pesan.join(' / ')).toBeGreaterThanOrEqual(2);
  });

  test('[Temuan] MR-11 pilihan "Nama Restoran" seharusnya berisi restoran (tidak kosong)', async ({ page }) => {
    const p = new MenuRestoranPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.restoran.click();
    await page.waitForTimeout(1_500);
    const opsi = (await page.getByRole('option').allInnerTexts()).map((x) => x.trim());
    const teksPop = (await p.popover.last().innerText().catch(() => '')).replace(/\s+/g, ' ');
    await page.keyboard.press('Escape');
    await p.tutup();
    await cekTemuan(page, {
      id: 'MR-T01',
      judul: 'Menu Restoran: pilihan "Nama Restoran" kosong → menu tidak bisa ditambahkan [Blocked]',
      langkah: ['Menu Restoran → Tambah', 'Klik "Nama Restoran"'],
      ekspektasi: 'Daftar restoran (dari master restoran) bisa dipilih',
      aktual: opsi.length ? `${opsi.length} pilihan` : `Tidak ada pilihan${teksPop ? ` ("${teksPop}")` : ''}; tidak ada menu master Restoran di sidebar`,
      cek: async () => expect(opsi.length).toBeGreaterThan(0),
    });
  });

  test('[Edge] MR-12 Harga negatif / huruf → ditolak', async ({ page }) => {
    const p = new MenuRestoranPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.namaMenu.fill(NAMA);
    const hasil: string[] = [];
    for (const v of ['-1000', 'abc']) {
      await p.harga.fill(v).catch(() => {});
      hasil.push(`"${v}" → "${await p.harga.inputValue()}"`);
    }
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    hasil.push(`pesan: ${(await p.pesan()).join(' / ')}`);
    await p.tutup();
    console.log(`[INFO] MR-12 ${hasil.join(' · ')}`);
    expect(hasil[1], 'huruf tidak bisa diketik di kolom harga').toMatch(/→ "(-1000|)"$/);
    expect(hasil[2], 'harga negatif ditolak').toContain('Harga harus lebih dari 0');
  });
});

test.describe('Menu Restoran — percobaan simpan tanpa restoran (dihapus bila tersimpan)', () => {
  test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1');

  test('[Negatif] MR-20 nama + harga tanpa restoran → Simpan harus ditolak; tidak ada sisa data', async ({ page }) => {
    const p = new MenuRestoranPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.namaMenu.fill(NAMA);
    await p.harga.fill('15000');
    const h = await p.simpan();
    const tersimpan = /berhasil/i.test(h);
    await p.tutup().catch(() => {});
    if (tersimpan) await p.hapusSemua(NAMA);
    expect(tersimpan, `hasil: ${h}`).toBe(false);
    await p.goto({ search: NAMA });
    await expect(p.barisTeks(NAMA)).toHaveCount(0);
  });
});
