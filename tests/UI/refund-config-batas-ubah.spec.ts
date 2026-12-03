import { test, expect, type Page, type APIRequestContext, type Locator } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain } from './pages/master-lain.pages';

/**
 * KONFIGURASI REFUND — BOUNDARY (BVA) · Phase 3 (QA-UPGRADE-PHASE-2.md §B.1) · butuh ALLOW_WRITE=1
 * Requirement: TC-FREF-01-03 "Persentase potongan 0% dan 100% diterima; 101% ditolak".
 * Aturan aplikasi teramati: "Persentase potongan 0 sampai 100", "Isi batas waktu dengan angka bulat 0 atau lebih".
 * Data uji: aturan QA NONAKTIF (lini Mitra Reduksi · touchpoint Kiosk · batas 78/79/0 jam).
 * Pembersihan HANYA menghapus id aturan yang muncul selama file ini berjalan (dibanding snapshot awal),
 * jadi aturan asli tidak mungkin ikut terhapus. ID: REF-B0x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
const OK = /berhasil|ditambahkan|disimpan/i;
let awal = new Set<string>();
let snapshotOk = false;
const BATAS_QA = ['78', '79', '80'];
/** Ciri aturan QA file ini: Mitra Reduksi + Kiosk + batas 78/79/80 jam. */
const ciriQA = (x: any) => {
  const s = JSON.stringify(x);
  return s.includes('Mitra Reduksi') && s.includes('Kiosk') && BATAS_QA.some((b) => new RegExp(`\\b${b}\\b`).test(s));
};

/** Daftar aturan; `null` bila respons tidak valid (bukan 200 / bentuk tidak dikenal). */
async function rcAPIAman(req: APIRequestContext): Promise<any[] | null> {
  const r = await req.fetch('/api/proxy/cms/refund-configs?page=1&limit=100', { headers: H });
  const rows = ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows;
  return r.status() === 200 && Array.isArray(rows) ? rows : null;
}
async function rcAPI(req: APIRequestContext): Promise<any[]> {
  return (await rcAPIAman(req)) ?? [];
}
async function sesi(playwright: any) {
  const u = test.info().project.use as any;
  return playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState }) as Promise<APIRequestContext>;
}
test.beforeAll(async ({ playwright }) => {
  const req = await sesi(playwright);
  let rows: any[] | null = null;
  try { rows = await rcAPIAman(req); } finally { await req.dispose(); }
  expect(rows, 'snapshot aturan awal terbaca (HTTP 200 + daftar)').not.toBeNull();
  awal = new Set(rows!.map((x) => String(x.id)));
  console.log(`[INFO] snapshot awal: ${awal.size} aturan, ${rows!.filter(ciriQA).length} berciri QA`);
  snapshotOk = true;
});
test.afterAll(async ({ playwright }) => {
  if (!snapshotOk) return; // tanpa snapshot valid JANGAN menghapus apa pun
  const req = await sesi(playwright);
  try {
    // dua syarat sekaligus: id baru (tidak ada di snapshot) DAN berciri aturan QA file ini
    const baru = (await rcAPI(req)).filter((x) => !awal.has(String(x.id)) && ciriQA(x));
    if (baru.length) {
      const r = await req.fetch('/api/proxy/cms/refund-configs/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: baru.map((x) => x.id) }) });
      console.log(`[PENGAMAN] hapus ${baru.length} aturan refund QA (batas): ${r.status()}`);
    }
    expect((await rcAPI(req)).filter((x) => !awal.has(String(x.id)) && ciriQA(x)), 'aturan QA tersisa').toHaveLength(0);
  } finally { await req.dispose(); }
});

const hal = (page: Page) => new MasterLain(page, '/refund-configs', 'Konfigurasi Refund');
async function buka(page: Page) {
  const p = hal(page);
  await page.goto('/refund-configs');
  await expect(p.main.getByRole('button', { name: 'Tambah aturan' })).toBeVisible({ timeout: 40_000 });
  return p;
}
async function pilih(page: Page, cb: Locator, opsi: RegExp) {
  await cb.click();
  await page.getByRole('option', { name: opsi }).click();
  if (await page.getByRole('option').count()) await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
}
/** Isi wizard sampai langkah 3 (persentase), aturan dibuat NONAKTIF. */
async function sampaiLangkah3(page: Page, batas: string) {
  const p = await buka(page);
  await p.main.getByRole('button', { name: 'Tambah aturan' }).click();
  const f = p.form;
  await expect(f.getByRole('heading', { name: 'Tambah aturan refund' })).toBeVisible();
  await f.getByRole('textbox', { name: 'Batas waktu minimal' }).fill(batas);
  await f.getByRole('button', { name: 'Berikutnya' }).click();
  await expect(f.getByText('2/3', { exact: true })).toBeVisible();
  await pilih(page, f.getByRole('combobox', { name: 'Lini bisnis' }), /^Mitra Reduksi$/);
  await pilih(page, f.getByRole('combobox', { name: 'Touchpoint penjualan' }), /^Kiosk$/);
  await f.getByRole('button', { name: 'Berikutnya' }).click();
  await expect(f.getByText('3/3', { exact: true })).toBeVisible();
  const sw = f.getByRole('switch', { name: /^Aktivasi/ });
  if ((await sw.getAttribute('aria-checked')) === 'true') await sw.click();
  await expect(sw, 'aturan QA harus NONAKTIF').toHaveAttribute('aria-checked', 'false');
  return p;
}
/** Nilai kolom "Persentase potongan" & "Aktivasi" untuk aturan QA dengan batas tertentu. */
async function barisQA(page: Page, batas: string) {
  const p = await buka(page);
  const kepala = (await p.main.locator('thead th').allInnerTexts()).map((x) => x.trim());
  const row = p.rows.filter({ hasText: 'Mitra Reduksi' }).filter({ hasText: 'Kiosk' }).filter({ hasText: new RegExp(`\\b${batas}\\b`) });
  await expect(row).toHaveCount(1, { timeout: 20_000 });
  const sel = (await row.locator('td').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  return { persen: sel[kepala.indexOf('Persentase potongan')], aktivasi: sel[kepala.indexOf('Aktivasi')] };
}

test('[Edge] REF-B01a persentase potongan 0% (batas bawah) → diterima, tersimpan 0, tetap Nonaktif (FREF-01-03)', async ({ page }) => {
  const p = await sampaiLangkah3(page, '78');
  await p.form.getByRole('textbox', { name: 'Persentase potongan' }).fill('0');
  expect(await p.simpan()).toMatch(OK);
  const r = await barisQA(page, '78');
  expect(r.persen).toMatch(/^0\s*%\s*·\s*kembali 100\s*%$/); // format sel: "0% · kembali 100%"
  expect(r.aktivasi).toMatch(/Nonaktif|Tidak aktif/i);
});

test('[Edge] REF-B01b persentase potongan 100% (batas atas) → diterima, tersimpan 100 (FREF-01-03)', async ({ page }) => {
  const p = await sampaiLangkah3(page, '79');
  await p.form.getByRole('textbox', { name: 'Persentase potongan' }).fill('100');
  expect(await p.simpan()).toMatch(OK);
  const r = await barisQA(page, '79');
  expect(r.persen).toMatch(/^100\s*%\s*·\s*kembali 0\s*%$/);
});

test('[Negatif] REF-B02 persentase -1 dan 101 (di luar batas) → ditolak, tidak sampai konfirmasi simpan (FREF-01-03)', async ({ page }) => {
  const jumlahAwal = (await rcAPI(page.request)).length;
  const p = await sampaiLangkah3(page, '80');
  const isian = p.form.getByRole('textbox', { name: 'Persentase potongan' });
  for (const v of ['-1', '101']) {
    await isian.fill(v);
    const terisi = await isian.inputValue();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    const konf = await p.konfirmasi.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false);
    if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
    console.log(`[INFO] REF-B02 isi ${v} → kolom "${terisi}", pesan: ${(await p.pesan()).join(' / ') || '-'}`);
    // "-1" boleh dibersihkan otomatis menjadi "1" oleh input (aman); yang tidak boleh: lolos ke konfirmasi dengan nilai di luar 0–100
    const diLuarBatas = Number(terisi.replace(',', '.')) < 0 || Number(terisi.replace(',', '.')) > 100;
    expect(konf && diLuarBatas, `nilai ${v} (terisi "${terisi}") lolos ke konfirmasi simpan`).toBe(false);
  }
  await p.tutup();
  expect((await rcAPI(page.request)).length, 'tidak ada aturan baru tersimpan').toBe(jumlahAwal);
});

test('[Edge] REF-B04 batas waktu 0 jam (batas bawah aturan "0 atau lebih") → bisa lanjut ke langkah 2', async ({ page }) => {
  const p = await buka(page);
  await p.main.getByRole('button', { name: 'Tambah aturan' }).click();
  const f = p.form;
  await f.getByRole('textbox', { name: 'Batas waktu minimal' }).fill('0');
  await f.getByRole('button', { name: 'Berikutnya' }).click();
  await expect(f.getByText('2/3', { exact: true })).toBeVisible();
  await p.tutup();
});
