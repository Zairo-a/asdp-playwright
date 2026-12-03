import { test, expect, type Request } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { PenjadwalanPage, AKSI_BARIS, AKSI_MASSAL, KARTU } from './pages/penjadwalan.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { bacaTeksFile } from './pages/baca-file';

/**
 * PENJADWALAN & PENJADWALAN GRUP — BACA SAJA
 * Dialog aksi (Hold, Delay, Nonaktif, Offline, Jadwal Extra, Reset Data, Atur Kendaraan & Kru) dibuka lalu DIBATALKAN.
 * Setiap test memantau request: tidak boleh ada POST/PUT/PATCH/DELETE ke CMS.
 * Tanggal uji jauh: 2 Mei 2027 (rute LMB-PGA, jadwal LMB-PGA-2100 — sama dengan DATA kapasitas).
 * Dibuat 29 Nov 2026. ID: JD-0x (tampilan), JD-1x (dialog aksi dibatalkan), JD-2x (Penjadwalan Grup), JD-T0x (temuan)
 */

const TGL = process.env.JD_TGL ?? '2027-05-02';
const KODE = process.env.JD_KODE ?? 'LMB-PGA-2100';

/** Pasang penjaga: kumpulkan request non-GET ke API CMS selama test. */
function jagaTanpaUbah(page: import('@playwright/test').Page) {
  const ubah: string[] = [];
  const f = (r: Request) => {
    if (/\/api\/proxy\/cms\//.test(r.url()) && r.method() !== 'GET') ubah.push(`${r.method()} ${r.url().replace(/^.*\/api\/proxy\/cms/, '')}`);
  };
  page.on('request', f);
  return () => {
    page.off('request', f);
    return ubah;
  };
}

test.describe('Penjadwalan — tampilan', () => {
  test('[Positif] JD-01 halaman tampil: tab Dashboard/Operasional, toolbar, 4 kartu ringkasan, kolom tabel jadwal', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await expect(p.main.getByRole('tab', { name: 'Dashboard' })).toHaveAttribute('aria-selected', 'true');
    await expect(p.main.getByRole('tab', { name: 'Operasional' })).toBeVisible();
    for (const b of ['Sebelumnya', 'Berikutnya', 'Refresh', 'Filter', 'Export ke Excel']) await expect(p.main.getByRole('button', { name: b, exact: true })).toBeVisible();
    await expect(p.main.getByRole('combobox', { name: 'Pilih Outlet' })).toBeVisible();
    await expect(p.btnAksiMassal).toBeDisabled(); // aktif hanya setelah memilih jadwal
    for (const k of KARTU) expect(await p.kartu(k), k).toBeGreaterThanOrEqual(0);
    const head = (await p.main.locator('table').first().locator('thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(head).toEqual(['Jam', 'Kode Jadwal', 'Kendaraan & Kru', 'Layout', 'Reservasi']);
  });

  test(`[Positif] JD-02 navigasi tanggal: ?date=${TGL} → tombol tanggal sesuai; Berikutnya +1 hari; Sebelumnya −1 hari`, async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await expect(p.btnTanggal).toHaveText(/02 Mei 2027/);
    let datang = p.tungguDaftar();
    await p.main.getByRole('button', { name: 'Berikutnya', exact: true }).click();
    await datang;
    await expect(p.btnTanggal).toHaveText(/03 Mei 2027/);
    for (let i = 0; i < 2; i++) {
      datang = p.tungguDaftar();
      await p.main.getByRole('button', { name: 'Sebelumnya', exact: true }).click();
      await datang;
    }
    await expect(p.btnTanggal).toHaveText(/01 Mei 2027/);
  });

  test(`[Positif] JD-03 jadwal ${KODE} tampil dengan jam & kode; menu Aksi baris berisi 8 aksi`, async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await expect(p.baris(KODE)).toHaveCount(1);
    await expect(p.baris(KODE)).toContainText(KODE.slice(-4, -2) + ':' + KODE.slice(-2));
    expect(await p.daftarMenu(await p.menuBaris(KODE))).toEqual(AKSI_BARIS);
  });

  test('[Positif] JD-04 centang 1 jadwal → tombol Aksi massal aktif, berisi aksi massal (Set Aktif/Online/Release, Batalkan Delay…); lepas → nonaktif lagi', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.pilihBaris(KODE);
    await expect(p.btnAksiMassal).toBeEnabled();
    await p.btnAksiMassal.click();
    await expect(p.menu).toBeVisible();
    expect(await p.daftarMenu(p.menu)).toEqual(AKSI_MASSAL);
    await p.pilihBaris(KODE, false);
    await expect(p.btnAksiMassal).toBeDisabled();
  });

  test('[Positif] JD-05 Filter: Status (Aktif, Nonaktif, Hold, Offline, Terlambat) & Kendaraan Diatur (Ya/Tidak)', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.main.getByRole('button', { name: 'Filter', exact: true }).click();
    const pop = p.popover.last();
    await expect(pop).toBeVisible();
    for (const s of ['Aktif', 'Nonaktif', 'Hold', 'Offline', 'Terlambat']) await expect(pop.getByRole('checkbox', { name: s, exact: true })).toBeVisible();
    for (const s of ['Ya', 'Tidak']) await expect(pop.getByRole('radio', { name: s, exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('[Positif] JD-06 Pilih Outlet berisi LEMBAR & PADANG BAI; tab Operasional tanpa rute → "Data Belum Dipilih"', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.main.getByRole('combobox', { name: 'Pilih Outlet' }).click();
    for (const o of ['LEMBAR', 'PADANG BAI']) await expect(page.getByRole('option', { name: o, exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await p.main.getByRole('tab', { name: 'Operasional' }).click();
    await expect(p.main.getByRole('combobox', { name: 'Pilih Rute' })).toBeVisible();
    await expect(p.main.getByText('Data Belum Dipilih')).toBeVisible();
  });

  test('[Positif] JD-07 Export ke Excel → file berisi kode jadwal yang tampil', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), p.main.getByRole('button', { name: 'Export ke Excel' }).click()]);
    const isi = bacaTeksFile((await dl.path())!);
    expect(isi.length).toBeGreaterThan(0);
    test.info().annotations.push({ type: 'info', description: `export: ${dl.suggestedFilename()} — berisi ${KODE}: ${isi.includes(KODE)}` });
    expect(isi).toMatch(/LMB-PGA|PGA-LMB|Kode/i);
  });

  test('[Dampak] JD-08 kartu "Belum Diatur" ≤ "Jadwal Dibuka" + "Jadwal Ditutup"; jumlah baris jadwal = jumlah total di kartu rute', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const [buka, tutup, belum] = [await p.kartu('Jadwal Dibuka'), await p.kartu('Jadwal Ditutup'), await p.kartu('Belum Diatur')];
    expect(belum, `belum diatur ${belum}, dibuka ${buka}, ditutup ${tutup}`).toBeLessThanOrEqual(buka + tutup);
    // kartu rute "LEMBAR → PADANG BAI · N jadwal total" vs baris berkode LMB-PGA-
    const teks = await p.main.innerText();
    const m = teks.match(/LEMBAR → PADANG BAI\s*\n?\s*(\d+) jadwal total/);
    test.skip(!m, 'kartu rute LEMBAR → PADANG BAI tidak ditemukan di tanggal ini');
    const kode = (await p.kodeTampil()).filter((k) => /^LMB-PGA-/.test(k));
    expect(kode.length, `baris LMB-PGA (${kode.length}) vs kartu (${m![1]})`).toBe(Number(m![1]));
  });
});

test.describe('Penjadwalan — dialog aksi dibuka lalu dibatalkan (tidak mengubah data)', () => {
  test('[Negatif] JD-10 Set Hold: Simpan tanpa alasan → "Alasan wajib diisi"; Batal → tidak ada perubahan', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const selesai = jagaTanpaUbah(page);
    await p.aksiBaris(KODE, 'Set Hold');
    await expect(p.dialog.getByRole('heading', { name: 'Hold Jadwal' })).toBeVisible();
    await p.dialog.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(p.dialog.getByRole('alert')).toContainText('Alasan wajib diisi');
    await expect(p.dialog).toBeVisible();
    await p.dialog.getByRole('button', { name: 'Batal', exact: true }).click();
    await expect(p.dialog).toBeHidden();
    expect(selesai()).toEqual([]);
  });

  test('[Negatif] JD-11 Tandai Delay: estimasi 0 / negatif → "harus lebih dari 0"; Batal → tidak ada perubahan', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const selesai = jagaTanpaUbah(page);
    await p.aksiBaris(KODE, 'Tandai Delay');
    const menit = p.dialog.getByRole('spinbutton', { name: 'Estimasi Keterlambatan (menit)' });
    for (const v of ['0', '-5']) {
      await menit.fill(v);
      await p.dialog.getByRole('button', { name: 'Konfirmasi', exact: true }).click();
      await expect(p.dialog.getByRole('alert').filter({ hasText: 'Estimasi Keterlambatan' }), `nilai ${v}`).toContainText('harus lebih dari 0');
      await expect(p.dialog).toBeVisible();
    }
    await p.dialog.getByRole('button', { name: 'Batal', exact: true }).click();
    await expect(p.dialog).toBeHidden();
    expect(selesai()).toEqual([]);
  });

  test('[Negatif] JD-12 Set Nonaktif / Set Offline / Buat Jadwal Extra / Reset Data: konfirmasi tampil dengan pesan yang benar → Batal → tidak ada perubahan', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const awal = (await p.baris(KODE).innerText()).replace(/\s+/g, ' ');
    const selesai = jagaTanpaUbah(page);
    const harap: Record<string, RegExp> = {
      'Set Nonaktif': /1 jadwal yang dipilih/,
      'Set Offline': /1 jadwal yang dipilih/,
      'Buat Jadwal Extra': /menyalin informasi dari jadwal yang dipilih/,
      'Reset Data': /dihapus secara permanen/,
    };
    for (const [aksi, pesan] of Object.entries(harap)) {
      await p.aksiBaris(KODE, aksi);
      await expect(p.konfirmasi, aksi).toBeVisible();
      await expect(p.konfirmasi.getByRole('heading', { name: `${aksi}?` })).toBeVisible();
      await expect(p.konfirmasi, aksi).toContainText(pesan);
      await p.konfirmasi.getByRole('button', { name: 'Batal', exact: true }).click();
      await expect(p.konfirmasi).toBeHidden();
    }
    expect(selesai()).toEqual([]);
    await p.goto(TGL);
    expect((await p.baris(KODE).innerText()).replace(/\s+/g, ' ')).toBe(awal);
  });

  test('[Positif] JD-13 Atur Kendaraan & Kru: form "Data Penjadwalan Operasional <kode>" (Kendaraan, Kru, Aktivasi, Status, Periode, Pengecualian) → Batal tanpa menyimpan', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const selesai = jagaTanpaUbah(page);
    await p.baris(KODE).getByRole('button', { name: `Atur Kendaraan & Kru ${KODE}` }).click();
    const d = p.dialog;
    await expect(d.getByRole('heading', { name: `Data Penjadwalan Operasional ${KODE}` })).toBeVisible();
    for (const c of ['Kendaraan', 'Kru']) await expect(d.getByRole('combobox', { name: c, exact: true })).toBeVisible();
    for (const s of ['Aktivasi', 'Status']) await expect(d.getByRole('switch', { name: s, exact: true })).toBeVisible();
    await expect(d.getByRole('button', { name: /^Terapkan Periode/ })).toBeVisible();
    for (const r of ['Tanpa Pengecualian', 'Tanggal', 'Hari']) await expect(d.getByRole('radio', { name: r, exact: true })).toBeVisible();
    await expect(d.getByRole('radio', { name: 'Tanpa Pengecualian' })).toBeChecked();
    await d.getByRole('button', { name: 'Batal', exact: true }).click();
    const k = page.getByRole('button', { name: 'Ya, Batalkan' });
    if (await k.isVisible().catch(() => false)) await k.click();
    await expect(p.dialog).toBeHidden();
    expect(selesai()).toEqual([]);
  });

  test('[Positif] JD-14 Log Activity: dialog "Log Activity <kode>" dengan kolom Waktu Log / Nama / Operasi / Perubahan', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.aksiBaris(KODE, 'Log Activity');
    await expect(p.dialog.getByRole('heading', { name: `Log Activity ${KODE}` })).toBeVisible();
    const head = (await p.dialog.locator('thead th').allInnerTexts()).map((x) => x.trim());
    expect(head).toEqual(['#', 'Waktu Log', 'Nama', 'Operasi', 'Perubahan']);
    await p.dialog.getByRole('button', { name: 'Close' }).click();
  });
});

test.describe('Penjadwalan Grup — tampilan', () => {
  test('[Positif] JD-20 Penjadwalan Grup: tab Penjadwalan & SPJ Tambahan, navigasi minggu, keterangan status', async ({ page }) => {
    await page.goto('/scheduling-group');
    const m = page.locator('main:not(:has(main))');
    await expect(m.getByRole('heading', { name: 'Penjadwalan Grup', level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(m.getByRole('tab', { name: 'Penjadwalan' })).toHaveAttribute('aria-selected', 'true');
    for (const b of ['Minggu sebelumnya', 'Minggu berikutnya', 'Filter', 'Refresh', 'Pilih jadwal']) await expect(m.getByRole('button', { name: b, exact: true })).toBeVisible();
    await expect(m.getByRole('button', { name: /^Pilih tanggal/ })).toHaveText(/\d+ - \d+ \w+ \d{4}|\d+ \w+ - \d+ \w+ \d{4}/);
    await expect(m.getByText('KETERANGAN')).toBeVisible();
  });

  test('[Positif] JD-21 SPJ Tambahan: tabel Nomor SPJ / Tanggal SPJ / Kendaraan & Kru / Jadwal / Transaksi / Dibuat Oleh; tombol Tambah & Periode', async ({ page }) => {
    await page.goto('/scheduling-group');
    const m = page.locator('main:not(:has(main))');
    await expect(m.getByRole('heading', { name: 'Penjadwalan Grup', level: 1 })).toBeVisible({ timeout: 30_000 });
    await m.getByRole('tab', { name: 'SPJ Tambahan' }).click();
    await expect(m.getByText(/Menampilkan \d+-\d+ dari \d+ data/)).toBeVisible({ timeout: 30_000 });
    const head = (await m.locator('table thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(head).toEqual(['Nomor SPJ', 'Tanggal SPJ', 'Kendaraan & Kru', 'Jadwal', 'Transaksi', 'Dibuat Oleh', 'Aksi']);
    for (const b of ['Tambah', 'Periode']) await expect(m.getByRole('button', { name: b, exact: true })).toBeVisible();
  });
});

test.describe('Penjadwalan — temuan', () => {
  test('[Temuan] JD-T01 dialog Hold & Delay seharusnya belum menampilkan pesan error sebelum pengguna mengisi/menekan Simpan [perlu konfirmasi]', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const dini: string[] = [];
    for (const aksi of ['Set Hold', 'Tandai Delay']) {
      await p.aksiBaris(KODE, aksi);
      await expect(p.dialog).toBeVisible();
      await page.waitForTimeout(800);
      const pesan = (await p.dialog.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
      if (pesan.length) dini.push(`${aksi}: "${pesan.join(' / ')}"`);
      await p.dialog.getByRole('button', { name: 'Batal', exact: true }).click();
      await expect(p.dialog).toBeHidden();
    }
    await cekTemuan(page, {
      id: 'JD-T01',
      judul: 'Dialog Hold/Delay langsung menampilkan pesan error saat baru dibuka [perlu konfirmasi]',
      langkah: ['Penjadwalan → tanggal ' + TGL, `Jadwal ${KODE} → Aksi → Set Hold / Tandai Delay`, 'Lihat form tanpa mengisi apa pun'],
      ekspektasi: 'Pesan wajib diisi baru muncul setelah pengguna menekan Simpan/Konfirmasi',
      aktual: dini.join(' · ') || 'tidak ada pesan dini',
      cek: async () => expect(dini).toEqual([]),
    });
  });
});
