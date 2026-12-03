import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { DATA, TemplateAlokasiPage, KeberangkatanListPage, templateAPI } from './pages/kapasitas.pages';

/**
 * TEMPLATE ALOKASI RUTE — Simpan (MENGUBAH DATA → butuh ALLOW_WRITE=1)
 * Aturan di layar (desain 27 Nov): "Berlaku langsung untuk keberangkatan rute ini yang belum di-override
 * (dibulatkan ke bawah)" & "Override di tab Alokasi sebuah keberangkatan tetap diutamakan".
 * Disetujui Angga 27 Nov: boleh Simpan template rute uji asal DIKEMBALIKAN di test yang sama.
 *  - Perubahan dibuat sekecil mungkin: Mitra kelas uji = awal + 1%.
 *  - Nilai awal dicatat via API sebelum test; finally + afterAll mengembalikan & memeriksa API = awal.
 *  - Override buatan di keberangkatan tanggal uji (jauh, tanpa penjualan) dikembalikan ke jadwal.
 * ID: TA-1x
 */

test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
test.describe.configure({ mode: 'serial' });

let awalAPI: Awaited<ReturnType<typeof templateAPI>>;
let awalMitra = '';

/** Kembalikan Mitra kelas uji ke nilai awal (UI), lalu pastikan API = kondisi awal. */
async function pulihkanTemplate(tpl: TemplateAlokasiPage, request: import('@playwright/test').APIRequestContext) {
  if (JSON.stringify((await templateAPI(request)).pax) === JSON.stringify(awalAPI.pax)) return;
  await tpl.buka(DATA.rute);
  await tpl.isiPersen('Mitra', DATA.kelas, awalMitra);
  await tpl.simpanTpl();
  await expect.poll(async () => (await templateAPI(request)).pax, { timeout: 20_000 }).toEqual(awalAPI.pax);
}

test.beforeAll(async ({ browser, request }) => {
  awalAPI = await templateAPI(request);
  const page = await browser.newPage({ storageState: 'auth.json' });
  const tpl = new TemplateAlokasiPage(page);
  await tpl.buka(DATA.rute);
  awalMitra = await tpl.persen('Mitra', DATA.kelas).inputValue();
  await page.close();
});

test.afterAll(async ({ browser, request }) => {
  if (!awalAPI) return;
  const page = await browser.newPage({ storageState: 'auth.json' });
  try { await pulihkanTemplate(new TemplateAlokasiPage(page), request); } finally { await page.close(); }
});

test.describe('Template Alokasi Rute — simpan & dampak', () => {
  test('[Positif] TA-10 Simpan Mitra +1% → toast sukses; nilai bertahan setelah halaman dibuka ulang & sama dengan API', async ({ page, request }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const baru = String(Number(awalMitra.replace(',', '.')) + 1);
    try {
      await tpl.isiPersen('Mitra', DATA.kelas, baru);
      await tpl.simpanTpl();
      await tpl.buka(DATA.rute);
      await expect(tpl.persen('Mitra', DATA.kelas)).toHaveValue(baru);
      expect((await templateAPI(request)).pax).not.toEqual(awalAPI.pax);
    } finally {
      await pulihkanTemplate(tpl, request);
    }
  });

  test('[Dampak] TA-11 Simpan template → keberangkatan TANPA override ikut berubah (dibulatkan ke bawah); keberangkatan DENGAN override tetap', async ({ page, request }) => {
    test.setTimeout(300_000);
    const list = new KeberangkatanListPage(page);
    const pct = Number(awalMitra.replace(',', '.')) + 1;

    // B = keberangkatan tanpa override (harus "mengikuti" template)
    await list.gotoTanggal(DATA.tanggalUji);
    let b = await list.bukaDetail(DATA.jadwalB);
    await b.bukaTab('Alokasi');
    test.skip(await b.labelOverride.isVisible(), `${DATA.jadwalB} ${DATA.tanggalUji} sudah di-override orang lain — tidak disentuh`);
    const urlB = page.url();
    const kuotaB = await b.kuotaKelas(DATA.kelas);
    const mitraAwalB = await b.nilai('Mitra', DATA.kelas);

    // A = keberangkatan yang di-override (Mitra = 1 kursi)
    await list.gotoTanggal(DATA.tanggalUji);
    const a = await list.bukaDetail(DATA.jadwalA);
    await a.bukaTab('Alokasi');
    const urlA = page.url();
    const tpl = new TemplateAlokasiPage(page);
    try {
      await a.isiMitra(DATA.kelas, '1');
      await a.simpanAlokasi();
      await a.expectToast('Alokasi berhasil disimpan');

      await tpl.buka(DATA.rute);
      await tpl.isiPersen('Mitra', DATA.kelas, String(pct));
      await tpl.simpanTpl();

      const harapB = Math.floor((kuotaB * pct) / 100);
      console.log(`TA-11: kuota ${DATA.kelas} ${DATA.jadwalB} = ${kuotaB}; Mitra awal ${mitraAwalB}; template ${pct}% → harap ${harapB}`);
      expect(harapB, 'perubahan 1% harus terlihat (minimal beda 1 kursi) agar test bermakna').not.toBe(mitraAwalB);
      await expect.poll(async () => {
        await page.goto(urlB);
        await b.tungguTermuat();
        await b.bukaTab('Alokasi');
        return b.nilai('Mitra', DATA.kelas);
      }, { timeout: 60_000, message: `Mitra ${DATA.kelas} di ${DATA.jadwalB} = floor(${kuotaB} × ${pct}%) = ${harapB}` }).toBe(harapB);

      await page.goto(urlA);
      await a.tungguTermuat();
      await a.bukaTab('Alokasi');
      expect(await a.nilai('Mitra', DATA.kelas), 'override di keberangkatan A tetap diutamakan').toBe(1);
    } finally {
      await pulihkanTemplate(tpl, request);
      await page.goto(urlA);
      await a.tungguTermuat();
      await a.bukaTab('Alokasi');
      await a.pulihkanSemuaSubTab();
    }
    // setelah template dikembalikan, B kembali ke nilai awal
    await expect.poll(async () => {
      await page.goto(urlB);
      await b.tungguTermuat();
      await b.bukaTab('Alokasi');
      return b.nilai('Mitra', DATA.kelas);
    }, { timeout: 60_000 }).toBe(mitraAwalB);
  });
});
