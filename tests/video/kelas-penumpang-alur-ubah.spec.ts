import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { KelasPage, acak, bersihkanQA } from '../UI/pages/penumpang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, cekDiUbahKapal } from './pages/alur';
import { rekamBabak, namaVideo, babakNonaktifAktif, babakHapusMassal, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF — KELAS PENUMPANG (ALLOW_WRITE=1, project "video")
 * Tambah → kelas muncul di form Kapal langkah 3 "Kapasitas Penumpang" → Ubah nama → ikut berubah → Hapus → hilang.
 * Form Kapal = "Ubah Data" kapal yang sudah ada, dibuka sampai langkah 3 lalu DITUTUP tanpa menyimpan.
 * Data uji "QAKV…" dibuat & dihapus di video. ID: VID-KK-01
 */
const AW = 'QAKV';
const KODE = AW + acak(3);
const NAMA = `QA VIDEO KELAS ${KODE}`;
const NAMA_EDIT = `${NAMA} EDIT`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanQA(req, '/services', AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kelas-penumpang-alur-positif'); });

test('[Video] VID-KK-01 Kelas Penumpang: tambah → muncul di form Kapal → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Kelas Penumpang');
  const p = new KelasPage(page);
  await rekamAlur(n, {
    judul: 'Kelas Penumpang',
    mulai: '/services',
    dampakSingkat: 'form Kapal langkah "Kapasitas Penumpang"',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Kode "${KODE}", Nama "${NAMA}", Status Aktif`);
      await p.isi({ kode: KODE, nama: NAMA });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(p.baris(KODE)).toHaveCount(1);
      expect(await p.sel(KODE, 'Status')).toBe('Aktif');
      await n.langkah(`✅ Kelas "${NAMA}" muncul di daftar, Aktif`);
      await n.sorot(p.baris(KODE), 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.baris(KODE), /^(Ubah|Edit) Data$/);
      await expect(p.kode).toHaveValue(KODE);
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}" (kode tetap)`);
      await p.isi({ nama: NAMA_EDIT });
      await n.sorot(p.nama, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      expect(await p.sel(KODE, 'Nama')).toBe(NAMA_EDIT);
      await n.langkah(`✅ Nama di daftar sudah "${NAMA_EDIT}"`);
      await n.sorot(p.baris(KODE), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.baris(KODE), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      await expect.poll(() => p.totalData()).toBe(0);
      await n.langkah(`✅ Cari "${KODE}" → 0 data`);
      await n.sorot(p.ringkasan, 1_500);
    },
    async dampak(t) {
      // tahap hapus: nama terakhir = NAMA_EDIT; tahap ubah: nama lama tidak boleh tersisa
      const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
      return [await cekDiUbahKapal(n, '3/5', 'Kapasitas Penumpang', nama, t !== 'hapus', t)];
    },
  });
});

/**
 * VIDEO ALUR POSITIF 3 — KELAS PENUMPANG: 2 kelas QA → nonaktifkan → aktifkan → hapus massal (batal dulu). ID: VID-KK-03
 */
test('[Video] VID-KK-03 Kelas Penumpang: tambah 2 kelas → nonaktifkan → aktifkan → hapus massal', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('kelas-penumpang-alur-3-status-hapus-massal');
  const n = new Narasi(page, 'Kelas Penumpang');
  const p = new KelasPage(page);
  const awal = `${AW}Z${acak(2)}`;
  const kode = [`${awal}A`, `${awal}B`];
  const tambahDua: Babak = {
    judul: 'Tambah 2 kelas QA',
    async jalan() {
      for (const k of kode) {
        await p.goto();
        await n.langkah(`Klik "Tambah" → Kode "${k}", Nama "QA VIDEO KELAS ${k}"`);
        await p.bukaTambah();
        await p.isi({ kode: k, nama: `QA VIDEO KELAS ${k}` });
        await n.sorot(p.form, 1_200);
        await simpanForm(n, p);
      }
      await p.goto({ search: awal });
      await expect.poll(() => p.totalData()).toBe(2);
      await n.sorot(p.tabel, 1_800);
      await n.langkah('✅ 2 kelas QA tampil, status Aktif', 1_500);
    },
  };
  await page.goto('/services');
  await rekamBabak(n, 'Kelas Penumpang · Status & Hapus Massal', 'CMS ASDP (dev) · 2 kelas uji QA, dihapus di akhir video', [
    tambahDua, babakNonaktifAktif(n, p, kode[0]), babakHapusMassal(n, p, awal, 2),
  ]);
});
