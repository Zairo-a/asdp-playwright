import { test, expect } from '@playwright/test';
import { GolonganPage } from '../UI/pages/golongan.pages';
import { RutePage } from '../UI/pages/rute.pages';
import { DATA as KA, KeberangkatanListPage } from '../UI/pages/kapasitas.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import {
  rekamBabak, namaVideo, babakCari, babakFilterCentang, babakFilterStatus, babakSort, babakHalaman, babakMenuBaris, type Babak,
} from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF 2 & 3 — GOLONGAN KENDARAAN (HANYA MELIHAT).
 *  VID-GK-02 jelajah : cari kode & nama → filter Kategori → filter Nonaktif → urutkan Nilai SUP → halaman → menu aksi
 *  VID-GK-03 SUP     : "Nilai SUP" di master = "SUP / unit" di alokasi Jadwal rute = di Keberangkatan (form dibuka, tidak disimpan)
 */
const ADA = process.env.GK_KODE ?? 'IVA'; // golongan aktif yang sudah ada
const RUTE = process.env.RJ_RUTE_KODE ?? 'LMB-PGA';
const JADWAL = process.env.RJ_JADWAL_KODE ?? `${RUTE}-1500`;
const angka = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));

test.afterEach(async ({ page }) => { await simpanVideo(page, 'golongan-alur-jelajah'); });

test('[Video] VID-GK-02 Golongan: cari → filter kategori & status → urutkan SUP → halaman → menu aksi', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  namaVideo('golongan-alur-2-jelajah');
  const n = new Narasi(page, 'Golongan Kendaraan');
  const p = new GolonganPage(page);
  await page.goto('/vehicle-classes');
  await rekamBabak(n, 'Golongan Kendaraan · Menjelajah Data', 'CMS ASDP (dev)', [
    babakCari(n, p, ADA),
    babakCari(n, p, 'truk', 'Nama'),
    babakFilterCentang(n, p, { kolom: 'Kategori', opsi: 'Kendaraan Barang', judul: 'Filter kategori Kendaraan Barang' }),
    babakFilterStatus(n, p, 'Nonaktif'),
    babakSort(n, p, 'Nilai SUP', 'angka'),
    babakHalaman(n, p),
    babakMenuBaris(n, p, ADA, ['Ubah Data', /Nonaktifkan|Aktifkan/, 'Hapus Data']),
  ], { lihatSaja: 'alur menjelajah data (cari, filter, urutkan) — tidak ada data yang diubah' });
});

test('[Video] VID-GK-03 Golongan: Nilai SUP master sama di Jadwal rute & Keberangkatan', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('golongan-alur-3-nilai-sup');
  const n = new Narasi(page, 'Golongan Kendaraan');
  const p = new GolonganPage(page);
  let master: Record<string, number> = {};
  const diMaster: Babak = {
    judul: 'Catat Nilai SUP di master',
    async jalan() {
      await p.goto();
      await p.tungguData();
      await n.langkah('Limit 50 → semua golongan tampil, catat kolom "Nilai SUP"');
      await p.setLimit(50);
      const kode = await p.nilaiKolom('Golongan');
      const sup = await p.nilaiKolom('Nilai SUP');
      master = Object.fromEntries(kode.map((k, i) => [k, angka(sup[i])]));
      await n.sorot(p.tabel.locator('thead').getByRole('button', { name: 'Nilai SUP', exact: true }), 1_200);
      await n.sorot(p.tabel, 2_000);
      expect(Object.keys(master).length, 'ada golongan di master').toBeGreaterThan(0);
      await n.langkah(`✅ ${Object.keys(master).length} golongan dicatat, mis. ${Object.entries(master).slice(0, 3).map(([k, v]) => `${k} = ${v}`).join(', ')}`, 2_000);
      return `${Object.keys(master).length} golongan`;
    },
  };
  const diJadwal: Babak = {
    judul: `SUP / unit di Jadwal rute ${JADWAL}`,
    async jalan() {
      const r = new RutePage(page);
      await n.langkah(`Buka Jadwal Rute ${RUTE} → ubah jadwal ${JADWAL} → langkah 3/5 (alokasi kendaraan) — tidak disimpan`);
      await r.goto({ search: RUTE });
      const d = await r.bukaDetail(RUTE);
      await d.bukaEditJadwal(JADWAL);
      await d.keLangkah('3/5');
      const label = await d.form.getByRole('combobox', { name: /^Tipe / }).evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/^Tipe /, '')));
      expect(label.length, `kapal jadwal ${JADWAL} membawa golongan kendaraan`).toBeGreaterThan(0);
      let cocok = 0;
      for (const g of label) {
        if (master[g] === undefined) continue;
        const baris = d.barisAlokasi(g);
        const sup = angka((await baris.locator('td').nth(1).innerText()).trim());
        await n.sorot(baris, 1_200);
        expect(sup, `SUP / unit golongan ${g}`).toBe(master[g]);
        await n.langkah(`✅ ${g}: ${sup} = master ${master[g]}`, 900);
        cocok++;
      }
      await d.batalForm('Close');
      return `${cocok} golongan cocok`;
    },
  };
  const diKeberangkatan: Babak = {
    judul: 'SUP / unit di Keberangkatan',
    async jalan() {
      const list = new KeberangkatanListPage(page);
      await n.langkah(`Buka Keberangkatan ${KA.tanggalUji} → ${KA.jadwalA} → tab Alokasi → Kendaraan`);
      await list.gotoTanggal(KA.tanggalUji);
      const d = await list.bukaDetail(KA.jadwalA);
      await d.bukaTab('Alokasi');
      await d.bukaSubTab('Kendaraan');
      await n.sorot(page.locator('main:not(:has(main))').locator('table').first(), 2_000);
      const daftar = await d.daftarGolongan();
      expect(daftar.length, 'keberangkatan uji punya golongan kendaraan').toBeGreaterThan(0);
      let cocok = 0;
      for (const g of daftar) {
        if (master[g] === undefined) continue;
        const sup = (await d.golongan(g)).supPerUnit;
        expect(sup, `SUP / unit golongan ${g}`).toBe(master[g]);
        cocok++;
      }
      await n.langkah(`✅ ${cocok} golongan: SUP / unit di Keberangkatan sama dengan master`, 2_000);
      return `${cocok} golongan cocok`;
    },
  };
  await page.goto('/vehicle-classes');
  await rekamBabak(n, 'Golongan Kendaraan · Nilai SUP Konsisten', 'CMS ASDP (dev) · master → Jadwal rute → Keberangkatan', [diMaster, diJadwal, diKeberangkatan],
    { lihatSaja: 'membandingkan Nilai SUP di 3 menu; form jadwal hanya dibuka lalu ditutup' });
});
