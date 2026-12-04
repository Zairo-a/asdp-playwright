import { test, expect } from '@playwright/test';
import { DATA, TemplateAlokasiPage } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 — TEMPLATE ALOKASI RUTE (HANYA MELIHAT). ID: VID-TA-02
 * Rute wajib dipilih dulu → pilih rute → kolom kelas & Retail = 100% − Mitra − Korporasi → tab Kendaraan (golongan)
 * → ubah % lalu Batal (nilai kembali, tidak ada yang tersimpan) → tautan "Buka di Jadwal Rute".
 * PENGAMAN: setiap permintaan menyimpan template (selain GET) DIBLOKIR selama video.
 */
test.afterEach(async ({ page }) => { await simpanVideo(page, 'template-alokasi-alur-2-jelajah'); });

test('[Video] VID-TA-02 Template Alokasi: pilih rute → Retail otomatis → tab Kendaraan → ubah lalu Batal', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('template-alokasi-alur-2-lihat-dan-batal');
  const tulis: string[] = [];
  await page.route(/template/, async (r) => {
    if (r.request().method() !== 'GET') { tulis.push(`${r.request().method()} ${r.request().url()}`); return r.abort(); }
    return r.continue();
  });
  const n = new Narasi(page, 'Template Alokasi Rute');
  const t = new TemplateAlokasiPage(page);
  const awal: Babak = {
    judul: 'Rute wajib dipilih dulu',
    async jalan() {
      await t.bukaKosong();
      await n.sorot(t.rute, 1_200);
      await expect(t.main.getByText(/Pilih rute terlebih dahulu/i).first()).toBeVisible();
      await n.sorot(t.main.getByText(/Pilih rute terlebih dahulu/i).first(), 1_800);
      await n.langkah('✅ Sebelum rute dipilih, template belum tampil', 1_500);
    },
  };
  const pilihRute: Babak = {
    judul: `Pilih rute ${DATA.rute}`,
    async jalan() {
      await n.langkah(`Pilih Rute "${DATA.rute}"`);
      await t.buka(DATA.rute);
      const kolom = await t.kolom();
      await n.sorot(t.tabelTemplate.locator('thead'), 1_800);
      await n.langkah(`Kolom = kelas di rute ini: ${kolom.join(', ')}`, 1_800);
      const retail = t.tabelTemplate.locator('tbody tr').filter({ hasText: /^\s*Retail/ });
      await n.sorot(retail, 2_000);
      await n.langkah('✅ Baris Retail dihitung otomatis: 100% − Mitra − Korporasi', 1_800);
      return kolom.join(', ');
    },
  };
  const kendaraan: Babak = {
    judul: 'Tab Kendaraan: per golongan',
    async jalan() {
      await t.tabTpl('Kendaraan');
      await n.sorot(t.tabelTemplate.locator('thead'), 2_000);
      await n.langkah('✅ Tab Kendaraan: kolom = golongan kendaraan rute ini', 1_500);
      await t.tabTpl('Penumpang');
    },
  };
  const batal: Babak = {
    judul: 'Ubah % Mitra lalu Batal',
    async jalan() {
      const isian = t.persen('Mitra', DATA.kelas);
      const lama = await isian.inputValue();
      await n.langkah(`Ubah % Mitra kelas ${DATA.kelas}: ${lama} → 7`);
      await t.isiPersen('Mitra', DATA.kelas, '7');
      await n.sorot(isian, 1_500);
      await n.langkah('Klik "Batal"');
      await n.sorot(t.btnBatalTpl, 800);
      await t.btnBatalTpl.click();
      await expect(isian).toHaveValue(lama);
      await n.sorot(isian, 1_500);
      expect(tulis, 'tidak ada permintaan simpan').toEqual([]);
      await n.langkah(`✅ Nilai kembali ${lama}; tidak ada yang tersimpan`, 1_800);
    },
  };
  const tautan: Babak = {
    judul: 'Tautan ke Jadwal Rute',
    async jalan() {
      await expect(t.linkJadwalRute).toBeVisible();
      await n.sorot(t.linkJadwalRute, 2_000);
      await n.langkah('✅ "Buka di Jadwal Rute" mengarah ke rute yang sama', 1_500);
    },
  };
  await page.goto('/capacity-templates');
  await rekamBabak(n, 'Template Alokasi Rute · Lihat & Batal', 'CMS ASDP (dev)', [awal, pilihRute, kendaraan, batal, tautan],
    { lihatSaja: 'nilai hanya diubah lalu dibatalkan; permintaan simpan diblokir selama video' });
});
