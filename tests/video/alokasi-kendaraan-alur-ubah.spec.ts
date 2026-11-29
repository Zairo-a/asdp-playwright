import { test, expect, type Page } from '@playwright/test';
import { DATA, KeberangkatanListPage } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, tungguToast, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — ALOKASI KENDARAAN (ALLOW_WRITE=1, project "video") — pola KV-10 (teruji)
 * Keberangkatan uji LMB-PGA-2100 · 2 Mei 2027 → sub-tab Kendaraan → golongan I:
 *   Simpan Mitra 1 → Retail golongan berkurang 1, label "override" → Ubah Mitra 2 → "Kembalikan ke jadwal" → pulih.
 * Pemulihan juga sebelum & sesudah video. ID: VID-AK-01
 */
const G = process.env.KV_GOL_KECIL ?? 'I';
let retailAwal = 0;

async function bukaKendaraan(page: Page) {
  const list = new KeberangkatanListPage(page);
  await list.gotoTanggal(DATA.tanggalUji);
  const d = await list.bukaDetail(DATA.jadwalA);
  await d.bukaTab('Alokasi');
  await d.bukaSubTab('Kendaraan');
  return d;
}
const konteks = async (browser: any, f: (pg: Page) => Promise<void>) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await f(await ctx.newPage()); } finally { await ctx.close(); }
};
test.beforeAll(async ({ browser }) => konteks(browser, async (pg) => { await (await bukaKendaraan(pg)).pulihkanSemuaSubTab(); }));
test.afterAll(async ({ browser }) => konteks(browser, async (pg) => { await (await bukaKendaraan(pg)).pulihkanSemuaSubTab(); }));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'alokasi-kendaraan-alur-positif'); });

test(`[Video] VID-AK-01 Alokasi Kendaraan ${DATA.jadwalA} golongan ${G}: simpan Mitra → Retail berkurang → ubah → kembalikan ke jadwal`, async ({ page }) => {
  const n = new Narasi(page, 'Alokasi Kendaraan');
  const tabel = async () => (await bukaKendaraan(page)).inputMitraGol(G).locator('xpath=ancestor::table[1]');

  const dampak = async (t: Tahap) => {
    const d = await bukaKendaraan(page);
    const r = await d.nilaiChannelKendaraan('Retail', G);
    const harap = t === 'tambah' ? retailAwal - 1 : t === 'ubah' ? retailAwal - 2 : retailAwal;
    const label = t === 'hapus' ? d.labelJadwal : d.labelOverride;
    await expect(label).toBeVisible();
    await n.langkah(`✅ Retail golongan ${G}: ${r} · ${t === 'hapus' ? '"Mengikuti alokasi jadwal"' : 'label "override untuk keberangkatan ini"'}`, 1_000);
    await n.sorot(label, 1_500);
    await n.sorot(d.inputMitraGol(G).locator('xpath=ancestor::table[1]'), 2_000);
    expect(r, `Retail golongan ${G} (${t})`).toBe(harap);
    return [`Dampak ${t}: Retail golongan ${G} = ${r} ✅`];
  };

  await rekamAlur(n, {
    judul: 'Alokasi Kendaraan',
    mulai: '/capacity-departures',
    dampakSingkat: 'Retail golongan & label override',
    label: { tambah: 'Isi alokasi', ubah: 'Ubah alokasi', hapus: 'Kembalikan ke jadwal' },
    catatan: `CMS ASDP (dev) · keberangkatan uji ${DATA.jadwalA} · ${DATA.tanggalUji} · golongan ${G} · dikembalikan ke jadwal di akhir`,
    async tambah() {
      await n.langkah(`Keberangkatan & Alokasi → ${DATA.tanggalUji} → ${DATA.jadwalA} → tab Alokasi → sub-tab Kendaraan`);
      const d = await bukaKendaraan(page);
      retailAwal = await d.nilaiChannelKendaraan('Retail', G);
      test.skip(retailAwal < 2, `Retail golongan ${G} kurang dari 2`);
      await n.langkah(`Kondisi awal: Retail golongan ${G} = ${retailAwal}, mengikuti alokasi jadwal`);
      await n.sorot(await tabel(), 1_800);
      const d2 = await bukaKendaraan(page);
      await n.langkah(`Isi Mitra golongan ${G} = 1 → Simpan`);
      await d2.isiMitraGol(G, '1');
      await n.sorot(d2.inputMitraGol(G), 1_200);
      await d2.simpanAlokasi();
      await tungguToast(n, d2, /Alokasi berhasil disimpan/);
    },
    async ubah() {
      const d = await bukaKendaraan(page);
      await n.langkah(`Ubah Mitra golongan ${G}: 1 → 2 → Simpan`);
      await d.isiMitraGol(G, '2');
      await n.sorot(d.inputMitraGol(G), 1_200);
      await d.simpanAlokasi();
      await tungguToast(n, d, /Alokasi berhasil disimpan/);
    },
    async hapus() {
      const d = await bukaKendaraan(page);
      await n.langkah('"Kembalikan ke jadwal" → override kendaraan dihapus');
      await d.pulihkanSemuaSubTab();
      const d2 = await bukaKendaraan(page);
      await expect(d2.inputMitraGol(G)).toHaveValue('0');
    },
    dampak,
  });
});
