import { test, expect } from '@playwright/test';
import { DATA, TemplateAlokasiPage, KeberangkatanListPage, templateAPI } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — TEMPLATE ALOKASI RUTE (ALLOW_WRITE=1, project "video") — pola TA-10/11 (teruji)
 * Template rute LMB-PGA, Mitra kelas REGULER: naikkan +1% → keberangkatan TANPA override (LMB-PGA-1800 · 2 Mei 2027)
 * ikut berubah = floor(kuota × %) → naikkan lagi +2% → ikut berubah → kembalikan ke nilai awal → kembali.
 * Nilai awal dicatat via API; afterAll mengembalikan & memastikan API = awal. Keberangkatan B yang sudah di-override
 * orang lain → video dilewati (tidak disentuh). ID: VID-TA-01
 */
let awalAPI: Awaited<ReturnType<typeof templateAPI>>;
let awalMitra = '';
let kuotaB = 0;
let mitraAwalB = 0;

test.beforeAll(async ({ browser, request }) => {
  awalAPI = await templateAPI(request);
  const page = await browser.newPage({ storageState: 'auth.json', baseURL: (test.info().project.use as any).baseURL });
  const tpl = new TemplateAlokasiPage(page);
  await tpl.buka(DATA.rute);
  awalMitra = await tpl.persen('Mitra', DATA.kelas).inputValue();
  await page.close();
});
test.afterAll(async ({ browser, request }) => {
  if (!awalAPI || JSON.stringify((await templateAPI(request)).pax) === JSON.stringify(awalAPI.pax)) return;
  const page = await browser.newPage({ storageState: 'auth.json', baseURL: (test.info().project.use as any).baseURL });
  try {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    await tpl.isiPersen('Mitra', DATA.kelas, awalMitra);
    await tpl.simpanTpl();
    console.log('[PENGAMAN] template alokasi dikembalikan ke nilai awal');
  } finally { await page.close(); }
});
test.afterEach(async ({ page }) => { await simpanVideo(page, 'template-alokasi-alur-positif'); });

test(`[Video] VID-TA-01 Template Alokasi ${DATA.rute}: Mitra ${DATA.kelas} naik → keberangkatan tanpa override ikut → kembalikan`, async ({ page, request }) => {
  test.setTimeout(20 * 60_000);
  const n = new Narasi(page, 'Template Alokasi Rute');
  const tpl = new TemplateAlokasiPage(page);
  const awal = Number(awalMitra.replace(',', '.'));
  const persenTahap: Record<Tahap, number> = { tambah: awal + 1, ubah: awal + 2, hapus: awal };

  const bukaB = async () => {
    const list = new KeberangkatanListPage(page);
    await list.gotoTanggal(DATA.tanggalUji);
    const b = await list.bukaDetail(DATA.jadwalB);
    await b.bukaTab('Alokasi');
    return b;
  };
  const simpanPersen = async (nilai: number | string) => {
    await tpl.buka(DATA.rute);
    await n.langkah(`Template Alokasi Rute → ${DATA.rute} → Mitra ${DATA.kelas}: ${String(nilai).replace('.', ',')}% → Simpan`);
    await tpl.isiPersen('Mitra', DATA.kelas, String(nilai));
    await n.sorot(tpl.persen('Mitra', DATA.kelas), 1_500);
    await tpl.simpanTpl();
    await n.sorot(tpl.toast.first(), 1_200);
    await tpl.buka(DATA.rute);
    await expect(tpl.persen('Mitra', DATA.kelas)).toHaveValue(String(nilai));
    await n.langkah(`✅ Template tersimpan: Mitra ${DATA.kelas} ${String(nilai).replace('.', ',')}%`);
    await n.sorot(tpl.tabelTemplate, 2_000);
  };

  const dampak = async (t: Tahap) => {
    const pct = persenTahap[t];
    const harap = t === 'hapus' ? mitraAwalB : Math.floor((kuotaB * pct) / 100);
    await n.langkah(`Buka keberangkatan TANPA override ${DATA.jadwalB} · ${DATA.tanggalUji} → tab Alokasi`);
    let b = await bukaB();
    let nilai = -1;
    await expect.poll(async () => { b = await bukaB(); return (nilai = await b.nilai('Mitra', DATA.kelas)); }, { timeout: 60_000 }).toBe(harap);
    await n.langkah(`✅ Mitra ${DATA.kelas} = ${nilai} (kuota ${kuotaB} × ${String(pct).replace('.', ',')}%, dibulatkan ke bawah)`, 1_000);
    await n.sorot(b.inputMitra(DATA.kelas).locator('xpath=ancestor::table[1]'), 2_500);
    return [`Dampak ${t} ke keberangkatan ${DATA.jadwalB}: Mitra ${nilai} ✅`];
  };

  await rekamAlur(n, {
    judul: 'Template Alokasi Rute',
    mulai: '/capacity-templates',
    dampakSingkat: `keberangkatan tanpa override ${DATA.jadwalB}`,
    label: { tambah: 'Naikkan Mitra +1%', ubah: 'Naikkan Mitra +2%', hapus: 'Kembalikan nilai awal' },
    catatan: `CMS ASDP (dev) · template rute ${DATA.rute}, Mitra ${DATA.kelas} awal ${awalMitra}% · dikembalikan di akhir`,
    async tambah() {
      const b = await bukaB();
      test.skip(await b.labelOverride.isVisible(), `${DATA.jadwalB} sudah di-override orang lain — tidak disentuh`);
      kuotaB = await b.kuotaKelas(DATA.kelas);
      mitraAwalB = await b.nilai('Mitra', DATA.kelas);
      await n.langkah(`Kondisi awal ${DATA.jadwalB}: kuota ${DATA.kelas} ${kuotaB}, Mitra ${mitraAwalB} (mengikuti template ${awalMitra}%)`);
      await n.sorot(b.labelJadwal, 1_500);
      await simpanPersen(persenTahap.tambah);
    },
    async ubah() { await simpanPersen(persenTahap.ubah); },
    async hapus() {
      await simpanPersen(awalMitra); // teks nilai awal persis seperti aslinya
      await expect.poll(async () => (await templateAPI(request)).pax, { timeout: 20_000 }).toEqual(awalAPI.pax);
    },
    dampak,
  });
});
