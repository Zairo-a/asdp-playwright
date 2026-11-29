import { test, expect, type BrowserContextOptions, type Page } from '@playwright/test';
import { RutePage, buatPelabuhanQA, bersihkanQA } from '../UI/pages/rute.pages';
import { DATA, KeberangkatanListPage } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, konfirmasiHapus, menuBaris, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — RUTE & JADWAL (ALLOW_WRITE=1, project "video")
 * Tambah rute A → B (2 pelabuhan uji "QA VIDEO RUTE A/B" dibuat lewat API) + jadwal 10:00
 * → rute muncul di Keberangkatan & Alokasi, keberangkatan 2 Mei 2027 tampil dengan kapalnya
 * → Ubah kapasitas operasional rute 70% → kuota keberangkatan ikut berubah
 * → Hapus jadwal & rute → rute hilang dari pilihan Keberangkatan.
 * Semua data uji (jadwal → rute → pelabuhan) dibersihkan sebelum & sesudah. ID: VID-RJ-01
 */
const AWALAN = 'QA VIDEO RUTE';
const UNIK = Date.now().toString(36).slice(-3).toUpperCase() + String.fromCharCode(65 + Math.floor(Math.random() * 26));
const PEL_A = { kode: 'QV' + UNIK, nama: `${AWALAN} A` };
const PEL_B = { kode: 'QW' + UNIK, nama: `${AWALAN} B` };
const JADWAL = { jam: '10:00', kapal: process.env.RJ_KAPAL ?? 'KMP Naraya', tiba: '11:00', jarakKm: '10' };
const TGL = DATA.tanggalUji; // 2027-05-02
let kodeRute = '';
let routeId = '';
let kodeJadwal = '';
let kuotaAwal = NaN;

async function apiCtx(playwright: any) {
  const u = test.info().project.use as BrowserContextOptions & { baseURL?: string };
  return playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState as string });
}
test.beforeAll(async ({ playwright }) => {
  const req = await apiCtx(playwright);
  try {
    await bersihkanQA(req, AWALAN);
    await buatPelabuhanQA(req, PEL_A.kode, PEL_A.nama);
    await buatPelabuhanQA(req, PEL_B.kode, PEL_B.nama);
  } finally { await req.dispose(); }
});
test.afterAll(async ({ playwright }) => {
  const req = await apiCtx(playwright);
  try { await bersihkanQA(req, AWALAN); } finally { await req.dispose(); }
});
test.afterEach(async ({ page }) => { await simpanVideo(page, 'rute-jadwal-alur-positif'); });

test('[Video] VID-RJ-01 Rute & Jadwal: tambah rute + jadwal → muncul di Keberangkatan → ubah kapasitas → kuota berubah → hapus → hilang', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const n = new Narasi(page, 'Rute & Jadwal');
  const r = new RutePage(page);

  /** Pilihan "Rute" di Keberangkatan & Alokasi: cari kode rute, sorot → ada? */
  const diPilihanRute = async (pg: Page) => {
    const list = new KeberangkatanListPage(pg);
    await n.langkah('Buka Keberangkatan & Alokasi → buka pilihan "Rute"');
    await list.goto();
    await list.rute.click();
    await expect(list.popover).toBeVisible();
    await list.popover.getByPlaceholder('Cari rute').pressSequentially(kodeRute, { delay: 60 });
    await n.jeda(1_200);
    const opsi = list.popover.getByRole('option', { name: new RegExp(`\\(${kodeRute}\\)`) });
    const ada = (await opsi.count()) > 0;
    await n.sorot(ada ? opsi : list.popover, 2_200);
    await pg.keyboard.press('Escape');
    return ada;
  };
  /** Daftar keberangkatan rute uji pada TGL → kuota jadwal 10:00 (sorot barisnya). */
  const kuotaKeberangkatan = async (pg: Page) => {
    const list = new KeberangkatanListPage(pg);
    await n.langkah(`Daftar keberangkatan rute ${kodeRute} tanggal ${TGL}`);
    await list.goto({ route_id: routeId, date_from: TGL, date_to: TGL });
    await expect(list.baris(kodeJadwal)).toBeVisible({ timeout: 30_000 });
    await expect(list.baris(kodeJadwal)).toContainText(JADWAL.kapal);
    await n.sorot(list.baris(kodeJadwal), 2_200);
    return list.kuota(kodeJadwal);
  };

  const dampak = async (t: Tahap) => {
    const ada = await diPilihanRute(page);
    await n.langkah(`✅ Rute ${kodeRute} ${ada ? 'ADA' : 'TIDAK ADA'} di pilihan Rute Keberangkatan`, 1_800);
    expect(ada, `rute di pilihan Keberangkatan (${t})`).toBe(t !== 'hapus');
    if (t === 'hapus') return ['Dampak hapus ke Keberangkatan (pilihan rute hilang) ✅'];
    const k = await kuotaKeberangkatan(page);
    if (t === 'tambah') {
      kuotaAwal = k;
      await n.langkah(`✅ Keberangkatan ${kodeJadwal} tampil dengan kapal ${JADWAL.kapal}, kuota ${k}`, 2_200);
      return ['Dampak tambah ke Keberangkatan & Alokasi ✅'];
    }
    await n.langkah(`✅ Kuota keberangkatan berubah: ${kuotaAwal} → ${k} (mengikuti kapasitas operasional 70%)`, 2_500);
    expect(k, 'kuota berubah setelah kapasitas operasional diubah').not.toBe(kuotaAwal);
    return [`Dampak ubah ke Keberangkatan (kuota ${kuotaAwal} → ${k}) ✅`];
  };

  await rekamAlur(n, {
    judul: 'Rute & Jadwal',
    mulai: '/routes',
    dampakSingkat: 'Keberangkatan & Alokasi',
    async tambah() {
      await r.goto();
      await n.langkah(`Klik "Tambah" → pilih asal "${PEL_A.nama}", tujuan "${PEL_B.nama}" (kode & nama rute terisi otomatis)`);
      kodeRute = await r.tambahRute(PEL_A.nama, PEL_B.nama); // termasuk konfirmasi & toast "berhasil"
      await r.goto({ search: kodeRute });
      await expect(r.baris(kodeRute)).toHaveCount(1);
      await n.langkah(`✅ Rute ${kodeRute} muncul: Aktif, Online, belum ada jadwal`);
      await n.sorot(r.baris(kodeRute), 2_000);
      await n.langkah('Buka detail rute → Tambah jadwal 10:00 dengan kapal default');
      const d = await r.bukaDetail(kodeRute);
      routeId = d.routeId();
      await d.tambahJadwal(JADWAL);
      await expect.poll(() => d.totalData()).toBe(1);
      const baris = d.rows.first();
      kodeJadwal = (await baris.locator('td').nth(1).innerText()).trim();
      expect(kodeJadwal.startsWith(kodeRute)).toBe(true);
      await n.langkah(`✅ Jadwal ${kodeJadwal} jam ${JADWAL.jam}, kapal ${JADWAL.kapal}`);
      await n.sorot(baris, 2_200);
    },
    async ubah() {
      await r.goto({ search: kodeRute });
      await n.langkah('Buka detail rute → "Ubah rute" → kapasitas operasional 70%');
      const d = await r.bukaDetail(kodeRute);
      const ringkas = await d.ubahRute({ kapasitas: '70' });
      expect(ringkas).toMatch(/Kapasitas operasional default.*70%/);
      await page.reload();
      await d.tungguTermuat(kodeRute);
      expect(await d.info('Kap. operasional')).toMatch(/^70%/);
      await n.langkah('✅ Info rute: Kap. operasional 70%');
      await n.sorot(d.main.getByText(/^70%/).first(), 2_000);
    },
    async hapus() {
      await r.goto({ search: kodeRute });
      const d = await r.bukaDetail(kodeRute);
      await n.langkah(`Hapus jadwal ${kodeJadwal} dulu (rute yang masih punya jadwal tidak bisa dihapus)`);
      await d.hapusJadwal(kodeJadwal);
      await expect.poll(() => d.totalData()).toBe(0);
      await n.sorot(d.main, 1_200);
      await r.goto({ search: kodeRute });
      await menuBaris(n, r, r.baris(kodeRute), 'Hapus Data');
      await konfirmasiHapus(n, r);
      await r.goto({ search: kodeRute });
      expect(await r.totalData()).toBe(0);
      await n.langkah(`✅ Rute ${kodeRute} hilang dari daftar (masuk filter "Sampah")`);
      await n.sorot(r.ringkasan, 1_500);
    },
    dampak,
  });
});
