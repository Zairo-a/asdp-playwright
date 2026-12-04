import { test, expect } from '@playwright/test';
import { KapalPage } from '../UI/pages/kapal.pages';
import { Narasi, simpanVideo, tunjukkanOpsi } from './pages/narasi';
import {
  rekamBabak, namaVideo, babakCari, babakFilterStatus, babakSort, babakHalaman, babakKolom, babakExport, babakMenuBaris, type Babak,
} from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 & 3 — KAPAL (HANYA MEMBACA / form dibuka tanpa disimpan).
 *  VID-KP-02 jelajah : cari → filter Aktif → urutkan GRT → kolom IMO → halaman → export → menu aksi
 *  VID-KP-03 wizard  : pilihan master (jenis, perusahaan, pelabuhan) → langkah 1 → 2 → Kembali (isian tetap)
 *                      → Batal → "Kembali" (isian tetap) → tutup tanpa simpan
 */
const ADA = process.env.KP_KODE ?? 'QAWTAXI01'; // kapal QA yang sudah ada (dibuka saja)
const L1 = { kode: 'QAXRO', nama: 'QA VIDEO CONTOH', jenis: 'Water Taxi', grt: '100', perusahaan: 'PT. Dharma Lautan Utama', pelabuhan: 'LEMBAR' };

test.afterEach(async ({ page }) => { await simpanVideo(page, 'kapal-alur-jelajah'); });

test('[Video] VID-KP-02 Kapal: cari → filter → urutkan GRT → kolom IMO → halaman → export → menu aksi', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('kapal-alur-2-jelajah');
  const n = new Narasi(page, 'Kapal');
  const p = new KapalPage(page);
  await page.goto('/vessels');
  await rekamBabak(n, 'Kapal · Menjelajah Data', 'CMS ASDP (dev) · hanya membaca, tidak ada data yang diubah', [
    babakCari(n, p, ADA),
    babakFilterStatus(n, p, 'Aktif', 'Status', ['SKKP Kedaluwarsa']),
    babakSort(n, p, 'GRT', 'angka'),
    babakKolom(n, p, 'IMO'),
    babakHalaman(n, p),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, [/^(Ubah|Edit) Data$/, /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});

test('[Video] VID-KP-03 Kapal: pilihan data master → wizard maju-mundur (isian tetap) → batal tanpa simpan', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kapal-alur-3-wizard');
  const n = new Narasi(page, 'Kapal');
  const p = new KapalPage(page);
  const master: Babak = {
    judul: 'Pilihan form berasal dari data master',
    async jalan() {
      await p.goto();
      await n.langkah('Klik "Tambah" → form 5 langkah');
      await p.bukaTambah();
      const hasil: string[] = [];
      for (const [cb, label, cari, pola] of [
        [p.jenis, 'Jenis kapal', '', /Water Taxi/],
        [p.perusahaan, 'Perusahaan', 'Dharma', /Dharma Lautan Utama/],
        [p.pelabuhan, 'Pelabuhan pangkalan', 'LEMBAR', /LEMBAR/],
      ] as const) {
        await n.langkah(`Buka pilihan "${label}"${cari ? `, cari "${cari}"` : ''}`, 800);
        const ada = await tunjukkanOpsi(n, p.popover, cb, cari, pola);
        expect(ada, `pilihan ${label} berisi ${pola}`).toBe(true);
        hasil.push(label);
      }
      await n.langkah('✅ Jenis kapal, Perusahaan & Pelabuhan diambil dari menu master masing-masing', 1_800);
      return hasil.join(', ');
    },
  };
  const majuMundur: Babak = {
    judul: 'Langkah 1 → 2 → Kembali: isian tidak hilang',
    async jalan() {
      await n.langkah(`Langkah 1/5 · Kode "${L1.kode}", Nama, Jenis ${L1.jenis}, GRT ${L1.grt}, perusahaan, pelabuhan`);
      await p.isiLangkah1(L1);
      await n.sorot(p.form, 1_500);
      await p.lanjutKe('2/5');
      await n.langkah('Langkah 2/5 · Jumlah ABK 7, pelampung 90');
      await p.isiLangkah2({ abk: '7', pelampung: '90' });
      await n.sorot(p.form, 1_200);
      await n.langkah('Klik "Kembali" → langkah 1');
      await p.btnForm('Kembali').click();
      await expect(p.langkah()).toHaveText('1/5');
      await expect(p.kode).toHaveValue(L1.kode);
      await expect(p.jenis).toContainText(L1.jenis);
      await n.sorot(p.kode, 1_500);
      await n.langkah('✅ Isian langkah 1 masih ada · maju lagi ke langkah 2');
      await p.lanjutKe('2/5');
      await expect(p.abk).toHaveValue('7');
      await expect(p.pelampung).toHaveValue('90');
      await n.sorot(p.abk, 1_500);
      await n.langkah('✅ Isian langkah 2 juga masih ada', 1_500);
    },
  };
  const batal: Babak = {
    judul: 'Batal → "Kembali" → tutup tanpa simpan',
    async jalan() {
      await n.langkah('Klik "Batal" → muncul konfirmasi → pilih "Kembali"');
      expect(await p.batalForm('Batal', 'Kembali'), 'form terisi → ada konfirmasi').toBe(true);
      await expect(p.abk).toHaveValue('7');
      await n.sorot(p.form, 1_500);
      await n.langkah('✅ Form tetap terbuka, isian aman · sekarang tutup → "Ya, Batalkan"');
      await p.batalForm('Close', 'Ya, Batalkan');
      await p.goto({ search: L1.kode });
      await p.tungguData();
      await expect(p.baris(L1.kode)).toHaveCount(0);
      await n.sorot(p.ringkasan, 1_500);
      await n.langkah(`✅ "${L1.kode}" tidak tersimpan`, 1_800);
    },
  };
  await page.goto('/vessels');
  await rekamBabak(n, 'Kapal · Wizard Tambah', 'CMS ASDP (dev) · form hanya dibuka, tidak disimpan', [master, majuMundur, batal], { lihatSaja: 'wizard Tambah Kapal hanya dicoba maju-mundur lalu dibatalkan, tidak disimpan' });
});
