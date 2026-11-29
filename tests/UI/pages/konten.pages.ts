import { expect, type Locator, type Page } from '@playwright/test';
import { MasterDataPage } from './master-data.pages';

/**
 * KONTEN WEBSITE — Blog/Artikel (/blogs), Banner Promo (/banners), FAQ (/faqs), Galeri (/galleries), Popup (/popups)
 * + Halaman (/pages) = DAFTAR MENU SISTEM CMS (bukan konten web) → hanya diuji baca saja.
 * Pola sama dengan master data: toolbar Cari/Filter/Tampilan/Hapus/Tambah, tabel, menu baris "Buka menu".
 * Menu baris: Ubah Data · Publikasikan / Batalkan Publikasi (tergantung status Draf/Terbit) · Hapus Data
 * (Galeri + "Kelola Foto"; Halaman: Edit Data · Duplikasi · Sembunyikan · Hapus Data).
 * Dipetakan dari CMS dev 29 Nov 2026.
 */
export const KONTEN = {
  blog: { path: '/blogs', judul: 'Blog / Artikel', form: 'Tambah Artikel' },
  banner: { path: '/banners', judul: 'Banner Promo', form: 'Tambah Banner' },
  faq: { path: '/faqs', judul: 'FAQ', form: 'Tambah FAQ' },
  galeri: { path: '/galleries', judul: 'Galeri', form: 'Tambah Galeri' },
  popup: { path: '/popups', judul: 'Popup', form: 'Tambah Popup' },
  halaman: { path: '/pages', judul: 'Halaman', form: 'Tambah Data Halaman' },
} as const;
export type JenisKonten = keyof typeof KONTEN;

export class KontenPage extends MasterDataPage {
  constructor(page: Page, readonly jenis: JenisKonten) {
    super(page, KONTEN[jenis].path, KONTEN[jenis].judul);
  }

  /** Baris yang memuat teks `teks` (judul/pertanyaan/nama). */
  barisTeks(teks: string) {
    return this.rows.filter({ hasText: teks });
  }

  async bukaTambah() {
    await this.btnTambah.click();
    await expect(this.form.getByRole('heading', { name: KONTEN[this.jenis].form })).toBeVisible();
  }

  /** Field teks di form berdasarkan label. */
  field(label: string) {
    return this.form.getByRole('textbox', { name: label, exact: true });
  }

  /** Combobox (select) di form: klik lalu pilih opsi persis. */
  async pilih(label: string, opsi: string | RegExp) {
    const cb = this.form.getByRole('combobox', { name: label, exact: true });
    await expect(async () => {
      await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await this.page.getByRole('option', typeof opsi === 'string' ? { name: opsi, exact: true } : { name: opsi }).first().click();
  }

  /** Daftar opsi sebuah combobox di form (lalu ditutup). */
  async opsi(label: string) {
    const cb = this.form.getByRole('combobox', { name: label, exact: true });
    await cb.click();
    await expect(this.page.getByRole('option').first()).toBeVisible();
    const o = (await this.page.getByRole('option').allInnerTexts()).map((x) => x.trim());
    await this.page.keyboard.press('Escape');
    return o;
  }

  /** Pesan validasi (role=alert) yang sedang tampil di form. */
  async pesanForm() {
    await this.page.waitForTimeout(500);
    return (await this.errorForm.allInnerTexts()).map((x) => x.trim()).filter(Boolean);
  }

  /** Klik Simpan (atau tombol akhir lain); kalau muncul konfirmasi → setujui. Kembalikan teks toast ('' kalau tidak ada). */
  async simpan(tombol = 'Simpan') {
    await this.btnForm(tombol).click();
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*|Konfirmasi|Publikasikan)$/i }).last().click();
    }
    const t = this.toast.first();
    const ada = await t.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
    return ada ? (await t.innerText()).replace(/\s+/g, ' ').trim() : '';
  }

  /** Menu baris (berdasarkan teks baris) → item. */
  async aksiBaris(teks: string, item: string | RegExp) {
    await expect(async () => {
      if (!(await this.menu.isVisible())) await this.barisTeks(teks).first().getByRole('button', { name: 'Buka menu' }).click();
      await expect(this.menu).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await this.menu.getByRole('menuitem', typeof item === 'string' ? { name: item, exact: true } : { name: item }).click();
  }

  async menuBaris(teks: string) {
    await expect(async () => {
      if (!(await this.menu.isVisible())) await this.barisTeks(teks).first().getByRole('button', { name: 'Buka menu' }).click();
      await expect(this.menu).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    const items = (await this.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await this.page.keyboard.press('Escape');
    return items;
  }

  /**
   * Jalankan aksi baris yang (mungkin) butuh konfirmasi → teks toast, atau '' kalau aplikasi tidak menampilkan toast
   * (Publikasikan / Batalkan Publikasi di Konten TIDAK menampilkan toast — dicek 29 Nov 2026; hasilnya dicek dari status).
   */
  async aksiDenganKonfirmasi(teks: string, item: string) {
    await this.aksiBaris(teks, item);
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: /^(Hapus|Hapus Data|Publikasikan|Batalkan Publikasi|Ya.*|Konfirmasi|Lanjutkan)$/i }).last().click();
      await expect(this.konfirmasi).toBeHidden();
    }
    const t = this.toast.first();
    const ada = await t.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false);
    return ada ? (await t.innerText()).replace(/\s+/g, ' ').trim() : '';
  }

  /** Status (Draf / Terbit) pada baris `teks`. */
  async status(teks: string) {
    return this.sel2(teks, 'Status');
  }

  /** Isi kolom `kolom` pada baris yang memuat `teks`. */
  async sel2(teks: string, kolom: string) {
    const i = await this.idxKolom(kolom);
    return (await this.barisTeks(teks).first().locator(`td:nth-child(${i + 1})`).innerText()).trim();
  }

  /**
   * Hapus semua konten yang barisnya memuat `kata` (bersih-bersih data uji QA).
   * AMAN: hanya baris yang teksnya memuat `kata` yang disentuh — kolom cari beberapa halaman (mis. Banner) tidak
   * menyaring daftar, jadi jumlah total TIDAK dipakai. Mengembalikan jumlah baris `kata` yang tersisa.
   */
  async hapusSemua(kata: string) {
    await this.goto({ search: kata });
    for (let i = 0; i < 10 && (await this.barisTeks(kata).count()) > 0; i++) {
      const teks = (await this.barisTeks(kata).first().innerText()).split(/\r?\n|\t/).map((x) => x.trim()).find((x) => x.includes(kata)) ?? kata;
      await this.aksiDenganKonfirmasi(teks, 'Hapus Data').catch(() => {});
      await this.goto({ search: kata });
    }
    return this.barisTeks(kata).count();
  }
}

/** Buka popover Filter → kembalikan locator popover (tutup dengan Escape). */
export async function bukaFilter(p: MasterDataPage) {
  await p.btnFilter.click();
  const pop = p.popover.last();
  await expect(pop).toBeVisible();
  return pop;
}

export const tombolUnggah = (f: Locator, nama: string) => f.getByRole('button', { name: new RegExp(`^Unggah gambar ${nama}`) });
