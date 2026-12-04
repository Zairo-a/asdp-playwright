import { test, expect, type Page, type Locator } from '@playwright/test';
import { labelTanggal } from '../UI/pages/aturan-harga.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 1 & 2 — PENAMBAHAN KUOTA (HANYA MELIHAT).
 * Kenapa hanya melihat: alur persetujuan maker-checker — pengajuan tidak bisa dibatalkan / dihapus dan pemohon tidak
 * boleh memutus pengajuannya sendiri, jadi pengajuan uji tidak bisa dibersihkan lagi.
 * PENGAMAN JARINGAN (sama dengan tests/UI/penambahan-kuota.spec.ts): POST ajukan & setujui/tolak DIBLOKIR.
 *  VID-KQ-01 daftar : tabel → filter status Menunggu → filter tanggal → detail pengajuan
 *  VID-KQ-02 wizard : Ajukan → pilih tanggal & jadwal → Kendaraan → Ringkasan → Kembali (isian tetap) → tutup tanpa mengajukan
 */
const ALASAN = 'maker-checker: pengajuan tidak bisa dibatalkan / dihapus, jadi tidak diajukan sungguhan';
const TGL_UJI = new Date(2027, 4, 2, 12);
const JADWAL_UJI = /LMB-PGA-1015/;
const main = (page: Page) => page.locator('main:not(:has(main))');
const dialog = (page: Page) => page.locator('[role="dialog"]:visible').last();
const barisTabel = (page: Page) => main(page).locator('table tbody tr').filter({ hasText: /PK-\d{4}-\d+/ });

async function blokirAksi(page: Page) {
  const dicoba: string[] = [];
  await page.route(/\/api\/proxy\/cms\/capacity\/(departures\/[^/]+\/\d+\/quota-increase$|quota-increase\/action)/, async (route) => {
    if (route.request().method() === 'POST') { dicoba.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  return dicoba;
}
async function buka(page: Page) {
  await page.goto('/capacity-quota-increase');
  await expect(main(page).getByRole('heading', { name: /Penambahan Kuota/i }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1_000);
}
async function daftarAPI(page: Page, qs = '') {
  const r = await page.request.fetch(`/api/proxy/cms/capacity/quota-increase?page=1&per_page=100${qs}`, { headers: { Accept: 'application/json' } });
  const j: any = await r.json().catch(() => null);
  return { rows: (j?.result?.rows ?? []) as any[], total: j?.result?.pagination?.total ?? (j?.result?.rows ?? []).length };
}

test.afterEach(async ({ page }) => { await simpanVideo(page, 'penambahan-kuota-alur-lihat'); });

test('[Video] VID-KQ-01 Penambahan Kuota: daftar → filter status & tanggal → detail pengajuan', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('penambahan-kuota-alur-1-daftar-detail');
  await blokirAksi(page);
  const n = new Narasi(page, 'Penambahan Kuota');
  const tabel: Babak = {
    judul: 'Daftar pengajuan',
    async jalan() {
      await buka(page);
      const api = await daftarAPI(page);
      await n.sorot(main(page).locator('table').first(), 2_200);
      await n.langkah(`✅ ${api.total} pengajuan: ID, keberangkatan, rincian, sisa fisik, status, pemohon`, 1_800);
      return `${api.total} pengajuan`;
    },
  };
  const status: Babak = {
    judul: 'Filter status "Menunggu"',
    async jalan() {
      await buka(page);
      const cb = main(page).getByRole('combobox').first();
      await n.sorot(cb, 800);
      await cb.click();
      await n.sorot(page.getByRole('listbox').or(page.locator('[role="option"]').first()).first(), 1_500);
      await page.getByRole('option', { name: 'Menunggu', exact: true }).click();
      await page.waitForTimeout(2_000);
      const api = await daftarAPI(page, '&status=pending');
      const teks = await barisTabel(page).allInnerTexts();
      expect(teks.every((t) => /Menunggu/.test(t)), 'semua baris Menunggu').toBe(true);
      expect(teks.length).toBe(api.total);
      await n.sorot(main(page).locator('table').first(), 1_800);
      await n.langkah(`✅ ${teks.length} pengajuan berstatus Menunggu (sama dengan data server)`, 1_800);
    },
  };
  const tanggal: Babak = {
    judul: 'Filter tanggal berangkat',
    async jalan() {
      await buka(page);
      const api = await daftarAPI(page);
      expect(api.rows.length, 'ada pengajuan').toBeGreaterThan(0);
      const tgl = api.rows[0].departure.date as string;
      const kotak = main(page).getByRole('textbox', { name: 'Tanggal berangkat' });
      await n.langkah(`Isi "Tanggal berangkat" = ${tgl}`);
      await kotak.fill(tgl);
      await page.waitForTimeout(2_000);
      const harap = api.rows.filter((x) => x.departure.date === tgl).length;
      await expect(barisTabel(page)).toHaveCount(harap);
      await n.sorot(main(page).locator('table').first(), 1_800);
      await n.langkah(`✅ ${harap} pengajuan untuk tanggal ${tgl}`, 1_500);
      await kotak.fill('');
    },
  };
  const detail: Babak = {
    judul: 'Detail pengajuan',
    async jalan() {
      await buka(page);
      const api = await daftarAPI(page);
      const r = api.rows[0];
      const id = main(page).getByRole('button', { name: r.code, exact: true });
      await n.sorot(id, 1_000);
      await n.langkah(`Klik ID "${r.code}"`);
      await id.click();
      const d = dialog(page);
      await expect(d.getByText(`Penambahan Kuota · ${r.code}`)).toBeVisible();
      await expect(d).toContainText(r.departure.schedule_code);
      await n.sorot(d, 3_000);
      await expect(d).toContainText(/Batas fisik saat diajukan/);
      await n.sorot(d.getByText(/Batas fisik saat diajukan/).first(), 1_500);
      await n.langkah(`✅ Detail: pemohon ${r.requested_by}, jadwal ${r.departure.schedule_code}, rincian & batas fisik`, 2_000);
      await page.keyboard.press('Escape');
      return r.code;
    },
  };
  await rekamBabak(n, 'Penambahan Kuota · Daftar & Detail', 'CMS ASDP (dev)', [tabel, status, tanggal, detail], { lihatSaja: ALASAN });
});

test('[Video] VID-KQ-02 Penambahan Kuota: wizard Ajukan maju-mundur → tutup tanpa mengajukan', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('penambahan-kuota-alur-2-wizard-ajukan');
  const dicoba = await blokirAksi(page);
  const n = new Narasi(page, 'Penambahan Kuota');
  let f: Locator = dialog(page);
  const langkah1: Babak = {
    judul: 'Langkah 1: tanggal & jadwal',
    async jalan() {
      await buka(page);
      const tombol = main(page).getByRole('button', { name: 'Ajukan', exact: true });
      await n.sorot(tombol, 800);
      await tombol.click();
      f = dialog(page);
      await expect(f.getByRole('heading', { name: 'Ajukan Penambahan Kuota' })).toBeVisible();
      await n.langkah('Pilih Tanggal berangkat 2 Mei 2027');
      await f.getByRole('button', { name: /Tanggal berangkat/ }).click();
      const pop = page.locator('[data-slot="popover-content"]').last();
      const target = pop.getByRole('button', { name: new RegExp(`(^| )${labelTanggal(TGL_UJI)}$`) });
      for (let i = 0; i < 30 && !(await target.isVisible()); i++) {
        await pop.getByRole('button', { name: 'Ke bulan berikutnya' }).click();
        await page.waitForTimeout(150);
      }
      await n.sorot(target, 800);
      await target.click();
      await page.waitForTimeout(800);
      await n.langkah('Pilih Jadwal LMB-PGA-1015');
      await f.getByRole('combobox', { name: 'Jadwal' }).click();
      await page.getByRole('option', { name: JADWAL_UJI }).first().click();
      await expect(f.getByText(/LMB-PGA-1015 \(10:15\) · .*2 Mei/).first()).toBeVisible({ timeout: 20_000 });
      await expect(f.locator('table').first()).toBeVisible({ timeout: 20_000 });
      await n.sorot(f.locator('table').first(), 2_200);
      await n.langkah('✅ Kuota per kelas keberangkatan tampil (sama dengan alokasi Keberangkatan)', 1_800);
    },
  };
  const langkah23: Babak = {
    judul: 'Langkah 2 Kendaraan → 3 Ringkasan',
    async jalan() {
      await n.langkah('Klik "Lanjut: Kendaraan"');
      await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
      await n.sorot(f, 2_000);
      await n.langkah('Klik "Lanjut: Ringkasan" → isi alasan');
      await f.getByRole('button', { name: /Lanjut: Ringkasan/ }).click();
      const alasan = f.getByRole('textbox', { name: /Alasan/ }).or(f.locator('textarea')).first();
      await alasan.fill('Video QA - tidak diajukan');
      await n.sorot(f, 2_000);
    },
  };
  const kembali: Babak = {
    judul: 'Kembali ke langkah 1 → isian tetap → tutup',
    async jalan() {
      await n.langkah('Klik "Kembali" dua kali');
      await f.getByRole('button', { name: /^Kembali$/ }).click();
      await f.getByRole('button', { name: /^Kembali$/ }).click();
      await expect(f.getByRole('combobox', { name: 'Jadwal' })).toContainText(/LMB-PGA-1015/);
      await n.sorot(f.getByRole('combobox', { name: 'Jadwal' }), 1_500);
      await n.langkah('✅ Tanggal & jadwal masih terisi · tutup tanpa mengajukan');
      await f.getByRole('button', { name: /^Batal$/ }).or(f.getByRole('button', { name: 'Close', exact: true })).first().click();
      const ya = page.getByRole('button', { name: /^Ya, (batalkan|tutup|buang)/i });
      if (await ya.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) { await n.sorot(ya, 1_000); await ya.click(); }
      await expect(f).toBeHidden();
      expect(dicoba, 'tidak ada pengajuan terkirim').toEqual([]);
      await n.langkah('✅ Form tertutup, tidak ada pengajuan baru', 1_800);
    },
  };
  await rekamBabak(n, 'Penambahan Kuota · Wizard Ajukan', 'CMS ASDP (dev)', [langkah1, langkah23, kembali], { lihatSaja: ALASAN });
});
