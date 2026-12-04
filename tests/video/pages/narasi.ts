import fs from 'fs';
import path from 'path';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * NARASI VIDEO — keterangan langkah di layar + sorotan elemen + jeda, untuk video alur positif.
 * Keterangan ditempel ulang otomatis setiap halaman selesai dimuat (juga saat pindah ke web Ferizy).
 * Dibuat 29 Nov 2026.
 */
const PASANG = ([judul, teks, nomor, pita]: [string, string, string, string]) => {
  // pita pojok kanan atas (mis. "HANYA MELIHAT") — tetap tampil sepanjang video
  let p = document.getElementById('qa-pita');
  if (pita && !p) {
    p = document.createElement('div');
    p.id = 'qa-pita';
    p.setAttribute('style', 'position:fixed;top:12px;right:12px;z-index:2147483647;pointer-events:none;background:#b45309;color:#fff;font:700 13px/1.3 system-ui,Segoe UI,sans-serif;padding:6px 12px;border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.35);max-width:420px;text-align:right;white-space:pre-line');
    document.documentElement.appendChild(p);
  }
  if (p) { if (pita) p.textContent = pita; else p.remove(); }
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
  /** Teks pita pojok (kosong = tidak ada). Diisi rekamBabak() untuk video "hanya melihat". */
  pita = '';
  /** Test layar modul ini ada yang gagal (run .bat barusan) → pita peringatan + baris di kartu pembuka. */
  readonly gagalUI = uiGagal();
  private sudahKartu = false;

  constructor(readonly page: Page, readonly modul: string) {
    if (this.gagalUI) this.pita = `⚠️ MODUL PUNYA TEST GAGAL — ${teksUiGagal(this.gagalUI)}`;
    page.on('load', () => this.tempel().catch(() => {}));
  }

  private async tempel() {
    await this.page.evaluate(PASANG, [this.judul, this.teks, this.nomor, this.pita] as [string, string, string, string]);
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
    // kartu PEMBUKA (yang pertama): beri peringatan bila test layar modul ini ada yang gagal
    if (!this.sudahKartu && this.gagalUI) {
      baris = [`⚠️ Perhatian: ${teksUiGagal(this.gagalUI)} — detail bug di Galeri Gagal & Temuan`, ...baris];
      lama = Math.max(lama, 6_000);
    }
    this.sudahKartu = true;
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
/**
 * Test layar modul ini ada yang GAGAL? (_rekam-video.bat mengisi QA_UI_GAGAL=1 bila hasil test layar ≠ 0.)
 * Daftar ID gagal dibaca dari hasil/kualitas-terbaru.json yang ditulis run test layar barusan (≤ 6 jam).
 */
export function uiGagal(): { jumlah: number; daftar: string[] } | null {
  if (process.env.QA_UI_GAGAL !== '1') return null;
  try {
    const f = path.join(process.cwd(), 'hasil', 'kualitas-terbaru.json');
    if (Date.now() - fs.statSync(f).mtimeMs > 6 * 3600_000) return { jumlah: 0, daftar: [] };
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    const baris = (j.baris ?? []).filter((b: any) => b.status === 'FAIL');
    const daftar = baris.map((b: any) => String(b.nama).match(/\b[A-Z]{1,4}[A-Z0-9]*-[A-Z0-9-]*\d+\b/)?.[0] ?? String(b.nama).split(' > ').pop()!.slice(0, 40));
    return { jumlah: baris.length, daftar };
  } catch { return { jumlah: 0, daftar: [] }; }
}
/** Teks singkat peringatan, mis. "3 test gagal: CB-12, CB-14, CB-20". */
export function teksUiGagal(g: { jumlah: number; daftar: string[] }) {
  if (!g.jumlah) return 'ada test layar yang gagal';
  const d = g.daftar.slice(0, 4).join(', ') + (g.daftar.length > 4 ? ', …' : '');
  return `${g.jumlah} test layar gagal: ${d}`;
}

export async function simpanVideo(page: Page, nama: string) {
  const v = page.video();
  if (!v) return '';
  await page.close().catch(() => {});
  const folder = path.join(process.cwd(), 'hasil', 'video');
  fs.mkdirSync(folder, { recursive: true });
  // nama khusus per alur (namaVideo() di jelajah.ts) mengalahkan nama bawaan file
  nama = test.info().annotations.find((x) => x.type === 'nama-video')?.description ?? nama;
  const info = test.info();
  const lulus = info.status === 'passed';
  const status = lulus ? '' : '-GAGAL';
  const file = path.join(folder, `${nama}${status}.webm`);
  await v.saveAs(file);
  // keterangan untuk halaman Video di dashboard (judul alur, hasil, waktu)
  const ket = {
    nama, judul: info.title.replace(/^\[Video\]\s*/, ''), berkas: path.basename(info.file), lulus,
    pesan: lulus ? '' : String(info.errors[0]?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').slice(0, 6).join('\n'),
    durasiMs: info.duration, waktu: Date.now(),
    lihatSaja: info.annotations.find((x) => x.type === 'video-lihat')?.description ?? '',
    uiGagal: uiGagal(),
  };
  fs.writeFileSync(file.replace(/\.webm$/, '.json'), JSON.stringify(ket, null, 1), 'utf8');
  // alur yang sekarang lulus → video GAGAL lama tidak relevan lagi
  if (lulus) for (const x of ['.webm', '.json']) fs.rmSync(path.join(folder, `${nama}-GAGAL${x}`), { force: true });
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
