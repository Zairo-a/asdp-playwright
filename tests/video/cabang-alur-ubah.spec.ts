import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { CabangPage, acak, bersihkanCabangQA } from '../UI/pages/cabang.pages';
import { PerusahaanPage } from '../UI/pages/perusahaan.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, type Tahap } from './pages/alur';
import { rekamBabak, namaVideo, babakNonaktifAktif, babakHapusMassal, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF — CABANG (ALLOW_WRITE=1, project "video")
 * Tambah (perusahaan PT. Dharma Lautan Utama, pelabuhan AMPANA & BABANG) → "Jumlah Cabang" perusahaan +1
 * → Ubah nama & pelabuhan → daftar ikut berubah → Hapus → "Jumlah Cabang" kembali.
 * Pelabuhan dipilih yang tidak punya rute supaya cabang bisa dihapus. Data uji "QACV…". ID: VID-CB-01
 */
const AW = 'QACV';
const KODE = AW + acak(3);
const NAMA = `QA VIDEO CABANG ${KODE}`;
const NAMA_EDIT = `${NAMA} EDIT`;
const PERUSAHAAN = process.env.CB_PERUSAHAAN ?? 'PT. Dharma Lautan Utama';
let cabangAwal = -1;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanCabangQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'cabang-alur-positif'); });

test('[Video] VID-CB-01 Cabang: tambah → Jumlah Cabang perusahaan +1 → ubah → hapus → Jumlah Cabang kembali', async ({ page }) => {
  const n = new Narasi(page, 'Cabang');
  const p = new CabangPage(page);
  const baris = () => p.rows.filter({ hasText: KODE });

  /** Buka Perusahaan, cari perusahaan cabang, sorot kolom "Jumlah Cabang". */
  const jumlahCabang = async () => {
    const pr = new PerusahaanPage(page);
    await pr.goto({ search: PERUSAHAAN });
    const r = (await pr.semuaBaris()).find((x) => x['Nama Perusahaan'] === PERUSAHAAN);
    await n.sorot(pr.rows.filter({ hasText: PERUSAHAAN }).first(), 2_000);
    return Number(r?.['Jumlah Cabang'] ?? NaN);
  };
  const dampak = async (t: Tahap) => {
    await n.langkah(`Buka menu Perusahaan → "${PERUSAHAAN}" → kolom "Jumlah Cabang"`);
    const j = await jumlahCabang();
    const harap = t === 'hapus' ? cabangAwal : cabangAwal + 1;
    await n.langkah(`✅ Jumlah Cabang ${PERUSAHAAN}: ${j} (sebelum video ${cabangAwal})`, 2_200);
    expect(j, 'Jumlah Cabang perusahaan').toBe(harap);
    if (t === 'ubah') {
      await p.goto({ search: KODE });
      await n.langkah('Kolom Pelabuhan cabang sudah berganti: AMPANA & BAKALANG (BABANG dilepas)');
      await n.sorot(baris(), 2_000);
    }
    return [`Dampak ${t} ke Perusahaan (Jumlah Cabang ${j}) ✅`];
  };

  await rekamAlur(n, {
    judul: 'Cabang',
    mulai: '/branches',
    dampakSingkat: '"Jumlah Cabang" di Perusahaan',
    async tambah() {
      await n.langkah(`Catat dulu Jumlah Cabang ${PERUSAHAAN} sebelum menambah`);
      cabangAwal = await jumlahCabang();
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Kode "${KODE}", Nama, Perusahaan, kontak, pelabuhan AMPANA & BABANG`);
      await p.isi({ kode: KODE, nama: NAMA, perusahaan: PERUSAHAAN, telepon: '081234567890', email: 'qa.video.cabang@example.com', alamat: 'Jl. Uji Video', pelabuhan: ['AMPANA', 'BABANG'] });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      const r = await p.barisKode(KODE);
      expect(r?.['Nama Cabang']).toBe(NAMA);
      expect(r?.Pelabuhan).toContain('AMPANA');
      expect(r?.Status).toBe('Aktif');
      await n.langkah(`✅ Cabang "${NAMA}" muncul: ${PERUSAHAAN}, pelabuhan AMPANA & BABANG, Aktif`);
      await n.sorot(baris(), 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), /^(Ubah|Edit) Data$/);
      await expect(p.form).toBeVisible();
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", lepas BABANG, tambah BAKALANG`);
      await p.isi({ nama: NAMA_EDIT, telepon: '0219876543', pelabuhan: ['BABANG', 'BAKALANG'] }); // klik BABANG lagi = dilepas
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      const r = await p.barisKode(KODE);
      expect(r?.['Nama Cabang']).toBe(NAMA_EDIT);
      expect(r?.Pelabuhan).toContain('BAKALANG');
      expect(r?.Pelabuhan).not.toContain('BABANG');
      await n.langkah(`✅ Daftar sudah "${NAMA_EDIT}"`);
      await n.sorot(baris(), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, baris(), 'Hapus Data');
      await konfirmasiHapus(n, p);
      expect(await p.barisKode(KODE)).toBeNull();
      await n.langkah(`✅ Cari "${KODE}" → tidak ada lagi`);
      await n.sorot(p.ringkasan, 1_500);
    },
    dampak,
  });
});

/**
 * VIDEO ALUR POSITIF 3 — CABANG: dua cabang QA → nonaktifkan & aktifkan lagi → hapus massal (batal dulu). ID: VID-CB-03
 * Data "${AW}Z…" dibuat & dihapus di video (sisa dibersihkan afterAll via API).
 */
test('[Video] VID-CB-03 Cabang: tambah 2 cabang → nonaktifkan → aktifkan → hapus massal', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('cabang-alur-3-status-hapus-massal');
  const n = new Narasi(page, 'Cabang');
  const p = new CabangPage(page);
  const awal = `${AW}Z${acak(2)}`;
  const kode = [`${awal}A`, `${awal}B`];
  const tambahDua: Babak = {
    judul: 'Tambah 2 cabang QA',
    async jalan() {
      for (const k of kode) {
        await p.goto();
        await n.langkah(`Klik "Tambah" → Kode "${k}", perusahaan ${PERUSAHAAN}, pelabuhan AMPANA`);
        await p.bukaTambah();
        await p.isi({ kode: k, nama: `QA VIDEO CABANG ${k}`, perusahaan: PERUSAHAAN, telepon: '081234567890', email: 'qa.video.cabang@example.com', alamat: 'Jl. Uji Video', pelabuhan: ['AMPANA'] });
        await n.sorot(p.form, 1_200);
        await simpanForm(n, p);
      }
      await p.goto({ search: awal });
      await expect.poll(() => p.totalData()).toBe(2);
      await n.sorot(p.tabel, 1_800);
      await n.langkah(`✅ 2 cabang QA tampil (${kode.join(', ')})`, 1_500);
    },
  };
  await page.goto('/branches');
  await rekamBabak(n, 'Cabang · Status & Hapus Massal', 'CMS ASDP (dev) · 2 cabang uji QA, dihapus di akhir video', [
    tambahDua,
    babakNonaktifAktif(n, p, kode[0]),
    babakHapusMassal(n, p, awal, 2),
  ]);
});
