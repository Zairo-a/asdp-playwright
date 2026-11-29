import { test, expect } from '@playwright/test';
import { TarifDasarPage, RiwayatTarifPage, versiTerbaru, bukaRiwayatSampaiAda } from '../UI/pages/tarif.pages';
import { bukaWeb, jadwalWeb, tglDepan, tungguSinkron } from '../UI/pages/ferizy.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — TARIF DASAR (ALLOW_WRITE=1, project "video") — mengikuti izin user 24 Nov 2026 (TR-4x)
 * Hanya SATU sel yang awalnya KOSONG di rute LMB-PGA ("Lansia · BISNIS · Water Taxi · ONLINE"):
 *   Isi Rp 12.345 → Riwayat versi baru (+ web Ferizy, dicatat ✅/⚠️) → Ubah jadi Rp 13.000 → Riwayat
 *   → Rollback kedua versi (terbaru dulu) → sel kosong lagi.
 * Sel terisi tidak bisa dikosongkan lewat matriks → "hapus" = Rollback. PENGAMAN: sel harus kosong sebelum mulai
 * (kalau tidak, video berhenti); afterAll me-rollback versi uji yang belum di-rollback. ID: VID-TR-01
 */
const RUTE_ID = process.env.TR_RUTE_ID ?? '82';
const RUTE = process.env.TR_RUTE ?? 'LMB-PGA';
const SEL = process.env.TR_SEL ?? 'Lansia · BISNIS · Water Taxi · ONLINE';
const versi: number[] = [];
const diRollback = new Set<number>();

test.afterAll(async ({ browser }) => {
  const sisa = versi.filter((v) => !diRollback.has(v)).sort((a, b) => b - a);
  if (!sisa.length) return;
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try {
    const r = new RiwayatTarifPage(await ctx.newPage());
    for (const v of sisa) {
      await bukaRiwayatSampaiAda(r, v).catch(() => {});
      if (await r.baris(v).getByRole('button', { name: 'Rollback' }).count()) console.log(`[PENGAMAN] Rollback versi #${v}: ${await r.rollback(v)}`);
    }
  } finally { await ctx.close(); }
});
test.afterEach(async ({ page }) => { await simpanVideo(page, 'tarif-dasar-alur-positif'); });

test('[Video] VID-TR-01 Tarif Dasar: isi sel → Riwayat & web → ubah → Riwayat → rollback → sel kosong lagi', async ({ page, browser }) => {
  // DIKUNCI 29 Nov 2026: isi (#112) + ubah (#113) → rollback #113 membuat versi baru #114 → rollback #112 DITOLAK
  // ("rollback versi yang lebih baru terlebih dahulu") → sel tidak bisa kembali kosong. Jangan jalankan lagi
  // sebelum alurnya diubah (mis. tanpa langkah "ubah") dan sel uji sudah dibersihkan dev.
  test.skip(true, 'Dikunci: rollback 2 versi pada sel yang sama tidak bisa mengembalikan sel kosong (lihat VIDEO-ALUR-POSITIF.md)');
  test.setTimeout(20 * 60_000);
  const n = new Narasi(page, 'Tarif Dasar');
  const t = new TarifDasarPage(page);

  const simpanNilai = async (nilai: string, tampil: string) => {
    await t.buka(RUTE_ID);
    const sebelum = (await versiTerbaru(page.request))?.id ?? 0;
    await n.langkah(`Rute ${RUTE} → tab Pejalan Kaki → sel "${SEL}" diisi Rp ${tampil}`);
    await t.sel(SEL).scrollIntoViewIfNeeded();
    await t.sel(SEL).fill(nilai);
    await t.sel(SEL).blur();
    await expect(t.sel(SEL)).toHaveValue(tampil);
    await n.sorot(t.sel(SEL), 1_800);
    await n.langkah('Klik "Simpan (1 perubahan)" → isi catatan → konfirmasi');
    await n.sorot(t.btnSimpan, 1_200);
    const toast = await t.simpan('QA video alur positif');
    expect(toast).toMatch(/berhasil|tersimpan|diterapkan|diajukan/i);
    const v = (await versiTerbaru(page.request))?.id ?? 0;
    expect(v, 'versi baru tercatat').toBeGreaterThan(sebelum);
    versi.push(v);
    await t.buka(RUTE_ID);
    await expect(t.sel(SEL)).toHaveValue(tampil);
    await n.langkah(`✅ Setelah halaman dimuat ulang, sel tetap Rp ${tampil} (versi tarif #${v})`);
    await n.sorot(t.sel(SEL), 2_000);
    return v;
  };

  const riwayat = async (v: number, harap: RegExp, ket: string) => {
    const r = new RiwayatTarifPage(page);
    await n.langkah('Buka Riwayat Perubahan Tarif');
    await bukaRiwayatSampaiAda(r, v);
    await expect(r.baris(v)).toContainText(harap, { timeout: 60_000 });
    await n.langkah(`✅ Versi #${v}: ${ket}`);
    await n.sorot(r.baris(v), 2_200);
  };

  const dampak = async (tahap: Tahap) => {
    if (tahap === 'tambah') {
      await riwayat(versi[0], /Diterapkan/, `rute ${RUTE}, Pejalan kaki, status Diterapkan`);
      // web: harga "mulai dari" Water Taxi (dicatat apa adanya — lihat temuan TR-T06)
      const tgl = process.env.KP_TGL_WEB ?? tglDepan(11);
      await n.langkah(`Web Ferizy: Lembar → Padang Bai tanggal ${tgl}, kartu Water Taxi (tunggu sinkron ±1 menit)`);
      const { ctx, web } = await bukaWeb(browser);
      let harga: number[] = [];
      try {
        await tungguSinkron(async () => {
          harga = (await jadwalWeb(web, '49', '67', tgl)).filter((k) => k.jenis === 'Water Taxi').map((k) => k.harga);
          return harga.includes(12345);
        }).catch(() => false);
      } finally { await ctx.close(); }
      const ok = harga.includes(12345);
      await n.langkah(`${ok ? '✅' : '⚠️'} Harga Water Taxi di web: ${[...new Set(harga)].map((h) => 'Rp ' + h.toLocaleString('id-ID')).join(', ') || 'tidak ada jadwal'}${ok ? '' : ' (temuan TR-T06)'}`, 3_000);
      return ['Dampak isi ke Riwayat Perubahan Tarif ✅', `Dampak isi ke harga web ${ok ? '✅' : '⚠️ TR-T06'}`];
    }
    if (tahap === 'ubah') {
      await riwayat(versi[1], /Diterapkan/, 'perubahan Rp 12.345 → Rp 13.000 tercatat, status Diterapkan');
      return ['Dampak ubah ke Riwayat Perubahan Tarif ✅'];
    }
    await t.buka(RUTE_ID);
    await t.sel(SEL).scrollIntoViewIfNeeded();
    const nilai = await t.sel(SEL).inputValue();
    await n.langkah(`${nilai === '' ? '✅' : '⚠️'} Sel "${SEL}" ${nilai === '' ? 'kosong lagi seperti semula' : `berisi "${nilai}"`}`, 1_000);
    await n.sorot(t.sel(SEL), 2_200);
    expect(nilai, 'sel kembali kosong setelah rollback').toBe('');
    return ['Dampak rollback: sel kembali kosong ✅'];
  };

  await rekamAlur(n, {
    judul: 'Tarif Dasar',
    mulai: '/routes',
    dampakSingkat: 'Riwayat Perubahan Tarif & harga web',
    label: { tambah: 'Isi tarif', ubah: 'Ubah tarif', hapus: 'Rollback' },
    catatan: `CMS ASDP (dev) · hanya 1 sel kosong di rute ${RUTE} · dikembalikan (rollback) di akhir video`,
    async tambah() {
      await t.buka(RUTE_ID);
      await expect(t.sel(SEL), 'PENGAMAN: sel harus kosong sebelum video (tarif asli tidak boleh tertimpa)').toHaveValue('');
      await n.langkah(`Sel "${SEL}" masih kosong`);
      await t.sel(SEL).scrollIntoViewIfNeeded();
      await n.sorot(t.sel(SEL), 1_800);
      await simpanNilai('12345', '12.345');
    },
    async ubah() {
      await simpanNilai('13000', '13.000');
    },
    async hapus() {
      const r = new RiwayatTarifPage(page);
      for (const v of [...versi].sort((a, b) => b - a)) {
        await n.langkah(`Riwayat Perubahan Tarif → versi #${v} → "Rollback"`);
        await bukaRiwayatSampaiAda(r, v);
        await n.sorot(r.baris(v), 1_500);
        const toast = await r.rollback(v);
        expect(toast).toMatch(new RegExp(`#${v}.*rollback|berhasil`, 'i'));
        diRollback.add(v);
        await expect(async () => {
          await r.buka();
          await expect(r.baris(v)).toContainText('Di-rollback', { timeout: 3_000 });
        }).toPass({ timeout: 60_000 });
        await n.langkah(`✅ Versi #${v} berstatus "Di-rollback"`);
        await n.sorot(r.baris(v), 2_000);
      }
    },
    dampak,
  });
});
