import { test, expect, type Page } from '@playwright/test';
import { DATA, KeberangkatanListPage } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, tungguToast, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — TARGET BARANG & HEWAN (ALLOW_WRITE=1, project "video") — pola KBR-10/11 (teruji)
 * Keberangkatan uji LMB-PGA-2100 · 2 Mei 2027 → sub-tab Barang & Hewan → "Hewan kecil (kucing, anjing)":
 *   Simpan target 10 → "Sisa target" & label override → Ubah 15 → kosongkan & Simpan / Kembalikan ke jadwal → pulih.
 * Pemulihan juga sebelum & sesudah video. ID: VID-TB-01
 */
const KAT = process.env.KB_KATEGORI ?? 'Hewan kecil (kucing, anjing)';
let terjual = 0;

async function bukaBarang(page: Page) {
  const list = new KeberangkatanListPage(page);
  await list.gotoTanggal(DATA.tanggalUji);
  const d = await list.bukaDetail(DATA.jadwalA);
  await d.bukaTab('Alokasi');
  await d.bukaSubTab('Barang & Hewan');
  await expect(d.tabelBarang).toBeVisible();
  return d;
}
const konteks = async (browser: any, f: (pg: Page) => Promise<void>) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await f(await ctx.newPage()); } finally { await ctx.close(); }
};
test.beforeAll(async ({ browser }) => konteks(browser, async (pg) => { await (await bukaBarang(pg)).pulihkanSemuaSubTab(); }));
test.afterAll(async ({ browser }) => konteks(browser, async (pg) => { await (await bukaBarang(pg)).pulihkanSemuaSubTab(); }));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'target-barang-alur-positif'); });

test(`[Video] VID-TB-01 Target Barang & Hewan ${DATA.jadwalA}: simpan target → sisa target → ubah → kembalikan ke jadwal`, async ({ page }) => {
  const n = new Narasi(page, 'Target Barang & Hewan');

  const dampak = async (t: Tahap) => {
    const d = await bukaBarang(page);
    const b = await d.barang(KAT);
    const harap = t === 'tambah' ? '10' : t === 'ubah' ? '15' : '';
    await expect(d.inputTarget(KAT)).toHaveValue(harap);
    const label = t === 'hapus' ? d.labelJadwal : d.labelOverride;
    await expect(label).toBeVisible();
    if (t !== 'hapus') expect(b.sisaTarget).toBe(String(Number(harap) - terjual));
    await n.langkah(`✅ "${KAT}": target ${harap || 'kosong (ikut jadwal)'}, sisa target ${b.sisaTarget} · ${t === 'hapus' ? '"Mengikuti alokasi jadwal"' : 'label override'}`, 1_000);
    await n.sorot(label, 1_500);
    await n.sorot(d.barisBarang(KAT), 2_200);
    return [`Dampak ${t}: target ${harap || 'ikut jadwal'}, sisa target ${b.sisaTarget} ✅`];
  };

  await rekamAlur(n, {
    judul: 'Target Barang & Hewan',
    mulai: '/capacity-departures',
    dampakSingkat: 'sisa target & label override',
    label: { tambah: 'Isi target', ubah: 'Ubah target', hapus: 'Kembalikan ke jadwal' },
    catatan: `CMS ASDP (dev) · keberangkatan uji ${DATA.jadwalA} · ${DATA.tanggalUji} · "${KAT}" · dikembalikan ke jadwal di akhir`,
    async tambah() {
      await n.langkah(`Keberangkatan & Alokasi → ${DATA.tanggalUji} → ${DATA.jadwalA} → tab Alokasi → sub-tab Barang & Hewan`);
      const d = await bukaBarang(page);
      terjual = (await d.barang(KAT)).terjual;
      await n.langkah(`Kondisi awal: "${KAT}" tanpa target, mengikuti alokasi jadwal`);
      await n.sorot(d.barisBarang(KAT), 1_800);
      await n.langkah(`Isi target "${KAT}" = 10 → Simpan`);
      await d.isiTarget(KAT, '10');
      await n.sorot(d.inputTarget(KAT), 1_200);
      await d.simpanAlokasi();
      await tungguToast(n, d, /Alokasi berhasil disimpan/);
    },
    async ubah() {
      const d = await bukaBarang(page);
      await n.langkah('Ubah target 10 → 15 → Simpan');
      await d.isiTarget(KAT, '15');
      await n.sorot(d.inputTarget(KAT), 1_200);
      await d.simpanAlokasi();
      await tungguToast(n, d, /Alokasi berhasil disimpan/);
    },
    async hapus() {
      const d = await bukaBarang(page);
      await n.langkah('"Kembalikan ke jadwal" → target override dihapus');
      await d.pulihkanSemuaSubTab();
    },
    dampak,
  });
});
