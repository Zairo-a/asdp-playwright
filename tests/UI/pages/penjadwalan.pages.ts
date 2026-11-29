import { expect, type Locator, type Page } from '@playwright/test';

/**
 * PENJADWALAN (/scheduling) & PENJADWALAN GRUP (/scheduling-group) — dipetakan dari CMS dev 29 Nov 2026.
 * Tab Dashboard: navigasi tanggal (?date=YYYY-MM-DD), Pilih Outlet, Refresh, Filter, Export ke Excel, Aksi (massal);
 *   kartu: Jadwal Dibuka / Jadwal Ditutup / Jadwal Di hold / Belum Diatur; tabel per rute
 *   (Jam · Kode Jadwal · Kendaraan & Kru · Layout · Reservasi · Aksi).
 * Menu Aksi baris: Atur Kendaraan & Kru · Set Nonaktif · Set Offline · Set Hold · Tandai Delay · Buat Jadwal Extra · Log Activity · Reset Data.
 * Menu Aksi massal (setelah centang): + Set Aktif, Set Online, Set Release, Batalkan Delay.
 * API daftar: GET /api/proxy/cms/scheduling?date=…&view_mode=daily
 */
export const AKSI_BARIS = ['Atur Kendaraan & Kru', 'Set Nonaktif', 'Set Offline', 'Set Hold', 'Tandai Delay', 'Buat Jadwal Extra', 'Log Activity', 'Reset Data'];
export const AKSI_MASSAL = ['Atur Kendaraan & Kru', 'Set Aktif', 'Set Nonaktif', 'Set Online', 'Set Offline', 'Set Hold', 'Set Release', 'Tandai Delay', 'Batalkan Delay', 'Reset Data'];
export const KARTU = ['Jadwal Dibuka', 'Jadwal Ditutup', 'Jadwal Di hold', 'Belum Diatur'];

export class PenjadwalanPage {
  readonly main: Locator;
  readonly menu: Locator;
  readonly popover: Locator;
  readonly dialog: Locator;
  readonly konfirmasi: Locator;
  readonly toast: Locator;
  readonly btnTanggal: Locator;
  readonly btnAksiMassal: Locator;

  constructor(readonly page: Page) {
    this.main = page.locator('main:not(:has(main))');
    this.menu = page.getByRole('menu');
    this.popover = page.locator('[data-slot="popover-content"]');
    this.dialog = page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible').last();
    this.konfirmasi = page.getByRole('alertdialog');
    this.toast = page.locator('[data-sonner-toast]');
    this.btnTanggal = this.main.getByRole('button', { name: /^Pilih tanggal/ });
    // tombol "Aksi" toolbar = yang pertama (sebelum tabel); tombol "Aksi" baris ada di dalam tabel
    this.btnAksiMassal = this.main.getByRole('button', { name: 'Aksi', exact: true }).first();
  }

  /** Respons daftar jadwal berikutnya (dipasang SEBELUM aksi yang memicu muat ulang). */
  tungguDaftar() {
    return this.page
      .waitForResponse((r) => /\/api\/proxy\/cms\/scheduling\?/.test(r.url()) && r.request().method() === 'GET', { timeout: 30_000 })
      .catch(() => null);
  }

  async goto(tgl?: string) {
    const datang = this.tungguDaftar();
    await this.page.goto('/scheduling' + (tgl ? `?date=${tgl}` : ''));
    await expect(this.main.getByRole('heading', { name: 'Penjadwalan', level: 1 })).toBeVisible({ timeout: 30_000 });
    await datang;
    await expect(this.main.getByText('Jadwal Dibuka', { exact: true })).toBeVisible({ timeout: 30_000 });
    await this.page.waitForTimeout(500);
  }

  /** Angka pada kartu ringkasan, mis. kartu("Jadwal Di hold") → 0. */
  async kartu(label: string) {
    const nilai = this.main.getByText(label, { exact: true }).locator('xpath=following-sibling::*[1]');
    const t = (await nilai.innerText()).trim();
    return Number(t.match(/(\d+)/)?.[1] ?? NaN);
  }

  /** Baris jadwal berdasarkan kode (mis. LMB-PGA-2100). */
  baris(kode: string) {
    return this.main.locator('tbody tr').filter({ has: this.page.getByRole('button', { name: kode, exact: true }) });
  }

  kodeTampil() {
    return this.main.locator('tbody tr td:nth-child(3)').allInnerTexts().then((x) => x.map((s) => s.trim()).filter(Boolean));
  }

  async menuBaris(kode: string) {
    await expect(async () => {
      if (!(await this.menu.isVisible())) await this.baris(kode).getByRole('button', { name: 'Aksi', exact: true }).click();
      await expect(this.menu).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    return this.menu;
  }

  async daftarMenu(menu: Locator) {
    const items = (await menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await this.page.keyboard.press('Escape');
    return items;
  }

  async aksiBaris(kode: string, item: string) {
    const m = await this.menuBaris(kode);
    await m.getByRole('menuitem', { name: item, exact: true }).click();
  }

  async pilihBaris(kode: string, cek = true) {
    const c = this.baris(kode).getByRole('checkbox');
    if (cek) await c.check();
    else await c.uncheck();
  }

  async aksiMassal(item: string) {
    await expect(this.btnAksiMassal).toBeEnabled();
    await this.btnAksiMassal.click();
    await expect(this.menu).toBeVisible();
    await this.menu.getByRole('menuitem', { name: item, exact: true }).click();
  }

  /** Setujui alertdialog konfirmasi (tombolnya sama dengan nama aksi, mis. "Set Offline") → teks toast. */
  async setujui(tombol: string | RegExp) {
    await expect(this.konfirmasi).toBeVisible();
    const datang = this.tungguDaftar();
    await this.konfirmasi.getByRole('button', typeof tombol === 'string' ? { name: tombol, exact: true } : { name: tombol }).click();
    return this.bacaToast(datang);
  }

  async bacaToast(datang?: Promise<unknown>) {
    const t = this.toast.first();
    await expect(t).toBeVisible({ timeout: 15_000 });
    const teks = (await t.innerText()).replace(/\s+/g, ' ').trim();
    if (datang) await datang;
    return teks;
  }

  /** Filter Status (Aktif/Nonaktif/Hold/Offline/Terlambat): centang/lepas → tunggu data baru. */
  async filterStatus(status: string, nyala = true) {
    await this.main.getByRole('button', { name: 'Filter', exact: true }).click();
    const pop = this.popover.last();
    await expect(pop).toBeVisible();
    const c = pop.getByRole('checkbox', { name: status, exact: true });
    if ((await c.getAttribute('aria-checked')) !== String(nyala)) {
      const datang = this.tungguDaftar();
      await c.click();
      await datang;
    }
    await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(800);
  }
}
