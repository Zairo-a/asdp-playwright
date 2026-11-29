import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { GolonganPage, KapalFormGolongan, bersihkanGolonganQA } from '../UI/pages/golongan.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — GOLONGAN KENDARAAN (ALLOW_WRITE=1, project "video")
 * Tambah → golongan muncul di form Kapal langkah 4 "Kapasitas Kendaraan" → Ubah nama & SUP → ikut berubah → Hapus → hilang.
 * Form Kapal = "Ubah Data" kapal yang sudah ada (DHARMAFERRY9), hanya dibuka sampai langkah 4 lalu DITUTUP tanpa menyimpan.
 * Data uji golongan "QGV…" dibuat & dihapus di video. ID: VID-GK-01
 */
const AW = 'QGV';
const acak = () => Array.from({ length: 3 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
const KODE = AW + acak();
const NAMA = 'QA VIDEO GOL';
const NAMA_EDIT = 'QA VIDEO GOL UBAH';
const KAPAL = process.env.GK_KAPAL_KODE ?? 'DHARMAFERRY9';

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanGolonganQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'golongan-kendaraan-alur-positif'); });

test('[Video] VID-GK-01 Golongan Kendaraan: tambah → muncul di form Kapal → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Golongan Kendaraan');
  const p = new GolonganPage(page);

  const dampak = async (t: Tahap) => {
    const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
    const k = new KapalFormGolongan(page);
    await n.langkah(`Buka Kapal ${KAPAL} → Ubah Data → langkah 4 "Kapasitas Kendaraan" (tidak disimpan)`);
    await k.bukaLangkahKendaraan(KAPAL);
    const input = k.inputGolongan(nama);
    const ada = (await input.count()) > 0;
    if (ada) {
      await n.langkah(`✅ Golongan "${nama}" ADA di daftar kapasitas kendaraan kapal`);
      await n.sorot(input.locator('xpath=ancestor::tr[1]').or(input).first(), 2_500);
    } else {
      await n.langkah(`✅ Golongan "${nama}" TIDAK ADA di daftar kapasitas kendaraan kapal`, 2_500);
      await n.sorot(k.form.getByText('Kapasitas SUP kendaraan'), 1_500);
    }
    await k.batalForm('Close');
    expect(ada, `golongan "${nama}" di form Kapal`).toBe(t !== 'hapus');
    return [`Dampak ${t} ke form Kapal ✅`];
  };

  await rekamAlur(n, {
    judul: 'Golongan Kendaraan',
    mulai: '/vehicle-classes',
    dampakSingkat: 'form Kapal langkah "Kapasitas Kendaraan"',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Golongan "${KODE}", Nama "${NAMA}", Kategori Kendaraan Penumpang, SUP 1,5`);
      await p.isi({ kode: KODE, nama: NAMA, kategori: 'Kendaraan Penumpang', deskripsi: 'Data uji video QA', panjang: '6', maxPenumpang: '8', sup: '1,5', urutan: '99' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(p.baris(KODE)).toHaveCount(1);
      expect(await p.sel(KODE, 'Status')).toBe('Aktif');
      await n.langkah(`✅ Golongan "${KODE} · ${NAMA}" muncul di daftar, Aktif, SUP 1,5`);
      await n.sorot(p.baris(KODE), 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.baris(KODE), 'Ubah Data');
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", Nilai SUP → 2,25`);
      await p.isi({ nama: NAMA_EDIT, sup: '2,25' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      expect(await p.sel(KODE, 'Nama')).toBe(NAMA_EDIT);
      expect(await p.sel(KODE, 'Nilai SUP')).toBe('2,25');
      await n.langkah(`✅ Daftar sudah "${NAMA_EDIT}", SUP 2,25`);
      await n.sorot(p.baris(KODE), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.baris(KODE), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      expect(await p.totalData()).toBe(0);
      await n.langkah(`✅ Cari "${KODE}" → 0 data`);
      await n.sorot(p.ringkasan, 1_500);
    },
    dampak,
  });
});
