import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { MasterDataPage } from './master-data.pages';

/* ------------------------------------------------------------------ */
/* TARIF FASE 2 — grup menu "Manajemen Tarif"                           */
/*   Pajak               /tariff-taxes             (Kode | Nama | Tarif Berlaku | Perlakuan | Negara | Versi | Status) */
/*   Komponen Tarif & COA /tariff-components       (Kode | Nama | Jenis | Cara Hitung | Pajak | COA | Segmen Pendapatan) */
/*   Grup Komponen       /tariff-component-groups  (Kode | Nama | Komponen (urutan hitung) | Status)            */
/* Rantai: Pajak → dipasang di Komponen → Komponen disusun di Grup (→ Price Plan, masih "coming soon").     */
/* Simpan form selalu memunculkan konfirmasi "Simpan …?" (alertdialog).                                     */
/* Menu baris: Ubah Data · Nonaktifkan/Aktifkan · Hapus Data. Hapus: konfirmasi "Hapus …?".                 */
/* API: /api/proxy/cms/tariff/{taxes|components|component-groups} (list: result.content[0].rows),           */
/*      hapus: POST …/action { action:'delete', ids }                                                        */
/* ------------------------------------------------------------------ */

export const unik = () => String(Date.now()).slice(-5);

class TarifMaster extends MasterDataPage {
  barisKode(kode: string) {
    return this.rows.filter({ has: this.page.getByText(kode, { exact: true }) });
  }
  async pesan() {
    const t = (await this.form.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    return [...new Set(t)];
  }
  async bukaTambah() {
    await this.btnTambah.click();
    await expect(this.form).toBeVisible();
    await this.page.waitForTimeout(500);
  }
  async bukaUbah(kode: string) {
    await this.barisKode(kode).first().getByRole('button', { name: 'Buka menu' }).click();
    await this.menu.getByRole('menuitem', { name: 'Ubah Data' }).click();
    await expect(this.form).toBeVisible();
    await this.page.waitForTimeout(800);
  }
  /** Klik Simpan form → konfirmasi "Simpan …?" (bila ada) → teks toast / pesan form. */
  async simpan(): Promise<string> {
    const n = await this.toast.count();
    await this.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
    }
    const t = this.toast.nth(n);
    if (!(await t.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false))) {
      return `Tidak ada toast; pesan form: "${(await this.pesan()).join(' / ')}"`;
    }
    return (await t.innerText()).replace(/\s+/g, ' ').trim();
  }
  async pilihOpsi(cb: Locator, opsi: string | RegExp, cari?: string) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    if (cari) {
      const inp = this.popover.last().locator('input').first();
      if (await inp.count()) await inp.fill(cari);
    }
    await this.page.getByRole('option', { name: opsi }).first().click();
    await this.page.waitForTimeout(300);
  }
  async opsi(cb: Locator) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 }).catch(() => {});
    const o = (await this.page.getByRole('option').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await expect(this.page.getByRole('option')).toHaveCount(0, { timeout: 3_000 }).catch(() => {});
    return o;
  }
  async menuBaris(kode: string) {
    await this.barisKode(kode).first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(this.menu).toBeVisible();
    return (await this.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
  }
  /** Menu baris → item → konfirmasi (opsional) → { dialog, toast }. */
  async aksiBaris(kode: string, item: 'Nonaktifkan' | 'Aktifkan' | 'Hapus Data') {
    await this.menuBaris(kode);
    await this.menu.getByRole('menuitem', { name: item, exact: true }).click();
    let dialog = '';
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      dialog = (await this.konfirmasi.innerText()).replace(/\s+/g, ' ').trim();
      await this.konfirmasi.getByRole('button', { name: /^(Hapus|Nonaktifkan|Aktifkan|Ya.*)$/ }).last().click();
    }
    const t = this.toast.first();
    await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    return { dialog, toast: (await t.innerText().catch(() => '')).replace(/\s+/g, ' ').trim() };
  }
  /** Tutup form tanpa menyimpan (konfirmasi "Ya, Batalkan" bila muncul). */
  async tutup() {
    if (!(await this.form.isVisible())) return;
    await this.form.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
    if (await this.konfirmasiBatal.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) {
      await this.konfirmasiBatal.getByRole('button', { name: /^Ya, Batalkan$/i }).click();
    }
    await expect(this.form).toBeHidden();
  }
  /** Kalender: pilih tanggal `d` (label tombol "Rabu, 25 November 2026"; hari ini diawali "Hari ini, "). */
  async pilihTanggal(tombol: Locator, d: Date) {
    const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const label = `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
    await tombol.click();
    const pop = this.popover.last();
    await expect(pop).toBeVisible();
    const target = pop.getByRole('button', { name: new RegExp(`(^| )${label}$`) });
    for (let i = 0; i < 24 && !(await target.isVisible()); i++) {
      await pop.getByRole('button', { name: 'Ke bulan berikutnya' }).click();
      await this.page.waitForTimeout(200);
    }
    await target.click();
    await this.page.waitForTimeout(600); // JANGAN Escape: popover menutup sendiri; Escape akan menutup form
  }
}

export class PajakPage extends TarifMaster {
  constructor(page: Page) { super(page, '/tariff-taxes', 'Pajak'); }
  get negara() { return this.form.getByRole('combobox', { name: 'Negara' }); }
  get kode() { return this.form.getByRole('textbox', { name: 'Kode pajak' }); }
  get nama() { return this.form.getByRole('textbox', { name: 'Nama pajak' }); }
  get tarif() { return this.form.getByRole('textbox', { name: 'Tarif awal (%)' }); }
  get berlakuDari() { return this.form.getByRole('button', { name: 'Berlaku dari' }).first(); }
  get aktif() { return this.form.getByRole('switch', { name: 'Aktif' }); }
  perlakuan(nama: 'Dipungut' | 'Dicatat saja') { return this.form.getByRole('radio', { name: new RegExp(`^${nama}`) }); }
  /** Tabel versi tarif di form Ubah. */
  get tabelVersi() { return this.form.locator('table').filter({ hasText: 'Berlaku dari' }); }
  async isi(d: { negara?: string; kode?: string; nama?: string; perlakuan?: 'Dipungut' | 'Dicatat saja'; tarif?: string; dari?: Date }) {
    if (d.negara) await this.pilihOpsi(this.negara, d.negara, d.negara.slice(0, 6));
    if (d.kode !== undefined) await this.kode.fill(d.kode);
    if (d.nama !== undefined) await this.nama.fill(d.nama);
    if (d.perlakuan) await this.perlakuan(d.perlakuan).click();
    if (d.tarif !== undefined) await this.tarif.fill(d.tarif);
    if (d.dari) await this.pilihTanggal(this.berlakuDari, d.dari);
  }
}

export class KomponenPage extends TarifMaster {
  constructor(page: Page) { super(page, '/tariff-components', 'Komponen Tarif & COA'); }
  get kode() { return this.form.getByRole('textbox', { name: 'Kode komponen' }); }
  get nama() { return this.form.getByRole('textbox', { name: 'Nama komponen' }); }
  get jenis() { return this.form.getByRole('combobox', { name: 'Jenis' }); }
  get satuan() { return this.form.getByRole('combobox', { name: 'Satuan nilai' }); }
  get nilai() { return this.form.getByRole('textbox', { name: 'Nilai' }); }
  get dikenakan() { return this.form.getByRole('combobox', { name: 'Dikenakan per' }); }
  get coa() { return this.form.getByRole('textbox', { name: 'Akun COA' }); }
  get segmen() { return this.form.getByRole('combobox', { name: 'Segmen pendapatan' }); }
  get diskon() { return this.form.getByRole('switch', { name: 'Bisa didiskon' }); }
  get status() { return this.form.getByRole('switch', { name: 'Status' }); }
  get barisPajak() { return this.form.getByRole('combobox', { name: 'Pajak dari Master Pajak' }); }
  /** Klik "Tambah pajak" sampai baris pajak baru benar-benar muncul (klik pertama kadang hilang saat form beranimasi). */
  async barisPajakBaru() {
    const n = await this.barisPajak.count();
    await expect(async () => {
      if ((await this.barisPajak.count()) === n) await this.form.getByRole('button', { name: 'Tambah pajak' }).click();
      await expect(this.barisPajak).toHaveCount(n + 1, { timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    return this.barisPajak.nth(n);
  }
  async tambahPajak(opsi: string | RegExp) {
    await this.pilihOpsi(await this.barisPajakBaru(), opsi);
  }
  async isi(d: { kode?: string; nama?: string; jenis?: string; satuan?: 'Rp' | '%'; nilai?: string; per?: RegExp; coa?: string; segmen?: string; pajak?: (string | RegExp)[] }) {
    if (d.kode !== undefined) await this.kode.fill(d.kode);
    if (d.nama !== undefined) await this.nama.fill(d.nama);
    if (d.jenis) await this.pilihOpsi(this.jenis, d.jenis);
    if (d.satuan) await this.pilihOpsi(this.satuan, d.satuan);
    if (d.nilai !== undefined) await this.nilai.fill(d.nilai);
    if (d.per) await this.pilihOpsi(this.dikenakan, d.per);
    for (const p of d.pajak ?? []) await this.tambahPajak(p);
    if (d.coa !== undefined) await this.coa.fill(d.coa);
    if (d.segmen) await this.pilihOpsi(this.segmen, d.segmen);
  }
}

export class GrupKomponenPage extends TarifMaster {
  constructor(page: Page) { super(page, '/tariff-component-groups', 'Grup Komponen'); }
  get kode() { return this.form.getByRole('textbox', { name: 'Kode grup' }); }
  get nama() { return this.form.getByRole('textbox', { name: 'Nama grup' }); }
  get status() { return this.form.getByRole('switch', { name: 'Status' }); }
  get barisKomponen() { return this.form.locator('table tbody tr').filter({ has: this.page.getByRole('combobox', { name: 'Komponen' }) }); }
  async tambahKomponen(opsi: string | RegExp) {
    await this.form.getByRole('button', { name: 'Tambah komponen' }).click();
    await this.page.waitForTimeout(400);
    await this.pilihOpsi(this.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }), opsi);
  }
  /** Urutan nama komponen di form (sesuai baris). */
  async urutanForm() {
    return (await this.barisKomponen.getByRole('combobox', { name: 'Komponen' }).allInnerTexts()).map((x) => x.trim());
  }
}

/* ---------------- API bantu — baca & bersihkan data uji QA ---------------- */
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
type Jenis = 'taxes' | 'components' | 'component-groups';

export async function barisTarifAPI(request: APIRequestContext, jenis: Jenis, cari = ''): Promise<any[]> {
  for (let i = 0; ; i++) {
    try {
      const r = await request.fetch(`/api/proxy/cms/tariff/${jenis}?page=1&limit=100${cari ? `&search=${encodeURIComponent(cari)}` : ''}`, { headers: H });
      const j: any = await r.json().catch(() => null);
      return j?.result?.content?.[0]?.rows ?? [];
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((res) => setTimeout(res, 3_000));
    }
  }
}

/** Hapus data uji: grup → komponen → pajak dengan kode berawalan `awalan`. Kembalikan jumlah sisa. */
export async function bersihkanTarifQA(request: APIRequestContext, awalan: string) {
  for (const jenis of ['component-groups', 'components', 'taxes'] as Jenis[]) {
    const ids = (await barisTarifAPI(request, jenis, awalan)).filter((x) => String(x.code ?? '').startsWith(awalan)).map((x) => x.id);
    if (ids.length) await request.fetch(`/api/proxy/cms/tariff/${jenis}/action`, { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids }) }).catch(() => {});
  }
  let sisa = 0;
  for (const jenis of ['component-groups', 'components', 'taxes'] as Jenis[]) sisa += (await barisTarifAPI(request, jenis, awalan)).filter((x) => String(x.code ?? '').startsWith(awalan)).length;
  return sisa;
}
