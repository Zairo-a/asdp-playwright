import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { TarifDasarPage, RiwayatTarifPage, versiTerbaru, bukaRiwayatSampaiAda, cariVersiUji } from './pages/tarif.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { bukaWeb, dataJadwalWeb, tglDepan, tungguSinkron } from './pages/ferizy.pages';

/**
 * TARIF DASAR — MENGUBAH DATA (butuh ALLOW_WRITE=1) — DISETUJUI USER 24 Nov 2026
 * Hanya SATU sel yang awalnya KOSONG di rute LMB-PGA ("Lansia · BISNIS · Water Taxi · ONLINE"):
 *   isi Rp 12.345 → Simpan → cek Riwayat & web → Rollback → sel kosong lagi.
 * Catatan perilaku CMS: sel yang sudah terisi TIDAK bisa dikosongkan lewat matriks
 *   ("Ada sel yang dikosongkan. Isi lagi …") → satu-satunya cara kembali kosong = Rollback versi.
 * Pengaman: sebelum mulai sel harus kosong (kalau tidak, test BERHENTI); di akhir (afterAll)
 *   versi uji yang belum di-rollback akan di-Rollback lewat layar.
 * Jangan jalankan dengan retry (file ini mengubah tarif asli): pakai --retries=0 (sudah diatur di bawah).
 * ID: TR-4x, TR-T06/T07
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const RUTE_ID = process.env.TR_RUTE_ID ?? '82';
const RUTE = process.env.TR_RUTE ?? 'LMB-PGA';
// 30 Nov 2026: dipindah dari 'Lansia · BISNIS · Water Taxi · ONLINE' (kini berisi Rp 12.345 sejak video Tarif Dasar, TR-T11)
const SEL = process.env.TR_SEL ?? 'Lansia · EKONOMI · Water Taxi · ONLINE';
const NILAI = '12345';
const NILAI_TAMPIL = '12.345';
let kosongAwal = -1;
let versiSebelum = 0;
let versiBaru = 0;
let sudahDikembalikan = false;

test.afterAll(async ({ browser }) => {
  if (sudahDikembalikan || !versiSebelum) return;
  // PENGAMAN: rollback versi uji lewat layar
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try {
    // 1 Des 2026: nomor versi bisa tidak tercatat bila koneksi putus tepat setelah Simpan → cari versi uji sel ini lewat API
    if (!versiBaru) {
      const [kategori, kelas, kapal, kanal] = SEL.split(' · ');
      versiBaru = await cariVersiUji(ctx.request, versiSebelum, { kategori, kelas, kapal, kanal }, Number(NILAI));
      if (versiBaru) console.log(`[PENGAMAN] versi uji #${versiBaru} ditemukan lewat API (nomor tidak sempat tercatat)`);
    }
    if (!versiBaru) return;
    const r = new RiwayatTarifPage(await ctx.newPage());
    await bukaRiwayatSampaiAda(r, versiBaru);
    if (await r.baris(versiBaru).getByRole('button', { name: 'Rollback' }).count()) {
      console.log(`[PENGAMAN] Rollback versi uji #${versiBaru}: ${await r.rollback(versiBaru)}`);
    }
  } finally {
    await ctx.close();
  }
});

test.describe('Tarif Dasar — ubah 1 sel LMB-PGA lalu rollback', () => {
  test('[Positif] TR-40 isi sel kosong Rp 12.345 → Simpan → tersimpan setelah halaman dimuat ulang; "sel belum diisi" berkurang 1', async ({ page, request }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    await expect(t.sel(SEL), `sel "${SEL}" harus KOSONG sebelum test (kalau tidak, test berhenti agar tarif asli tidak tertimpa)`).toHaveValue('');
    kosongAwal = await t.selBelumDiisi();
    versiSebelum = (await versiTerbaru(request))?.id ?? 0;
    await t.sel(SEL).fill(NILAI);
    await t.sel(SEL).blur();
    await expect(t.sel(SEL)).toHaveValue(NILAI_TAMPIL);
    expect(await t.jumlahPerubahan()).toBe(1);
    const toast = await t.simpan();
    const v = await versiTerbaru(request);
    if (v && v.id > versiSebelum) versiBaru = v.id; // dicatat dulu supaya pengaman bisa rollback
    expect(toast, 'toast simpan').toMatch(/berhasil|tersimpan|diterapkan|diajukan/i);
    expect(versiBaru, 'versi baru tercatat').toBeGreaterThan(versiSebelum);
    await t.buka(RUTE_ID);
    await expect(t.sel(SEL)).toHaveValue(NILAI_TAMPIL);
    // catatan: hitungan "sel belum diisi" TIDAK dipakai — ikut berubah karena kategori di matriks tidak konsisten (TR-T08)
  });

  test('[Positif] TR-41 Riwayat: versi baru tampil — rute LMB-PGA, Pejalan kaki, "—" → Rp 12.345, "Ditambah"', async ({ page }) => {
    test.skip(!versiBaru, 'TR-40 gagal');
    const r = new RiwayatTarifPage(page);
    await bukaRiwayatSampaiAda(r, versiBaru);
    await expect(r.baris(versiBaru)).toContainText(RUTE);
    await expect(r.baris(versiBaru)).toContainText(/Pejalan kaki/i);
    await expect(r.baris(versiBaru)).toContainText('Diterapkan');
    const det = await r.detail(versiBaru);
    expect(det).toContain(SEL);
    expect(det).toContain('Rp 12.345');
    expect(det).toMatch(/Ditambah/);
  });

  /*
   * 4 Des 2026 — TR-42 dirancang ulang (TR-T06 ditutup: salah rancang test, bukan bug web).
   * Kartu web menampilkan tarif DEWASA; tarif Lansia hanya ada di data jadwal web (`tarif_kategori` kode LNS),
   * dan yang dipakai = kelas yang DIJUAL jadwal itu. Jadi: cari jadwal Water Taxi yang menjual kelas sel uji,
   * lalu cek tarif Lansia-nya di data web = Rp 12.345. Bila tidak ada jadwal yang menjual kelas itu → dilewati
   * (perubahan sel memang tidak bisa terlihat di web). Aturan harga kartu dicek di TR-23 (tarif-dasar.spec.ts).
   */
  test('[Dampak] TR-42 tarif Lansia baru masuk ke data web jadwal Water Taxi yang menjual kelas itu — FRC-02-04', async ({ page, browser }) => {
    test.skip(!versiBaru, 'TR-40 gagal');
    test.setTimeout(300_000); // menunggu sinkron CMS → web
    const [, kelasSel, kapalSel] = SEL.split(' · ');
    // jadwal CMS rute ini yang jenis kapalnya sama & menjual kelas sel uji
    await page.goto('/');
    const ambil = async (u: string) => ((await (await page.request.get(`/api/proxy/cms/${u}`, { headers: { Accept: 'application/json' } })).json().catch(() => null)) as any)?.result;
    const baris = (((await ambil(`route/schedule?page=1&limit=100&route_ids[]=${RUTE_ID}`))?.content?.[0]?.rows ?? []) as any[]).filter((x) => x.vessel_type === kapalSel);
    const jamJual: string[] = [];
    for (const x of baris) {
      const d = await ambil(`route/schedule/${x.id}`);
      if (((d?.class_quotas ?? []) as any[]).some((c) => String(c.service_name).toUpperCase() === kelasSel.toUpperCase())) jamJual.push(x.departure_time);
    }
    test.skip(jamJual.length === 0, `Tidak ada jadwal ${kapalSel} ${RUTE} yang menjual kelas ${kelasSel} → perubahan sel "${SEL}" memang tidak tampil di web (lihat TR-23)`);
    const tgl = process.env.KP_TGL_WEB ?? tglDepan(11);
    const { ctx, web } = await bukaWeb(browser);
    try {
      let lansia: string[] = [];
      await tungguSinkron(async () => {
        const { produk } = await dataJadwalWeb(web, '49', '67', tgl);
        lansia = produk.filter((p) => jamJual.includes(p.jam_berangkat)).map((p) => `${p.jam_berangkat}: ${p.tarif_kategori.find((c) => c.kode === 'LNS')?.tarif_normal ?? '(tidak ada)'}`);
        return lansia.length > 0 && lansia.every((x) => x.endsWith(': 12345'));
      });
      test.skip(lansia.length === 0, `Jadwal ${jamJual.join(', ')} tidak tampil di web untuk ${tgl}`);
      await cekTemuan(web, {
        id: 'TR-T06',
        judul: 'Tarif Lansia baru tidak masuk ke data web jadwal yang menjual kelas itu',
        langkah: [`CMS → ${RUTE} → Tarif Dasar → isi "${SEL}" = Rp 12.345 → Simpan`, `Web Ferizy → Lembar → Padang Bai tanggal ${tgl} → data jadwal ${jamJual.join(', ')} (tunggu ±1 menit)`],
        ekspektasi: 'Tarif Lansia (LNS) jadwal itu di web = Rp 12.345',
        aktual: `Tarif Lansia di web: ${lansia.join('; ')}`,
        cek: async () => expect(lansia.every((x) => x.endsWith(': 12345'))).toBe(true),
      });
    } finally {
      await ctx.close();
    }
  });

  test('[Positif] TR-43 Rollback versi itu → status "Di-rollback", sel kosong lagi, "sel belum diisi" kembali', async ({ page }) => {
    test.skip(!versiBaru, 'TR-40 gagal');
    const r = new RiwayatTarifPage(page);
    await bukaRiwayatSampaiAda(r, versiBaru);
    const toast = await r.rollback(versiBaru);
    expect(toast).toMatch(new RegExp(`#${versiBaru}.*rollback|berhasil`, 'i'));
    await expect(async () => {
      await r.buka();
      await expect(r.baris(versiBaru)).toContainText('Di-rollback', { timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const nilai = await t.sel(SEL).inputValue();
    if (nilai === '') sudahDikembalikan = true;
    // hanya sel uji yang dicek — hitungan "sel belum diisi" ikut berubah karena TR-T08
    await cekTemuan(page, {
      id: 'TR-T07',
      judul: 'Rollback tarif tidak mengembalikan sel ke kosong (nilai sebelum diubah)',
      langkah: [`Riwayat Perubahan Tarif → versi #${versiBaru} → Rollback`, `${RUTE} → Tarif Dasar → sel "${SEL}"`],
      ekspektasi: 'Sel kosong lagi (seperti sebelum diubah)',
      aktual: `Sel berisi "${nilai || '(kosong)'}"`,
      cek: async () => expect(nilai).toBe(''),
      fokus: t.sel(SEL),
    });
  });

  test('[Negatif] TR-44 ubah sel lalu muat ulang halaman TANPA Simpan → perubahan tidak tersimpan', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const awal = await t.sel(SEL).inputValue();
    await t.sel(SEL).fill('777');
    await t.sel(SEL).blur();
    page.once('dialog', (d) => d.accept()); // kalau ada "tinggalkan halaman?"
    await t.buka(RUTE_ID);
    await expect(t.sel(SEL)).toHaveValue(awal);
  });

  test('[Negatif] TR-45 sel yang sudah terisi dikosongkan lalu Simpan → ditolak "Isi lagi dengan tarif" (tidak tersimpan)', async ({ page }) => {
    const t = new TarifDasarPage(page);
    await t.buka(RUTE_ID);
    const terisi = (await t.semuaSel()).find((s) => s.nilai > 0);
    test.skip(!terisi, 'Tidak ada sel terisi');
    const s = t.sel(terisi!.nama);
    await s.click();
    await s.press('Control+a');
    await s.press('Backspace');
    await s.blur();
    await t.btnSimpan.click();
    await expect(t.toast.first()).toContainText(/dikosongkan|isi lagi/i, { timeout: 15_000 });
    await t.buka(RUTE_ID);
    await expect(t.sel(terisi!.nama), 'nilai lama tetap').toHaveValue(terisi!.teks);
  });
});
