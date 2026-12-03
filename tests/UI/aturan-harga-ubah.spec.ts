import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { AturanHargaPage, hariDepan } from './pages/aturan-harga.pages';
import { RiwayatTarifPage } from './pages/tarif.pages';

/**
 * DISKON & DYNAMIC PRICE — UJI AKSI ATURAN HARGA (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 * Aturan harga TIDAK BISA DIHAPUS → user setuju 1 baris QA tertinggal per run (berstatus Ditolak).
 * Data uji: kode "QA_AH_<5 digit>", diskon 1% Tarif Dasar, Per rute LMB-PGA, berlaku H+60..H+61, prioritas Sangat Rendah.
 * Alur: Ajukan → Ubah saat menunggu (ditolak) → Tolak (alasan wajib) → Nonaktifkan bila tersedia.
 * "Setujui" TIDAK PERNAH diklik (harga tidak pernah berubah). afterAll = pengaman: pengajuan QA run ini yang masih
 *   Menunggu ditolak. QA_AH_X1 (eksplorasi 25 Nov) sengaja dibiarkan untuk dihapus dev.
 * ID: AH-4x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
// DIKUNCI 25 Nov: aplikasi menerapkan maker-checker → akun automation TIDAK BISA menolak pengajuannya sendiri,
//   sehingga aturan QA tertinggal "Menunggu". Jangan jalankan sampai ada akun checker kedua (QA_CHECKER_USER/PASS) + izin user.
test.skip(process.env.AH_CHECKER !== '1', 'Butuh akun checker kedua (maker-checker) — dikunci sampai ada keputusan user');

const U = String(Date.now()).slice(-5);
const KODE = `QA_AH_${U}`;
const NAMA = `QA aturan uji ${U} (ditolak otomatis)`;
const ALASAN = 'QA automation - aturan uji ditolak';
let diajukan = false;
let changeSet = 0;

const SISAKAN = 'QA_AH_X1'; // dibiarkan Menunggu untuk dihapus dev (keputusan user 25 Nov)

async function cariBaris(p: AturanHargaPage, kode = KODE) {
  await p.goto();
  await p.cari.fill(kode);
  await expect.poll(async () => (await p.rows.allInnerTexts()).join(' '), { timeout: 15_000 }).toContain(kode);
  await p.page.waitForTimeout(1_500); // tabel masih menyaring ulang setelah cari → tunggu tenang dulu
  return p.rows.filter({ hasText: kode }).first();
}
async function menu(p: AturanHargaPage, kode = KODE) {
  const r = await cariBaris(p, kode);
  const m = p.page.getByRole('menu');
  await expect(async () => {
    if (!(await m.isVisible())) await r.getByRole('button', { name: 'Buka menu' }).click();
    await expect(m).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  return (await m.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
}
async function tolak(page: Page, p: AturanHargaPage, kode = KODE) {
  const items = await menu(p, kode);
  if (!items.includes('Tolak')) { await page.keyboard.press('Escape'); return ''; }
  await page.getByRole('menuitem', { name: 'Tolak', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Tolak perubahan?' });
  await d.getByRole('textbox', { name: 'Alasan penolakan' }).fill(ALASAN);
  await d.getByRole('button', { name: 'Tolak', exact: true }).click();
  const t = p.toast.first();
  await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  return (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
}

/** PENGAMAN: semua aturan QA_AH_* (kecuali QA_AH_X1) yang masih Menunggu → ditolak. */
async function tolakSisaQA(browser: import('@playwright/test').Browser) {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try {
    const page = await ctx.newPage();
    const p = new AturanHargaPage(page);
    await p.goto();
    await p.cari.fill('QA_AH_');
    await page.waitForTimeout(2_500);
    const kode = (await p.rows.allInnerTexts()).filter((t) => /Menunggu/.test(t)).map((t) => t.match(/QA_AH_\w+/)?.[0]).filter((k): k is string => !!k && k !== SISAKAN);
    for (const k of kode) console.log(`[PENGAMAN] ${k} masih Menunggu → ditolak: ${await tolak(page, p, k)}`);
  } finally { await ctx.close(); }
}
test.beforeAll(async ({ browser }) => { test.setTimeout(300_000); await tolakSisaQA(browser); });
test.afterAll(async ({ browser }) => { test.setTimeout(300_000); if (diajukan) await tolakSisaQA(browser); });

test.describe('Aturan Harga — Ajukan → Ubah → Tolak → Nonaktifkan (tanpa Setujui)', () => {
  test('[Positif] AH-40 Simpan & ajukan aturan QA → toast, status Menunggu, tab Semua +1; menu Ubah/Setujui/Tolak', async ({ page }) => {
    const p = new AturanHargaPage(page);
    const respon: any[] = [];
    page.on('response', async (r) => {
      if (/\/tariff\/price-rules$/.test(r.url()) && r.request().method() === 'POST') respon.push(await r.json().catch(() => null));
    });
    await p.goto();
    const semua = await p.angkaTab('Semua');
    const diskon = await p.angkaTab('Diskon');
    await p.bukaTambah();
    await p.isiLangkah1({ kode: KODE, nama: NAMA, dari: hariDepan(60), sampai: hariDepan(61) });
    await p.berikutnya();
    await p.isiLangkah2({ nominal: '1' });
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Per rute/ }).click();
    await p.pilihOpsiForm(p.form.getByRole('combobox', { name: 'Rute' }), /LMB-PGA/);
    await p.berikutnya();
    await expect(p.langkah).toHaveText('4/4');
    const ring = p.form.getByRole('table');
    await expect(ring).toContainText(`${KODE} · ${NAMA}`);
    await expect(ring).toContainText('Diskon 1%');
    await expect(ring).toContainText('LEMBAR - PADANG BAI (LMB-PGA)');
    await p.fBtn('Simpan & ajukan').click();
    await expect(p.toast.filter({ hasText: 'Aturan diajukan dan menunggu persetujuan' }).first()).toBeVisible({ timeout: 15_000 });
    diajukan = true;
    await expect(p.form).toBeHidden();
    changeSet = respon.at(-1)?.result?.change_set_id ?? 0;
    const r = await cariBaris(p);
    await expect(r).toContainText('Menunggu');
    await expect(r).toContainText('LMB-PGA');
    await expect(r).toContainText('-1 %');
    await p.cari.fill('');
    await p.goto();
    expect(await p.angkaTab('Semua')).toBe(semua + 1);
    expect(await p.angkaTab('Diskon')).toBe(diskon + 1);
    expect(await menu(p)).toEqual(['Ubah', 'Setujui', 'Tolak']);
    await page.keyboard.press('Escape');
  });

  test('[Negatif] AH-41 Ubah saat masih Menunggu → ada peringatan, kode terkunci; Simpan & ajukan ditolak "masih punya pengajuan"; nama tidak berubah', async ({ page }) => {
    test.skip(!diajukan, 'AH-40 gagal');
    const p = new AturanHargaPage(page);
    await menu(p);
    await page.getByRole('menuitem', { name: 'Ubah', exact: true }).click();
    await expect(p.form.getByRole('heading', { name: 'Ubah Aturan Harga' })).toBeVisible();
    await expect(p.form.getByRole('note').first()).toContainText('masih punya perubahan yang menunggu persetujuan');
    await expect(p.kode).toBeDisabled();
    await expect(p.kode).toHaveValue(KODE);
    await p.nama.fill(`${NAMA} diubah`);
    for (let i = 0; i < 3; i++) await p.berikutnya();
    await expect(p.langkah).toHaveText('4/4');
    await p.fBtn('Simpan & ajukan').click();
    await expect(p.toast.filter({ hasText: 'masih punya pengajuan yang menunggu persetujuan' }).first()).toBeVisible({ timeout: 15_000 });
    await p.tutup();
    const r = await cariBaris(p);
    await expect(r).toContainText(NAMA);
    await expect(r).not.toContainText('diubah');
  });

  test('[Negatif] AH-42 Tolak tanpa alasan → wajib diisi, dialog tetap terbuka, status tetap Menunggu', async ({ page }) => {
    test.skip(!diajukan, 'AH-40 gagal');
    const p = new AturanHargaPage(page);
    await menu(p);
    await page.getByRole('menuitem', { name: 'Tolak', exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Tolak perubahan?' });
    await expect(d).toContainText('aturan tetap memakai nilai sebelumnya');
    await d.getByRole('button', { name: 'Tolak', exact: true }).click();
    await page.waitForTimeout(800);
    await expect(d).toBeVisible();
    await d.getByRole('button', { name: 'Kembali' }).click();
    await expect(d).toBeHidden();
    await expect(await cariBaris(p)).toContainText('Menunggu');
  });

  test('[Positif] AH-43 Tolak dengan alasan → toast; status bukan Menunggu lagi; menu Setujui/Tolak hilang', async ({ page }) => {
    test.skip(!diajukan, 'AH-40 gagal');
    const p = new AturanHargaPage(page);
    const toast = await tolak(page, p);
    expect(toast).toMatch(/ditolak|berhasil/i);
    const r = await cariBaris(p);
    await expect(r).not.toContainText('Menunggu');
    const status = (await r.locator('td').last().innerText().catch(() => '')) || (await r.innerText());
    const items = await menu(p);
    await page.keyboard.press('Escape');
    console.log(`[INFO] AH-43 setelah Tolak: baris "${(await r.innerText()).replace(/\s+/g, ' ')}" · menu ${items.join(' | ')}`);
    expect(items).not.toContain('Setujui');
    expect(items).not.toContain('Tolak');
    void status;
  });

  test('[Dampak] AH-44 Riwayat Perubahan Tarif: change set aturan QA tercatat dengan status Ditolak', async ({ page }) => {
    test.skip(!diajukan || !changeSet, 'AH-40 gagal / change set tidak diketahui');
    const r = new RiwayatTarifPage(page);
    await r.buka();
    const b = r.baris(changeSet);
    await expect(b).toBeVisible({ timeout: 15_000 });
    await expect(b).toContainText(/Ditolak/i);
    const det = await r.detail(changeSet);
    expect(det).toContain(KODE);
  });

  test('[Positif] AH-45 Nonaktifkan aturan QA (bila tersedia) → status Nonaktif; pengajuan baru yang muncul ditolak lagi', async ({ page }) => {
    test.skip(!diajukan, 'AH-40 gagal');
    const p = new AturanHargaPage(page);
    const items = await menu(p);
    const item = items.find((x) => /^Nonaktifkan$/.test(x));
    if (!item) { await page.keyboard.press('Escape'); test.skip(true, `Menu tidak punya Nonaktifkan: ${items.join(' | ')}`); }
    await page.getByRole('menuitem', { name: 'Nonaktifkan', exact: true }).click();
    const k = page.getByRole('alertdialog').or(page.getByRole('dialog')).last();
    if (await k.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      const area = k.getByRole('textbox');
      if (await area.count()) await area.first().fill('QA automation - nonaktifkan aturan uji');
      await k.getByRole('button', { name: /^(Nonaktifkan|Ya.*)$/ }).last().click();
    }
    const t = p.toast.first();
    await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const toast = (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
    const r = await cariBaris(p);
    const teks = (await r.innerText()).replace(/\s+/g, ' ');
    console.log(`[INFO] AH-45 Nonaktifkan → toast "${toast}" · baris "${teks}"`);
    if (/Menunggu/.test(teks)) console.log(`[INFO] AH-45 pengajuan nonaktif ditolak lagi: ${await tolak(page, p)}`);
    expect(toast).toMatch(/berhasil|nonaktif|diajukan/i);
  });
});
