import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { TransferPage, barisTransferAPI } from './pages/kuota.pages';
import { hariDepan } from './pages/aturan-harga.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';

/**
 * FKM — TRANSFER KUOTA — MENGUBAH DATA (butuh ALLOW_WRITE=1) — DISETUJUI USER 24 Nov 2026
 * Data uji: 1 pengajuan transfer LMB-PGA-1015 tanggal H+20, REGULER 1 kursi Retail → Mitra,
 *   alasan "QA automation …". Kebijakan butuh 2 level approval → TIDAK diterapkan otomatis.
 * Pengajuan langsung DIBATALKAN (tidak pernah Setujui/Tolak). Baris "Dibatalkan" tetap tercatat (tidak bisa dihapus).
 * afterAll = pengaman: pengajuan QA yang masih menunggu dibatalkan.
 * ID: TF-3x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
test.skip(process.env.ALLOW_PERMANEN !== '1', 'Pengajuan transfer TIDAK BISA DIHAPUS → set ALLOW_PERMANEN=1 untuk menjalankan (keputusan user 25 Nov)');

const RUTE = /LMB-PGA/;
const JADWAL = /LMB-PGA-1015/;
const TGL = hariDepan(20);
const ALASAN = `QA automation ${String(Date.now()).slice(-5)} - akan dibatalkan`;
let id = 0;
let kode = '';
let dibatalkan = false;
let sisaAwal: number | null = null;

const MENUNGGU = /pending|waiting|menunggu/i;

async function batalkan(page: Page, trfId: number) {
  await page.goto(`/capacity-transfers/${trfId}`);
  const btn = page.getByRole('button', { name: /^Batalkan( pengajuan)?$/i });
  await expect(btn).toBeVisible({ timeout: 30_000 });
  await btn.click();
  const dlg = page.getByRole('alertdialog').or(page.locator('[role=dialog]').filter({ hasText: /Batalkan/i })).first();
  if (await dlg.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true, () => false)) {
    const area = dlg.locator('textarea');
    if (await area.count()) await area.first().fill('QA automation - dibatalkan');
    await dlg.getByRole('button', { name: /^(Ya.*|Batalkan.*|Konfirmasi)$/i }).last().click();
  }
  const t = page.locator('[data-sonner-toast]').first();
  await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  return (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
}

test.afterAll(async ({ browser, playwright }) => {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  const sisa = (await barisTransferAPI(req)).filter((x) => String(x.reason ?? '').startsWith('QA automation') && MENUNGGU.test(String(x.status)));
  await req.dispose();
  if (!sisa.length) return;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try {
    const page = await ctx.newPage();
    for (const x of sisa) console.log(`[PENGAMAN] batalkan transfer QA ${x.code ?? x.id}: ${await batalkan(page, x.id)}`);
  } finally { await ctx.close(); }
});

test.describe('Transfer Kuota — ajukan lalu batalkan', () => {
  test('[Positif] TF-30 ajukan transfer QA (REGULER 1 kursi Retail → Mitra) → toast, kotak "Menunggu keputusan" +1, baris baru', async ({ page, request }) => {
    const t = new TransferPage(page);
    await t.goto();
    const menungguAwal = await t.angka('Menunggu keputusan');
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    sisaAwal = (await t.sisaBebas())['Retail']?.['REGULER'] ?? null;
    await t.pilihOpsi(t.kelas, /REGULER/);
    await t.pilihOpsi(t.dari, 'Retail');
    await t.pilihOpsi(t.ke, 'Mitra');
    await t.jumlah.fill('1');
    await t.alasan.fill(ALASAN);
    await t.btnPeriksa.click();
    const st = t.form.getByRole('status');
    await expect(st).toContainText('Kebijakan terpenuhi', { timeout: 15_000 });
    await expect(st, 'harus lewat approval (tidak langsung diterapkan)').toContainText(/[1-9] level approval/);
    const kirim: string[] = [];
    page.on('response', async (x) => {
      if (x.request().method() === 'POST' && /transfers/.test(x.url())) kirim.push(`${x.status()} ${x.url().replace(/^.*\/api\/proxy\//, '')} ${(await x.text().catch(() => '')).slice(0, 200)}`);
    });
    await t.fBtn('Ajukan').click();
    // 3 Des 2026: muncul konfirmasi "Simpan pengajuan transfer kuota?" berisi ringkasan item
    const konfirmasi = page.getByRole('alertdialog').or(page.locator('[role="dialog"]').filter({ hasText: 'Simpan pengajuan transfer kuota?' })).last();
    await expect(konfirmasi).toContainText('Simpan pengajuan transfer kuota?', { timeout: 10_000 });
    await expect(konfirmasi).toContainText(/REGULER.*Retail\s*→\s*Mitra\s*·\s*1/);
    await konfirmasi.getByRole('button', { name: 'Simpan', exact: true }).click();
    const toast = await t.teksToast();
    await page.waitForTimeout(1_500);
    console.log(`[INFO] TF-30 POST: ${kirim.join(' || ') || '(tidak ada POST transfers)'}`);
    const baru = (await barisTransferAPI(request)).find((x) => x.reason === ALASAN);
    if (baru) { id = baru.id; kode = baru.code ?? `#${baru.id}`; }
    expect(toast, `pesan: ${(await t.pesan()).join(' / ')}`).toMatch(/berhasil|diajukan|dikirim/i);
    expect(id, 'pengajuan baru tercatat').toBeGreaterThan(0);
    await t.goto();
    expect(await t.angka('Menunggu keputusan')).toBe(menungguAwal + 1);
    await expect(t.rows.filter({ hasText: kode })).toContainText('Menunggu');
  });

  test('[Positif] TF-31 detail: status Menunggu, item REGULER 1 kursi Retail → Mitra, audit log "Diajukan", alur approval', async ({ page }) => {
    test.skip(!id, 'TF-30 gagal');
    await page.goto(`/capacity-transfers/${id}`);
    await expect(page.getByRole('heading', { name: kode, level: 1 })).toBeVisible({ timeout: 30_000 });
    const main = page.locator('main:not(:has(main))');
    await expect(main).toContainText(/Menunggu/);
    await expect(main).toContainText('REGULER');
    await expect(main).toContainText(ALASAN);
    const audit = main.locator('table').filter({ hasText: 'Pengguna' }).last();
    await expect(audit).toContainText('Diajukan');
    await expect(main.getByRole('heading', { name: 'Alur approval' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Batalkan( pengajuan)?$/i })).toBeVisible();
    await buktiTC(page, 'TC-FKM-08-01'); // bagian pengajuan saja; approval butuh akun lain (tetap Blocked)
  });

  test('[Dampak] TF-32 sebelum disetujui, sisa bebas Retail REGULER di keberangkatan itu TIDAK berubah', async ({ page }) => {
    test.skip(!id || sisaAwal == null, 'TF-30 gagal');
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    const sekarang = (await t.sisaBebas())['Retail']?.['REGULER'] ?? null;
    await t.tutup();
    expect(sekarang).toBe(sisaAwal);
  });

  test('[Negatif] TF-33 transfer kedua dari kelompok asal yang masih menunggu → Periksa kebijakan menolak (tidak diajukan)', async ({ page }) => {
    test.skip(!id, 'TF-30 gagal');
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    await t.pilihOpsi(t.kelas, /REGULER/);
    await t.pilihOpsi(t.dari, 'Retail');
    await t.pilihOpsi(t.ke, 'Korporasi');
    await t.jumlah.fill('1');
    await t.alasan.fill('QA cek (tidak diajukan)');
    await t.btnPeriksa.click();
    const st = t.form.getByRole('status');
    await expect(st).toContainText(/Kebijakan (tidak )?terpenuhi/, { timeout: 15_000 });
    const teks = (await st.innerText()).replace(/\s+/g, ' ');
    await t.tutup();
    await cekTemuan(page, {
      id: 'TF-T03',
      judul: 'Transfer kedua dari kelompok asal yang masih punya pengajuan menunggu tidak ditolak oleh Periksa kebijakan',
      langkah: [`Ajukan transfer ${kode} (Retail → Mitra), status Menunggu`, 'Ajukan Transfer lagi, keberangkatan sama, Retail → Korporasi 1 kursi → Periksa kebijakan'],
      ekspektasi: 'Kebijakan tidak terpenuhi: "Kelompok asal masih punya transfer yang menunggu"',
      aktual: teks,
      cek: async () => expect(teks).toMatch(/tidak terpenuhi/i),
    });
  });

  test('[Positif] TF-34 Batalkan → status "Dibatalkan", audit log "Dibatalkan", kotak Menunggu kembali', async ({ page }) => {
    test.skip(!id, 'TF-30 gagal');
    const t = new TransferPage(page);
    await t.goto();
    const menunggu = await t.angka('Menunggu keputusan');
    const batal = await t.angka('Dibatalkan');
    const toast = await batalkan(page, id);
    expect(toast).toMatch(/berhasil|dibatalkan/i);
    dibatalkan = true;
    await page.goto(`/capacity-transfers/${id}`);
    const main = page.locator('main:not(:has(main))');
    await expect(main).toContainText('Dibatalkan', { timeout: 30_000 });
    await t.goto();
    expect(await t.angka('Menunggu keputusan')).toBe(menunggu - 1);
    expect(await t.angka('Dibatalkan')).toBe(batal + 1);
  });
});
