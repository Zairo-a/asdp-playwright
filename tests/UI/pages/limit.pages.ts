import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { fetchUlang } from './jaringan';

/* ------------------------------------------------------------------ */
/* LIMIT TRANSAKSI /capacity-limits — tanpa toolbar standar (tidak ada cari/filter/export)      */
/*   Kolom: Kode | Nama | Prioritas | Kategori pelanggan | Channel | Merchant | Outlet |           */
/*          Maks pending | Maks / rentang | Maks outstanding | Status | Aksi                       */
/*   Klik kode = Ubah; tombol "Hapus aturan <kode>" = Hapus. Simpan → konfirmasi "Simpan Aturan Limit?" */
/*   API: /api/proxy/cms/capacity/customer-limits (+ /action {action:'delete', ids:[kode]})       */
/*   AMAN: aturan QA SELALU "Aturan aktif" OFF (aturan aktif langsung membatasi booking pelanggan).  */
/* ------------------------------------------------------------------ */

export class LimitPage {
  readonly main: Locator;
  readonly rows: Locator;
  readonly form: Locator;
  readonly toast: Locator;
  readonly konfirmasi: Locator;
  constructor(readonly page: Page) {
    this.main = page.locator('main:not(:has(main))');
    this.rows = this.main.locator('table').first().locator('tbody tr');
    this.form = page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible');
    this.toast = page.locator('[data-sonner-toast]');
    this.konfirmasi = page.getByRole('alertdialog');
  }
  async goto() {
    await this.page.goto('/capacity-limits');
    await expect(this.main.getByRole('heading', { name: 'Limit Transaksi', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(this.rows.first()).toBeVisible({ timeout: 30_000 });
    await this.page.waitForTimeout(800);
  }
  baris(kode: string) { return this.rows.filter({ has: this.page.getByRole('button', { name: kode, exact: true }) }); }
  async header() { return (await this.main.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi'); }
  f(nama: string) { return this.form.getByRole('textbox', { name: nama, exact: true }); }
  cb(nama: string) { return this.form.getByRole('combobox', { name: nama, exact: true }); }
  get aktif() { return this.form.getByRole('switch', { name: 'Aturan aktif' }); }
  async pesan() { return [...new Set((await this.form.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean))]; }
  async bukaTambah() {
    await this.main.getByRole('button', { name: 'Tambah aturan' }).click();
    await expect(this.form.getByRole('heading', { name: 'Tambah aturan limit' })).toBeVisible();
    await this.page.waitForTimeout(400);
  }
  async bukaUbah(kode: string) {
    await this.baris(kode).getByRole('button', { name: kode, exact: true }).click();
    await expect(this.form.getByRole('heading', { name: 'Ubah aturan limit' })).toBeVisible();
    await this.page.waitForTimeout(600);
  }
  async pilihOpsi(cb: Locator, opsi: string | RegExp) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    await this.page.getByRole('option', { name: opsi }).first().click();
    await this.page.waitForTimeout(300);
    if (await this.page.getByRole('option').first().isVisible().catch(() => false)) await this.page.keyboard.press('Escape'); // multi-select tetap terbuka
    await this.page.waitForTimeout(200);
  }
  async opsi(cb: Locator) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 10_000 });
    const o = (await this.page.getByRole('option').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(300);
    return o;
  }
  /** Simpan → konfirmasi "Simpan Aturan Limit?" → toast (atau pesan form). */
  async simpan() {
    const n = await this.toast.count();
    await this.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: 'Simpan', exact: true }).click();
    }
    const t = this.toast.nth(n);
    if (!(await t.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false))) return `Tidak ada toast; pesan form: "${(await this.pesan()).join(' / ')}"`;
    return (await t.innerText()).replace(/\s+/g, ' ').trim();
  }
  async tutup() {
    if (!(await this.form.isVisible())) return;
    await this.form.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
    const y = this.page.getByRole('button', { name: /^Ya, (Batalkan|tutup)$/i });
    if (await y.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await y.click();
    await expect(this.form).toBeHidden();
  }
}

const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
export async function limitAPI(request: APIRequestContext): Promise<any[]> {
  const r = await fetchUlang(request, '/api/proxy/cms/capacity/customer-limits?page=1&limit=100', { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.content?.[0]?.rows ?? j?.result?.rows ?? j?.result?.items ?? j?.result?.data ?? [];
}
export async function bersihkanLimitQA(request: APIRequestContext, awalan: string) {
  const ids = (await limitAPI(request)).map((x) => String(x.code ?? x.id)).filter((k) => k.startsWith(awalan));
  if (ids.length) await fetchUlang(request, '/api/proxy/cms/capacity/customer-limits/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids }) });
  return (await limitAPI(request)).filter((x) => String(x.code ?? x.id).startsWith(awalan)).length;
}
