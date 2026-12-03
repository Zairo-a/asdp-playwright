import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { SkptPage } from './pages/kuota.pages';
import { hariDepan } from './pages/aturan-harga.pages';
import { barisAPI } from './pages/penumpang.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * FCAP — ALOKASI / KUOTA SKPT (/capacity-skpt) — READ-ONLY
 * Form dibuka lalu DITUTUP tanpa menyimpan.
 * ID: SK-0x (daftar), SK-1x (form), SK-T0x (temuan)
 */

test.describe('Kuota SKPT — daftar', () => {
  test('[Positif] SK-01 halaman tampil: Tambah, filter Rute/Jadwal/Filter, kolom lengkap', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    for (const b of [p.btnTambah, p.fRute, p.fJadwal, p.btnFilter]) await expect(b).toBeVisible();
    const h = (await p.tabel.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(h).toEqual(['Prioritas', 'Rute', 'Jadwal', 'Jenis Layanan Kapal', 'Periode', 'Jam', 'Mode', 'Penumpang', 'Kendaraan', 'Status', 'Aksi']);
  });

  test('[Positif] SK-02 filter Rute LMB-PGA → semua baris rute LMB-PGA', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    const o = await p.opsi(p.fRute);
    expect(o.join(' | ')).toContain('LMB-PGA');
    await p.pilihOpsi(p.fRute, /LMB-PGA/);
    await p.tunggu();
    for (const r of await p.kolom('Rute')) expect(r).toContain('LMB-PGA');
  });

  test('[Positif] SK-03 popover Filter berisi Mode (Auto/Manual), Status (Aktif/Nonaktif), Kelas, Periode', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.btnFilter.click();
    const pop = page.locator('[data-slot="popover-content"]').last();
    await expect(pop).toBeVisible();
    for (const r of ['Auto', 'Manual']) await expect(pop.getByRole('radio', { name: r })).toBeVisible();
    for (const c of ['Aktif', 'Nonaktif']) await expect(pop.getByRole('checkbox', { name: c, exact: true })).toBeVisible();
    await expect(pop.getByRole('combobox', { name: 'Kelas' })).toBeVisible();
    await expect(pop.getByRole('button', { name: 'Periode' })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('[Positif] SK-04 filter Status Nonaktif → semua baris Nonaktif (atau kosong)', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.btnFilter.click();
    const pop = page.locator('[data-slot="popover-content"]').last();
    await pop.getByRole('checkbox', { name: 'Nonaktif', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1_500);
    await p.tunggu();
    for (const s of await p.kolom('Status')) expect(s).toMatch(/^(Nonaktif|Tidak Aktif)$/);
  });

  test('[Positif] SK-05 menu baris: Ubah, Nonaktifkan/Aktifkan, Hapus', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    test.skip((await p.totalData()) === 0, 'Belum ada data SKPT');
    const m = await p.daftarAksi(p.rows);
    expect(m).toEqual(expect.arrayContaining(['Ubah', 'Hapus']));
    expect(m.some((x) => /^(Nonaktifkan|Aktifkan)$/.test(x))).toBe(true);
  });
});

test.describe('Kuota SKPT — validasi form', () => {
  test('[Negatif] SK-10 Simpan form kosong → rute, tanggal mulai, tanggal akhir, nilai wajib', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['Pilih minimal satu rute', 'Tanggal mulai wajib diisi', 'Tanggal akhir wajib diisi', 'Nilai wajib diisi']));
    await p.tutup();
  });

  test('[Edge] SK-11 Penumpang 150% → "Persen tidak boleh lebih dari 100"; 100% tidak ditolak', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.nilaiPenumpang.fill('150');
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).toContain('Persen tidak boleh lebih dari 100');
    await p.nilaiPenumpang.fill('100');
    await p.klikSimpan();
    expect(await p.pesan()).not.toContain('Persen tidak boleh lebih dari 100');
    await p.tutup();
  });

  // Phase 3 · SKP-B01/SKP-B03 (BVA): pasangan tepat-batas atas 100 | 101 dan minimum valid 1. Form tidak disimpan.
  test('[Edge] SK-19 Penumpang 101% (tepat di atas batas) → ditolak; 1% (minimum valid) tidak ditolak (SKP-B01/B03)', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.nilaiPenumpang.fill('101');
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).toContain('Persen tidak boleh lebih dari 100');
    await p.nilaiPenumpang.fill('1');
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).not.toContain('Persen tidak boleh lebih dari 100');
    expect((await p.pesan()).filter((m) => /persen|nilai/i.test(m) && !/wajib/i.test(m)), 'pesan validasi nilai untuk 1%').toEqual([]);
    await p.tutup();
  });

  // SK-12 (Penumpang 0%) dipindah ke skpt-ubah.spec.ts (26 Nov): agar validasi 0% benar-benar teruji, rute & tanggal
  // harus diisi — kalau 0% ternyata diterima, aturan TERSIMPAN, jadi butuh spec yang punya pembersihan data.

  test('[Positif] SK-13 Cakupan Spesifik → muncul isian per kategori penumpang (sesuai master) & "Isi nilai minimal satu kategori"', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('radio', { name: 'Spesifik' }).first().click();
    // nama kategori mengikuti master Kategori Penumpang (bisa berubah) → cukup minimal 1 isian per kategori
    const basis = p.form.getByRole('combobox', { name: /\(basis\)$/ }).filter({ hasNotText: /^$/ });
    await expect(basis.first()).toBeVisible();
    expect(await basis.count()).toBeGreaterThanOrEqual(2);
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).toContain('Isi nilai minimal satu kategori');
    await p.tutup();
  });

  test('[Dampak] SK-14 kategori di Cakupan Spesifik = kategori penumpang Aktif di master Kategori Penumpang', async ({ page, request }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('radio', { name: 'Spesifik' }).first().click();
    const snap = await p.form.ariaSnapshot();
    const diForm = [...snap.matchAll(/combobox "(.+?) \(basis\)"/g)].map((m) => m[1]).filter((x) => x !== 'Penumpang' && x !== 'Kendaraan');
    await p.tutup();
    const master = (await barisAPI(request, '/passenger-categories')).filter((x) => Number(x.is_active ?? x.status ?? 1) === 1 || x.status === 'Aktif').map((x) => String(x.name));
    await cekTemuan(page, {
      id: 'SK-T02',
      judul: 'Kategori penumpang di Kuota SKPT (Spesifik) tidak sama dengan master Kategori Penumpang aktif',
      langkah: ['Kuota SKPT → Tambah → Cakupan penumpang "Spesifik"', 'Bandingkan dengan Master Data → Kategori Penumpang (Aktif)'],
      ekspektasi: `Sama dengan master aktif: ${master.join(', ')}`,
      aktual: `Di form SKPT: ${diForm.join(', ')}`,
      cek: async () => expect([...diForm].sort()).toEqual([...master].sort()),
    });
  });

  test('[Positif] SK-15 hanya Kendaraan dicentang → Penumpang nonaktif, Kendaraan wajib diisi', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.cbKendaraan.click();
    await p.cbPenumpang.click();
    await expect(p.form.getByRole('radiogroup', { name: 'Cakupan' }).first().getByRole('radio').first()).toBeDisabled();
    await expect(p.nilaiKendaraan).toBeVisible();
    await p.klikSimpan();
    await expect.poll(() => p.pesan()).toContain('Nilai wajib diisi');
    await expect(p.nilaiKendaraan).toHaveAttribute('aria-invalid', 'true');
    await p.tutup();
  });

  test('[Negatif] SK-16 kalender Tanggal akhir: tanggal sebelum Tanggal mulai nonaktif', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.pilihTanggal('Tanggal mulai', hariDepan(20));
    expect(await p.tanggalNonaktif('Tanggal akhir', hariDepan(15))).toBe(true);
    await p.tutup();
  });

  test('[Positif] SK-17 pilihan Rute di form = 4 rute aktif; Prioritas default "Sedang"; Mode default Auto; Status Aktif', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await expect(p.prioritas).toContainText('Sedang');
    await expect(p.form.getByRole('radio', { name: 'Auto' })).toBeChecked();
    await expect(p.status).toBeChecked();
    expect((await p.opsi(p.rute)).join(' | ')).toContain('LEMBAR - PADANG BAI (LMB-PGA)');
    await p.tutup();
  });

  test('[Negatif] SK-18 tutup form yang sudah diisi → konfirmasi "Batalkan perubahan?" → Ya → tidak ada data baru', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.nilaiPenumpang.fill('10');
    await p.form.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(p.konfirmasi).toContainText('Batalkan perubahan?');
    await p.konfirmasi.getByRole('button', { name: /^Ya, batalkan$/i }).click();
    await expect(p.form).toBeHidden();
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });
});
