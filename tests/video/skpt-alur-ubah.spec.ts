import { test, expect, type Page } from '@playwright/test';
import { SkptPage, TransferPage, tglPendek } from '../UI/pages/kuota.pages';
import { hariDepan } from '../UI/pages/aturan-harga.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, menuBaris, konfirmasiHapus, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — KUOTA SKPT (ALLOW_WRITE=1, project "video") — pola SK-3x (disetujui 24 Nov 2026)
 * Tambah SKPT (LMB-PGA, jadwal LMB-PGA-1015, H+24–H+25, prioritas Sangat Rendah, Penumpang 10%)
 * → Transfer Kuota (form dibuka, TIDAK diajukan): kelompok SKPT punya sisa kursi (dicatat ✅/⚠️, temuan SK-T03)
 * → Ubah 20% → Hapus. SKPT uji dihapus juga sebelum & sesudah. ID: VID-SK-01
 */
const RUTE = /LMB-PGA/;
const JADWAL = process.env.SK_JADWAL ?? 'LMB-PGA-1015';
const MULAI = hariDepan(24);
const AKHIR = hariDepan(25);
const PERIODE = tglPendek(MULAI);

async function hapusQA(page: Page) {
  const p = new SkptPage(page);
  await p.goto();
  for (let i = 0; i < 3; i++) {
    const r = p.baris(JADWAL, PERIODE, 'Sangat Rendah');
    if (!(await r.count())) break;
    await p.aksi(r, 'Hapus');
    await p.konfirmasiKlik(/^(Hapus|Ya.*)$/);
    await p.teksToast();
    await p.goto();
  }
}
const konteks = async (browser: any, f: (pg: Page) => Promise<void>) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await f(await ctx.newPage()); } finally { await ctx.close(); }
};
test.beforeAll(async ({ browser }) => konteks(browser, hapusQA));
test.afterAll(async ({ browser }) => konteks(browser, hapusQA));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'skpt-alur-positif'); });

test('[Video] VID-SK-01 Kuota SKPT: tambah → kelompok SKPT di Transfer Kuota → ubah 20% → hapus', async ({ page }) => {
  const n = new Narasi(page, 'Kuota SKPT');
  const p = new SkptPage(page);
  const baris = () => p.baris(JADWAL, PERIODE, 'Sangat Rendah');

  const dampak = async (t: Tahap) => {
    const tr = new TransferPage(page);
    await n.langkah('Buka Transfer Kuota → "Ajukan Transfer" (form hanya dibuka, tidak diajukan)');
    await tr.goto();
    await tr.bukaAjukan();
    await n.langkah(`Pilih keberangkatan ${PERIODE} · ${JADWAL} → lihat kelompok SKPT di "Sisa bebas"`, 800);
    await tr.pilihKeberangkatan(MULAI, RUTE, new RegExp(JADWAL));
    const sisa = await tr.sisaBebas();
    await n.sorot(tr.form.getByText(/SKPT/).first().or(tr.form).first(), 2_500);
    await tr.tutup();
    const total = Object.values(sisa['SKPT'] ?? {}).reduce((a: number, v) => a + (v ?? 0), 0);
    const ada = total > 0;
    const harap = t !== 'hapus';
    await n.langkah(`${ada === harap ? '✅' : '⚠️'} Kelompok SKPT: ${ada ? `${total} kursi` : 'tidak ada kursi ("–")'}`, 2_500);
    return [`Dampak ${t} ke Transfer Kuota (SKPT ${ada ? total + ' kursi' : '–'}) ${ada === harap ? '✅' : '⚠️ SK-T03'}`];
  };

  await rekamAlur(n, {
    judul: 'Kuota SKPT',
    mulai: '/capacity-skpt',
    dampakSingkat: 'kelompok SKPT di Transfer Kuota',
    async tambah() {
      await p.goto();
      const total = await p.totalData();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Rute LMB-PGA, jadwal ${JADWAL}, periode ${PERIODE} s.d. ${tglPendek(AKHIR)}, prioritas Sangat Rendah, Penumpang 10%`);
      await p.isi({ rute: RUTE, jadwal: new RegExp(JADWAL), prioritas: 'Sangat Rendah', mulai: MULAI, akhir: AKHIR, penumpang: '10' });
      await n.sorot(p.form, 1_800);
      await n.langkah('Klik "Simpan"', 600);
      await p.klikSimpan();
      const toast = await p.teksToast();
      expect(toast).toMatch(/berhasil|ditambahkan/i);
      await n.sorot(p.toast.first(), 1_200);
      await p.goto();
      expect(await p.totalData()).toBe(total + 1);
      await expect(baris()).toHaveCount(1);
      await expect(baris()).toContainText('10%');
      await expect(baris()).toContainText('Aktif');
      await n.langkah('✅ SKPT muncul di daftar: LMB-PGA, Auto, 10%, Aktif');
      await n.sorot(baris(), 2_000);
    },
    async ubah() {
      await p.goto();
      await menuBaris(n, p, baris(), 'Ubah');
      await expect(p.nilaiPenumpang).toHaveValue('10');
      await n.langkah('Ubah Penumpang 10% → 20% → Simpan');
      await p.nilaiPenumpang.fill('20');
      await n.sorot(p.nilaiPenumpang, 1_500);
      await p.klikSimpan();
      expect(await p.teksToast()).toMatch(/berhasil|disimpan|diperbarui|diubah/i);
      await p.goto();
      await expect(baris().first()).toContainText('20%');
      await n.langkah('✅ Daftar: Penumpang 20%');
      await n.sorot(baris(), 2_000);
    },
    async hapus() {
      await p.goto();
      await menuBaris(n, p, baris(), 'Hapus');
      await konfirmasiHapus(n, p, /berhasil|dihapus/i);
      await p.goto();
      await expect(baris()).toHaveCount(0);
      await n.langkah('✅ SKPT uji hilang dari daftar');
      await n.sorot(p.ringkasan.or(p.main).first(), 1_500);
    },
    dampak,
  });
});
