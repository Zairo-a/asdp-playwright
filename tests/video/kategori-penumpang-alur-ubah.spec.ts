import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { KategoriPage, acak, bersihkanQA } from '../UI/pages/penumpang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { simpanForm, menuBaris, konfirmasiHapus } from './pages/alur';
import { rekamBabak, namaVideo, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 1 — KATEGORI PENUMPANG (ALLOW_WRITE=1, project "video"). ID: VID-KG-01
 * Tambah kategori uji NONAKTIF (usia 71–80, gratis tanpa kursi & tanpa identitas) → ubah nama & maks umur → hapus.
 * Sengaja NONAKTIF: rentang usia tidak bentrok dengan kategori aktif (mis. Lansia) dan tidak tampil di web Ferizy.
 * Data "QGV…" dibuat & dihapus di video; dibersihkan juga sebelum & sesudah lewat API.
 */
const AW = 'QGV';
const KODE = AW + acak(3);
const NAMA = `QA Video Kategori ${KODE}`;
const NAMA_EDIT = `${NAMA} Edit`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanQA(req, '/passenger-categories', AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kategori-penumpang-alur-1-tambah-ubah-hapus'); });

test('[Video] VID-KG-01 Kategori Penumpang: tambah (nonaktif) → ubah nama & usia → hapus', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kategori-penumpang-alur-1-tambah-ubah-hapus');
  const n = new Narasi(page, 'Kategori Penumpang');
  const p = new KategoriPage(page);
  const baris = () => p.rows.filter({ hasText: KODE });
  const tambah: Babak = {
    judul: 'Tambah kategori uji',
    async jalan() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Urutan 99, Kode "${KODE}", Nama, usia 71–80, tanpa kursi, tanpa identitas, status NONAKTIF`);
      await p.isi({ urutan: '99', kode: KODE, nama: NAMA, keterangan: 'Usia 71–80 tahun (data uji video)', min: '71', maks: '80', pakaiKursi: false, wajibIdentitas: false, aktif: false });
      await n.sorot(p.form, 2_000);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      const r = (await p.semuaBaris()).find((x) => x.Kode === KODE);
      expect(r?.Nama).toBe(NAMA);
      expect(r?.['Usia Min']).toBe('71');
      expect(r?.['Usia Maks']).toBe('80');
      expect(r?.Status).toBe('Nonaktif');
      await n.sorot(baris(), 2_200);
      await n.langkah(`✅ "${NAMA}" tersimpan: usia 71–80, Nonaktif`, 1_500);
    },
  };
  const ubah: Babak = {
    judul: 'Ubah nama & maks umur',
    async jalan() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), /^(Ubah|Edit) Data$/);
      await expect(p.form).toBeVisible();
      await n.langkah(`Nama → "${NAMA_EDIT}", Maks umur → 85`);
      await p.isi({ nama: NAMA_EDIT, maks: '85' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p, 'Simpan', /berhasil|disimpan|diperbarui/i);
      await p.goto({ search: KODE });
      const r = (await p.semuaBaris()).find((x) => x.Kode === KODE);
      expect(r?.Nama).toBe(NAMA_EDIT);
      expect(r?.['Usia Maks']).toBe('85');
      await n.sorot(baris(), 2_000);
      await n.langkah('✅ Daftar ikut berubah: nama baru & usia 71–85', 1_500);
    },
  };
  const hapus: Babak = {
    judul: 'Hapus kategori uji',
    async jalan() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      await expect(baris()).toHaveCount(0);
      await n.sorot(p.ringkasan, 1_200);
      await n.langkah(`✅ "${KODE}" tidak ada lagi`, 1_500);
    },
  };
  await page.goto('/passenger-categories');
  await rekamBabak(n, 'Kategori Penumpang', 'CMS ASDP (dev) · data uji QA (nonaktif), dihapus di akhir video', [tambah, ubah, hapus]);
});
