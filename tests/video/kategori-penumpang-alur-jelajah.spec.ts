import { test, expect } from '@playwright/test';
import { KategoriPage } from '../UI/pages/penumpang.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamBabak, namaVideo, babakCari, babakFilterStatus, babakSort, babakExport, babakMenuBaris, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 & 3 — KATEGORI PENUMPANG (HANYA MELIHAT).
 *  VID-KG-02 jelajah : cari kode & nama → filter Aktif → urutan default (kolom Urutan) → urutkan Usia Min → export → menu aksi
 *  VID-KG-03 form    : nilai bawaan switch (kursi, identitas, status = Ya) → isi → Batal → "Kembali" (isian tetap) → tutup
 */
const ADA = process.env.KG_KODE ?? 'DWS'; // Dewasa

test.afterEach(async ({ page }) => { await simpanVideo(page, 'kategori-penumpang-alur-jelajah'); });

test('[Video] VID-KG-02 Kategori Penumpang: cari → filter → urutan → urutkan usia → export → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('kategori-penumpang-alur-2-jelajah');
  const n = new Narasi(page, 'Kategori Penumpang');
  const p = new KategoriPage(page);
  const urutan: Babak = {
    judul: 'Urutan bawaan mengikuti kolom "Urutan"',
    async jalan() {
      await p.goto();
      await p.tungguData();
      const u = (await p.nilaiKolom('Urutan')).map(Number);
      await n.sorot(p.tabel, 2_000);
      expect(u, 'urutan naik').toEqual([...u].sort((a, b) => a - b));
      await n.langkah(`✅ Urutan tampil: ${u.join(', ')} (sama dengan urutan pilihan penumpang di web)`, 2_000);
    },
  };
  await page.goto('/passenger-categories');
  await rekamBabak(n, 'Kategori Penumpang · Menjelajah Data', 'CMS ASDP (dev)', [
    babakCari(n, p, ADA),
    babakCari(n, p, 'dewasa', 'Nama'),
    babakFilterStatus(n, p, 'Aktif'),
    urutan,
    babakSort(n, p, 'Usia Min', 'angka'),
    babakExport(n, p, ADA),
    babakMenuBaris(n, p, ADA, [/^(Ubah|Edit) Data$/, /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan, export) — tidak ada data yang diubah' });
});

test('[Video] VID-KG-03 Kategori Penumpang: nilai bawaan form → isi → Batal → Kembali → tutup tanpa simpan', async ({ page }) => {
  test.setTimeout(8 * 60_000);
  namaVideo('kategori-penumpang-alur-3-form-bawaan');
  const n = new Narasi(page, 'Kategori Penumpang');
  const p = new KategoriPage(page);
  const bawaan: Babak = {
    judul: 'Nilai bawaan form Tambah',
    async jalan() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      for (const [sw, label] of [[p.pakaiKursi, 'Pakai kursi'], [p.wajibIdentitas, 'Wajib identitas'], [p.status, 'Status Aktif']] as const) {
        await expect(sw).toHaveAttribute('aria-checked', 'true');
        await n.sorot(sw, 1_000);
        await n.langkah(`✅ ${label} = Ya (bawaan)`, 900);
      }
    },
  };
  const batal: Babak = {
    judul: 'Batal → "Kembali" → tutup tanpa simpan',
    async jalan() {
      await n.langkah('Isi Kode "QX" & Nama "QA VIDEO CONTOH"');
      await p.isi({ kode: 'QX', nama: 'QA VIDEO CONTOH' });
      await n.langkah('Klik "Batal" → konfirmasi → pilih "Kembali"');
      expect(await p.batalForm('Batal', 'Kembali'), 'form terisi → ada konfirmasi').toBe(true);
      await expect(p.kode).toHaveValue('QX');
      await n.sorot(p.kode, 1_500);
      await n.langkah('✅ Isian tetap ada · sekarang tutup → "Ya, Batalkan"');
      await p.batalForm('Close', 'Ya, Batalkan');
      await p.goto({ search: 'QX' });
      await p.tungguData();
      await expect(p.baris('QX')).toHaveCount(0);
      await n.sorot(p.ringkasan, 1_200);
      await n.langkah('✅ "QX" tidak tersimpan', 1_500);
    },
  };
  await page.goto('/passenger-categories');
  await rekamBabak(n, 'Kategori Penumpang · Form Tambah', 'CMS ASDP (dev)', [bawaan, batal],
    { lihatSaja: 'form hanya dibuka & diisi lalu dibatalkan, tidak disimpan' });
});
