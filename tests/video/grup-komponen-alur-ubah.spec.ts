import { test, expect, type Browser } from '@playwright/test';
import { KomponenPage, GrupKomponenPage, bersihkanTarifQA, unik } from '../UI/pages/tarif-komponen.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — GRUP KOMPONEN (ALLOW_WRITE=1, project "video")
 * Persiapan (TIDAK direkam): 2 komponen uji "QA_KMG…_A/_B" (Lainnya, Rp 0) dibuat lewat layar di konteks terpisah.
 * Video: Tambah grup (Tarif Dasar → A → B) → urutan hitung tampil → Ubah urutan (B naik) → Hapus grup.
 * Dampak ke modul lain: pemakai grup = Price Plan (menu masih "coming soon") → belum bisa ditunjukkan.
 * Catatan: komponen yang dipakai grup masih bisa dihapus (temuan KM-T04) → tidak dipakai sebagai "dampak".
 * Semua data uji (grup "QA_GRV…" & komponen) dihapus. ID: VID-GR-01
 */
const U = unik();
const GR = `QA_GRV${U}`;
const NAMA = `QA Video Grup ${U}`;
const KM_A = `QA_KMG${U}_A`;
const KM_B = `QA_KMG${U}_B`;
const nm = (k: string) => `QA Komponen ${k}`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try { for (const aw of ['QA_GRV', 'QA_KMG']) await bersihkanTarifQA(req, aw); } finally { await req.dispose(); }
}
async function siapkanKomponen(browser: Browser) {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport }); // tanpa video
  try {
    const k = new KomponenPage(await ctx.newPage());
    for (const kode of [KM_A, KM_B]) {
      await k.goto();
      await k.bukaTambah();
      await k.isi({ kode, nama: nm(kode), jenis: 'Lainnya', satuan: 'Rp', nilai: '0', per: /^Transaksi/, coa: '9999999', segmen: 'Lain-lain' });
      expect(await k.simpan(), `persiapan komponen ${kode}`).toMatch(/berhasil/i);
    }
  } finally { await ctx.close(); }
}
test.beforeAll(async ({ playwright, browser }) => { await bersihkan(playwright); await siapkanKomponen(browser); });
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'grup-komponen-alur-positif'); });

test('[Video] VID-GR-01 Grup Komponen: tambah grup (urutan hitung) → ubah urutan → hapus', async ({ page }) => {
  const n = new Narasi(page, 'Grup Komponen');
  const p = new GrupKomponenPage(page);
  const urutan = (a: string, b: string) => new RegExp(`1\\s*Tarif Dasar\\s*2\\s*${nm(a)}\\s*3\\s*${nm(b)}`);

  const dampak = async (t: Tahap) => {
    await n.langkah('Grup Komponen dipakai oleh Price Plan — menu Price Plan masih "coming soon", jadi dampak belum bisa ditunjukkan', 3_000);
    if (t !== 'hapus') {
      await p.goto({ search: GR });
      await n.langkah('Yang bisa dilihat: urutan hitung tarif di daftar Grup');
      await n.sorot(p.barisKode(GR), 2_000);
    }
    return [`Dampak ${t}: belum ada modul pemakai (Price Plan coming soon) ➖`];
  };

  await rekamAlur(n, {
    judul: 'Grup Komponen',
    mulai: '/tariff-component-groups',
    dampakSingkat: 'Price Plan — belum tersedia',
    catatan: `CMS ASDP (dev) · 2 komponen uji (${KM_A}, ${KM_B}) sudah disiapkan · semua dihapus di akhir`,
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Kode "${GR}", Nama "${NAMA}"`);
      await p.kode.fill(GR);
      await p.nama.fill(NAMA);
      await n.langkah('Tambah komponen berurutan: 1 Tarif Dasar → 2 komponen A → 3 komponen B');
      await p.tambahKomponen('Tarif Dasar');
      await p.tambahKomponen(nm(KM_A));
      await p.tambahKomponen(nm(KM_B));
      expect(await p.urutanForm()).toEqual(['Tarif Dasar', nm(KM_A), nm(KM_B)]);
      await n.sorot(p.barisKomponen.first().locator('xpath=ancestor::table[1]'), 2_000);
      await simpanForm(n, p);
      await p.goto({ search: GR });
      await expect(p.barisKode(GR)).toContainText(urutan(KM_A, KM_B));
      await expect(p.barisKode(GR)).toContainText('Aktif');
      await n.langkah('✅ Grup muncul: urutan hitung 1 Tarif Dasar · 2 A · 3 B, Aktif');
      await n.sorot(p.barisKode(GR), 2_000);
    },
    async ubah() {
      await p.goto({ search: GR });
      await menuBaris(n, p, p.barisKode(GR), /^(Ubah|Edit) Data$/);
      await n.langkah('Geser komponen B ke atas komponen A (urutan hitung berubah)');
      const geser = p.barisKomponen.nth(2).getByRole('button', { name: /^Geser untuk mengubah urutan/ });
      await geser.focus();
      await page.keyboard.press('Space');
      await n.jeda(400);
      await page.keyboard.press('ArrowUp');
      await n.jeda(400);
      await page.keyboard.press('Space');
      await n.jeda(600);
      expect(await p.urutanForm()).toEqual(['Tarif Dasar', nm(KM_B), nm(KM_A)]);
      await n.sorot(p.barisKomponen.first().locator('xpath=ancestor::table[1]'), 2_000);
      await simpanForm(n, p);
      await p.goto({ search: GR });
      await expect(p.barisKode(GR)).toContainText(urutan(KM_B, KM_A));
      await n.langkah('✅ Urutan di daftar: 1 Tarif Dasar · 2 B · 3 A');
      await n.sorot(p.barisKode(GR), 2_000);
    },
    async hapus() {
      await p.goto({ search: GR });
      await menuBaris(n, p, p.barisKode(GR), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: GR });
      expect(await p.totalData()).toBe(0);
      await n.langkah(`✅ Cari "${GR}" → 0 data`);
      await n.sorot(p.ringkasan, 1_500);
    },
    dampak,
  });
});
