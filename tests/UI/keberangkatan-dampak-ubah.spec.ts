import { test, expect, type Browser } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { DATA, KeberangkatanListPage, cekTemuan } from './pages/kapasitas.pages';
import { bukaWeb, jadwalWeb, tglDepan, tungguSinkron, type Kartu } from './pages/ferizy.pages';

/**
 * DAMPAK Keberangkatan & Alokasi → WEB RESERVASI FERIZY (MENGUBAH DATA → butuh ALLOW_WRITE=1)
 *
 * Ditulis ulang 2 Des 2026: dulu dikunci saklar FERIZY_READY karena pencarian jadwal web belum siap.
 * Sekarang web sudah menampilkan jadwal (dipakai juga oleh test Rute RJ-70), tetapi HANYA ±3 bulan ke depan
 * → tanggal uji tanggal jauh (2 Mei 2027) tidak tampil di web. Karena itu test ini memakai tanggal H+80
 * (KA_TANGGAL_WEB untuk mengganti) dan pelabuhan LEMBAR (49) → PADANG BAI (67), jadwal LMB-PGA-2100 (21:00).
 *
 * Pengaman: test yang mengubah data DILEWATI bila keberangkatan uji sudah punya penjualan (sold > 0).
 * Status Online/Aktif dan kapasitas SELALU dikembalikan di blok finally.
 *
 *  KA-X10  jadwal di web = keberangkatan Aktif + Online di CMS (tanggal itu)
 *  KA-X11  Set Offline → hilang dari web; Online lagi → muncul lagi
 *  KA-X12  Nonaktifkan → hilang dari web; Aktifkan → muncul lagi
 *  KA-X13  kapasitas diturunkan → "tiket tersedia" di web ikut turun; dikembalikan
 */
test.describe.configure({ mode: 'serial' });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const TGL = process.env.KA_TANGGAL_WEB ?? tglDepan(80);
const ASAL = process.env.FERIZY_ASAL ?? '49'; // LEMBAR
const TUJUAN = process.env.FERIZY_TUJUAN ?? '67'; // PADANG BAI
const A = DATA.jadwalA; // LMB-PGA-2100
const JAM_A = (A.match(/-(\d{2})(\d{2})$/) ?? []).slice(1).join(':'); // "21:00"
const LANGKAH_WEB = `Web Ferizy → cari LEMBAR → PADANG BAI tanggal ${TGL} (tunggu ±1 menit sinkron)`;

/** Kartu jadwal di web untuk tanggal uji (tab pengunjung terpisah, tanpa sesi CMS). */
async function kartuWeb(browser: Browser): Promise<Kartu[]> {
  const { ctx, web } = await bukaWeb(browser);
  try { return await jadwalWeb(web, ASAL, TUJUAN, TGL); } finally { await ctx.close(); }
}
const adaJamA = (k: Kartu[]) => k.some((x) => x.jam === JAM_A);
/** Tunggu sampai jadwal A ada/tidak ada di web sesuai `harap` (maks ±1 menit). Kembalikan kondisi terakhir. */
async function tungguJamA(browser: Browser, harap: boolean) {
  let k: Kartu[] = [];
  await tungguSinkron(async () => adaJamA((k = await kartuWeb(browser))) === harap);
  return { ada: adaJamA(k), kartu: k };
}

/** Data keberangkatan A di tanggal uji dari API CMS (sold, status, sales.mode, is_active). */
async function dataA(page: import('@playwright/test').Page) {
  const r = await page.request.fetch(`/api/proxy/cms/capacity/departures?route_id=${DATA.ruteId}&date_from=${TGL}&date_to=${TGL}&per_page=50`, { headers: { Accept: 'application/json' } });
  const rows: any[] = ((await r.json().catch(() => null)) as any)?.result?.rows ?? [];
  return rows.find((x) => JSON.stringify(x.schedule ?? x).includes(A));
}

let siap = false; // web menampilkan jadwal A di tanggal uji & keberangkatan belum terjual
let alasanTidakSiap = '';

test.describe('Dampak Keberangkatan → web reservasi Ferizy', () => {
  test.beforeAll(async ({ browser }) => {
    const k = await kartuWeb(browser);
    if (!k.length) { alasanTidakSiap = `web tidak menampilkan jadwal LEMBAR → PADANG BAI pada ${TGL}`; return; }
    siap = true;
  });

  test('[Positif] KA-X10 jadwal di web = keberangkatan Aktif + Online di CMS (jumlah & jam)', async ({ page, browser }) => {
    test.skip(!siap, alasanTidakSiap);
    const list = new KeberangkatanListPage(page);
    await list.gotoTanggal(TGL);
    const r = await page.request.fetch(`/api/proxy/cms/capacity/departures?route_id=${DATA.ruteId}&date_from=${TGL}&date_to=${TGL}&per_page=50`, { headers: { Accept: 'application/json' } });
    const rows: any[] = ((await r.json().catch(() => null)) as any)?.result?.rows ?? [];
    const dijualCms = rows.filter((x) => x.is_active && x.sales?.mode === 'online');
    const jamCms = dijualCms.map((x) => String(JSON.stringify(x.schedule ?? '')).match(/-(\d{2})(\d{2})\b/)?.slice(1).join(':')).filter(Boolean).sort();
    const web = await kartuWeb(browser);
    const jamWeb = web.map((x) => x.jam).sort();
    console.log(`[INFO] KA-X10 ${TGL}: CMS Aktif+Online ${jamCms.length} (${jamCms.join(', ')}); web ${jamWeb.length} (${jamWeb.join(', ')})`);
    expect(web.length, 'web menampilkan jadwal').toBeGreaterThan(0);
    await cekTemuan(page, {
      id: 'KA-T07',
      judul: 'Jadwal yang dijual di web tidak sama dengan keberangkatan Aktif + Online di CMS',
      langkah: [`CMS → Keberangkatan & Alokasi → rute LMB-PGA tanggal ${TGL}: hitung keberangkatan Aktif + Online`, LANGKAH_WEB],
      ekspektasi: 'Jam jadwal di web sama persis dengan keberangkatan Aktif + Online di CMS',
      aktual: `CMS: ${jamCms.join(', ') || '(kosong)'} · web: ${jamWeb.join(', ') || '(kosong)'}`,
      cek: async () => expect(jamWeb).toEqual(jamCms),
    });
  });

  test('[Positif] KA-X11 Set Offline di CMS → hilang dari web; Online lagi → muncul lagi', async ({ page, browser }) => {
    test.skip(!siap, alasanTidakSiap);
    test.setTimeout(360_000);
    const d = await dataA(page);
    test.skip(!d, `keberangkatan ${A} tanggal ${TGL} tidak ditemukan di CMS`);
    test.skip(Number(d.sold ?? 0) > 0, `keberangkatan ${A} ${TGL} sudah terjual ${d.sold} tiket — tidak diubah`);
    expect(adaJamA(await kartuWeb(browser)), `jadwal ${JAM_A} tampil di web sebelum diubah`).toBe(true);
    const list = new KeberangkatanListPage(page);
    let offline: { ada: boolean } = { ada: true };
    try {
      await list.gotoTanggal(TGL);
      await list.setOnline(A, false, 'QA cek dampak web');
      offline = await tungguJamA(browser, false);
    } finally {
      await list.gotoTanggal(TGL);
      await list.setOnline(A, true);
    }
    const kembali = await tungguJamA(browser, true);
    await cekTemuan(page, {
      id: 'KA-T08',
      judul: 'Keberangkatan yang di-Set Offline di CMS masih dijual di web Ferizy',
      langkah: [`CMS → Keberangkatan & Alokasi → ${A} tanggal ${TGL} → Set Offline`, LANGKAH_WEB],
      ekspektasi: `Jadwal ${JAM_A} hilang dari web selama Offline, dan muncul lagi setelah Online`,
      aktual: `Selama Offline: ${offline.ada ? 'MASIH tampil' : 'hilang'}; setelah Online: ${kembali.ada ? 'tampil' : 'TIDAK tampil'}`,
      cek: async () => { expect(offline.ada).toBe(false); expect(kembali.ada).toBe(true); },
    });
  });

  test('[Positif] KA-X12 Nonaktifkan di CMS → hilang dari web; Aktifkan → muncul lagi', async ({ page, browser }) => {
    test.skip(!siap, alasanTidakSiap);
    test.setTimeout(360_000);
    const d = await dataA(page);
    test.skip(!d, `keberangkatan ${A} tanggal ${TGL} tidak ditemukan di CMS`);
    test.skip(Number(d.sold ?? 0) > 0, `keberangkatan ${A} ${TGL} sudah terjual ${d.sold} tiket — tidak diubah`);
    const list = new KeberangkatanListPage(page);
    let nonaktif: { ada: boolean } = { ada: true };
    try {
      await list.gotoTanggal(TGL);
      await list.setAktif(A, false, 'QA cek dampak web');
      nonaktif = await tungguJamA(browser, false);
    } finally {
      await list.gotoTanggal(TGL);
      await list.setAktif(A, true, 'QA restore');
    }
    const kembali = await tungguJamA(browser, true);
    await cekTemuan(page, {
      id: 'KA-T09',
      judul: 'Keberangkatan yang dinonaktifkan di CMS masih dijual di web Ferizy',
      langkah: [`CMS → Keberangkatan & Alokasi → ${A} tanggal ${TGL} → Nonaktifkan`, LANGKAH_WEB],
      ekspektasi: `Jadwal ${JAM_A} hilang dari web selama Nonaktif, dan muncul lagi setelah Aktif`,
      aktual: `Selama Nonaktif: ${nonaktif.ada ? 'MASIH tampil' : 'hilang'}; setelah Aktif: ${kembali.ada ? 'tampil' : 'TIDAK tampil'}`,
      cek: async () => { expect(nonaktif.ada).toBe(false); expect(kembali.ada).toBe(true); },
    });
  });

  test('[Edge] KA-X13 kapasitas diturunkan di CMS → "tiket tersedia" di web ikut turun; dikembalikan', async ({ page, browser }) => {
    test.skip(!siap, alasanTidakSiap);
    test.setTimeout(360_000);
    const d = await dataA(page);
    test.skip(!d, `keberangkatan ${A} tanggal ${TGL} tidak ditemukan di CMS`);
    test.skip(Number(d.sold ?? 0) > 0, `keberangkatan ${A} ${TGL} sudah terjual ${d.sold} tiket — tidak diubah`);
    const tersediaA = (k: Kartu[]) => k.find((x) => x.jam === JAM_A)?.tersedia ?? NaN;
    const awalWeb = tersediaA(await kartuWeb(browser));
    const list = new KeberangkatanListPage(page);
    await list.gotoTanggal(TGL);
    const det = await list.bukaDetail(A);
    const persenAwal = await det.persenKapasitas();
    const persenUji = Math.max(1, Math.floor(persenAwal / 2));
    let saatTurun = NaN;
    try {
      await det.simpanKapasitas(persenUji);
      await tungguSinkron(async () => (saatTurun = tersediaA(await kartuWeb(browser))) < awalWeb);
    } finally {
      await list.gotoTanggal(TGL);
      const d2 = await list.bukaDetail(A);
      if ((await d2.persenKapasitas()) !== persenAwal) await d2.simpanKapasitas(persenAwal);
    }
    console.log(`[INFO] KA-X13 kapasitas ${persenAwal}% → ${persenUji}%: tiket tersedia web ${awalWeb} → ${saatTurun}`);
    await cekTemuan(page, {
      id: 'KA-T10',
      judul: 'Kapasitas keberangkatan diturunkan di CMS, tetapi "tiket tersedia" di web tidak ikut turun',
      langkah: [`CMS → Keberangkatan & Alokasi → ${A} tanggal ${TGL} → Kapasitas Operasional ${persenAwal}% → ${persenUji}% → Simpan`, LANGKAH_WEB],
      ekspektasi: 'Angka "tiket tersedia" jadwal itu di web turun mengikuti kuota baru (lalu kapasitas dikembalikan)',
      aktual: `Tiket tersedia web: sebelum ${awalWeb}, setelah diturunkan ${saatTurun}`,
      cek: async () => expect(saatTurun).toBeLessThan(awalWeb),
    });
  });
});
