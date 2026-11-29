import { test, expect } from '@playwright/test';
import { LimitPage, bersihkanLimitQA } from '../UI/pages/limit.pages';
import { acak } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, konfirmasiHapus, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — LIMIT TRANSAKSI (ALLOW_WRITE=1, project "video") — pola LT-2x (disetujui 25 Nov 2026)
 * Tambah aturan "QA-LIMV-…" (Pemerintah · ADONARA, maks pending 99, "Aturan aktif" OFF) → Ubah nama & 5/hari → Hapus.
 * Aturan SENGAJA nonaktif supaya tidak membatasi pemesanan sungguhan → dampak ke pemesanan tidak ditunjukkan (➖).
 * ID: VID-LT-01
 */
const AW = 'QA-LIMV-';
const KODE = AW + acak(3);
const NAMA = `QA video limit ${KODE}`;
const NAMA_EDIT = `${NAMA} diubah`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try { await bersihkanLimitQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'limit-transaksi-alur-positif'); });

test('[Video] VID-LT-01 Limit Transaksi: tambah aturan (nonaktif) → ubah → hapus', async ({ page }) => {
  const n = new Narasi(page, 'Limit Transaksi');
  const p = new LimitPage(page);

  const dampak = async (t: Tahap) => {
    await n.langkah('Aturan uji sengaja NONAKTIF supaya tidak membatasi pemesanan sungguhan — dampak ke pemesanan tidak ditunjukkan', 3_000);
    return [`Dampak ${t}: aturan nonaktif, tidak membatasi pemesanan ➖`];
  };

  await rekamAlur(n, {
    judul: 'Limit Transaksi',
    mulai: '/capacity-limits',
    dampakSingkat: 'pemesanan — tidak diuji, aturan nonaktif',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Kode "${KODE}", Nama, prioritas Sangat Rendah, kategori Pemerintah, outlet ADONARA, maks pending 99`);
      await p.f('Kode').fill(KODE);
      await p.f('Nama').fill(NAMA);
      await p.pilihOpsi(p.cb('Prioritas'), 'Sangat Rendah');
      await p.pilihOpsi(p.cb('Kategori pelanggan'), 'Pemerintah');
      await p.pilihOpsi(p.cb('Outlet'), 'ADONARA');
      await p.f('Maks transaksi pending').fill('99');
      await n.langkah('Matikan "Aturan aktif" (aturan uji tidak boleh berlaku)');
      await p.aktif.click();
      await expect(p.aktif).toHaveAttribute('aria-checked', 'false');
      await n.sorot(p.form, 1_800);
      await simpanForm(n, p);
      await p.goto();
      const r = p.baris(KODE);
      await expect(r).toContainText(NAMA);
      await expect(r).toContainText('Nonaktif');
      await n.langkah(`✅ Aturan "${KODE}" muncul: Pemerintah · ADONARA · pending 99 · Nonaktif`);
      await n.sorot(r, 2_000);
    },
    async ubah() {
      await p.goto();
      await n.langkah('Buka "Ubah" aturan uji');
      await p.bukaUbah(KODE);
      await expect(p.f('Kode')).toBeDisabled();
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", maks 5 transaksi per Hari`);
      await p.f('Nama').fill(NAMA_EDIT);
      await p.f('Maks transaksi per rentang waktu').fill('5');
      await p.pilihOpsi(p.cb('Rentang waktu'), 'Hari');
      await n.sorot(p.form, 1_800);
      await simpanForm(n, p);
      await p.goto();
      const r = p.baris(KODE);
      await expect(r).toContainText(NAMA_EDIT);
      await expect(r).toContainText(/5 \/ hari/i);
      await expect(r).toContainText('Nonaktif');
      await n.langkah('✅ Daftar: nama baru, 5 / hari, tetap Nonaktif');
      await n.sorot(r, 2_000);
    },
    async hapus() {
      await p.goto();
      await n.langkah(`Klik "Hapus aturan ${KODE}"`);
      await p.baris(KODE).getByRole('button', { name: `Hapus aturan ${KODE}` }).click();
      await konfirmasiHapus(n, p);
      await p.goto();
      await expect(p.baris(KODE)).toHaveCount(0);
      await n.langkah('✅ Aturan uji hilang dari daftar');
      await n.sorot(p.main, 1_500);
    },
    dampak,
  });
});
