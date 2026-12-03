import { test, expect, type Page, type APIRequestContext } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * TARIF FASE 3 — PERCOBAAN SIMPAN MARKUP / VOUCHER / PROMO lewat UI (butuh ALLOW_WRITE=1) — disetujui user 25 Nov 2026
 * Data uji: kode QAMK… / prefix voucher QAVC / promo "QA Promo …"; periode H+60..H+61, rute LMB-PGA,
 *   sales channel TIKETUX; voucher Aktivasi OFF. SEMUA dihapus lagi (afterAll via API + UI).
 * Temuan 25 Nov: simpan Markup & Voucher dari CMS → 403 Forbidden (halaman HTML Apache/WAF), padahal API menerima
 *   payload yang sama → kemungkinan WAF di depan dev memblokir permintaan dari browser. Dicatat MK-T02 / VC-T02.
 * JANGAN mengirim ulang payload lewat API untuk "mencari pemicu" — server memutus koneksi & bisa memblokir IP;
 *   percobaan 25 Nov sempat membuat 22 voucher QA (sudah dihapus).
 * ID: MK-2x, VC-2x, PR-3x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const X = String(Date.now()).slice(-4);
const MK = `QAMK${X}`;
const PRNAMA = `QA Promo ${X}`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const lbl = (d: Date) => `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
const main = (page: Page) => page.locator('main:not(:has(main))');
const form = (page: Page) => page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible');

async function rows(req: APIRequestContext, ep: string): Promise<any[]> {
  const g = await req.fetch(`/api/proxy/cms/${ep}?page=1&limit=100`, { headers: H });
  return ((await g.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const vc = (await rows(req, 'vouchers')).filter((x) => /^QAVC/.test(String(x.code ?? '')));
    if (vc.length) await req.fetch('/api/proxy/cms/vouchers/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: vc.map((x) => x.id ?? x.code) }) });
    const mk = (await rows(req, 'markups')).filter((x) => /^QAMK/.test(String(x.code ?? '')));
    if (mk.length) await req.fetch('/api/proxy/cms/markups/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: mk.map((x) => x.id ?? x.code) }) });
    const sisa = (await rows(req, 'vouchers')).filter((x) => /^QAVC/.test(String(x.code ?? ''))).length + (await rows(req, 'markups')).filter((x) => /^QAMK/.test(String(x.code ?? ''))).length;
    if (vc.length || mk.length) console.log(`[PENGAMAN] hapus ${vc.length} voucher & ${mk.length} markup QA; sisa ${sisa}`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

async function pilihRentang(page: Page, tombol: import('@playwright/test').Locator) {
  await tombol.click();
  const pop = page.locator('[data-slot="popover-content"]').last();
  // 2 Des 2026: dulu H+60..H+61 — gagal bila rentang melewati pergantian bulan (mis. 31 Jan → 1 Feb).
  // Sekarang tanggal 10 & 11 pada bulan ke-2 dari sekarang → selalu satu bulan, tetap ±2 bulan ke depan.
  const awalBulan = new Date(); awalBulan.setDate(1); awalBulan.setMonth(awalBulan.getMonth() + 2);
  for (const d of [new Date(awalBulan.getFullYear(), awalBulan.getMonth(), 10), new Date(awalBulan.getFullYear(), awalBulan.getMonth(), 11)]) {
    const t = pop.getByRole('button', { name: new RegExp(`(^| )${lbl(d)}$`) });
    for (let i = 0; i < 6 && !(await t.isVisible().catch(() => false)); i++) await pop.getByRole('button', { name: /berikutnya|Next/i }).first().click();
    await t.click();
    await page.waitForTimeout(300);
  }
}
/** Pilih opsi di combobox multi-select lalu tutup popover dengan klik di luar (Escape akan menutup form). */
async function pilihMulti(page: Page, cb: import('@playwright/test').Locator, opsi: RegExp, luar: import('@playwright/test').Locator) {
  await cb.click();
  await page.getByRole('option', { name: opsi }).first().click();
  await page.waitForTimeout(400);
  if (await page.getByRole('option').count()) await luar.click({ force: true });
  await page.waitForTimeout(300);
}
/** Klik Simpan → konfirmasi (opsional) → teks toast (+ status API POST). */
async function simpan(page: Page, tombol: import('@playwright/test').Locator, pola: RegExp) {
  const resp = page.waitForResponse((r) => pola.test(r.url()) && r.request().method() === 'POST', { timeout: 20_000 }).catch(() => null);
  await tombol.click();
  const k = page.getByRole('alertdialog');
  if (await k.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) await k.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
  const r = await resp;
  const t = page.locator('[data-sonner-toast]').first();
  await t.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  return { status: r?.status() ?? 0, toast: (await t.innerText().catch(() => '')).replace(/\s+/g, ' ') };
}

test('[Positif] MK-20 simpan markup QA (Rp 5.000, rute LMB-PGA, TIKETUX, H+60) dari CMS → tersimpan; lalu dihapus', async ({ page }) => {
  await page.goto('/markup');
  await expect(main(page).getByRole('button', { name: 'Tambah', exact: true })).toBeVisible({ timeout: 40_000 });
  await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
  await page.getByRole('dialog', { name: 'Template Mark Up' }).getByRole('button', { name: /^Rp 5\.000/ }).click();
  const f = form(page);
  await f.getByRole('textbox', { name: 'Kode Mark Up' }).fill(MK);
  await f.getByRole('textbox', { name: 'Nama Mark Up' }).fill(`QA Markup ${X}`);
  await pilihRentang(page, f.getByRole('button', { name: 'Tanggal Periode Mark Up' }));
  await f.getByRole('textbox', { name: 'Nama Mark Up' }).click();
  await f.getByRole('combobox', { name: 'Prioritas' }).click();
  await page.getByRole('option', { name: 'Sangat Rendah' }).click();
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('2/3', { exact: true })).toBeVisible();
  await f.getByRole('radiogroup', { name: 'Cakupan Mark Up' }).getByRole('radio', { name: /^Rute/ }).click();
  const luar = f.getByText('Cakupan Mark Up').first();
  await pilihMulti(page, f.getByRole('combobox').filter({ hasNotText: /sales channel|Semua layanan/i }).first(), /LMB-PGA/, luar);
  await pilihMulti(page, f.getByRole('combobox', { name: 'Sales Channel' }), /TIKETUX/, f.getByText('Sales Channel').first());
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('3/3', { exact: true })).toBeVisible();
  const h = await simpan(page, f.getByRole('button', { name: 'Simpan', exact: true }), /\/cms\/markups$/);
  await page.keyboard.press('Escape').catch(() => {});
  await cekTemuan(page, {
    id: 'MK-T02',
    judul: 'Simpan Markup dari CMS selalu gagal "Forbidden" (HTTP 403 dari server/WAF) [Blocked]',
    langkah: ['Markup → Tambah → template Rp 5.000', 'Isi kode, nama, periode, prioritas → Rute LMB-PGA, Sales Channel TIKETUX → Simpan'],
    ekspektasi: 'Markup tersimpan (toast berhasil)',
    aktual: `HTTP ${h.status}; toast "${h.toast}" (respons berupa halaman HTML Apache "403 Forbidden")`,
    cek: async () => expect(h.status).toBeLessThan(400),
  });
  if (h.status < 400) {
    expect((await rows(page.request, 'markups')).some((x) => x.code === MK)).toBe(true);
  }
});

test('[Positif] VC-20 simpan voucher QA (Diskon Rp 1.000, prefix QAVC, rute LMB-PGA, Aktivasi OFF) dari CMS → tersimpan; lalu dihapus', async ({ page }) => {
  await page.goto('/voucher');
  await expect(main(page).getByRole('button', { name: 'Tambah', exact: true })).toBeVisible({ timeout: 40_000 });
  await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
  await page.getByRole('dialog', { name: 'Template Voucher' }).getByRole('button', { name: /^Custom/ }).click();
  const f = form(page);
  await f.getByRole('textbox', { name: 'Nilai Voucher' }).fill('1000');
  await f.getByRole('textbox', { name: 'Prefix Kode Voucher' }).fill('QAVC');
  await pilihRentang(page, f.getByRole('button', { name: 'Periode Berangkat' }));
  await f.getByRole('textbox', { name: 'Keterangan' }).click();
  await f.getByRole('switch', { name: 'Aktivasi' }).click();
  await expect(f.getByRole('switch', { name: 'Aktivasi' })).toHaveAttribute('aria-checked', 'false');
  await f.getByRole('textbox', { name: 'Keterangan' }).fill('QA automation');
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('2/3', { exact: true })).toBeVisible();
  // 1 Des 2026: langkah 2 dirombak — radio "Cakupan Voucher" diganti combobox "Rute" (default "Semua rute")
  const radio = f.getByRole('radiogroup', { name: 'Cakupan Voucher' });
  if (await radio.count()) {
    await radio.getByRole('radio', { name: /^Rute/ }).click();
    await pilihMulti(page, f.getByRole('combobox').first(), /LMB-PGA/, f.getByText('Cakupan Voucher').first());
  } else {
    await pilihMulti(page, f.getByRole('combobox').filter({ hasText: /Semua rute|rute/i }).first(), /LMB-PGA/, f.getByText('Penumpang & Kendaraan').first());
  }
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('3/3', { exact: true })).toBeVisible();
  // 1 Des 2026: sakelar "Kirim Voucher" diganti pilihan Distribusi; pastikan "Kode biasa" (tidak dikirim/ditampilkan ke pelanggan)
  const kirim = f.getByRole('switch', { name: 'Kirim Voucher' });
  if (await kirim.count()) await expect(kirim).toHaveAttribute('aria-checked', 'false');
  else {
    const kodeBiasa = f.getByRole('radio', { name: /Kode biasa/ });
    if (!(await kodeBiasa.isChecked())) await kodeBiasa.click();
    await expect(kodeBiasa).toBeChecked();
  }
  const h = await simpan(page, f.getByRole('button', { name: 'Simpan', exact: true }), /\/cms\/vouchers$/);
  await page.keyboard.press('Escape').catch(() => {});
  await cekTemuan(page, {
    id: 'VC-T02',
    judul: 'Simpan Voucher dari CMS gagal (26 Nov: 403 Forbidden; 1 Des: 422 "Customers harus berisi sebuah array")',
    langkah: ['Voucher → Tambah → Custom Voucher', 'Nilai Rp 1.000, prefix QAVC, periode berangkat, Aktivasi OFF → Rute LMB-PGA → Simpan'],
    ekspektasi: 'Voucher tersimpan & kode dicetak',
    aktual: `HTTP ${h.status}; toast "${h.toast}"`,
    cek: async () => expect(h.status).toBeLessThan(400),
  });
});

test('[Positif] PR-30 simpan promo Umum QA (diskon 1%, rute LMB-PGA, TIKETUX, H+60) dari CMS → tersimpan; lalu dihapus lewat menu', async ({ page }) => {
  await page.goto('/promo');
  const m = main(page);
  await m.getByRole('tab', { name: 'Buat Baru' }).waitFor({ timeout: 40_000 });
  await m.getByRole('tab', { name: 'Buat Baru' }).click();
  await m.getByRole('button', { name: /^Umum/ }).first().click();
  await page.getByRole('dialog').last().getByRole('button', { name: /^Custom/ }).click();
  await m.getByRole('textbox', { name: 'Nilai Promo' }).fill('1');
  await m.getByRole('textbox', { name: 'Nama Promo' }).fill(PRNAMA);
  await pilihRentang(page, m.getByRole('button', { name: 'Periode Berangkat' }));
  await m.getByText('Kode Promo').first().click({ force: true });
  await m.getByRole('combobox', { name: 'Prioritas' }).click();
  await page.getByRole('option', { name: 'Sangat Rendah' }).click();
  await m.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(m.getByRole('radiogroup', { name: 'Cakupan Promo' })).toBeVisible();
  await m.getByRole('radiogroup', { name: 'Cakupan Promo' }).getByRole('radio', { name: /^Rute/ }).click();
  await pilihMulti(page, m.getByRole('combobox').filter({ hasNotText: /sales channel|Semua layanan|Semua Layout/i }).first(), /LMB-PGA/, m.getByText(/^Cakupan Promo/).first());
  await pilihMulti(page, m.getByRole('combobox', { name: 'Sales Channel' }), /TIKETUX/, m.getByText(/^Sales Channel/).first());
  await m.getByRole('button', { name: 'Selanjutnya' }).click();
  await page.waitForTimeout(1_500);
  const snap = (await m.innerText()).replace(/\s+/g, ' ');
  const sw = m.getByRole('switch', { name: /Aktif|Status|Aktivasi/ }).first();
  if (await sw.count() && (await sw.getAttribute('aria-checked')) === 'true') await sw.click();
  const h = await simpan(page, m.getByRole('button', { name: /^Simpan/ }).last(), /\/cms\//);
  console.log(`[INFO] PR-30 langkah 3: ${snap.slice(0, 200)} · simpan HTTP ${h.status} "${h.toast}"`);
  let dihapus = '';
  if (h.status && h.status < 400) {
    await page.goto('/promo');
    await m.getByRole('tab', { name: 'List Promo' }).click();
    const r = m.locator('tbody tr').filter({ hasText: PRNAMA });
    await expect(r).toHaveCount(1, { timeout: 20_000 });
    await r.getByRole('button', { name: 'Buka menu' }).click();
    await page.getByRole('menuitem', { name: /^Hapus/ }).click();
    const k = page.getByRole('alertdialog');
    if (await k.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await k.getByRole('button', { name: /^(Hapus|Ya.*)/ }).last().click();
    await expect(m.locator('tbody tr').filter({ hasText: PRNAMA })).toHaveCount(0, { timeout: 20_000 });
    dihapus = ' (lalu dihapus)';
  }
  await cekTemuan(page, {
    id: 'PR-T01',
    judul: 'Simpan Promo dari CMS selalu gagal "Forbidden" (HTTP 403 dari server/WAF) [Blocked]',
    langkah: ['Promo → Buat Baru → Umum → Custom Diskon', 'Diskon 1%, nama, periode, prioritas → Rute LMB-PGA, Sales Channel TIKETUX → Simpan'],
    ekspektasi: 'Promo tersimpan (toast berhasil)',
    aktual: `HTTP ${h.status}; toast "${h.toast}"${dihapus}`,
    cek: async () => expect(h.status).toBeLessThan(400),
  });
});
