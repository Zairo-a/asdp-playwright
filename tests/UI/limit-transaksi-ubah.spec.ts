import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { LimitPage, limitAPI, bersihkanLimitQA } from './pages/limit.pages';
import { acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * LIMIT TRANSAKSI — UJI AKSI (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 * Data uji: aturan "QA-LIM-…" dengan "Aturan aktif" OFF (TIDAK PERNAH diaktifkan → tidak membatasi booking).
 * Semua aturan QA dihapus lagi (afterAll; sisa run gagal dibersihkan di beforeAll).
 * ID: LT-1x/2x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const AW = 'QA-LIM-';
const KODE = AW + acak(4);
const NAMA = `QA limit ${KODE}`;
let ok = false;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const sisa = await bersihkanLimitQA(req, AW);
    if (sisa) console.log(`[PERINGATAN] ${sisa} aturan limit QA belum terhapus`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

const apiQA = async (request: any) => (await limitAPI(request)).find((x) => String(x.code ?? x.id) === KODE);

test.describe('Limit Transaksi — negatif', () => {
  test('[Negatif] LT-10 Simpan form kosong → Kode, Nama, Prioritas wajib & "Minimal satu batas harus diisi"', async ({ page }) => {
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['Kode wajib diisi', 'Nama wajib diisi', 'Prioritas wajib dipilih', 'Minimal satu batas harus diisi']));
    await expect(p.konfirmasi).toBeHidden();
    await p.tutup();
  });

  test('[Negatif/Edge] LT-11 kode format salah ("qa lim!"), batas 0 / -1 / huruf → ditolak', async ({ page }) => {
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.f('Kode').fill('qa lim!');
    const kodeTampil = await p.f('Kode').inputValue();
    await p.f('Nama').fill('QA salah');
    await p.pilihOpsi(p.cb('Prioritas'), 'Sangat Rendah');
    if ((await p.aktif.getAttribute('aria-checked')) === 'true') await p.aktif.click();
    const hasil: string[] = [`kode "qa lim!" → "${kodeTampil}"`];
    for (const v of ['0', '-1', 'abc']) {
      await p.f('Maks transaksi pending').fill(v);
      const nilai = await p.f('Maks transaksi pending').inputValue();
      await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await page.waitForTimeout(700);
      const konf = await p.konfirmasi.isVisible();
      if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
      hasil.push(`pending "${v}" → kolom "${nilai}", ${konf ? 'LOLOS ke konfirmasi simpan' : `ditolak: ${(await p.pesan()).join(' / ')}`}`);
    }
    await p.tutup();
    console.log(`[INFO] LT-11 ${hasil.join(' · ')}`);
    expect((await limitAPI(page.request)).some((x) => /qa lim/i.test(String(x.code))), 'tidak ada yang tersimpan').toBe(false);
    await cekTemuan(page, {
      id: 'LT-T01',
      judul: 'Batas Limit Transaksi menerima 0 / negatif / huruf',
      langkah: ['Limit Transaksi → Tambah aturan → isi Kode/Nama/Prioritas', 'Maks transaksi pending = 0, lalu -1, lalu "abc" → Simpan'],
      ekspektasi: 'Hanya bilangan bulat ≥ 1 yang diterima (tidak sampai konfirmasi simpan)',
      aktual: hasil.join('; '),
      cek: async () => { for (const h of hasil.slice(1)) expect(h).not.toContain('LOLOS'); },
    });
  });
});

test.describe('Limit Transaksi — aksi (aturan QA selalu NONAKTIF)', () => {
  test('[Positif] LT-20 Tambah aturan QA nonaktif (Pemerintah · ADONARA, pending 99) → konfirmasi "Simpan Aturan Limit?" → baris Nonaktif', async ({ page }) => {
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.f('Kode').fill(KODE);
    await p.f('Nama').fill(NAMA);
    await p.pilihOpsi(p.cb('Prioritas'), 'Sangat Rendah');
    await p.pilihOpsi(p.cb('Kategori pelanggan'), 'Pemerintah');
    await p.pilihOpsi(p.cb('Outlet'), 'ADONARA');
    await p.f('Maks transaksi pending').fill('99');
    await p.aktif.click();
    await expect(p.aktif, 'aturan QA harus NONAKTIF').toHaveAttribute('aria-checked', 'false');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok = true;
    await p.goto();
    const r = p.baris(KODE);
    await expect(r).toContainText(NAMA);
    await expect(r).toContainText('Pemerintah');
    await expect(r).toContainText('ADONARA');
    await expect(r).toContainText('99');
    await expect(r).toContainText('Nonaktif');
    expect(Number((await apiQA(page.request))?.is_active ?? 0)).toBe(0);
  });

  test('[Negatif] LT-12 kode yang sudah dipakai → ditolak', async ({ page }) => {
    test.skip(!ok, 'LT-20 gagal');
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.f('Kode').fill(KODE);
    await p.f('Nama').fill('QA dup');
    await p.pilihOpsi(p.cb('Prioritas'), 'Sangat Rendah');
    await p.f('Maks transaksi pending').fill('1');
    await p.aktif.click();
    expect(await p.simpan()).not.toMatch(/berhasil/i);
    await p.tutup().catch(() => {});
    expect((await limitAPI(page.request)).filter((x) => String(x.code ?? x.id) === KODE)).toHaveLength(1);
  });

  // Phase 3 · LIM-B01/LIM-B03 (BVA): batas minimum valid & nilai sangat besar. Aturan tetap NONAKTIF, terhapus di afterAll (awalan QA-LIM-).
  async function tambahNonaktif(page: import('@playwright/test').Page, kode: string, pending: string) {
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.f('Kode').fill(kode);
    await p.f('Nama').fill(`QA batas ${kode}`);
    await p.pilihOpsi(p.cb('Prioritas'), 'Sangat Rendah');
    await p.f('Maks transaksi pending').fill(pending);
    if ((await p.aktif.getAttribute('aria-checked')) === 'true') await p.aktif.click();
    await expect(p.aktif, 'aturan QA harus NONAKTIF').toHaveAttribute('aria-checked', 'false');
    const hasil = await p.simpan();
    await p.tutup().catch(() => {});
    return hasil;
  }

  test('[Edge] LT-13 batas = 1 (minimum valid, tepat di atas 0 yang ditolak) → tersimpan, Nonaktif (LIM-B01)', async ({ page }) => {
    const kode = `${AW}${acak(4)}`;
    expect(await tambahNonaktif(page, kode, '1')).toMatch(/berhasil/i);
    const x = (await limitAPI(page.request)).find((r) => String(r.code ?? r.id) === kode);
    expect(x, 'aturan batas 1 tersimpan').toBeTruthy();
    expect(Number(x.is_active ?? 0)).toBe(0);
    const p = new LimitPage(page);
    await p.goto();
    await expect(p.baris(kode)).toContainText('Nonaktif');
  });

  // Batas atas dari aturan aplikasi yang teramati 27 Nov: "Maks Pending maksimal bernilai 999999."
  test('[Edge] LT-14 batas atas Maks Pending: 1000000 (max+1) ditolak dengan pesan; 999999 (max) tersimpan (LIM-B03)', async ({ page }) => {
    const gagalServer: number[] = [];
    page.on('response', (r) => { if (/\/api\/proxy\/cms\/capacity/.test(r.url()) && r.status() >= 500) gagalServer.push(r.status()); });
    const kodeLebih = `${AW}${acak(4)}`;
    const lebih = await tambahNonaktif(page, kodeLebih, '1000000');
    console.log(`[INFO] LT-14 1000000 → ${lebih}`);
    expect(lebih).toContain('Maks Pending maksimal bernilai 999999');
    const kodeMaks = `${AW}${acak(4)}`;
    expect(await tambahNonaktif(page, kodeMaks, '999999')).toMatch(/berhasil/i);
    const kode = (await limitAPI(page.request)).map((r) => String(r.code ?? r.id));
    expect(kode, '999999 tersimpan').toContain(kodeMaks);
    expect(kode, '1000000 tidak tersimpan').not.toContain(kodeLebih);
    expect(gagalServer, 'respons 5xx dari API limit').toEqual([]);
  });

  test('[Positif] LT-21 Ubah: nama & maks 5 per Hari → tersimpan; kode terkunci; tetap Nonaktif', async ({ page }) => {
    test.skip(!ok, 'LT-20 gagal');
    const p = new LimitPage(page);
    await p.goto();
    await p.bukaUbah(KODE);
    await expect(p.f('Kode')).toBeDisabled();
    await expect(p.aktif).toHaveAttribute('aria-checked', 'false');
    await p.f('Nama').fill(NAMA + ' diubah');
    await p.f('Maks transaksi per rentang waktu').fill('5');
    await p.pilihOpsi(p.cb('Rentang waktu'), 'Hari');
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto();
    const r = p.baris(KODE);
    await expect(r).toContainText(NAMA + ' diubah');
    await expect(r).toContainText(/5 \/ hari/i);
    await expect(r).toContainText('Nonaktif');
  });

  test('[Positif] LT-22 Hapus aturan → Batal (tetap ada) → Hapus → hilang', async ({ page }) => {
    test.skip(!ok, 'LT-20 gagal');
    const p = new LimitPage(page);
    await p.goto();
    await p.baris(KODE).getByRole('button', { name: `Hapus aturan ${KODE}` }).click();
    await expect(p.konfirmasi).toContainText(KODE);
    await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
    await expect(p.konfirmasi).toBeHidden();
    await expect(p.baris(KODE)).toHaveCount(1);
    await p.baris(KODE).getByRole('button', { name: `Hapus aturan ${KODE}` }).click();
    await p.konfirmasi.getByRole('button', { name: 'Hapus', exact: true }).click();
    await expect(p.toast.filter({ hasText: /berhasil dihapus/i }).first()).toBeVisible({ timeout: 15_000 });
    await p.goto();
    await expect(p.baris(KODE)).toHaveCount(0);
    expect(await apiQA(page.request)).toBeUndefined();
  });
});
