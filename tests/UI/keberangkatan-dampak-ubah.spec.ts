import { test, expect } from '@playwright/test';
import {
  DATA,
  KeberangkatanListPage,
  DetailKeberangkatanPage,
  FerizyPage,
} from './pages/kapasitas.pages';

/**
 * DAMPAK LINTAS HALAMAN dari Keberangkatan & Alokasi (MENGUBAH DATA → butuh ALLOW_WRITE=1)
 *
 *  KA-X10..13  Web reservasi Ferizy             ↔  Aktif/Nonaktif & Online/Offline
 *
 * Test Ferizy hanya jalan kalau FERIZY_READY=1 dan FERIZY_ASAL / FERIZY_TUJUAN diisi
 * (ambil dari URL Ferizy setelah mencari Merak → Bakauheni: ...?asal=XX&tujuan=YY&tgl=...).
 */

test.describe.configure({ mode: 'serial' });

// KA-X01/02 (template ↔ keberangkatan) dipindah ke template-alokasi-ubah.spec.ts (TA-11, TA-06) — desain Template baru 27 Nov.

test.describe('Dampak ke web reservasi Ferizy', () => {
  test.skip(!DATA.ferizySiap || !DATA.ferizyAsal || !DATA.ferizyTujuan,
    'Set FERIZY_READY=1, FERIZY_ASAL, FERIZY_TUJUAN di .env setelah integrasi reservasi siap');

  test('[Positif] KA-X10 keberangkatan Aktif + Online di CMS → muncul di pencarian Ferizy', async ({ page }) => {
    const list = new KeberangkatanListPage(page);
    await list.gotoTanggal(DATA.tanggalUji);
    await list.centangFilter('Online');
    await list.tutupPopover();
    const onlineDiCms = await list.totalData();
    const ferizy = new FerizyPage(page);
    expect(await ferizy.jumlahJadwal(DATA.tanggalUji)).toBe(onlineDiCms);
  });

  test('[Positif] KA-X11 Set Offline di CMS → hilang dari Ferizy; Online lagi → muncul lagi', async ({ page }) => {
    const list = new KeberangkatanListPage(page);
    const ferizy = new FerizyPage(page);
    const awal = await ferizy.jumlahJadwal(DATA.tanggalUji);
    try {
      await list.gotoTanggal(DATA.tanggalUji);
      await list.setOnline(DATA.jadwalA, false);
      await expect.poll(() => ferizy.jumlahJadwal(DATA.tanggalUji), { timeout: 60_000 }).toBe(awal - 1);
    } finally {
      await list.gotoTanggal(DATA.tanggalUji);
      await list.setOnline(DATA.jadwalA, true);
    }
    await expect.poll(() => ferizy.jumlahJadwal(DATA.tanggalUji), { timeout: 60_000 }).toBe(awal);
  });

  test('[Positif] KA-X12 Nonaktifkan di CMS → hilang dari Ferizy; Aktifkan → muncul lagi', async ({ page }) => {
    const list = new KeberangkatanListPage(page);
    const ferizy = new FerizyPage(page);
    const awal = await ferizy.jumlahJadwal(DATA.tanggalUji);
    try {
      await list.gotoTanggal(DATA.tanggalUji);
      await list.setAktif(DATA.jadwalA, false, 'QA cek dampak Ferizy');
      await expect.poll(() => ferizy.jumlahJadwal(DATA.tanggalUji), { timeout: 60_000 }).toBe(awal - 1);
    } finally {
      await list.gotoTanggal(DATA.tanggalUji);
      await list.setAktif(DATA.jadwalA, true, 'QA restore');
    }
    await expect.poll(() => ferizy.jumlahJadwal(DATA.tanggalUji), { timeout: 60_000 }).toBe(awal);
  });

  test('[Edge] KA-X13 kapasitas diturunkan di CMS → sisa kuota di Ferizy ikut turun', async ({ page }) => {
    test.fixme(true, 'Butuh selector kartu jadwal & teks "sisa kuota" di Ferizy — lengkapi setelah halaman hasil reservasi final');
  });
});