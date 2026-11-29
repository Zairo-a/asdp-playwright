import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { BarangPage, acak, bersihkanBarangQA } from '../UI/pages/barang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, cekDiUbahKapal } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — KATEGORI BARANG & HEWAN (ALLOW_WRITE=1, project "video")
 * Tambah (Barang, Kg) → muncul di form Kapal langkah 5 "Barang & Hewan" → Ubah nama & satuan → ikut berubah → Hapus → hilang.
 * Form Kapal = "Ubah Data" kapal yang sudah ada, dibuka sampai langkah 5 lalu DITUTUP tanpa menyimpan.
 * Data uji "QA VIDEO BARANG …" dibuat & dihapus di video. ID: VID-KB-01
 */
const AW = 'QA VIDEO BARANG';
const NAMA = `${AW} ${acak(3)}`;
const NAMA_EDIT = `${NAMA} EDIT`;
let kode = '';

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanBarangQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kategori-barang-alur-positif'); });

test('[Video] VID-KB-01 Kategori Barang & Hewan: tambah → muncul di form Kapal → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Kategori Barang & Hewan');
  const p = new BarangPage(page);
  const baris = () => p.rows.filter({ hasText: kode });
  await rekamAlur(n, {
    judul: 'Kategori Barang & Hewan',
    mulai: '/cargo-categories',
    dampakSingkat: 'form Kapal langkah "Barang & Hewan"',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Nama "${NAMA}", Tipe Barang, Satuan Kg (kode dibuat otomatis)`);
      await p.isi({ nama: NAMA, tipe: 'Barang', satuan: 'Kg' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      const r = await p.barisNama(NAMA);
      expect(r, 'baris kategori uji').toBeTruthy();
      kode = r!.Kode;
      expect(kode).not.toBe('');
      expect(r!.Satuan).toBe('Kg');
      expect(r!.Status).toBe('Aktif');
      await p.goto({ search: kode });
      await n.langkah(`✅ "${NAMA}" muncul dengan kode otomatis ${kode}, Barang, Kg, Aktif`);
      await n.sorot(baris(), 2_000);
    },
    async ubah() {
      await p.goto({ search: kode });
      await menuBaris(n, p, baris(), /^(Ubah|Edit) Data$/);
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", Satuan → Item`);
      await p.isi({ nama: NAMA_EDIT, satuan: 'Item' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      const r = await p.barisNama(NAMA_EDIT);
      expect(r?.Kode).toBe(kode);
      expect(r?.Satuan).toBe('Item');
      await p.goto({ search: kode });
      await n.langkah(`✅ Daftar sudah "${NAMA_EDIT}", satuan Item, kode tetap ${kode}`);
      await n.sorot(baris(), 2_000);
    },
    async hapus() {
      await p.goto({ search: kode });
      await menuBaris(n, p, baris(), 'Hapus Data');
      await konfirmasiHapus(n, p);
      expect(await p.barisNama(NAMA_EDIT)).toBeNull();
      await p.goto({ search: kode });
      await n.langkah(`✅ Cari "${kode}" → tidak ada lagi`);
      await n.sorot(p.ringkasan, 1_500);
    },
    async dampak(t) {
      const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
      return [await cekDiUbahKapal(n, '5/5', 'Barang & Hewan', nama, t !== 'hapus', t)];
    },
  });
});
