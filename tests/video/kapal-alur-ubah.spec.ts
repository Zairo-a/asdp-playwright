import { test, expect, type BrowserContextOptions } from '@playwright/test';
import { KapalPage, acak, bersihkanKapalQA, type DataKapal } from '../UI/pages/kapal.pages';
import { RutePage } from '../UI/pages/rute.pages';
import { angkaID } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo, tunjukkanOpsi } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, lihatDiPenjadwalan, esc, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — KAPAL (ALLOW_WRITE=1, project "video")
 * Tambah kapal lengkap 5 langkah (pangkalan LEMBAR) → muncul di pilihan "Kapal default" form Jadwal rute LMB-PGA
 * (+ pilihan Kendaraan di Penjadwalan, dicatat ✅/⚠️) → Ubah nama, GRT & kuota → ikut berubah → Hapus → hilang.
 * Form Jadwal & Penjadwalan hanya dibuka, TIDAK disimpan. Data uji "QAKPV…" dibuat & dihapus. ID: VID-KP-01
 */
const AW = 'QAKPV';
const KODE = AW + acak(3);
const NAMA = `QA VIDEO KAPAL ${KODE}`;
const NAMA_EDIT = `${NAMA} EDIT`;
const RUTE = process.env.RJ_RUTE_KODE ?? 'LMB-PGA';
const DATA: DataKapal = {
  kode: KODE, nama: NAMA, jenis: 'Water Taxi', grt: '150,5', imo: String(1_000_000 + Math.floor(Math.random() * 9_000_000)), tahun: '2015',
  perusahaan: 'PT. Dharma Lautan Utama', pelabuhan: 'LEMBAR',
  abk: '6', pelampung: '120', noSkkp: 'QA-SKKP-' + KODE, maksSkkp: '100', skkpSampai: '2030-12-31',
  kuota: { EKONOMI: '60', BISNIS: '20' },
  totalSup: '12', golongan: { 'Mobil Penumpang': '2', 'Sepeda Motor (<500cc)': '10' },
  barang: { 'Hewan ternak': '0' },
};

async function bersihkan(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
  try { await bersihkanKapalQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kapal-alur-positif'); });

test('[Video] VID-KP-01 Kapal: tambah 5 langkah → muncul di Jadwal rute → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Kapal');
  const p = new KapalPage(page);

  /** Form Tambah Jadwal rute LMB-PGA (tidak disimpan) → langkah 2 → pilihan "Kapal default". */
  const diJadwal = async (nama: string, t: Tahap) => {
    const r = new RutePage(page);
    await n.langkah(`Buka Jadwal Rute ${RUTE} → Tambah jadwal (form hanya dibuka, tidak disimpan)`);
    await r.goto({ search: RUTE });
    const d = await r.bukaDetail(RUTE);
    await d.bukaFormJadwal();
    await d.ketikJam(d.jam, '2345');
    await d.pilihDiCombobox(d.unitBisnis, 'Travel', 'Travel / Shuttle');
    await d.lanjut();
    await expect(d.langkah()).toHaveText('2/5');
    await n.langkah(`Buka pilihan "Kapal default", cari "${nama}"`, 800);
    const ada = await tunjukkanOpsi(n, d.popover, d.kapalDefault, nama, new RegExp(esc(nama), 'i'));
    await n.langkah(`✅ "${nama}" ${ada ? 'ADA' : 'TIDAK ADA'} di pilihan Kapal default`, 2_000);
    await d.tutupForm();
    expect(ada, `Kapal default: "${nama}" ${t !== 'hapus' ? 'harus ada' : 'tidak boleh ada'}`).toBe(t !== 'hapus');
    return `Dampak ${t} ke Jadwal Rute (Kapal default) ✅`;
  };

  await rekamAlur(n, {
    judul: 'Kapal',
    mulai: '/vessels',
    dampakSingkat: 'Kapal default di Jadwal Rute & Penjadwalan',
    async tambah() {
      await p.goto();
      const total = await p.totalData();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Langkah 1/5 · Data kapal: "${KODE}", Water Taxi, GRT 150,5, PT. Dharma Lautan Utama, pangkalan LEMBAR`);
      await p.isiLangkah1(DATA);
      await n.sorot(p.form, 1_500);
      await p.lanjutKe('2/5');
      await n.langkah('Langkah 2/5 · ABK 6, pelampung 120, SKKP maks 100 penumpang s.d. 31 Des 2030');
      await p.isiLangkah2(DATA);
      await n.sorot(p.form, 1_200);
      await p.lanjutKe('3/5');
      await n.langkah('Langkah 3/5 · kuota penumpang: EKONOMI 60, BISNIS 20');
      await p.isiLangkah3(DATA);
      await n.sorot(p.form, 1_200);
      await p.lanjutKe('4/5');
      await n.langkah('Langkah 4/5 · total SUP 12, Mobil Penumpang 2, Sepeda Motor 10');
      await p.isiLangkah4(DATA);
      await n.sorot(p.form, 1_200);
      await p.lanjutKe('5/5');
      await n.langkah('Langkah 5/5 · barang & hewan: Hewan ternak 0');
      await p.isiLangkah5(DATA);
      await n.sorot(p.form, 1_200);
      await simpanForm(n, p);
      await expect(p.form).toBeHidden();
      await expect.poll(async () => { await p.goto(); return p.totalData(); }).toBe(total + 1);
      await p.goto({ search: KODE });
      expect(await p.sel(KODE, 'Nama Kapal')).toBe(NAMA);
      expect(angkaID(await p.sel(KODE, 'Kap. Penumpang'))).toBe(80);
      expect(await p.sel(KODE, 'Status')).toBe('Aktif');
      await n.langkah(`✅ Kapal "${NAMA}" muncul: kapasitas penumpang 80 (60 + 20), SUP 12, Aktif`);
      await n.sorot(p.baris(KODE), 2_200);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.baris(KODE), 'Ubah Data');
      await expect(p.form.getByRole('heading', { name: 'Ubah Kapal' })).toBeVisible();
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}", GRT → 200`);
      await p.isiLangkah1({ nama: NAMA_EDIT, grt: '200' });
      await n.sorot(p.form, 1_500);
      await p.lanjutKe('2/5');
      await p.lanjutKe('3/5');
      await n.langkah('Langkah 3/5 · kuota EKONOMI 60 → 70');
      await p.isiLangkah3({ kuota: { EKONOMI: '70' } });
      await n.sorot(p.form, 1_200);
      await p.lanjutKe('4/5');
      await p.lanjutKe('5/5');
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      expect(await p.sel(KODE, 'Nama Kapal')).toBe(NAMA_EDIT);
      expect(angkaID(await p.sel(KODE, 'Kap. Penumpang'))).toBe(90);
      await n.langkah(`✅ Daftar: "${NAMA_EDIT}", GRT 200, kapasitas penumpang 90 (70 + 20)`);
      await n.sorot(p.baris(KODE), 2_200);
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
      const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
      return [await diJadwal(nama, t), await lihatDiPenjadwalan(n, 'Kendaraan', KODE, t)];
    },
  });
});
