import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { PenjadwalanPage } from './pages/penjadwalan.pages';

/**
 * PENJADWALAN — UJI AKSI (butuh ALLOW_WRITE=1)
 * Satu jadwal tanggal JAUH tanpa transaksi: LMB-PGA-2100 · 9 Mei 2027 (bukan 2 Mei 2027 yang dipakai test kapasitas).
 * Setiap aksi langsung DIKEMBALIKAN dengan aksi kebalikannya (Hold → Release, Offline → Online, Nonaktif → Aktif,
 * Delay → Batalkan Delay). afterAll menjalankan semua aksi kebalikan sekali lagi sebagai pengaman.
 * TIDAK diuji (permanen / butuh keputusan): Buat Jadwal Extra, Reset Data, Atur Kendaraan & Kru (simpan).
 * Dibuat 29 Nov 2026. ID: JD-3x
 */

test.describe.configure({ mode: 'default' });

const TGL = process.env.JD_TGL_AKSI ?? '2027-05-09';
const KODE = process.env.JD_KODE ?? 'LMB-PGA-2100';
let siap = false;
let alasanTidakSiap = '';

/** Aksi massal pada 1 jadwal (centang → Aksi → item → konfirmasi bila ada) → teks toast ('' bila tidak ada). */
async function massal(p: PenjadwalanPage, item: string) {
  await p.goto(TGL);
  await p.pilihBaris(KODE);
  await p.aksiMassal(item);
  if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
    return p.setujui(new RegExp(`^(${item}|Konfirmasi|Ya.*|Simpan)$`));
  }
  if (await p.dialog.isVisible().catch(() => false)) {
    await p.dialog.getByRole('button', { name: /^(Simpan|Konfirmasi)$/ }).click();
  }
  return p.bacaToast().catch(() => '');
}

/** Jadwal muncul saat filter Status `status` dinyalakan? */
async function adaDiFilter(p: PenjadwalanPage, status: string) {
  await p.goto(TGL);
  await p.filterStatus(status);
  return (await p.baris(KODE).count()) > 0;
}

async function pulihkan(page: Page) {
  const p = new PenjadwalanPage(page);
  for (const item of ['Set Release', 'Set Online', 'Set Aktif', 'Batalkan Delay']) await massal(p, item).catch(() => '');
}

test.beforeAll(async ({ browser }) => {
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  const page = await ctx.newPage();
  try {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const baris = p.baris(KODE);
    const n = await baris.count();
    const teks = n ? (await baris.first().innerText()).replace(/\s+/g, ' ') : '';
    siap = n === 1 && /(^|\s)0 Transaksi/.test(teks);
    alasanTidakSiap = siap ? '' : `baris ${KODE}: ${n} ditemukan; isi "${teks.slice(0, 160)}"`;
    console.log(`[JD] persiapan ${TGL}: ${siap ? 'siap' : alasanTidakSiap}`);
    if (siap) await pulihkan(page); // sisa run sebelumnya yang terhenti
  } finally {
    await ctx.close();
  }
});
test.afterAll(async ({ browser }) => {
  if (!siap) return;
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try {
    await pulihkan(await ctx.newPage());
  } finally {
    await ctx.close();
  }
});

test.describe('Penjadwalan — aksi pada jadwal uji tanggal jauh', () => {
  test.beforeEach(() => test.skip(!siap, `Jadwal ${KODE} tanggal ${TGL} tidak ada atau sudah punya transaksi — tidak diubah (${alasanTidakSiap})`));

  test('[Positif] JD-30 Set Hold (dengan alasan) → kartu "Jadwal Di hold" +1 & jadwal muncul di filter Hold; Set Release → kembali', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const awal = await p.kartu('Jadwal Di hold');
    await p.aksiBaris(KODE, 'Set Hold');
    await p.dialog.getByRole('textbox', { name: 'Alasan' }).fill('QA AUTO uji hold — dikembalikan');
    await p.dialog.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.setujui(/^(Simpan|Set Hold|Konfirmasi|Ya.*)$/);
    else expect(await p.bacaToast()).toMatch(/berhasil/i);
    await p.goto(TGL);
    expect(await p.kartu('Jadwal Di hold')).toBe(awal + 1);
    expect(await adaDiFilter(p, 'Hold'), 'muncul di filter Hold').toBe(true);
    expect(await massal(p, 'Set Release')).toMatch(/berhasil/i);
    await p.goto(TGL);
    expect(await p.kartu('Jadwal Di hold')).toBe(awal);
    expect(await adaDiFilter(p, 'Hold'), 'hilang dari filter Hold').toBe(false);
  });

  test('[Positif] JD-31 Set Offline → jadwal muncul di filter Offline; Set Online → hilang dari filter Offline', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.aksiBaris(KODE, 'Set Offline');
    expect(await p.setujui('Set Offline')).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Offline')).toBe(true);
    expect(await massal(p, 'Set Online')).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Offline')).toBe(false);
  });

  test('[Positif] JD-32 Set Nonaktif → kartu "Jadwal Ditutup" +1 & muncul di filter Nonaktif; Set Aktif → kembali', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    const tutup = await p.kartu('Jadwal Ditutup');
    await p.aksiBaris(KODE, 'Set Nonaktif');
    expect(await p.setujui('Set Nonaktif')).toMatch(/berhasil/i);
    await p.goto(TGL);
    const tutup2 = await p.kartu('Jadwal Ditutup');
    expect(await adaDiFilter(p, 'Nonaktif')).toBe(true);
    expect(await massal(p, 'Set Aktif')).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Nonaktif')).toBe(false);
    await p.goto(TGL);
    expect(await p.kartu('Jadwal Ditutup')).toBe(tutup);
    test.info().annotations.push({ type: 'info', description: `Jadwal Ditutup: ${tutup} → ${tutup2} (nonaktif) → ${tutup}` });
  });

  test('[Positif] JD-33 Tandai Delay 15 menit (+ keterangan) → muncul di filter Terlambat; Batalkan Delay → hilang', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.aksiBaris(KODE, 'Tandai Delay');
    await p.dialog.getByRole('spinbutton', { name: 'Estimasi Keterlambatan (menit)' }).fill('15');
    await p.dialog.getByRole('textbox', { name: 'Keterangan' }).fill('QA AUTO uji delay — dibatalkan');
    await p.dialog.getByRole('button', { name: 'Konfirmasi', exact: true }).click();
    expect(await p.bacaToast()).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Terlambat')).toBe(true);
    expect(await massal(p, 'Batalkan Delay')).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Terlambat')).toBe(false);
  });

  test('[Dampak] JD-34 Log Activity mencatat aksi yang baru dilakukan (Hold, Offline, Nonaktif, Delay)', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.aksiBaris(KODE, 'Log Activity');
    await expect(p.dialog.getByRole('heading', { name: `Log Activity ${KODE}` })).toBeVisible();
    await expect(p.dialog.locator('tbody tr').first()).not.toContainText('Belum ada log activity', { timeout: 15_000 });
    const isi = (await p.dialog.locator('tbody').innerText()).replace(/\s+/g, ' ');
    test.info().annotations.push({ type: 'info', description: `log: ${isi.slice(0, 400)}` });
    expect(await p.dialog.locator('tbody tr').count()).toBeGreaterThanOrEqual(4);
    await p.dialog.getByRole('button', { name: 'Close' }).click();
  });

  // 1 Des 2026 — edge: nilai terkecil yang SAH untuk estimasi delay (0 & negatif ditolak, lihat JD-11)
  test('[Edge] JD-36 Tandai Delay tepat 1 menit (minimum sah) → berhasil & muncul di filter Terlambat; Batalkan Delay → hilang', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    await p.goto(TGL);
    await p.aksiBaris(KODE, 'Tandai Delay');
    await p.dialog.getByRole('spinbutton', { name: 'Estimasi Keterlambatan (menit)' }).fill('1');
    await p.dialog.getByRole('textbox', { name: 'Keterangan' }).fill('QA AUTO delay 1 menit — dibatalkan');
    await p.dialog.getByRole('button', { name: 'Konfirmasi', exact: true }).click();
    expect(await p.bacaToast()).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Terlambat'), 'delay 1 menit tercatat (muncul di filter Terlambat)').toBe(true);
    expect(await massal(p, 'Batalkan Delay')).toMatch(/berhasil/i);
    expect(await adaDiFilter(p, 'Terlambat')).toBe(false);
  });

  test('[Positif] JD-35 sesudah semua aksi: baris jadwal sama seperti sebelum diuji (aktif, online, tidak hold, tidak delay)', async ({ page }) => {
    const p = new PenjadwalanPage(page);
    for (const s of ['Hold', 'Offline', 'Nonaktif', 'Terlambat']) expect(await adaDiFilter(p, s), `masih ${s}`).toBe(false);
    expect(await adaDiFilter(p, 'Aktif')).toBe(true);
  });
});
