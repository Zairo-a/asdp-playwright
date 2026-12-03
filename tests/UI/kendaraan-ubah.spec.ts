import { test, expect, type APIRequestContext } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * KENDARAAN — UJI AKSI (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 * Data uji: kendaraan "QAKD…" (Nonaktif, data fiktif, tanpa unggah dokumen) + tipe kendaraan "QA Tipe …".
 * SEMUA dihapus lagi (afterAll via API; tipe dihapus di test KD-31).
 * ID: KD-1x/2x/3x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const AW = 'QAKD';
const X = acak(4);
const KODE = `${AW}${X}`;
const KODE2 = `${AW}Z${X}`; // jangan diawali KODE (pencarian teks akan cocok ke keduanya)
const PLAT = `QA ${Math.floor(1000 + Math.random() * 8999)} ${X.slice(0, 2)}`;
const TIPE = `QA Tipe ${X}`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
let ok = false;

async function kendaraanAPI(request: APIRequestContext, cari: string): Promise<any[]> {
  const r = await request.fetch(`/api/proxy/cms/vehicles?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.content?.[0]?.rows ?? [];
}
async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req: APIRequestContext = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const ids = (await kendaraanAPI(req, AW)).map((x) => String(x.vehicle_code ?? x.id)).filter((k) => k.startsWith(AW));
    if (ids.length) await req.fetch('/api/proxy/cms/vehicles/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids }) });
    const sisa = (await kendaraanAPI(req, AW)).filter((x) => String(x.vehicle_code ?? x.id).startsWith(AW)).length;
    if (sisa) console.log(`[PERINGATAN] ${sisa} kendaraan QA belum terhapus`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

const hal = (page: import('@playwright/test').Page) => new MasterLain(page, '/vehicles', 'Kendaraan');
const langkah = (p: MasterLain) => p.form.getByText(/^\d\/3$/).innerText();

async function isiLangkah1(p: MasterLain, kode: string, plat: string) {
  const f = p.form;
  if (kode) await f.getByRole('textbox', { name: 'Kode Kendaraan' }).fill(kode);
  await f.getByRole('textbox', { name: 'Plat Nomor' }).fill(plat);
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Tipe Kendaraan' }), 'REGULER');
  await f.getByRole('textbox', { name: 'Tahun Pembuatan' }).fill('2020');
  await f.getByRole('textbox', { name: 'Warna' }).fill('Putih');
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Transmisi' }), 'Manual');
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Layout Kursi' }), /FR/);
}

test.describe('Kendaraan — negatif', () => {
  test('[Negatif] KD-10 langkah 1 kosong → Selanjutnya ditahan "Kode kendaraan tidak boleh kosong"', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kendaraan');
    await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(800);
    expect(await langkah(p)).toBe('1/3');
    expect(await p.pesan()).toContain('Kode kendaraan tidak boleh kosong');
    await p.tutup();
  });

  test('[Edge] KD-11 Tahun Pembuatan "abc" / 1800 / tahun depan+5 → ditolak atau dibatasi', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kendaraan');
    const th = p.form.getByRole('textbox', { name: 'Tahun Pembuatan' });
    const hasil: string[] = [];
    for (const v of ['abc', '1800', String(new Date().getFullYear() + 5)]) {
      await th.fill(v);
      await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
      await page.waitForTimeout(600);
      hasil.push(`"${v}" → kolom "${await th.inputValue()}" · ${(await p.pesan()).filter((x) => /tahun/i.test(x)).join(' / ') || 'tanpa pesan tahun'}`);
    }
    await p.tutup();
    console.log(`[INFO] KD-11 ${hasil.join(' · ')}`);
    await cekTemuan(page, {
      id: 'KD-T01',
      judul: 'Tahun Pembuatan kendaraan menerima tahun tidak wajar (1800 / tahun depan)',
      langkah: ['Kendaraan → Tambah → Data Kendaraan', 'Tahun Pembuatan = "abc", 1800, tahun ini + 5 → Selanjutnya'],
      ekspektasi: 'Hanya 4 digit angka dalam rentang wajar (mis. 1950 – tahun ini)',
      aktual: hasil.join('; '),
      cek: async () => { expect(hasil[1]).not.toContain('tanpa pesan tahun'); expect(hasil[2]).not.toContain('tanpa pesan tahun'); },
    });
  });
});

test.describe('Kendaraan — aksi', () => {
  test('[Positif] KD-20 Tambah kendaraan QA (wizard 3 langkah, Nonaktif) → toast; baris: plat, REGULER, layout FR, ADONARA, Nonaktif', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kendaraan');
    await isiLangkah1(p, KODE, PLAT);
    await p.form.getByRole('switch', { name: 'Aktivasi' }).click();
    await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
    await expect(p.form.getByText('2/3', { exact: true })).toBeVisible();
    await p.pilihOpsi(p.form.getByRole('combobox', { name: 'Unit Bisnis' }), 'Travel / Shuttle');
    await p.pilihOpsi(p.form.getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
    await p.form.getByRole('textbox', { name: 'Kilometer Akhir' }).fill('1000');
    await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
    await expect(p.form.getByText('3/3', { exact: true })).toBeVisible();
    await p.form.getByRole('textbox', { name: 'Biaya STNK Rp.' }).fill('150000');
    await p.form.getByRole('textbox', { name: 'Keterangan Tambahan' }).fill('QA automation');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok = true;
    await p.goto({ search: KODE });
    const r = p.barisTeks(KODE);
    await expect(r).toContainText(PLAT);
    await expect(r).toContainText('REGULER');
    await expect(r).toContainText('ADONARA');
    await expect(r).toContainText('Nonaktif');
  });

  test('[Negatif] KD-12 kode kendaraan yang sudah dipakai → ditolak', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kendaraan');
    await isiLangkah1(p, KODE, 'QA 0000 DUP');
    for (let i = 0; i < 2; i++) await p.form.getByRole('button', { name: 'Selanjutnya' }).click().then(() => page.waitForTimeout(600));
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await kendaraanAPI(page.request, KODE)).filter((x) => String(x.vehicle_code ?? x.id) === KODE)).toHaveLength(1);
  });

  test('[Positif] KD-21 Lihat Detail → dialog "Surat Kendaraan dan Detail Biaya": Biaya STNK Rp. 150.000', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto({ search: KODE });
    await p.barisTeks(KODE).getByRole('button', { name: 'Lihat Detail' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Surat Kendaraan dan Detail Biaya' });
    await expect(d).toBeVisible();
    await expect(d).toContainText(/Biaya STNK\s*Rp\.?\s*150\.000/);
    await page.keyboard.press('Escape');
  });

  test('[Positif] KD-22 Edit Data: warna & plat diganti → tersimpan; kode terkunci', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto({ search: KODE });
    await p.menuBaris(KODE);
    await p.menu.getByRole('menuitem', { name: 'Edit Data' }).click();
    await expect(p.form).toBeVisible();
    const kode = p.form.getByRole('textbox', { name: 'Kode Kendaraan' });
    await expect(kode).toHaveValue(KODE);
    const terkunci = !(await kode.isEditable());
    await p.form.getByRole('textbox', { name: 'Warna' }).fill('Merah');
    for (let i = 0; i < 2; i++) await p.form.getByRole('button', { name: 'Selanjutnya' }).click().then(() => page.waitForTimeout(600));
    expect(await p.simpan('Perbarui')).toMatch(/berhasil/i); // form Edit: tombol "Perbarui"
    // buka Edit lagi → warna tersimpan
    await p.goto({ search: KODE });
    await p.menuBaris(KODE);
    await p.menu.getByRole('menuitem', { name: 'Edit Data' }).click();
    await expect(p.form.getByRole('textbox', { name: 'Warna' })).toHaveValue(/^merah$/i);
    await p.tutup();
    await cekTemuan(page, {
      id: 'KD-T03',
      judul: 'Kode kendaraan masih bisa diubah di form Edit [perlu konfirmasi]',
      langkah: [`Kendaraan → ${KODE} → Edit Data`, 'Klik kolom Kode Kendaraan'],
      ekspektasi: 'Kode (ID) terkunci seperti di master lain (Kapal, Jenis Kapal, Komponen)',
      aktual: terkunci ? 'Terkunci' : 'Kolom Kode Kendaraan bisa diketik',
      cek: async () => expect(terkunci).toBe(true),
    });
  });

  test('[Positif] KD-23 Duplikasi → form Tambah terisi (kode kosong); simpan dengan kode baru → 2 kendaraan QA', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto({ search: KODE });
    await p.menuBaris(KODE);
    await p.menu.getByRole('menuitem', { name: 'Duplikasi' }).click();
    await expect(p.form.getByRole('heading', { name: 'Tambah Data Kendaraan' })).toBeVisible();
    await expect(p.form.getByRole('textbox', { name: 'Kode Kendaraan' })).toHaveValue('');
    await expect(p.form.getByRole('combobox', { name: 'Layout Kursi' })).toContainText(/FR/);
    await p.form.getByRole('textbox', { name: 'Kode Kendaraan' }).fill(KODE2);
    await p.form.getByRole('textbox', { name: 'Plat Nomor' }).fill(PLAT + ' D');
    for (let i = 0; i < 2; i++) await p.form.getByRole('button', { name: 'Selanjutnya' }).click().then(() => page.waitForTimeout(600));
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: AW });
    expect(await p.totalData()).toBe(2);
  });

  test('[Positif] KD-24 Sembunyikan → konfirmasi → menu berganti "Tampilkan"; muncul di filter Tersembunyi; Tampilkan → kembali', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto({ search: KODE2 });
    const s = await p.aksiBaris(KODE2, 'Sembunyikan');
    expect(s.dialog).toContain('Sembunyikan Data Kendaraan?');
    expect(s.toast).toMatch(/berhasil/i);
    await p.goto({ search: KODE2 });
    const masihTampil = await p.barisTeks(KODE2).count();
    if (masihTampil) { expect(await p.menuBaris(KODE2)).toContain('Tampilkan'); await page.keyboard.press('Escape'); }
    await p.goto({ search: KODE2 });
    await p.filterAktivasi('Tersembunyi');
    await expect(p.barisTeks(KODE2)).toHaveCount(1);
    expect((await p.aksiBaris(KODE2, 'Tampilkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: KODE2 });
    expect(await p.menuBaris(KODE2)).toContain('Sembunyikan');
    await page.keyboard.press('Escape');
    await cekTemuan(page, {
      id: 'KD-T02',
      judul: 'Kendaraan yang disembunyikan masih tampil di daftar biasa [perlu konfirmasi]',
      langkah: [`Kendaraan → ${KODE2} → Sembunyikan → konfirmasi`, 'Cari kode itu di daftar (tanpa filter)'],
      ekspektasi: 'Sesuai teks konfirmasi: "akan disembunyikan dari daftar kendaraan" → hanya tampil di filter Tersembunyi',
      aktual: masihTampil ? 'Masih tampil di daftar biasa (status kolom tetap, menu berganti "Tampilkan")' : 'Tidak tampil di daftar biasa',
      cek: async () => expect(masihTampil).toBe(0),
    });
  });

  test('[Positif] KD-25 Aktifkan → Aktif; Nonaktifkan → Nonaktif', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    await p.goto({ search: KODE });
    expect((await p.aksiBaris(KODE, 'Aktifkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE)).not.toContainText('Nonaktif');
    expect((await p.aksiBaris(KODE, 'Nonaktifkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE)).toContainText('Nonaktif');
  });

  // 1 Des 2026 — dampak ke Penjadwalan (terbukti di video VID-KD-01). Form "Atur Kendaraan & Kru" hanya DIBUKA, tidak disimpan.
  test('[Dampak] KD-27 kendaraan Aktif muncul di pilihan "Kendaraan" Penjadwalan (Atur Kendaraan & Kru); Nonaktif → tidak ditawarkan', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const TGL = process.env.JD_TGL_AKSI ?? '2027-05-09';
    const JADWAL = process.env.JD_KODE ?? 'LMB-PGA-2100';
    /** Buka Penjadwalan → jadwal → Atur Kendaraan & Kru → pilihan Kendaraan, cari KODE → ada? (dialog ditutup tanpa simpan) */
    const diPenjadwalan = async () => {
      await page.goto(`/scheduling?date=${TGL}`);
      const m = page.locator('main:not(:has(main))');
      await expect(m.getByText('Jadwal Dibuka', { exact: true })).toBeVisible({ timeout: 30_000 });
      await m.locator('tbody tr').filter({ hasText: JADWAL }).first().getByRole('button', { name: new RegExp(`^Atur Kendaraan & Kru ${JADWAL}`) }).click();
      const dlg = page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible').last();
      await expect(dlg).toBeVisible();
      await dlg.getByRole('combobox', { name: 'Kendaraan', exact: true }).click();
      const cari = page.locator('[data-slot="popover-content"]:visible input').first();
      if (await cari.count()) await cari.fill(KODE);
      await page.waitForTimeout(1_500);
      const ada = (await page.getByRole('option', { name: new RegExp(KODE, 'i') }).count()) > 0;
      await page.keyboard.press('Escape');
      await dlg.getByRole('button', { name: 'Batal', exact: true }).click().catch(() => {});
      const k = page.getByRole('button', { name: /^Ya, batalkan$/i });
      if (await k.isVisible().catch(() => false)) await k.click();
      return ada;
    };
    const p = hal(page);
    await p.goto({ search: KODE });
    expect((await p.aksiBaris(KODE, 'Aktifkan')).toast).toMatch(/berhasil/i);
    try {
      expect(await diPenjadwalan(), `kendaraan Aktif ${KODE} harus ditawarkan di Penjadwalan`).toBe(true);
    } finally {
      await p.goto({ search: KODE });
      expect((await p.aksiBaris(KODE, 'Nonaktifkan')).toast).toMatch(/berhasil/i);
    }
    const masih = await diPenjadwalan();
    await cekTemuan(page, {
      id: 'KD-T04',
      judul: 'Kendaraan Nonaktif masih ditawarkan di pilihan Kendaraan Penjadwalan [perlu konfirmasi]',
      langkah: [`Kendaraan → ${KODE} → Nonaktifkan`, `Penjadwalan ${TGL} → ${JADWAL} → Atur Kendaraan & Kru → pilihan Kendaraan`],
      ekspektasi: 'Kendaraan nonaktif tidak bisa dipilih untuk jadwal',
      aktual: masih ? 'Masih ditawarkan' : 'Tidak ditawarkan',
      cek: async () => expect(masih).toBe(false),
    });
  });

  test('[Positif] KD-26 Hapus massal 2 kendaraan QA → Batal (tetap) → Hapus → hilang', async ({ page }) => {
    test.skip(!ok, 'KD-20 gagal');
    const p = hal(page);
    const { toast } = await p.hapusMassal(AW, 2);
    expect(toast).toMatch(/berhasil/i);
    expect((await kendaraanAPI(page.request, AW)).filter((x) => String(x.vehicle_code ?? x.id).startsWith(AW)).length).toBe(0);
  });
});

test.describe('Kendaraan — sub-master Tipe Kendaraan', () => {
  test('[Positif] KD-30..31 Tambah tipe QA (Merek & Jenis Transportasi pilihan pertama) → muncul di daftar tipe & pilihan form kendaraan → hapus', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Tipe Kendaraan');
    const list = page.getByRole('dialog', { name: 'List Tipe Kendaraan' });
    const awal = await list.locator('tbody tr').count();
    await list.getByRole('button', { name: 'Tambah Tipe' }).click();
    await expect(list.getByRole('textbox', { name: 'Tipe' })).toBeVisible();
    // validasi kosong
    await list.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(700);
    const pesanKosong = (await list.getByRole('alert').allInnerTexts()).join(' / ');
    await p.pilihOpsi(list.getByRole('combobox', { name: 'Merek' }), /./);
    await list.getByRole('textbox', { name: 'Tipe' }).fill(TIPE);
    await p.pilihOpsi(list.getByRole('combobox', { name: 'Jenis Transportasi' }), /./);
    const n = await p.toast.count();
    await list.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
    await expect(p.toast.nth(n)).toBeVisible({ timeout: 15_000 });
    const toast = (await p.toast.nth(n).innerText()).replace(/\s+/g, ' ');
    console.log(`[INFO] KD-30 pesan kosong: ${pesanKosong} · simpan: ${toast}`);
    expect(toast).toMatch(/berhasil/i);
    const back = list.getByRole('button', { name: 'Kembali ke daftar' });
    if (await back.isVisible().catch(() => false)) await back.click();
    const r = list.locator('tbody tr').filter({ hasText: TIPE });
    await expect(r).toHaveCount(1, { timeout: 10_000 });
    expect(await list.locator('tbody tr').count()).toBe(awal + 1);
    // hapus tipe QA
    await r.getByRole('button', { name: 'Buka menu' }).click();
    const items = (await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await p.menu.getByRole('menuitem', { name: /Hapus/ }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Hapus|Ya.*)$/ }).last().click();
    await expect(list.locator('tbody tr').filter({ hasText: TIPE })).toHaveCount(0, { timeout: 15_000 });
    console.log(`[INFO] KD-31 menu tipe: ${items.join(' | ')}`);
  });
});
