import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { labelTanggal } from './aturan-harga.pages';

/* ------------------------------------------------------------------ */
/* FCAP — KUOTA SKPT /capacity-skpt                                    */
/*   Kolom: Prioritas | Rute | Jadwal | Jenis Layanan Kapal | Periode | Jam | Mode | Penumpang | Kendaraan | Status */
/*   Menu baris: Ubah · Nonaktifkan · Hapus                            */
/* FKM — TRANSFER KUOTA ANTAR CHANNEL /capacity-transfers              */
/*   Tab status: Menunggu keputusan · Diterapkan · Ditolak · Gagal diterapkan · Kedaluwarsa · Dibatalkan */
/*   Form "Ajukan Transfer Kuota": tanggal → (rute) → jadwal → "Sisa bebas saat ini" per kelompok    */
/*     (Retail · Mitra · Korporasi · Blok · SKPT) → item (Jenis, Kelas/golongan, Dari, Ke, Jumlah) → Alasan */
/*   Detail /capacity-transfers/{id}: ringkasan, dampak ke alokasi, audit log, alur approval        */
/* ------------------------------------------------------------------ */

const FORM = '[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible';

class Dasar {
  readonly main: Locator;
  readonly tabel: Locator;
  readonly rows: Locator;
  readonly ringkasan: Locator;
  readonly form: Locator;
  readonly toast: Locator;
  readonly menu: Locator;
  readonly konfirmasi: Locator;
  constructor(readonly page: Page) {
    this.main = page.locator('main:not(:has(main))');
    this.tabel = this.main.locator('table').first();
    this.rows = this.tabel.locator('tbody tr');
    this.ringkasan = this.main.getByText(/Menampilkan \d+-\d+ dari \d+ data/);
    this.form = page.locator(FORM);
    this.toast = page.locator('[data-sonner-toast]');
    this.menu = page.getByRole('menu');
    this.konfirmasi = page.getByRole('alertdialog');
  }
  async pesan() {
    const t = (await this.form.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    return [...new Set(t)];
  }
  fBtn(nama: string) { return this.form.getByRole('button', { name: nama, exact: true }); }
  async opsi(cb: Locator) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    const o = (await this.page.getByRole('option').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(300);
    return o;
  }
  async pilihOpsi(cb: Locator, opsi: string | RegExp) {
    await expect(async () => {
      if (!(await this.page.getByRole('option').first().isVisible())) await cb.click();
      await expect(this.page.getByRole('option').first()).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
    await this.page.getByRole('option', { name: opsi }).first().click();
    await this.page.waitForTimeout(400);
    if (await this.page.getByRole('option').first().isVisible().catch(() => false)) await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(300);
  }
  async pilihTanggal(tombol: string, d: Date) {
    await this.fBtn(tombol).click();
    const pop = this.page.locator('[data-slot="popover-content"]').last();
    await expect(pop).toBeVisible();
    const target = pop.getByRole('button', { name: new RegExp(`(^| )${labelTanggal(d)}$`) });
    for (let i = 0; i < 24 && !(await target.isVisible()); i++) {
      await pop.getByRole('button', { name: 'Ke bulan berikutnya' }).click();
      await this.page.waitForTimeout(200);
    }
    await target.click();
    await this.page.waitForTimeout(400);
    if (await pop.isVisible()) await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(300);
  }
  async tanggalNonaktif(tombol: string, d: Date) {
    await this.fBtn(tombol).click();
    const pop = this.page.locator('[data-slot="popover-content"]').last();
    await expect(pop).toBeVisible();
    const target = pop.getByRole('button', { name: new RegExp(`(^| )${labelTanggal(d)}$`) });
    for (let i = 0; i < 24 && !(await target.isVisible()); i++) {
      await pop.getByRole('button', { name: d < new Date() ? 'Ke bulan sebelumnya' : 'Ke bulan berikutnya' }).click();
      await this.page.waitForTimeout(200);
    }
    const nonaktif = await target.isDisabled();
    await this.page.keyboard.press('Escape');
    await this.page.waitForTimeout(300);
    return nonaktif;
  }
  async tutup() {
    if (!(await this.form.isVisible())) return;
    await this.form.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
    const y = this.page.getByRole('button', { name: /^Ya, (batalkan|tutup)$/i });
    if (await y.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await y.click();
    await expect(this.form).toBeHidden();
  }
  async teksToast() {
    const t = this.toast.first();
    const ada = await t.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
    return ada ? (await t.innerText()).replace(/\s+/g, ' ').trim() : `Tidak ada toast; pesan form: "${(await this.pesan()).join(' / ')}"`;
  }
}

/* ============================== SKPT ============================== */
export type DataSkpt = { rute: string | RegExp; jadwal?: string | RegExp; prioritas?: string; mulai: Date; akhir: Date; penumpang?: string; kendaraan?: string };

export class SkptPage extends Dasar {
  get fRute() { return this.main.getByRole('combobox', { name: 'Rute' }); }
  get fJadwal() { return this.main.getByRole('combobox', { name: 'Jadwal' }); }
  get btnFilter() { return this.main.getByRole('button', { name: /^Filter: / }); }
  get btnTambah() { return this.main.getByRole('button', { name: 'Tambah', exact: true }); }
  get rute() { return this.form.getByRole('combobox', { name: 'Rute' }); }
  get jadwal() { return this.form.getByRole('combobox', { name: 'Jadwal' }); }
  get prioritas() { return this.form.getByRole('combobox', { name: 'Prioritas' }); }
  get cbPenumpang() { return this.form.getByRole('checkbox', { name: 'Penumpang' }); }
  get cbKendaraan() { return this.form.getByRole('checkbox', { name: 'Kendaraan' }); }
  get nilaiPenumpang() { return this.form.getByRole('textbox', { name: 'Penumpang', exact: true }); }
  get nilaiKendaraan() { return this.form.getByRole('textbox', { name: 'Kendaraan', exact: true }); }
  get status() { return this.form.getByRole('switch', { name: 'Status' }); }

  async goto() {
    await this.page.goto('/capacity-skpt');
    await expect(this.main.getByRole('heading', { name: 'Kuota SKPT', exact: true })).toBeVisible({ timeout: 30_000 });
    await this.tunggu();
  }
  async tunggu() {
    await expect(this.ringkasan.or(this.tabel.getByText(/Belum ada|Tidak ada/i)).first()).toBeVisible({ timeout: 30_000 });
    await this.page.waitForTimeout(800);
  }
  async totalData() {
    if (!(await this.ringkasan.isVisible())) return 0;
    return Number((await this.ringkasan.innerText()).match(/dari (\d+) data/)![1]);
  }
  async kolom(nama: string) {
    const h = (await this.tabel.locator('thead th').allInnerTexts()).map((x) => x.trim());
    const i = h.indexOf(nama);
    expect(i, `kolom ${nama}`).toBeGreaterThanOrEqual(0);
    return (await this.rows.locator(`td:nth-child(${i + 1})`).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  }
  async bukaTambah() {
    await this.btnTambah.click();
    await expect(this.form.getByRole('heading', { name: 'Tambah Kuota SKPT' })).toBeVisible();
    await this.page.waitForTimeout(500);
  }
  async klikSimpan() { await this.fBtn('Simpan').click(); await this.page.waitForTimeout(800); }
  async isi(d: DataSkpt) {
    await this.pilihOpsi(this.rute, d.rute);
    if (d.jadwal) await this.pilihOpsi(this.jadwal, d.jadwal);
    if (d.prioritas) await this.pilihOpsi(this.prioritas, d.prioritas);
    await this.pilihTanggal('Tanggal mulai', d.mulai);
    await this.pilihTanggal('Tanggal akhir', d.akhir);
    if (d.penumpang !== undefined) await this.nilaiPenumpang.fill(d.penumpang);
    if (d.kendaraan !== undefined) {
      if ((await this.cbKendaraan.getAttribute('aria-checked')) !== 'true') await this.cbKendaraan.click();
      await this.nilaiKendaraan.fill(d.kendaraan);
    }
  }
  /** Baris yang mengandung semua potongan teks. */
  baris(...teks: string[]) {
    let r = this.rows;
    for (const t of teks) r = r.filter({ hasText: t });
    return r;
  }
  async aksi(r: Locator, item: string) {
    await r.first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(this.menu).toBeVisible();
    await this.menu.getByRole('menuitem', { name: item, exact: true }).click();
  }
  async daftarAksi(r: Locator) {
    await r.first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(this.menu).toBeVisible();
    const m = (await this.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await this.page.keyboard.press('Escape');
    return m;
  }
  async konfirmasiKlik(nama: RegExp) {
    if (await this.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      await this.konfirmasi.getByRole('button', { name: nama }).click();
    }
  }
}

/** Format periode di tabel SKPT, mis. "14 Des – 15 Des 2026" → cukup cari "14 Des". */
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const tglPendek = (d: Date) => `${d.getDate()} ${BLN[d.getMonth()]}`;

/* ============================ TRANSFER ============================ */
export const STATUS_TRF = ['Menunggu keputusan', 'Diterapkan', 'Ditolak', 'Gagal diterapkan', 'Kedaluwarsa', 'Dibatalkan'] as const;

export class TransferPage extends Dasar {
  get cari() { return this.main.getByRole('searchbox', { name: 'Cari transfer' }); }
  get btnAjukan() { return this.main.getByRole('button', { name: 'Ajukan Transfer' }); }
  tabStatus(s: (typeof STATUS_TRF)[number]) { return this.main.getByRole('button', { name: new RegExp(`^${s} \\d+$`) }); }
  async angka(s: (typeof STATUS_TRF)[number]) { return Number((await this.tabStatus(s).innerText()).match(/(\d+)\s*$/)![1]); }
  get rute() { return this.form.getByRole('combobox', { name: 'Rute' }); }
  get jadwal() { return this.form.getByRole('combobox', { name: 'Jadwal' }); }
  get jenis() { return this.form.getByRole('combobox', { name: 'Jenis', exact: true }).first(); }
  get kelas() { return this.form.getByRole('combobox', { name: 'Kelas / golongan' }).or(this.form.getByRole('textbox', { name: 'Kelas / golongan' })).first(); }
  get dari() { return this.form.getByRole('combobox', { name: 'Dari', exact: true }).first(); }
  get ke() { return this.form.getByRole('combobox', { name: 'Ke', exact: true }).first(); }
  get jumlah() { return this.form.getByRole('textbox', { name: 'Jumlah' }).first(); }
  get alasan() { return this.form.getByRole('textbox', { name: 'Alasan' }); }
  get btnPeriksa() { return this.fBtn('Periksa kebijakan'); }

  async goto(qs = '') {
    await this.page.goto('/capacity-transfers' + qs);
    await expect(this.main.getByRole('heading', { name: 'Transfer Kuota Antar Channel', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(this.tabel).toBeVisible({ timeout: 30_000 });
    await this.page.waitForTimeout(1_500);
  }
  async bukaAjukan() {
    await this.btnAjukan.click();
    await expect(this.form.getByRole('heading', { name: 'Ajukan Transfer Kuota' })).toBeVisible();
    await this.page.waitForTimeout(500);
  }
  /** Pilih tanggal + rute + jadwal. */
  async pilihKeberangkatan(tgl: Date, rute: string | RegExp, jadwal: string | RegExp) {
    await this.pilihTanggal('Tanggal berangkat', tgl);
    await this.pilihOpsi(this.rute, rute);
    await this.pilihOpsi(this.jadwal, jadwal);
    await expect(this.form.getByRole('heading', { name: /^Sisa bebas saat ini · / })).toBeVisible({ timeout: 15_000 });
  }
  /** Sisa bebas penumpang per kelompok: { Retail: { BISNIS: 32 }, SKPT: { BISNIS: null } } (null = "–"). */
  async sisaBebas() {
    const hasil: Record<string, Record<string, number | null>> = {};
    for (const a of await this.form.locator('article').all()) {
      const nama = (await a.getByRole('heading').first().innerText()).trim();
      const pen = a.getByRole('list').first();
      const isi: Record<string, number | null> = {};
      for (const li of (await pen.getByRole('listitem').allInnerTexts()).map((x) => x.trim())) {
        const m = li.match(/^(.*?)\s+(\d+|–|-)$/);
        if (m) isi[m[1]] = /\d/.test(m[2]) ? Number(m[2]) : null;
      }
      hasil[nama] = isi;
    }
    return hasil;
  }
}

/* ---------------- API bantu (baca) ---------------- */
const H = { Accept: 'application/json' };
export async function barisSkptAPI(request: APIRequestContext): Promise<any[]> {
  const r = await request.fetch('/api/proxy/cms/capacity/skpt-rules?page=1&limit=100', { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.content?.[0]?.rows ?? j?.result?.rows ?? [];
}
export async function barisTransferAPI(request: APIRequestContext): Promise<any[]> {
  const r = await request.fetch('/api/proxy/cms/capacity/transfers?page=1&per_page=100', { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.rows ?? j?.result?.content?.[0]?.rows ?? [];
}
