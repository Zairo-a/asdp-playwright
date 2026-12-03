import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { GrupJadwalPage, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * GRUP JADWAL (/schedule-group) — tampilan, validasi & percobaan simpan (butuh ALLOW_WRITE=1 untuk GJ-2x)
 * BLOCKED (25 Nov 2026): pilihan "Jadwal pergi" (wajib) selalu "Jadwal tidak tersedia" untuk semua layanan × rute
 *   → grup normal tidak bisa dibuat; aksi Ubah/Aktif/Hapus belum bisa diuji. Dicatat sebagai GJ-T01.
 * GJ-20 mencoba Simpan TANPA jadwal: kalau ternyata tersimpan, dicatat (GJ-T02) dan LANGSUNG dihapus.
 * ID: GJ-0x/1x/2x
 */

const KODE = `QAGJ${acak(4)}`;

test.describe('Grup Jadwal — tampilan & validasi', () => {
  test('[Positif] GJ-01 halaman tampil: kolom & toolbar', async ({ page }) => {
    const p = new GrupJadwalPage(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(['Kode', 'Layanan', 'Tipe', 'Jadwal Pergi', 'Jadwal Pulang', 'Rute', 'Hari', 'Kendaraan', 'Status', 'Actions']);
  });

  test('[Positif] GJ-02 pilihan form: Layanan = kelas penumpang, Jenis Grup Rute Pulang Pergi/Kustom, Rute = rute aktif; default semua hari & Aktif', async ({ page }) => {
    const p = new GrupJadwalPage(page);
    await p.goto();
    await p.bukaTambah();
    expect(await p.opsi(p.layanan)).toEqual(expect.arrayContaining(['BISNIS', 'EKONOMI', 'EKSEKUTIF', 'VIP']));
    expect(await p.opsi(p.jenis)).toEqual(['Pulang Pergi', 'Kustom']);
    expect(await p.opsi(p.rutePergi)).toEqual(expect.arrayContaining(['LEMBAR - PADANG BAI (LMB-PGA)', 'PADANG BAI - LEMBAR (PGA-LMB)']));
    await expect(p.semuaHari).toBeChecked();
    for (const h of ['Senin', 'Minggu']) await expect(p.hari(h)).toHaveAttribute('aria-pressed', 'true');
    await expect(p.status).toHaveAttribute('aria-checked', 'true');
    await p.tutup();
  });

  test('[Negatif] GJ-10 Simpan kosong → "Kode Grup wajib diisi" & "Layanan wajib diisi"; "Pilih semua" hari dimatikan → semua hari lepas', async ({ page }) => {
    const p = new GrupJadwalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['Kode Grup wajib diisi', 'Layanan wajib diisi']));
    await p.semuaHari.click();
    await expect(p.hari('Senin')).toHaveAttribute('aria-pressed', 'false');
    await p.tutup();
  });

  test('[Temuan] GJ-11 pilihan "Jadwal pergi" untuk LMB-PGA (layanan EKONOMI/BISNIS/VIP) → seharusnya berisi jadwal rute', async ({ page }) => {
    const p = new GrupJadwalPage(page);
    await p.goto();
    await p.bukaTambah();
    const hasil: string[] = [];
    for (const lay of ['EKONOMI', 'BISNIS', 'VIP']) {
      await p.pilihOpsi(p.layanan, new RegExp(`^${lay}$`));
      await p.pilihOpsi(p.rutePergi, /LMB-PGA/);
      await page.waitForTimeout(1_500);
      const t = (await p.form.innerText()).replace(/\s+/g, ' ');
      hasil.push(`${lay}: ${/Jadwal pergi \*\s*Jadwal tidak tersedia/.test(t) ? '"Jadwal tidak tersedia"' : 'ada jadwal'}`);
    }
    await p.tutup();
    await cekTemuan(page, {
      id: 'GJ-T01',
      judul: 'Grup Jadwal: pilihan "Jadwal pergi" selalu kosong ("Jadwal tidak tersedia") → grup tidak bisa dibuat [Blocked]',
      langkah: ['Grup Jadwal → Tambah', 'Layanan EKONOMI/BISNIS/VIP, Rute Pergi LEMBAR - PADANG BAI (LMB-PGA)'],
      ekspektasi: 'Jadwal-jadwal rute LMB-PGA (mis. LMB-PGA-1015, -1500) bisa dipilih',
      aktual: hasil.join('; '),
      cek: async () => expect(hasil.some((h) => h.endsWith('ada jadwal'))).toBe(true),
    });
  });
});

test.describe('Grup Jadwal — percobaan simpan tanpa jadwal (data dihapus bila tersimpan)', () => {
  test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1');

  test('[Negatif] GJ-20 kode + layanan + rute tanpa jadwal, Nonaktif → Simpan harus ditolak "Jadwal pergi wajib"', async ({ page }) => {
    const p = new GrupJadwalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(KODE);
    await p.pilihOpsi(p.layanan, /^EKONOMI$/);
    await p.pilihOpsi(p.rutePergi, /LMB-PGA/);
    await p.pilihOpsi(p.rutePulang, /PGA-LMB/);
    await p.status.click();
    await expect(p.status).toHaveAttribute('aria-checked', 'false');
    const h = await p.simpan();
    const tersimpan = /berhasil/i.test(h);
    await p.tutup().catch(() => {});
    let dihapus = '';
    if (tersimpan) dihapus = String(await p.hapusSemua(KODE)) === '0' ? 'dan langsung dihapus oleh test' : 'GAGAL dihapus — cek manual';
    await cekTemuan(page, {
      id: 'GJ-T02',
      judul: 'Grup Jadwal bisa disimpan tanpa "Jadwal pergi" (wajib)',
      langkah: ['Grup Jadwal → Tambah', `Kode ${KODE}, Layanan EKONOMI, Rute LMB-PGA ↔ PGA-LMB, tanpa jadwal → Simpan`],
      ekspektasi: 'Ditolak: "Jadwal pergi wajib dipilih"',
      aktual: tersimpan ? `Tersimpan ("${h}") ${dihapus}` : h,
      cek: async () => expect(tersimpan).toBe(false),
    });
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE), 'tidak boleh ada sisa data QA').toHaveCount(0);
  });
});
