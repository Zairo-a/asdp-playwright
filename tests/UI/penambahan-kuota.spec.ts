import { test, expect, type Page, type Locator } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import fs from 'fs';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';
import { labelTanggal } from './pages/aturan-harga.pages';

/**
 * FCAP — PENAMBAHAN KUOTA (/capacity-quota-increase) — READ-ONLY
 * 1 Des 2026: halaman sempat crash → KQ-T01. 3 Des 2026: halaman sudah bisa dibuka → cakupan diperluas (KQ-06..21).
 *
 * TIDAK PERNAH MENGAJUKAN / MEMUTUS pengajuan:
 *  - Alur persetujuan tanpa batal/hapus + maker-checker (pemohon tidak boleh memutus) → pengajuan uji tidak bisa dibersihkan.
 *  - Di dev belum ada keberangkatan yang habis terjual & sudah check-in → input penambahan selalu terkunci.
 *  - PENGAMAN JARINGAN: setiap test di bagian aksi memblokir (route.abort) permintaan
 *      POST …/quota-increase            (ajukan)
 *      POST …/quota-increase/action     (setujui / tolak)
 *    dan mencatat bila halaman mencoba mengirimnya. Jadi walau tombol tertekan, tidak ada data yang berubah.
 * Keberangkatan uji wizard: LMB-PGA-1015 (jadwal 1117), 2 Mei 2027 — tanpa penjualan.
 * ID: KQ-0x/1x/2x, KQ-T0x
 */

const API = '/api/proxy/cms/capacity/quota-increase?page=1&per_page=25';
const H = { Accept: 'application/json' };
const TGL_UJI = new Date(2027, 4, 2, 12);
const JADWAL_UJI = /LMB-PGA-1015/;

async function buka(page: Page) {
  const err: string[] = [];
  page.on('pageerror', (e) => err.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') err.push(m.text()); });
  await page.goto('/capacity-quota-increase');
  const crash = page.getByRole('heading', { name: /This page couldn.t load/ });
  const judul = page.locator('main:not(:has(main))').getByRole('heading', { name: /Penambahan Kuota/i }).first();
  await expect(crash.or(judul).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1_000);
  return { crash: await crash.isVisible(), err, judul };
}

/** Data daftar pengajuan dari API (lewat proxy CMS, memakai sesi auth.json). */
async function daftarAPI(page: Page, qs = '') {
  const r = await page.request.fetch(`/api/proxy/cms/capacity/quota-increase?page=1&per_page=100${qs}`, { headers: H });
  const j: any = await r.json().catch(() => null);
  return { rows: (j?.result?.rows ?? []) as any[], total: j?.result?.pagination?.total ?? (j?.result?.rows ?? []).length };
}

/** PENGAMAN: blokir ajukan & keputusan; kembalikan daftar permintaan yang sempat dicoba. */
async function blokirAksi(page: Page) {
  const dicoba: string[] = [];
  await page.route(/\/api\/proxy\/cms\/capacity\/(departures\/[^/]+\/\d+\/quota-increase$|quota-increase\/action)/, async (route) => {
    if (route.request().method() === 'POST') { dicoba.push(`${route.request().method()} ${route.request().url().replace(/^.*\/api\/proxy\//, '')}`); return route.abort(); }
    return route.continue();
  });
  return dicoba;
}

const main = (page: Page) => page.locator('main:not(:has(main))');
const dialog = (page: Page) => page.locator('[role="dialog"]:visible').last();
const barisTabel = (page: Page) => main(page).locator('table tbody tr').filter({ hasText: /PK-\d{4}-\d+/ });

async function bukaWizard(page: Page) {
  await main(page).getByRole('button', { name: 'Ajukan', exact: true }).click();
  const f = dialog(page);
  await expect(f.getByRole('heading', { name: 'Ajukan Penambahan Kuota' })).toBeVisible();
  return f;
}
async function pilihTanggal(page: Page, f: Locator, d: Date) {
  await f.getByRole('button', { name: /Tanggal berangkat/ }).click();
  const pop = page.locator('[data-slot="popover-content"]').last();
  await expect(pop).toBeVisible();
  const target = pop.getByRole('button', { name: new RegExp(`(^| )${labelTanggal(d)}$`) });
  for (let i = 0; i < 30 && !(await target.isVisible()); i++) {
    await pop.getByRole('button', { name: d < new Date() ? 'Ke bulan sebelumnya' : 'Ke bulan berikutnya' }).click();
    await page.waitForTimeout(150);
  }
  return { pop, target };
}
async function pilihKeberangkatanUji(page: Page, f: Locator) {
  const { target } = await pilihTanggal(page, f, TGL_UJI);
  await target.click();
  await page.waitForTimeout(800);
  await f.getByRole('combobox', { name: 'Jadwal' }).click();
  await page.getByRole('option', { name: JADWAL_UJI }).first().click();
  await expect(f.getByText(/LMB-PGA-1015 \(10:15\) · .*2 Mei/).first()).toBeVisible({ timeout: 20_000 });
  await expect(f.locator('table').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
}
async function tutupWizard(page: Page) {
  const f = dialog(page);
  if (!(await f.isVisible().catch(() => false))) return;
  await f.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
  const ya = page.getByRole('button', { name: /^Ya, (batalkan|tutup|buang)/i });
  if (await ya.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await ya.click();
  await page.waitForTimeout(500);
}

test.describe('Penambahan Kuota', () => {
  test('[Temuan] KQ-T01 halaman Penambahan Kuota bisa dibuka (tidak crash)', async ({ page, request }) => {
    const { crash, err } = await buka(page);
    const r = await request.fetch(API, { headers: { Accept: 'application/json' } });
    const j: any = await r.json().catch(() => null);
    const rows: any[] = j?.result?.rows ?? j?.result?.content?.[0]?.rows ?? [];
    const tanpaFisik = rows.filter((x) => x && x.physical_at_request == null).length;
    await buktiTC(page, 'TC-FKM-05-01'); // bukti kondisi halaman
    await buktiTC(page, 'TC-FCAP-07-01');
    await cekTemuan(page, {
      id: 'KQ-T01',
      judul: 'Halaman Penambahan Kuota crash "This page couldn’t load" (physical_at_request undefined)',
      langkah: ['Login CMS', 'Menu FCAP → Penambahan Kuota (/capacity-quota-increase)'],
      ekspektasi: 'Halaman Penambahan Kuota tampil dengan daftar pengajuan',
      aktual: `Halaman crash "This page couldn’t load". Error: ${[...new Set(err)].filter((e) => /physical_at_request|TypeError/.test(e)).slice(0, 2).join(' | ') || err.slice(0, 2).join(' | ') || '(tidak ada)'}. API ${r.status()}, ${rows.length} baris, ${tanpaFisik} tanpa physical_at_request`,
      cek: async () => expect(crash).toBe(false),
    });
  });

  test('[Positif] KQ-02 API daftar Penambahan Kuota merespons 200', async ({ request }) => {
    const r = await request.fetch(API, { headers: { Accept: 'application/json' } });
    expect(r.status()).toBe(200);
  });

  test('[Positif] KQ-03 halaman tampil: judul, tabel, tombol tambah/ajukan', async ({ page }) => {
    const { crash, judul } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01 (halaman crash)');
    await expect(judul).toBeVisible();
    await expect(page.locator('main table').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Tambah|Ajukan/ }).first()).toBeVisible();
  });

  test('[Negatif] KQ-04 form tambah/ajukan kosong → ditolak dengan pesan wajib diisi (form ditutup tanpa menyimpan)', async ({ page }) => {
    const { crash } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01 (halaman crash)');
    await page.getByRole('button', { name: /Tambah|Ajukan/ }).first().click();
    const form = page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible');
    await expect(form).toBeVisible();
    // 1 Des 2026: form jadi wizard 3 langkah (Penumpang → Kendaraan → Ringkasan); tombol lanjut "Lanjut: Kendaraan"
    await form.getByRole('button', { name: /^(Simpan|Ajukan|Berikutnya|Kirim|Lanjut)/ }).last().click();
    await expect(form.getByRole('alert').first().or(form.getByText(/wajib/i).first())).toBeVisible();
    console.log(`[INFO] KQ-04 pesan: ${(await form.getByText(/wajib/i).allInnerTexts()).join(' / ')}`);
    await form.getByRole('button', { name: 'Close' }).click();
  });

  test('[Dampak] KQ-05 menu Penambahan Kuota ada di sidebar grup kapasitas', async ({ page }) => {
    await page.goto('/capacity-skpt');
    await expect(page.getByRole('link', { name: /Penambahan Kuota/i }).first()).toBeAttached({ timeout: 30_000 });
  });
});

/* ======================= DAFTAR, FILTER & DETAIL (3 Des 2026) ======================= */
test.describe('Penambahan Kuota — daftar, filter & detail', () => {
  test.beforeEach(async ({ page }) => {
    const { crash } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01 (halaman crash)');
  });

  test('[Positif] KQ-06 tabel: 9 kolom lengkap; jumlah baris = data API', async ({ page }) => {
    const kolom = (await main(page).locator('table thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    console.log(`[INFO] KQ-06 kolom: ${kolom.join(' | ')}`);
    expect(kolom).toEqual(['ID Pengajuan', 'Keberangkatan', 'Rincian', 'Alasan', 'Sisa fisik saat diajukan', 'Bukti', 'Pemohon', 'Status', 'Diputus oleh']);
    const api = await daftarAPI(page);
    await expect(barisTabel(page)).toHaveCount(Math.min(api.total, 25));
    for (const r of api.rows.slice(0, 5)) await expect(main(page).getByRole('button', { name: r.code, exact: true })).toBeVisible();
  });

  test('[Positif] KQ-07 filter Status: pilihan lengkap; "Menunggu" → semua baris Menunggu, jumlah = API', async ({ page }) => {
    await main(page).getByRole('combobox').first().click();
    const opsi = (await page.getByRole('option').allInnerTexts()).map((x) => x.trim());
    expect(opsi).toEqual(['Semua status', 'Menunggu', 'Diterapkan', 'Gagal', 'Ditolak']);
    await page.getByRole('option', { name: 'Menunggu', exact: true }).click();
    await page.waitForTimeout(2_000);
    const api = await daftarAPI(page, '&status=pending');
    const teks = await barisTabel(page).allInnerTexts();
    console.log(`[INFO] KQ-07 Menunggu: layar ${teks.length} baris, API ${api.total}`);
    expect(teks.length).toBe(api.total);
    expect(teks.every((t) => /Menunggu/.test(t)), 'semua baris berstatus Menunggu').toBe(true);
  });

  test('[Positif/Negatif] KQ-08 filter Tanggal berangkat → hanya baris tanggal itu; tanggal tanpa data → kosong', async ({ page }) => {
    const api = await daftarAPI(page);
    test.skip(!api.rows.length, 'belum ada pengajuan');
    const r0 = api.rows[0];
    const tgl = new Date(`${r0.departure.date}T12:00:00`);
    const kotak = main(page).getByRole('textbox', { name: 'Tanggal berangkat' });
    await kotak.fill(r0.departure.date); // input type=date → format yyyy-mm-dd
    await page.waitForTimeout(2_000);
    const teks = await barisTabel(page).allInnerTexts();
    const harap = api.rows.filter((x) => x.departure.date === r0.departure.date).length;
    console.log(`[INFO] KQ-08 tanggal ${r0.departure.date} (${tgl.toDateString()}): layar ${teks.length} baris (API ${harap})`);
    expect(teks.length).toBe(harap);
    // tanggal tanpa data
    await kotak.fill('2099-01-15');
    await page.waitForTimeout(2_000);
    const n = await barisTabel(page).count();
    console.log(`[INFO] KQ-08 tanggal 2099-01-15 → ${n} baris; teks kosong: ${await main(page).getByText(/Tidak ada|Belum ada|kosong/i).first().innerText().catch(() => '-')}`);
    expect(n, 'tanggal tanpa data → tidak ada baris').toBe(0);
    await kotak.fill('');
  });

  test('[Positif] KQ-09 klik ID → detail sama dengan data API (status, pemohon, keberangkatan, rincian, batas fisik, alasan, bukti)', async ({ page }) => {
    const api = await daftarAPI(page);
    test.skip(!api.rows.length, 'belum ada pengajuan');
    const r = api.rows[0];
    await main(page).getByRole('button', { name: r.code, exact: true }).click();
    const d = dialog(page);
    await expect(d.getByText(`Penambahan Kuota · ${r.code}`)).toBeVisible();
    const teks = (await d.innerText()).replace(/\s+/g, ' ');
    console.log(`[INFO] KQ-09 detail ${teks.slice(0, 500)}`);
    expect(teks).toContain(r.requested_by);
    expect(teks).toContain(r.departure.schedule_code);
    expect(teks).toContain(String(r.reason).slice(0, 30));
    for (const l of r.lines ?? []) expect(teks, `rincian ${l.ref}`).toMatch(new RegExp(`${l.ref}[^|]*\\+${l.add_units}`));
    expect(teks).toMatch(/Batas fisik saat diajukan/);
    if (r.has_attachment) await expect(d.getByRole('button', { name: /Unduh/ }).or(d.getByRole('link', { name: /Unduh/ })).first()).toBeVisible();
    await buktiTC(page, 'TC-FCAP-07-02');
    await page.keyboard.press('Escape');
  });

  test('[Positif] KQ-10 Unduh bukti → file terunduh berjenis pdf / jpg / png', async ({ page }) => {
    const api = await daftarAPI(page);
    const r = api.rows.find((x) => x.has_attachment);
    test.skip(!r, 'tidak ada pengajuan berlampiran');
    const baris = barisTabel(page).filter({ hasText: r.code });
    const tombol = baris.getByRole('button', { name: /Unduh/ }).or(baris.getByRole('link', { name: /Unduh/ })).first();
    const minta: string[] = [];
    page.on('response', (x) => { if (/attachment/.test(x.url())) minta.push(`${x.status()} ${x.headers()['content-type'] ?? ''}`); });
    const unduhP = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
    const tabP = page.context().waitForEvent('page', { timeout: 15_000 }).catch(() => null);
    await tombol.click();
    const hasil = await Promise.race([unduhP.then((d) => (d ? { d } : null)), tabP.then((t) => (t ? { t } : null)), page.waitForTimeout(15_000).then(() => null)]);
    await page.waitForTimeout(1_000);
    console.log(`[INFO] KQ-10 ${r.code}: ${hasil && 'd' in hasil ? `terunduh ${hasil.d.suggestedFilename()}` : hasil && 't' in hasil ? `tab baru ${hasil.t.url().slice(0, 100)}` : 'tidak ada unduhan / tab'}; respons lampiran: ${minta.join(', ') || '-'}`);
    expect(hasil ?? minta.find((m) => /^200 /.test(m)), 'bukti terunduh / terbuka / diambil').toBeTruthy();
    if (hasil && 'd' in hasil) expect(hasil.d.suggestedFilename()).toMatch(/\.(pdf|jpe?g|png)$/i);
    if (hasil && 't' in hasil) await hasil.t.close();
    if (!hasil) expect(minta.find((m) => /^200 /.test(m)), 'jenis lampiran').toMatch(/pdf|image|octet-stream|json/);
  });

  test('[Dampak] KQ-20 kolom "Sisa fisik saat diajukan" di daftar = batas fisik di detail', async ({ page }) => {
    const api = await daftarAPI(page);
    test.skip(!api.rows.length, 'belum ada pengajuan');
    const r = api.rows[0];
    const kolom = (await barisTabel(page).filter({ hasText: r.code }).locator('td').nth(4).innerText()).trim();
    await main(page).getByRole('button', { name: r.code, exact: true }).click();
    const d = dialog(page);
    const batas = (await d.getByText(/dari sisa/).first().innerText()).trim();
    console.log(`[INFO] KQ-20 daftar "${kolom}" | detail "${batas}"`);
    const angka = (s: string) => (s.match(/sisa\s+([\d.,]+)/i)?.[1] ?? '').replace(/\./g, '');
    expect(angka(batas), 'angka sisa sama').toBe(angka(kolom));
    await page.keyboard.press('Escape');
  });

  test('[Temuan] KQ-21 pengajuan untuk keberangkatan yang SUDAH LEWAT seharusnya tidak lagi "Menunggu"', async ({ page }) => {
    const hariIni = new Date().toISOString().slice(0, 10);
    const basi = (await daftarAPI(page)).rows.filter((x) => x.status === 'pending' && x.departure?.date < hariIni);
    const baris = basi[0] ? barisTabel(page).filter({ hasText: basi[0].code }) : barisTabel(page).first();
    await cekTemuan(page, {
      id: 'KQ-T21',
      judul: 'Pengajuan Penambahan Kuota untuk keberangkatan yang sudah lewat masih berstatus "Menunggu" (sama dengan KQA-T02)',
      langkah: ['CMS → Manajemen Kapasitas → Penambahan Kuota', `Lihat pengajuan ${basi.map((x) => `${x.code} (${x.departure.schedule_code} ${x.departure.date})`).join(', ') || '-'}`],
      ekspektasi: 'Pengajuan otomatis kedaluwarsa / Gagal setelah keberangkatan lewat — tidak bisa disetujui lagi',
      aktual: `${basi.length} pengajuan masih "Menunggu": ${basi.map((x) => `${x.code} keberangkatan ${x.departure.date}`).join(', ')}`,
      cek: async () => expect(basi.length).toBe(0),
      fokus: baris,
    });
  });
});

/* ======================= KEPUTUSAN (diblokir pengaman jaringan) ======================= */
test.describe('Penambahan Kuota — keputusan (tidak pernah dikirim)', () => {
  test('[Negatif] KQ-11 maker-checker: pengajuan milik akun sendiri → Setujui / Tolak tidak bisa dipakai pemohon (hanya dicek)', async ({ page }) => {
    const dicoba = await blokirAksi(page);
    const { crash } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01');
    const profil: any = await (await page.request.fetch('/api/proxy/auth/profile', { headers: H })).json().catch(() => null);
    const saya = profil?.result?.name ?? 'DEV_ASDP';
    const milik = (await daftarAPI(page)).rows.find((x) => x.status === 'pending' && x.requested_by === saya);
    test.skip(!milik, `tidak ada pengajuan Menunggu milik ${saya}`);
    await main(page).getByRole('button', { name: milik.code, exact: true }).click();
    const d = dialog(page);
    const setujui = d.getByRole('button', { name: /Setujui/ }).first();
    const tolak = d.getByRole('button', { name: /^Tolak$/ }).first();
    const status = { setujui: (await setujui.count()) ? (await setujui.isDisabled() ? 'terkunci' : 'BISA DIKLIK') : 'tidak ada', tolak: (await tolak.count()) ? (await tolak.isDisabled() ? 'terkunci' : 'BISA DIKLIK') : 'tidak ada' };
    console.log(`[INFO] KQ-11 pengajuan ${milik.code} milik ${saya}: Setujui ${status.setujui}, Tolak ${status.tolak}`);
    await cekTemuan(page, {
      id: 'KQ-T11',
      judul: 'Tombol Setujui / Tolak tetap aktif untuk PEMOHON sendiri (layar menyebut "bukan pemohon")',
      langkah: ['Login CMS dengan akun pemohon', `Penambahan Kuota → klik ${milik.code} (diajukan oleh akun ini)`],
      ekspektasi: 'Setujui & Tolak terkunci / disembunyikan untuk pemohon (server juga menolak — maker-checker)',
      aktual: `Setujui ${status.setujui}; Tolak ${status.tolak}`,
      cek: async () => { expect(status.setujui).not.toBe('BISA DIKLIK'); expect(status.tolak).not.toBe('BISA DIKLIK'); },
      fokus: setujui,
    });
    await page.keyboard.press('Escape');
    expect(dicoba, 'tidak ada keputusan yang dikirim').toEqual([]);
  });

  test('[Negatif] KQ-12 Tolak tanpa catatan → "wajib diisi"; dialog tetap terbuka; tidak ada keputusan terkirim', async ({ page }) => {
    const dicoba = await blokirAksi(page);
    const { crash } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01');
    const r = (await daftarAPI(page)).rows.find((x) => x.status === 'pending');
    test.skip(!r, 'tidak ada pengajuan Menunggu');
    await main(page).getByRole('button', { name: r.code, exact: true }).click();
    const d = dialog(page);
    const tolak = d.getByRole('button', { name: /^Tolak$/ }).first();
    test.skip(!(await tolak.count()) || (await tolak.isDisabled()), 'tombol Tolak terkunci untuk akun ini (lihat KQ-11)');
    await tolak.click();
    await page.waitForTimeout(1_500);
    const pesan = await d.getByText(/wajib/i).first().isVisible().catch(() => false);
    console.log(`[INFO] KQ-12 pesan wajib tampil: ${pesan}; permintaan yang dicoba: ${dicoba.join(', ') || '-'}`);
    await cekTemuan(page, {
      id: 'KQ-T12',
      judul: 'Tolak pengajuan tanpa catatan tidak dicegah di layar (catatan "wajib saat Tolak")',
      langkah: ['Penambahan Kuota → klik pengajuan Menunggu', 'Kosongkan "Catatan keputusan" → klik Tolak'],
      ekspektasi: 'Pesan "wajib diisi", dialog tetap terbuka, tidak ada permintaan keputusan terkirim',
      aktual: `pesan wajib ${pesan ? 'tampil' : 'TIDAK tampil'}; permintaan dikirim: ${dicoba.join(', ') || 'tidak ada'} (diblokir pengaman test)`,
      cek: async () => { expect(pesan).toBe(true); expect(dicoba).toEqual([]); },
      fokus: tolak,
    });
    await expect(d).toBeVisible();
    await page.keyboard.press('Escape');
  });
});

/* ======================= WIZARD AJUKAN (tidak pernah dikirim) ======================= */
test.describe('Penambahan Kuota — wizard Ajukan (tidak pernah dikirim)', () => {
  let dicoba: string[] = [];
  let totalAwal = 0;
  test.beforeEach(async ({ page }) => {
    dicoba = await blokirAksi(page);
    const { crash } = await buka(page);
    test.skip(crash, 'BLOCKED oleh KQ-T01 (halaman crash)');
    totalAwal = (await daftarAPI(page)).total;
  });
  test.afterEach(async ({ page }) => {
    await tutupWizard(page);
    expect(dicoba, 'pengaman: tidak ada pengajuan / keputusan terkirim').toEqual([]);
    expect((await daftarAPI(page)).total, 'jumlah pengajuan tidak bertambah').toBe(totalAwal);
  });

  test('[Negatif] KQ-13 langkah 1: tanggal & jadwal wajib; kalender tanggal kemarin nonaktif ("Hari ini dan seterusnya")', async ({ page }) => {
    const f = await bukaWizard(page);
    await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
    await expect(f.getByText(/wajib/i).first()).toBeVisible();
    console.log(`[INFO] KQ-13 pesan: ${(await f.getByText(/wajib/i).allInnerTexts()).join(' / ')}`);
    const kemarin = new Date(); kemarin.setDate(kemarin.getDate() - 1); kemarin.setHours(12);
    const { target } = await pilihTanggal(page, f, kemarin);
    expect(await target.isDisabled(), `${labelTanggal(kemarin)} nonaktif`).toBe(true);
    await page.keyboard.press('Escape');
  });

  test('[Negatif] KQ-14 pilihan Jadwal hanya berisi jadwal yang aktif pada tanggal terpilih', async ({ page }) => {
    const f = await bukaWizard(page);
    const { target } = await pilihTanggal(page, f, TGL_UJI);
    const minta: string[] = [];
    page.on('request', (r) => { if (/option\/schedule/.test(r.url())) minta.push(r.url().replace(/^.*\/api\/proxy\//, '')); });
    await target.click();
    await page.waitForTimeout(800);
    await f.getByRole('combobox', { name: 'Jadwal' }).click();
    await page.waitForTimeout(1_200);
    const opsi = await page.getByRole('option').allInnerTexts();
    const ruteLain = opsi.filter((o) => !/^LMB-PGA|^PGA-LMB/.test(o)).length;
    console.log(`[INFO] KQ-14 ${opsi.length} opsi jadwal (${ruteLain} dari rute lain); permintaan: ${minta.join(', ') || '(dari cache)'}`);
    await page.keyboard.press('Escape');
    await cekTemuan(page, {
      id: 'KQ-T14',
      judul: 'Pilihan Jadwal di form Ajukan Penambahan Kuota berisi SEMUA jadwal (1.000+), padahal keterangannya "Jadwal yang aktif pada tanggal itu"',
      langkah: ['Penambahan Kuota → Ajukan', 'Tanggal berangkat 2 Mei 2027 → buka pilihan Jadwal'],
      ekspektasi: 'Hanya jadwal yang punya keberangkatan aktif pada tanggal itu',
      aktual: `${opsi.length} opsi jadwal, ${ruteLain} di antaranya dari rute lain (mis. ${opsi.find((o) => !/^LMB-PGA|^PGA-LMB/.test(o)) ?? '-'}); permintaan pilihan: ${minta.join(', ') || 'tanpa parameter tanggal'}`,
      cek: async () => expect(opsi.length).toBeLessThan(200),
      fokus: f.getByRole('combobox', { name: 'Jadwal' }),
    });
  });

  test('[Positif/Dampak] KQ-15 keberangkatan uji: kuota kelas = alokasi Keberangkatan; "Belum habis terjual"; input terkunci; maks penambahan = cek API', async ({ page }) => {
    const f = await bukaWizard(page);
    await pilihKeberangkatanUji(page, f);
    const al: any = await (await page.request.fetch('/api/proxy/cms/capacity/departures/2027-05-02/1117/allocations?resource=pax', { headers: H })).json();
    const cek: any = await (await page.request.fetch('/api/proxy/cms/capacity/departures/2027-05-02/1117/quota-increase/check', { headers: H })).json();
    const tabel = f.locator('table').first();
    for (const k of al.result.classes as any[]) {
      const baris = tabel.locator('tbody tr').filter({ hasText: k.name });
      await expect(baris, `kelas ${k.name}`).toHaveCount(1);
      const t = (await baris.innerText()).replace(/\s+/g, ' ');
      expect(t, `kuota ${k.name} = alokasi ${k.quota}`).toContain(String(k.quota));
      expect(t).toMatch(/Belum habis terjual/);
      await expect(baris.locator('input').first(), `input ${k.name} terkunci`).toBeDisabled();
    }
    await expect(f.getByText(/Belum ada kelas atau golongan yang bisa ditambah/)).toBeVisible();
    const maks = (await f.getByText(/dari maks \d+ orang/).first().innerText()).match(/maks (\d+)/)?.[1];
    const maksApi = cek?.result?.physical?.pax?.free_pax; // sisa fisik penumpang dari pemeriksaan server
    const { rows: _r, ...lain } = cek?.result ?? {};
    console.log(`[INFO] KQ-15 maks penumpang layar ${maks}; cek API ${maksApi}; kolom cek selain rows: ${JSON.stringify(lain).slice(0, 400)}`);
    expect(String(maks), 'maks penambahan layar = physical.pax.free_pax dari cek API').toBe(String(maksApi));
    expect(cek?.result?.eligible, 'belum habis terjual → tidak eligible').toBe(false);
  });

  test('[Positif] KQ-16 langkah 2: golongan & SUP/unit = master Golongan; filter "hanya yang bisa ditambah"; cari golongan; maks SUP', async ({ page }) => {
    const f = await bukaWizard(page);
    await pilihKeberangkatanUji(page, f);
    await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
    await expect(f.getByText(/Golongan/).first()).toBeVisible();
    const filter = f.getByText(/Hanya yang bisa ditambah \((\d+) dari (\d+)\)/).first();
    const [, bisa, semua] = (await filter.innerText()).match(/\((\d+) dari (\d+)\)/) ?? [];
    const master: any = await (await page.request.fetch('/api/proxy/cms/vehicle-classes?page=1&limit=100', { headers: H })).json();
    const sup = new Map((master?.result?.content?.[0]?.rows ?? []).map((g: any) => [g.code, Number(g.sup_value)]));
    const cb = f.getByRole('checkbox').first();
    if (await cb.isChecked()) await cb.uncheck();
    await page.waitForTimeout(500);
    const baris = await f.locator('table tbody tr').filter({ hasText: /Gol\. / }).allInnerTexts(); // hanya tabel kendaraan
    console.log(`[INFO] KQ-16 bisa ditambah ${bisa} dari ${semua}; baris tampil ${baris.length}: ${baris.map((t) => t.replace(/\s+/g, ' ').slice(0, 90)).join(' || ')}`);
    const salah: string[] = [];
    let dibanding = 0;
    for (const t of baris) {
      const m = t.replace(/\s+/g, ' ').match(/Gol\. (\S+) .*?([\d,]+) SUP\/unit/);
      if (!m) continue;
      if (!sup.has(m[1])) { salah.push(`${m[1]}: tidak ada di master`); continue; }
      dibanding++;
      if (Number(m[2].replace(',', '.')) !== sup.get(m[1])) salah.push(`${m[1]}: layar ${m[2]} ≠ master ${sup.get(m[1])}`);
    }
    console.log(`[INFO] KQ-16 master golongan ${sup.size}; dibandingkan ${dibanding}`);
    expect(salah, 'SUP/unit = master Golongan').toEqual([]);
    expect(dibanding, 'ada golongan yang dibandingkan').toBeGreaterThan(0);
    expect(baris.length, 'jumlah golongan = "dari N"').toBe(Number(semua));
    await f.getByRole('searchbox', { name: /Cari golongan/ }).fill('IVA');
    await page.waitForTimeout(500);
    const cari = await f.locator('table tbody tr').filter({ hasText: /Gol\. / }).allInnerTexts();
    console.log(`[INFO] KQ-16 cari "IVA": ${cari.map((t) => t.replace(/\s+/g, ' ').slice(0, 40)).join(' || ')}`);
    expect(cari.length).toBeGreaterThan(0);
    expect(cari.every((t) => /IVA|Mobil/i.test(t)), 'hasil cari hanya IVA').toBe(true);
    await expect(f.getByText(/dari maks [\d.,]+ SUP/).first()).toBeVisible();
  });

  test('[Negatif] KQ-17 langkah 3: tanpa baris → "Isi minimal satu baris"; alasan wajib & maks 255; bukti wajib; file .txt / > 5 MB ditolak', async ({ page }, info) => {
    const f = await bukaWizard(page);
    await pilihKeberangkatanUji(page, f);
    await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
    await f.getByRole('button', { name: /Lanjut: Ringkasan/ }).click();
    await expect(f.getByText(/Isi minimal satu baris/)).toBeVisible();
    const alasan = f.getByRole('textbox', { name: /Alasan/ }).or(f.locator('textarea')).first();
    await alasan.fill('Q'.repeat(300));
    const panjang = (await alasan.inputValue()).length;
    const hitung = await f.getByText(/\d+ \/ 255/).first().innerText().catch(() => '');
    console.log(`[INFO] KQ-17 alasan 300 karakter → tersimpan ${panjang}, penghitung "${hitung}"`);
    expect(panjang, 'alasan dibatasi 255').toBeLessThanOrEqual(255);
    await alasan.fill('');
    // bukti: jenis file salah & terlalu besar
    const txt = info.outputPath('bukti-salah.txt'); fs.writeFileSync(txt, 'QA bukan gambar');
    const besar = info.outputPath('bukti-besar.png'); fs.writeFileSync(besar, Buffer.alloc(6 * 1024 * 1024, 1));
    const masukan = f.locator('input[type=file]').first();
    const hasilFile: string[] = [];
    for (const [nama, file] of [['.txt', txt], ['6 MB', besar]] as const) {
      await masukan.setInputFiles(file).catch((e) => hasilFile.push(`${nama}: ${String(e).slice(0, 60)}`));
      await page.waitForTimeout(800);
      const ditolak = await f.getByText(/pdf|jpg|png|5 MB|tidak didukung|terlalu besar|maks/i).filter({ hasNotText: 'pdf / jpg / png, maks 5 MB — wajib' }).first().isVisible().catch(() => false);
      const diterima = await f.getByText(/bukti-(salah|besar)/).first().isVisible().catch(() => false);
      // klik Ajukan (diblokir pengaman) untuk melihat apakah file ditolak saat validasi kirim
      await alasan.fill('QA automation - tidak diajukan');
      await f.getByRole('button', { name: /^Ajukan$/ }).click().catch(() => {});
      await page.waitForTimeout(800);
      const pesanKirim = (await f.getByText(/wajib|tidak didukung|terlalu besar|format|ukuran/i).allInnerTexts()).filter((x) => !/pdf \/ jpg \/ png, maks 5 MB — wajib|minimal satu/.test(x));
      const tolak = ditolak || pesanKirim.length > 0;
      hasilFile.push(`${nama}: ${tolak ? `ditolak (${pesanKirim.join('; ') || 'pesan saat pilih'})` : diterima ? 'DITERIMA (nama file tampil, tanpa pesan)' : 'tanpa pesan'}`);
      await alasan.fill('');
      await masukan.setInputFiles([]).catch(() => {});
    }
    console.log(`[INFO] KQ-17 file: ${hasilFile.join(' | ')}`);
    await cekTemuan(page, {
      id: 'KQ-T17',
      judul: `Bukti pendukung ${hasilFile.filter((x) => /DITERIMA/.test(x)).map((x) => x.split(':')[0]).join(' & ') || '.txt / > 5 MB'} diterima di form Ajukan Penambahan Kuota (keterangan: pdf / jpg / png, maks 5 MB)`,
      langkah: ['Penambahan Kuota → Ajukan → keberangkatan uji → Lanjut sampai Ringkasan & bukti', 'Pilih file .txt, lalu file PNG 6 MB'],
      ekspektasi: 'Keduanya ditolak dengan pesan', aktual: hasilFile.join(' | '),
      cek: async () => expect(hasilFile.some((x) => /DITERIMA/.test(x))).toBe(false),
    });
    // Ajukan tanpa baris / alasan / bukti → dicegah di layar (POST tetap diblokir pengaman)
    await f.getByRole('button', { name: /^Ajukan$/ }).click().catch(() => {});
    await page.waitForTimeout(1_200);
    const wajib = (await f.getByText(/wajib|minimal satu/i).allInnerTexts()).join(' / ');
    console.log(`[INFO] KQ-17 klik Ajukan kosong → pesan: ${wajib}; permintaan dicoba: ${dicoba.join(', ') || '-'}`);
    expect(wajib).toMatch(/minimal satu|wajib/i);
  });

  test('[Positif] KQ-18 Kembali antar langkah → isian tetap; Batal → form tertutup tanpa pengajuan baru', async ({ page }) => {
    const f = await bukaWizard(page);
    await pilihKeberangkatanUji(page, f);
    await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
    await f.getByRole('button', { name: /Lanjut: Ringkasan/ }).click();
    const alasan = f.getByRole('textbox', { name: /Alasan/ }).or(f.locator('textarea')).first();
    await alasan.fill('QA automation - tidak diajukan');
    await f.getByRole('button', { name: /^Kembali$/ }).click();
    await f.getByRole('button', { name: /^Kembali$/ }).click();
    await expect(f.getByRole('combobox', { name: 'Jadwal' })).toContainText(/LMB-PGA-1015/);
    await expect(f.getByRole('button', { name: /Tanggal berangkat/ })).toContainText(/2 Mei 2027/);
    await f.getByRole('button', { name: /Lanjut: Kendaraan/ }).click();
    await f.getByRole('button', { name: /Lanjut: Ringkasan/ }).click();
    await expect(alasan, 'alasan tetap terisi').toHaveValue('QA automation - tidak diajukan');
    await f.getByRole('button', { name: /^Batal$/ }).or(f.getByRole('button', { name: 'Close', exact: true })).first().click();
    const ya = page.getByRole('button', { name: /^Ya, (batalkan|tutup|buang)/i });
    if (await ya.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await ya.click();
    await expect(f).toBeHidden();
  });

  test('[Positif] KQ-19 tombol "Cek ulang" memuat ulang data keberangkatan (permintaan cek dikirim lagi)', async ({ page }) => {
    const f = await bukaWizard(page);
    await pilihKeberangkatanUji(page, f);
    const cek: string[] = [];
    page.on('request', (r) => { if (/quota-increase\/check/.test(r.url())) cek.push(r.url()); });
    await f.getByRole('button', { name: /Cek ulang/ }).click();
    await page.waitForTimeout(2_500);
    console.log(`[INFO] KQ-19 permintaan cek ulang: ${cek.length}`);
    expect(cek.length, 'Cek ulang memanggil …/quota-increase/check').toBeGreaterThan(0);
    await expect(f.locator('table').first()).toContainText('REGULER');
  });
});
