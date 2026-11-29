import { test, expect, type Page } from '@playwright/test';
import { DATA, KeberangkatanListPage, DetailKeberangkatanPage } from '../UI/pages/kapasitas.pages';
import { TransferPage } from '../UI/pages/kuota.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, tungguToast, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — ALOKASI PENUMPANG (Mitra & Korporasi) (ALLOW_WRITE=1, project "video")
 * Keberangkatan uji DATA (LMB-PGA-2100 · 2 Mei 2027 · REGULER) — sama dengan FLOW-KAP-10 yang sudah teruji:
 *   Simpan Mitra 2 + Korporasi 3 → Retail berkurang 5 → Transfer Kuota (form dibuka, TIDAK diajukan): sisa bebas ikut
 *   → Ubah Mitra 4 → ikut berubah → "Kembalikan ke jadwal" → Mitra/Korporasi 0, sisa bebas kembali seperti semula.
 * Pemulihan juga di afterAll. ID: VID-AL-01
 */
const TGL = new Date(`${DATA.tanggalUji}T00:00:00`);
let awal: { Retail?: number; Mitra?: number; Korporasi?: number } = {};
let retailAwal = 0;

async function bukaAlokasi(page: Page) {
  const list = new KeberangkatanListPage(page);
  await list.gotoTanggal(DATA.tanggalUji);
  const d = await list.bukaDetail(DATA.jadwalA);
  await d.bukaTab('Alokasi');
  return d;
}
test.beforeAll(async ({ browser }) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await (await bukaAlokasi(await ctx.newPage())).pulihkanSemuaSubTab(); } finally { await ctx.close(); }
});
test.afterAll(async ({ browser }) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await (await bukaAlokasi(await ctx.newPage())).pulihkanSemuaSubTab(); } finally { await ctx.close(); }
});
test.afterEach(async ({ page }) => { await simpanVideo(page, 'alokasi-penumpang-alur-positif'); });

test(`[Video] VID-AL-01 Alokasi Penumpang ${DATA.jadwalA}: simpan Mitra+Korporasi → Transfer Kuota ikut → ubah → kembalikan ke jadwal`, async ({ page }) => {
  const n = new Narasi(page, 'Alokasi Penumpang');

  /** Form Ajukan Transfer (TIDAK diajukan) → sisa bebas kelas uji per kelompok. */
  const sisaTransfer = async () => {
    const t = new TransferPage(page);
    await n.langkah('Buka Transfer Kuota → "Ajukan Transfer" (form hanya dibuka, tidak diajukan)');
    await t.goto();
    await t.bukaAjukan();
    await n.langkah(`Pilih keberangkatan ${DATA.tanggalUji} · ${DATA.jadwalA} → lihat "Sisa bebas"`, 800);
    await t.pilihKeberangkatan(TGL, /LMB-PGA/, new RegExp(DATA.jadwalA));
    const sisa = await t.sisaBebas();
    const blok = t.form.getByText(/Sisa bebas/i).first().locator('xpath=ancestor::*[self::section or self::div][2]');
    await n.sorot(blok.or(t.form).first(), 2_500);
    await t.tutup();
    const ambil = (g: string) => {
      const isi = sisa[g] ?? {};
      const k = Object.keys(isi).find((x) => x.toUpperCase().startsWith(DATA.kelas.toUpperCase()));
      return k === undefined ? undefined : (isi[k] ?? 0);
    };
    return { Retail: ambil('Retail'), Mitra: ambil('Mitra'), Korporasi: ambil('Korporasi') };
  };
  const tabelAlokasi = (d: DetailKeberangkatanPage) => d.inputMitra(DATA.kelas).locator('xpath=ancestor::table[1]');

  const dampak = async (t: Tahap) => {
    const s = await sisaTransfer();
    const harap = t === 'tambah' ? { Retail: retailAwal - 5, Mitra: 2, Korporasi: 3 } : t === 'ubah' ? { Retail: retailAwal - 7, Mitra: 4, Korporasi: 3 } : awal;
    await n.langkah(`✅ Sisa bebas ${DATA.kelas} di Transfer Kuota: Retail ${s.Retail}, Mitra ${s.Mitra ?? '–'}, Korporasi ${s.Korporasi ?? '–'}`, 2_500);
    expect(s, `sisa bebas Transfer Kuota (${t})`).toEqual(harap);
    return [`Dampak ${t} ke Transfer Kuota (Retail ${s.Retail} · Mitra ${s.Mitra ?? 0} · Korporasi ${s.Korporasi ?? 0}) ✅`];
  };

  await rekamAlur(n, {
    judul: 'Alokasi Penumpang',
    mulai: '/capacity-departures',
    dampakSingkat: 'sisa bebas di Transfer Kuota',
    label: { tambah: 'Isi alokasi', ubah: 'Ubah alokasi', hapus: 'Kembalikan ke jadwal' },
    catatan: `CMS ASDP (dev) · keberangkatan uji ${DATA.jadwalA} · ${DATA.tanggalUji} · kelas ${DATA.kelas} · dikembalikan ke jadwal di akhir`,
    async tambah() {
      await n.langkah(`Keberangkatan & Alokasi → ${DATA.tanggalUji} → ${DATA.jadwalA} → tab "Alokasi"`);
      const d = await bukaAlokasi(page);
      retailAwal = await d.nilai('Retail', DATA.kelas);
      test.skip(retailAwal < 7, `Retail ${DATA.kelas} kurang dari 7`);
      await n.sorot(tabelAlokasi(d), 1_800);
      awal = await sisaTransfer();
      expect(awal, 'sebelum video: belum ada alokasi Mitra/Korporasi').toEqual({ Retail: retailAwal, Mitra: 0, Korporasi: 0 });
      await n.langkah(`Kondisi awal: Retail ${retailAwal}, Mitra 0, Korporasi 0`, 1_500);
      const d2 = await bukaAlokasi(page);
      await n.langkah(`Isi Mitra 2 dan Korporasi 3 untuk kelas ${DATA.kelas} → Simpan`);
      await d2.isiMitra(DATA.kelas, '2');
      await d2.isiKorporasi(DATA.kelas, '3');
      await n.sorot(tabelAlokasi(d2), 1_800);
      await d2.simpanAlokasi();
      await tungguToast(n, d2, /Alokasi berhasil disimpan/);
      const d3 = await bukaAlokasi(page);
      expect(await d3.nilai('Retail', DATA.kelas)).toBe(retailAwal - 5);
      await n.langkah(`✅ Retail ${retailAwal} → ${retailAwal - 5}, label "Override"`);
      await n.sorot(tabelAlokasi(d3), 2_200);
    },
    async ubah() {
      const d = await bukaAlokasi(page);
      await n.langkah('Ubah Mitra 2 → 4 → Simpan');
      await d.isiMitra(DATA.kelas, '4');
      await n.sorot(tabelAlokasi(d), 1_500);
      await d.simpanAlokasi();
      await tungguToast(n, d, /Alokasi berhasil disimpan/);
      const d2 = await bukaAlokasi(page);
      expect(await d2.nilai('Retail', DATA.kelas)).toBe(retailAwal - 7);
      await n.langkah(`✅ Retail sekarang ${retailAwal - 7} (Mitra 4 + Korporasi 3)`);
      await n.sorot(tabelAlokasi(d2), 2_200);
    },
    async hapus() {
      const d = await bukaAlokasi(page);
      await n.langkah('"Kembalikan ke jadwal" → override Mitra & Korporasi dihapus');
      await d.pulihkanSemuaSubTab();
      const d2 = await bukaAlokasi(page);
      await expect(d2.inputMitra(DATA.kelas)).toHaveValue('0');
      await expect(d2.inputKorporasi(DATA.kelas)).toHaveValue('0');
      expect(await d2.nilai('Retail', DATA.kelas)).toBe(retailAwal);
      await n.langkah(`✅ Mitra 0, Korporasi 0, Retail kembali ${retailAwal}`);
      await n.sorot(tabelAlokasi(d2), 2_200);
    },
    dampak,
  });
});
