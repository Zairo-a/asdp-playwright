import { test, expect } from '@playwright/test';
import { PelabuhanPage } from '../UI/pages/master-data.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import {
  rekamBabak, namaVideo, babakCari, babakFilterStatus, babakSort, babakHalaman, babakKolom, babakExport, type Babak,
} from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 & 3 — PELABUHAN (HANYA MEMBACA / form dibuka tanpa disimpan).
 *  VID-PL-02 jelajah  : cari kode & nama → zona waktu per provinsi → urutkan → limit & halaman → filter → kolom → export
 *  VID-PL-03 form     : kota → provinsi otomatis → mode kapasitas "Pelabuhan 24 jam" → Batal (tidak tersimpan)
 *                       → hapus massal ADONARA dibatalkan (data tetap)
 */
const KODE_ADA = 'ADN'; // ADONARA (NTT, WITA)
const KODE_WIB = 'AJB'; // pelabuhan di Sumatera Utara (WIB)

test.afterEach(async ({ page }) => { await simpanVideo(page, 'pelabuhan-alur-jelajah'); });

test('[Video] VID-PL-02 Pelabuhan: cari → zona waktu → urutkan → halaman → filter → kolom → export', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('pelabuhan-alur-2-jelajah');
  const n = new Narasi(page, 'Pelabuhan');
  const p = new PelabuhanPage(page);
  const zona: Babak = {
    judul: 'Zona waktu mengikuti provinsi',
    async jalan() {
      await p.goto();
      await p.tungguData();
      const hasil: string[] = [];
      for (const [kode, harap] of [[KODE_ADA, 'WITA'], [KODE_WIB, 'WIB']] as const) {
        await p.goto({ search: kode });
        await p.tungguData();
        const z = await p.sel(kode, 'Zona Waktu');
        await n.sorot(p.baris(kode), 1_800);
        expect(z, `zona waktu ${kode}`).toContain(harap);
        await n.langkah(`✅ ${kode}: zona waktu ${z}`, 1_500);
        hasil.push(`${kode} ${harap}`);
      }
      return hasil.join(' · ');
    },
  };
  await page.goto('/outlets');
  await rekamBabak(n, 'Pelabuhan · Menjelajah Data', 'CMS ASDP (dev) · hanya membaca, tidak ada data yang diubah', [
    babakCari(n, p, KODE_ADA),
    babakCari(n, p, 'adonara', 'Nama Pelabuhan'),
    zona,
    babakSort(n, p, 'Kode'),
    babakHalaman(n, p, 25),
    babakFilterStatus(n, p, 'Nonaktif', 'Aktif'),
    babakKolom(n, p, 'Kota'),
    babakExport(n, p, KODE_ADA),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});

test('[Video] VID-PL-03 Pelabuhan: form Tambah (kota → provinsi, mode 24 jam) dibatalkan → hapus massal dibatalkan', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('pelabuhan-alur-3-form-dan-batal');
  const n = new Narasi(page, 'Pelabuhan');
  const p = new PelabuhanPage(page);
  const form: Babak = {
    judul: 'Isi form Tambah: kota → provinsi',
    async jalan() {
      await p.goto();
      await n.langkah('Klik "Tambah" → isi Kode & Nama contoh');
      await p.bukaTambah();
      await p.isiLangkah1({ kode: 'QAX', nama: 'QA VIDEO CONTOH' });
      await n.langkah('Pilih Kota / Kabupaten "Kota Cilegon"');
      await p.isiLangkah1({ kotaCari: 'Cilegon', kota: 'Kota Cilegon' });
      await expect(p.form).toContainText('Provinsi (Banten)');
      await n.sorot(p.form.getByText(/Provinsi \(Banten\)/).first(), 2_000);
      await n.langkah('✅ Provinsi Banten terisi otomatis dari kota', 1_500);
    },
  };
  const mode: Babak = {
    judul: 'Mode kapasitas: Per kapal → Pelabuhan 24 jam',
    async jalan() {
      await n.langkah('Klik "Selanjutnya" → langkah 2 (kapasitas)');
      await p.lanjut();
      await expect(p.modeRadio('Per kapal')).toBeChecked();
      await n.sorot(p.modeKartu('Per kapal'), 1_500);
      await n.langkah('Default "Per kapal" → pilih "Pelabuhan 24 jam"');
      await p.modeKartu('Pelabuhan 24 jam').click();
      await expect(p.kapPenumpangHarian).toBeVisible();
      await expect(p.kapKendaraanHarian).toBeVisible();
      await n.sorot(p.kapPenumpangHarian, 1_200);
      await n.sorot(p.kapKendaraanHarian, 1_200);
      await n.langkah('✅ Muncul 2 kolom: kapasitas penumpang & kendaraan harian', 1_800);
    },
  };
  const batal: Babak = {
    judul: 'Batal → data tidak tersimpan',
    async jalan() {
      await n.langkah('Klik "Batal" → konfirmasi "Ya, Batalkan"');
      await p.batalForm('Batal', 'Ya, Batalkan');
      await expect(p.form).toBeHidden();
      await p.goto({ search: 'QAX' });
      await p.tungguData();
      await expect(p.baris('QAX')).toHaveCount(0);
      await n.sorot(p.ringkasan, 1_500);
      await n.langkah('✅ Cari "QAX" → tidak ada (form tidak disimpan)', 1_800);
    },
  };
  const massalBatal: Babak = {
    judul: `Hapus massal ${KODE_ADA} lalu Batal`,
    async jalan() {
      await p.goto({ search: KODE_ADA });
      await p.tungguData();
      await n.langkah(`Centang baris ${KODE_ADA} → tombol "Hapus (1)"`);
      await p.baris(KODE_ADA).getByRole('checkbox').check();
      await expect(p.btnHapusMassal).toHaveText('Hapus (1)');
      await n.sorot(p.btnHapusMassal, 1_000);
      await p.btnHapusMassal.click();
      await expect(p.konfirmasi).toContainText(`${KODE_ADA} - ADONARA`);
      await n.sorot(p.konfirmasi, 2_200);
      await n.langkah('Klik "Batal"');
      await p.konfirmasiKlik('Batal');
      await expect(p.baris(KODE_ADA)).toBeVisible();
      await n.sorot(p.baris(KODE_ADA), 1_500);
      await n.langkah(`✅ ${KODE_ADA} tetap ada`, 1_500);
    },
  };
  await page.goto('/outlets');
  await rekamBabak(n, 'Pelabuhan · Form & Pembatalan', 'CMS ASDP (dev) · form hanya dibuka, semua dibatalkan', [form, mode, batal, massalBatal], { lihatSaja: 'form hanya dibuka lalu dibatalkan; hapus massal ADONARA juga dibatalkan (pelabuhan asli, tidak boleh dihapus)' });
});
