import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { SkptPage, TransferPage, tglPendek } from './pages/kuota.pages';
import { hariDepan } from './pages/aturan-harga.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';

/**
 * FCAP — KUOTA SKPT — MENGUBAH DATA (butuh ALLOW_WRITE=1) — DISETUJUI USER 24 Nov 2026
 * Data uji: 1 aturan SKPT di rute LMB-PGA, jadwal LMB-PGA-1015 (QA FAST FERRY 01), periode H+20 s.d. H+21,
 *   prioritas "Sangat Rendah", Penumpang Global 10 %. Langsung DIHAPUS di akhir (afterAll = pengaman).
 * Dampak dicek di form "Ajukan Transfer Kuota" (Sisa bebas → kelompok SKPT) TANPA mengajukan transfer.
 * ID: SK-3x
 */

test.describe.configure({ mode: 'serial' });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const RUTE = /LMB-PGA/;
const JADWAL = process.env.SK_JADWAL ?? 'LMB-PGA-1015';
const MULAI = hariDepan(20);
const AKHIR = hariDepan(21);
const PERIODE = tglPendek(MULAI);
let dibuat = false;

async function hapusQA(page: import('@playwright/test').Page) {
  const p = new SkptPage(page);
  await p.goto();
  for (let i = 0; i < 3; i++) {
    const r = p.baris(JADWAL, PERIODE, 'Sangat Rendah');
    if (!(await r.count())) break;
    await p.aksi(r, 'Hapus');
    await p.konfirmasiKlik(/^(Hapus|Ya.*)$/);
    await p.teksToast();
    await p.goto();
  }
}

const OK = /berhasil|ditambahkan|disimpan|diperbarui|diubah|dinonaktifkan|dihapus/i;

test.beforeAll(async ({ browser }) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await hapusQA(await ctx.newPage()); } finally { await ctx.close(); }
});

test.afterAll(async ({ browser }) => {
  if (!dibuat) return;
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await hapusQA(await ctx.newPage()); } finally { await ctx.close(); }
});

test.describe('Kuota SKPT — siklus data uji', () => {
  test('[Negatif] SK-12 form LENGKAP (rute, jadwal, tanggal) dengan Penumpang 0% → seharusnya ditolak; kalau tersimpan langsung dihapus', async ({ page }) => {
    // Dipindah dari skpt.spec.ts (26 Nov): versi lama tidak mengisi rute & tanggal, jadi yang muncul hanya pesan
    // "Pilih minimal satu rute / Tanggal wajib" dan validasi 0% tidak pernah benar-benar diuji.
    const p = new SkptPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.isi({ rute: RUTE, jadwal: new RegExp(JADWAL), prioritas: 'Sangat Rendah', mulai: MULAI, akhir: AKHIR, penumpang: '0' });
    await p.klikSimpan();
    const t = await p.teksToast();
    const pesan = await p.pesan();
    const masih = await p.form.isVisible();
    if (masih) await p.tutup();
    await p.goto();
    const tersimpan = (await p.totalData()) > awal || /ditambahkan|berhasil/i.test(t);
    if (tersimpan) await hapusQA(page); // jangan tinggalkan aturan 0% di dev
    await cekTemuan(page, {
      id: 'SK-T01',
      judul: 'Kuota SKPT penumpang 0% tidak ditolak — aturan tersimpan [perlu konfirmasi]',
      langkah: ['Kuota SKPT → Tambah', `Rute LMB-PGA, jadwal ${JADWAL}, prioritas Sangat Rendah, H+20 s.d. H+21`, 'Kuota Penumpang Global = 0 % → Simpan'],
      ekspektasi: 'Nilai 0 ditolak (harus lebih dari 0), aturan tidak tersimpan',
      aktual: tersimpan ? `Tersimpan (toast "${t}") — lalu dihapus oleh test` : `Tidak tersimpan; pesan form: ${pesan.join(' / ') || '(tidak ada)'}`,
      cek: async () => expect(tersimpan).toBe(false),
    });
    await p.goto();
    expect(await p.totalData(), 'tidak boleh ada sisa aturan QA dari SK-12').toBe(awal);
  });

  test('[Positif] SK-30 tambah SKPT QA (LMB-PGA, H+20–H+21, Penumpang 10 %) → muncul di daftar: Auto, Aktif', async ({ page }) => {
    const p = new SkptPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.isi({ rute: RUTE, jadwal: new RegExp(JADWAL), prioritas: 'Sangat Rendah', mulai: MULAI, akhir: AKHIR, penumpang: '10' });
    await p.klikSimpan();
    const t = await p.teksToast();
    if (/ditambahkan|berhasil/i.test(t)) dibuat = true;
    expect(t, `pesan: ${(await p.pesan()).join(' / ')}`).toMatch(OK);
    await p.goto();
    expect(await p.totalData()).toBe(awal + 1);
    const r = p.baris(JADWAL, PERIODE, 'Sangat Rendah');
    await expect(r).toHaveCount(1);
    await expect(r).toContainText('LMB-PGA');
    await expect(r).toContainText('Auto');
    await expect(r).toContainText('10%');
    await expect(r).toContainText('Aktif');
    await buktiTC(page, 'TC-FKM-04-01');
  });

  test('[Dampak] SK-31 form Ajukan Transfer (H+20, LMB-PGA-1015) → kelompok SKPT punya sisa kursi (bukan "–")', async ({ page }) => {
    test.skip(!dibuat, 'SK-30 gagal');
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(MULAI, RUTE, new RegExp(JADWAL));
    const sisa = await t.sisaBebas();
    await t.tutup();
    const skpt = sisa['SKPT'] ?? {};
    await cekTemuan(page, {
      id: 'SK-T03',
      judul: 'Kuota SKPT yang baru dibuat tidak terlihat di alokasi keberangkatan (Sisa bebas kelompok SKPT tetap "–")',
      langkah: [`Kuota SKPT → Tambah: LMB-PGA, ${JADWAL}, ${PERIODE} s.d. ${tglPendek(AKHIR)}, Penumpang 10 % → Simpan`, `Transfer Kuota → Ajukan Transfer → tanggal ${PERIODE}, ${JADWAL} → lihat "Sisa bebas saat ini"`],
      ekspektasi: 'Kelompok SKPT memiliki kursi (± 10 % kapasitas)',
      aktual: `SKPT: ${JSON.stringify(skpt)}; Retail: ${JSON.stringify(sisa['Retail'] ?? {})}`,
      cek: async () => expect(Object.values(skpt).some((v) => (v ?? 0) > 0)).toBe(true),
    });
  });

  test('[Negatif] SK-32 SKPT kedua yang sama persis (rute, jadwal, periode, prioritas) → seharusnya ditolak / diberi peringatan', async ({ page }) => {
    test.skip(!dibuat, 'SK-30 gagal');
    const p = new SkptPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ rute: RUTE, jadwal: new RegExp(JADWAL), prioritas: 'Sangat Rendah', mulai: MULAI, akhir: AKHIR, penumpang: '10' });
    await p.klikSimpan();
    const t = await p.teksToast();
    const masih = await p.form.isVisible();
    if (masih) await p.tutup();
    await p.goto();
    const n = await p.baris(JADWAL, PERIODE, 'Sangat Rendah').count();
    await buktiTC(page, 'TC-FKM-07-03');
    await cekTemuan(page, {
      id: 'SK-T04',
      judul: 'Kuota SKPT ganda (rute, jadwal, periode & prioritas sama) bisa disimpan [perlu konfirmasi]',
      langkah: ['Kuota SKPT → Tambah aturan yang sama persis dengan aturan yang sudah ada', 'Simpan'],
      ekspektasi: 'Ditolak / peringatan tumpang tindih',
      aktual: `Toast "${t}"; baris yang sama sekarang ${n}`,
      cek: async () => expect(n).toBe(1),
    });
  });

  test('[Positif] SK-33 Ubah → isian terisi (10); ubah ke 20 % → tersimpan', async ({ page }) => {
    test.skip(!dibuat, 'SK-30 gagal');
    const p = new SkptPage(page);
    await p.goto();
    await p.aksi(p.baris(JADWAL, PERIODE, 'Sangat Rendah'), 'Ubah');
    await expect(p.form).toBeVisible();
    await expect(p.nilaiPenumpang).toHaveValue('10');
    await p.nilaiPenumpang.fill('20');
    await p.klikSimpan();
    expect(await p.teksToast()).toMatch(OK);
    await p.goto();
    await expect(p.baris(JADWAL, PERIODE, 'Sangat Rendah').first()).toContainText('20%');
  });

  test('[Positif] SK-34 Nonaktifkan → status Nonaktif', async ({ page }) => {
    test.skip(!dibuat, 'SK-30 gagal');
    const p = new SkptPage(page);
    await p.goto();
    await p.aksi(p.baris(JADWAL, PERIODE, 'Sangat Rendah'), 'Nonaktifkan');
    await p.konfirmasiKlik(/^(Nonaktifkan|Ya.*)$/);
    expect(await p.teksToast()).toMatch(OK);
    await p.goto();
    const r = p.baris(JADWAL, PERIODE, 'Sangat Rendah').first();
    await expect(r).toContainText(/Nonaktif|Tidak Aktif/);
    const status = (await r.locator('td').nth(9).innerText()).trim();
    await cekTemuan(page, {
      id: 'SK-T05',
      judul: 'Label status SKPT tidak konsisten: filter "Nonaktif", tabel "Tidak Aktif" [minor]',
      langkah: ['Kuota SKPT → Nonaktifkan satu aturan', 'Lihat kolom Status & pilihan Filter → Status'],
      ekspektasi: 'Label sama dengan filter & master data lain: "Nonaktif"',
      aktual: `Kolom Status: "${status}"`,
      cek: async () => expect(status).toBe('Nonaktif'),
      fokus: r.locator('td').nth(9),
    });
  });

  test('[Positif] SK-35 Hapus → semua SKPT QA hilang dari daftar', async ({ page }) => {
    test.skip(!dibuat, 'SK-30 gagal');
    await hapusQA(page);
    const p = new SkptPage(page);
    await p.goto();
    await expect(p.baris(JADWAL, PERIODE, 'Sangat Rendah')).toHaveCount(0);
    dibuat = false;
  });
});
