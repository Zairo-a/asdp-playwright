import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { PerusahaanPage, acak, bersihkanPerusahaanQA } from '../UI/pages/perusahaan.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, cekDiFormKapal } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — PERUSAHAAN (ALLOW_WRITE=1, project "video")
 * Tambah → muncul di pilihan "Perusahaan" form Kapal → Ubah nama/telepon/email → nama baru di form Kapal → Hapus → hilang.
 * Data uji "QAPV…" dibuat & dihapus di video. ID: VID-PR-01
 */
const AW = 'QAPV';
const KODE = AW + acak(3);
const NAMA = `PT QA VIDEO ${KODE}`;
const NAMA_EDIT = `${NAMA} EDIT`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanPerusahaanQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'perusahaan-alur-positif'); });

test('[Video] VID-PR-01 Perusahaan: tambah → muncul di form Kapal → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Perusahaan');
  const p = new PerusahaanPage(page);
  const baris = () => p.rows.filter({ hasText: KODE });
  await rekamAlur(n, {
    judul: 'Perusahaan',
    mulai: '/companies',
    dampakSingkat: 'pilihan "Perusahaan" di form Kapal',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Kode "${KODE}", Nama "${NAMA}", Telepon, Email, Alamat`);
      await p.isi({ kode: KODE, nama: NAMA, telepon: '081234567890', email: 'qa.video@example.com', alamat: 'Jl. Uji Video' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await expect(p.form).toBeHidden();
      await p.goto({ search: KODE });
      await expect(baris()).toContainText(NAMA);
      await expect(baris()).toContainText('Aktif');
      await n.langkah(`✅ "${NAMA}" muncul di daftar · Jumlah Cabang 0 · Jumlah Kapal 0 · Aktif`);
      await n.sorot(baris(), 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), /^(Ubah|Edit) Data$/);
      await expect(p.nama).not.toHaveValue('');
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", Telepon & Email baru`);
      await p.isi({ nama: NAMA_EDIT, telepon: '0219876543', email: 'qa.video.edit@example.com' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(baris()).toContainText(NAMA_EDIT);
      await expect(baris()).toContainText('qa.video.edit@example.com');
      await n.langkah(`✅ Daftar sudah "${NAMA_EDIT}" dengan email baru`);
      await n.sorot(baris(), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      await expect(baris()).toHaveCount(0);
      await n.langkah(`✅ Cari "${KODE}" → tidak ada lagi`);
      await n.sorot(p.ringkasan, 1_500);
    },
    async dampak(t) {
      const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
      return [await cekDiFormKapal(n, 'Perusahaan', nama, t !== 'hapus', t)];
    },
  });
});
