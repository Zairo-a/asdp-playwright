import fs from 'fs';
import path from 'path';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * NARASI VIDEO — keterangan langkah di layar + sorotan elemen + jeda, untuk video alur positif.
 * Keterangan ditempel ulang otomatis setiap halaman selesai dimuat (juga saat pindah ke web Ferizy).
 * Dibuat 29 Nov 2026.
 */
const PASANG = ([judul, teks, nomor]: [string, string, string]) => {
  const ID = 'qa-narasi';
  let el = document.getElementById(ID);
  if (!el) {
    el = document.createElement('div');
    el.id = ID;
    el.setAttribute(
      'style',
      [
        'position:fixed', 'left:50%', 'bottom:18px', 'transform:translateX(-50%)', 'z-index:2147483647',
        'max-width:86%', 'padding:10px 18px', 'border-radius:10px', 'pointer-events:none',
        'background:rgba(15,23,42,.92)', 'color:#fff', 'font:600 17px/1.35 system-ui,Segoe UI,sans-serif',
        'box-shadow:0 6px 24px rgba(0,0,0,.35)', 'text-align:center',
      ].join(';'),
    );
    document.documentElement.appendChild(el);
  }
  el.innerHTML =
    `<div style="font-size:12px;font-weight:700;letter-spacing:.06em;color:#7dd3fc;text-transform:uppercase">${nomor ? nomor + ' · ' : ''}${judul}</div>` +
    `<div>${teks}</div>`;
};

export class Narasi {
  private judul = '';
  private teks = '';
  private nomor = '';
  private n = 0;

  constructor(readonly page: Page, readonly modul: string) {
    page.on('load', () => this.tempel().catch(() => {}));
  }

  private async tempel() {
    await this.page.evaluate(PASANG, [this.judul, this.teks, this.nomor] as [string, string, string]);
  }

  /** Bagian besar video, mis. "TAMBAH DATA", "DAMPAK KE KAPAL". */
  async bagian(judul: string, teks = '') {
    this.judul = judul;
    this.n++;
    this.nomor = `Bagian ${this.n}`;
    this.teks = teks || judul;
    await this.tempel().catch(() => {});
    await this.jeda(1_800);
  }

  /** Keterangan langkah kecil di dalam bagian. */
  async langkah(teks: string, lama = 1_200) {
    this.teks = teks;
    await this.tempel().catch(() => {});
    await this.jeda(lama);
  }

  /** Sorot elemen dengan bingkai merah + scroll ke sana, lalu jeda supaya terlihat di video. */
  async sorot(l: Locator, lama = 1_800) {
    const el = l.first();
    await el.scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {});
    await el
      .evaluate((n) => {
        const h = n as HTMLElement;
        h.dataset.qaOutline = h.style.outline;
        h.style.outline = '4px solid #ef4444';
        h.style.outlineOffset = '2px';
      }, undefined, { timeout: 5_000 })
      .catch(() => {});
    await this.jeda(lama);
    await el
      .evaluate((n) => {
        const h = n as HTMLElement;
        h.style.outline = h.dataset.qaOutline ?? '';
      }, undefined, { timeout: 2_000 })
      .catch(() => {});
  }

  async jeda(ms: number) {
    await this.page.waitForTimeout(ms);
  }

  /** Kartu pembuka / penutup (layar penuh) beberapa detik. */
  async kartu(judul: string, baris: string[], lama = 4_000) {
    await this.page.evaluate(
      ([j, b]) => {
        const d = document.createElement('div');
        d.id = 'qa-kartu';
        d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:#0f172a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:system-ui,Segoe UI,sans-serif;gap:10px;padding:40px;text-align:center');
        d.innerHTML = `<div style="font-size:34px;font-weight:800">${j}</div>` + (b as string[]).map((x) => `<div style="font-size:19px;color:#cbd5e1">${x}</div>`).join('');
        document.documentElement.appendChild(d);
      },
      [judul, baris] as [string, string[]],
    );
    await this.jeda(lama);
    await this.page.evaluate(() => document.getElementById('qa-kartu')?.remove()).catch(() => {});
  }
}

/** Simpan video halaman ke hasil/video/<nama>.webm (panggil di afterEach). Mengembalikan path, atau '' bila tidak ada video. */
export async function simpanVideo(page: Page, nama: string) {
  const v = page.video();
  if (!v) return '';
  await page.close().catch(() => {});
  const folder = path.join(process.cwd(), 'hasil', 'video');
  fs.mkdirSync(folder, { recursive: true });
  const status = test.info().status === 'passed' ? '' : '-GAGAL';
  const file = path.join(folder, `${nama}${status}.webm`);
  await v.saveAs(file);
  test.info().annotations.push({ type: 'video', description: path.relative(process.cwd(), file) });
  console.log(`[VIDEO] tersimpan: ${path.relative(process.cwd(), file)}`);
  return file;
}

/** Buka combobox, ketik `cari`, sorot opsi yang cocok (biarkan terbuka sebentar) → true bila opsi ada. */
export async function tunjukkanOpsi(n: Narasi, popover: Locator, cb: Locator, cari: string, pola: RegExp) {
  // Dua jenis pilihan: combobox dengan kolom cari (popover + input) dan select biasa (listbox tanpa input).
  const daftar = n.page.locator('[data-slot="popover-content"]:visible, [role="listbox"]:visible').last();
  await expect(async () => {
    if (!(await daftar.isVisible())) await cb.click();
    await expect(daftar).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  const input = popover.locator('input:visible').first();
  if (await input.count()) await input.pressSequentially(cari, { delay: 60 });
  await expect(n.page.getByRole('option').first()).toBeVisible({ timeout: 10_000 }).catch(() => {});
  await n.jeda(1_200);
  const opsi = n.page.getByRole('option', { name: pola });
  const ada = (await opsi.count()) > 0;
  if (ada) await n.sorot(opsi, 2_200);
  else await n.sorot(daftar, 2_200);
  await n.page.keyboard.press('Escape');
  await expect(daftar).toBeHidden().catch(() => {});
  return ada;
}
