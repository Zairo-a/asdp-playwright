import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { LimitPage, limitAPI } from './pages/limit.pages';

/**
 * LIMIT TRANSAKSI (/capacity-limits) — READ-ONLY
 * ID: LT-0x
 */

test.describe('Limit Transaksi — tampilan', () => {
  test('[Positif] LT-01 halaman tampil: kolom, tombol "Tambah aturan"; jumlah baris = data API', async ({ page, request }) => {
    const p = new LimitPage(page);
    await p.goto();
    await expect(p.main.getByRole('button', { name: 'Tambah aturan' })).toBeVisible();
    expect(await p.header()).toEqual(['Kode', 'Nama', 'Prioritas', 'Kategori pelanggan', 'Channel', 'Merchant', 'Outlet', 'Maks pending', 'Maks / rentang', 'Maks outstanding', 'Status']);
    const api = await limitAPI(request);
    expect(await p.rows.count()).toBe(Math.min(api.length, 10));
  });

  test('[Positif] LT-02 pilihan form: Prioritas 11 tingkat, Kategori pelanggan, Channel, Rentang waktu Jam…Tahun', async ({ page }) => {
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    expect((await p.opsi(p.cb('Prioritas'))).length).toBe(11);
    expect(await p.opsi(p.cb('Kategori pelanggan'))).toEqual(expect.arrayContaining(['Retail', 'Korporat', 'Pemerintah', 'IFCS', 'Mitra']));
    expect(await p.opsi(p.cb('Channel'))).toEqual(expect.arrayContaining(['Retail', 'Mitra', 'Korporasi', 'Blok', 'SKPT']));
    expect(await p.opsi(p.cb('Rentang waktu'))).toEqual(['Jam', 'Hari', 'Minggu', 'Bulan', 'Tahun']);
    await expect(p.aktif).toHaveAttribute('aria-checked', 'true'); // default Aktif
    await p.tutup();
  });

  test('[Positif] LT-03 klik kode aturan yang ada → form Ubah: kode terkunci, isian terisi; ditutup tanpa simpan', async ({ page }) => {
    const p = new LimitPage(page);
    await p.goto();
    const kode = (await p.rows.first().getByRole('button').first().innerText()).trim();
    await p.bukaUbah(kode);
    await expect(p.f('Kode')).toHaveValue(kode);
    await expect(p.f('Kode')).toBeDisabled();
    await expect(p.f('Nama')).not.toHaveValue('');
    await p.tutup();
  });
});
