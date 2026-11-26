import { expect, type Locator, type Page } from '@playwright/test';
import { MasterDataPage } from './master-data.pages';

/* ------------------------------------------------------------------ */
/* MASTER / KAPASITAS LAIN (25 Nov 2026)                                 */
/*   Jenis Kapal      /vessel-types     (Kode | Nama | Deskripsi | Muatan | Dipakai | Status)   */
/*   Menu Restoran    /restaurants      (Nama | Restoran | Harga)                              */
/*   Grup Jadwal      /schedule-group   (Kode | Layanan | Tipe | Jadwal Pergi | … | Status)     */
/*   Limit Transaksi  /capacity-limits  (Kode | Nama | Prioritas | … | Status) — tanpa toolbar standar */
/*   Kendaraan        /vehicles         (wizard 3 langkah; Tambah = menu Data Kendaraan / Tipe Kendaraan) */
/*   Kru              /crews            (wizard 3 langkah; Tambah = menu Data Kru / Status Kepegawaian)    */
/* ------------------------------------------------------------------ */

export const acak = (n = 3) => Array.from({ length: n }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');

/** Bantu umum untuk halaman master berbasis MasterDataPage. */
export class MasterLain extends MasterDataPage {
  /** Seperti MasterDataPage.goto, tapi menunggu judul lebih lama (server dev kadang lambat → kerangka loading). */
  async goto(query: Record<string, string> = {}) {
    const qs = new URLSearchParams(query).toString();
    await this.page.goto(this.path + (qs ? `?${qs}` : ''));
    await expect(this.heading).toBeVisible({ timeout: 30_000 });
    await this.tungguData();
  }
  barisTeks(teks: string) { return this.rows.filter({ hasText: teks }); }
  async pesan() {
    const t = (await this.form.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    return [...new Set(t)];
  }
  async bukaTambah(item?: string) {
    await this.btnTambah.click();
    if (item) await this.page.getByRole('menuitem', { name: item }).click();
    await expect(this.form).toBeVisible();
    await this.page.waitForTimeout(600);
  }
  /** Simpan (+ konfirmasi "Simpan …?" bila ada) → teks toast atau pesan form. */
  async simpan(tombol: string | RegExp = 'Simpan'): Promise<string> {
    const n = await this.toast.count();
    await this.form.getByRole('button', typeof tombol === 'string' ? { name: tombol, exact: true } : { name: tombol }).click();
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*|Lanjutkan)$/ }).last().click();
    }
    const t = this.toast.nth(n);
    if (!(await t.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false))) {
      return `Tidak ada toast; pesan form: "${(await this.pesan()).join(' / ')}"`;
    }
    return (await t.innerText()).replace(/\s+/g, ' ').trim();
  }
  async pilihOpsi(cb: Locator, opsi: string | RegExp) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    await this.page.getByRole('option', { name: opsi }).first().click();
    await this.page.waitForTimeout(300);
  }
  async opsi(cb: Locator) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 10_000 }).catch(() => {});
    const o = (await this.page.getByRole('option').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await expect(this.page.getByRole('option')).toHaveCount(0, { timeout: 3_000 }).catch(() => {});
    return o;
  }
  async menuBaris(teks: string) {
    await this.barisTeks(teks).first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(this.menu).toBeVisible();
    return (await this.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
  }
  /** Menu baris → item → konfirmasi (opsional) → { dialog, toast }. */
  async aksiBaris(teks: string, item: string | RegExp) {
    await this.menuBaris(teks);
    await this.menu.getByRole('menuitem', typeof item === 'string' ? { name: item, exact: true } : { name: item }).click();
    let dialog = '';
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      dialog = (await this.konfirmasi.innerText()).replace(/\s+/g, ' ').trim();
      await this.konfirmasi.getByRole('button', { name: /^(Hapus|Nonaktifkan|Aktifkan|Sembunyikan|Tampilkan|Duplikasi|Ya.*|Simpan|Lanjutkan)$/ }).last().click();
    }
    const t = this.toast.first();
    await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    return { dialog, toast: (await t.innerText().catch(() => '')).replace(/\s+/g, ' ').trim() };
  }
  async tutup() {
    if (!(await this.form.isVisible())) return;
    await this.form.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
    if (await this.konfirmasiBatal.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) {
      await this.konfirmasiBatal.getByRole('button', { name: /^Ya, Batalkan$/i }).click();
    }
    await expect(this.form).toBeHidden();
  }
  /** Hapus semua baris yang mengandung `kata` lewat menu "Hapus Data" (pembersihan). */
  async hapusSemua(kata: string, item: string | RegExp = 'Hapus Data') {
    for (let i = 0; i < 15; i++) {
      await this.goto({ search: kata });
      if ((await this.barisTeks(kata).count()) === 0) return 0;
      await this.aksiBaris(kata, item).catch(() => {});
    }
    await this.goto({ search: kata });
    return this.barisTeks(kata).count();
  }
}

export class JenisKapalPage extends MasterLain {
  constructor(page: Page) { super(page, '/vessel-types', 'Jenis Kapal'); }
  get kode() { return this.form.getByRole('textbox', { name: 'Kode', exact: true }); }
  get nama() { return this.form.getByRole('textbox', { name: 'Nama', exact: true }); }
  get deskripsi() { return this.form.getByRole('textbox', { name: 'Deskripsi', exact: true }); }
  get aktif() { return this.form.getByRole('checkbox', { name: 'Aktif' }); }
  async isi(d: { kode?: string; nama?: string; deskripsi?: string; aktif?: boolean }) {
    if (d.kode !== undefined) await this.kode.fill(d.kode);
    if (d.nama !== undefined) await this.nama.fill(d.nama);
    if (d.deskripsi !== undefined) await this.deskripsi.fill(d.deskripsi);
    if (d.aktif !== undefined && (await this.aktif.isChecked()) !== d.aktif) await this.aktif.click();
  }
}

export class MenuRestoranPage extends MasterLain {
  constructor(page: Page) { super(page, '/restaurants', 'Menu Restoran'); }
  get namaMenu() { return this.form.getByRole('textbox', { name: 'Nama menu' }); }
  get restoran() { return this.form.getByRole('combobox', { name: 'Nama Restoran' }); }
  get harga() { return this.form.getByRole('spinbutton', { name: 'Harga' }); }
}

export class GrupJadwalPage extends MasterLain {
  constructor(page: Page) { super(page, '/schedule-group', 'Grup Jadwal'); }
  get kode() { return this.form.getByRole('textbox', { name: 'Kode Grup' }); }
  get layanan() { return this.form.getByRole('combobox', { name: 'Layanan' }); }
  get jenis() { return this.form.getByRole('combobox', { name: 'Jenis Grup Rute' }); }
  get rutePergi() { return this.form.getByRole('combobox', { name: 'Rute Pergi' }); }
  get rutePulang() { return this.form.getByRole('combobox', { name: 'Rute Pulang' }); }
  get status() { return this.form.getByRole('switch', { name: 'Status Aktivasi' }); }
  hari(nama: string) { return this.form.getByRole('button', { name: nama, exact: true }); }
  get semuaHari() { return this.form.getByRole('checkbox', { name: 'Pilih semua' }); }
}
