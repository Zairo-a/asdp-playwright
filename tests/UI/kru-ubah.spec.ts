import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * KRU — UJI AKSI (butuh ALLOW_WRITE=1)
 * BAGIAN 1 (disetujui 25 Nov 2026): sub-master STATUS KEPEGAWAIAN — status "QA STATUS …" ditambah, dicek di form Kru,
 *   diubah, lalu DIHAPUS (pembersihan juga di afterAll).
 * BAGIAN 2 (disetujui user 25 Nov 2026 "Boleh, lalu hapus"): kru QA "QAKR…" + AKUN LOGIN QA (role DRIVER,
 *   username "qakru…", password acak dibuat saat test — tidak disimpan/dicetak). Diuji: tambah, NRP ganda,
 *   password ≠ konfirmasi, edit, duplikasi, sembunyikan/tampilkan, aktif/nonaktif, hapus massal; dampak: akun
 *   muncul/hilang di menu Pengguna. Kru & akun QA DIHAPUS lagi (before/afterAll lewat API sebagai pengaman).
 * ID: KR-2x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const X = acak(4);
const STATUS = `QA STATUS ${X}`; // aplikasi menyimpan nama status dalam HURUF BESAR
const hal = (page: Page) => new MasterLain(page, '/crews', 'Kru');

async function bukaStatus(page: Page) {
  const p = hal(page);
  await p.goto();
  await p.bukaTambah('Status Kepegawaian');
  const d = page.getByRole('dialog', { name: 'Status Kepegawaian' });
  await expect(d).toBeVisible();
  await expect(d.locator('tbody tr').first()).toBeVisible({ timeout: 15_000 });
  return { p, d };
}
const namaStatus = async (d: import('@playwright/test').Locator) => {
  const v: string[] = [];
  for (const t of await d.locator('tbody').getByRole('textbox', { name: 'Nama' }).all()) v.push((await t.inputValue()).trim());
  return v;
};
async function simpanStatus(page: Page, p: MasterLain, d: import('@playwright/test').Locator) {
  const n = await p.toast.count();
  await d.getByRole('button', { name: 'Simpan', exact: true }).click();
  if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*|Hapus)$/ }).last().click();
  const t = p.toast.nth(n);
  await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  return (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
}
async function hapusStatusQA(page: Page) {
  const { p, d } = await bukaStatus(page);
  const rows = d.locator('tbody tr');
  let ada = false;
  for (let i = (await rows.count()) - 1; i >= 0; i--) {
    const v = await rows.nth(i).getByRole('textbox', { name: 'Nama' }).inputValue().catch(() => '');
    if (/^QA STATUS/i.test(v)) { ada = true; await rows.nth(i).getByRole('button', { name: 'Hapus status' }).click(); await page.waitForTimeout(300); }
  }
  if (ada) return simpanStatus(page, p, d);
  await page.keyboard.press('Escape');
  return '';
}
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
const AW_KR = 'QAKR';
const AW_USER = 'qakru';
async function barisAPI(req: any, path: string, cari: string): Promise<any[]> {
  const r = await req.fetch(`/api/proxy/cms/${path}?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.content?.[0]?.rows ?? [];
}
const nrpOf = (x: any) => String(x.nrp ?? x.code ?? x.id ?? '').toUpperCase();
/** PENGAMAN: hapus kru QA (NRP QAKR…) & akun pengguna QA (username qakru…) lewat API. */
async function bersihkanKruQA(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const kru = (await barisAPI(req, 'crews', AW_KR)).filter((x) => nrpOf(x).startsWith(AW_KR));
    if (kru.length) {
      const r = await req.fetch('/api/proxy/cms/crews/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: kru.map((x) => x.id ?? x.nrp) }) });
      console.log(`[PENGAMAN] hapus ${kru.length} kru QA: ${r.status()}`);
    }
    const usr = (await barisAPI(req, 'users', AW_USER)).filter((x) => String(x.username ?? '').toLowerCase().startsWith(AW_USER));
    if (usr.length) {
      const r = await req.fetch('/api/proxy/cms/users/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: usr.map((x) => x.id) }) });
      console.log(`[PENGAMAN] hapus ${usr.length} akun pengguna QA: ${r.status()}`);
    }
    const sisa = (await barisAPI(req, 'crews', AW_KR)).filter((x) => nrpOf(x).startsWith(AW_KR)).length
      + (await barisAPI(req, 'users', AW_USER)).filter((x) => String(x.username ?? '').toLowerCase().startsWith(AW_USER)).length;
    if (sisa) console.log(`[PERINGATAN] ${sisa} kru/akun QA belum terhapus — cek manual di menu Kru & Pengguna`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkanKruQA(playwright));
test.afterAll(async ({ browser, playwright }) => {
  await bersihkanKruQA(playwright);
  const u = test.info().project.use as any;
  const ctx = await browser.newContext({ baseURL: u.baseURL, storageState: u.storageState, viewport: u.viewport });
  try { await hapusStatusQA(await ctx.newPage()); } catch { /* sudah bersih */ } finally { await ctx.close().catch(() => {}); }
});

test.describe('Kru — sub-master Status Kepegawaian', () => {
  test('[Positif] KR-20 Tambah status QA → tersimpan; muncul di pilihan "Status Kepegawaian" form Data Kru', async ({ page }) => {
    const { p, d } = await bukaStatus(page);
    const awal = await namaStatus(d);
    await d.getByRole('button', { name: 'Tambah Status' }).click();
    const baru = d.locator('tbody').getByRole('textbox', { name: 'Nama' }).first(); // baris baru muncul paling atas
    await expect(baru).toHaveValue('');
    await baru.fill(STATUS);
    expect(await simpanStatus(page, p, d)).toMatch(/berhasil|disimpan/i);
    const { d: d2 } = await bukaStatus(page);
    const akhir = await namaStatus(d2);
    expect(akhir).toContain(STATUS);
    expect(akhir.length).toBe(awal.length + 1);
    await page.keyboard.press('Escape');
    const k = hal(page);
    await k.goto();
    await k.bukaTambah('Data Kru');
    expect(await k.opsi(k.form.getByRole('combobox', { name: 'Status Kepegawaian' }))).toContain(STATUS);
    await k.tutup();
  });

  test('[Negatif] KR-21 status nama kosong → ditolak / tidak tersimpan', async ({ page }) => {
    const { p, d } = await bukaStatus(page);
    const awal = await namaStatus(d);
    await d.getByRole('button', { name: 'Tambah Status' }).click();
    const h = await simpanStatus(page, p, d);
    const pesan = (await d.getByRole('alert').allInnerTexts().catch(() => [])).join(' / ');
    await page.keyboard.press('Escape');
    if (await p.konfirmasiBatal.isVisible().catch(() => false)) await p.konfirmasiBatal.getByRole('button', { name: /^Ya, Batalkan$/i }).click();
    const { d: d2 } = await bukaStatus(page);
    const akhir = await namaStatus(d2);
    await page.keyboard.press('Escape');
    expect(akhir.filter((x) => x === '').length, `status kosong tersimpan? toast "${h}" pesan "${pesan}"`).toBe(0);
    expect(akhir.length).toBe(awal.length);
  });

  test('[Positif] KR-22 Ubah nama status QA → tersimpan', async ({ page }) => {
    const { p, d } = await bukaStatus(page);
    const t = d.locator('tbody').getByRole('textbox', { name: 'Nama' }).filter({ hasText: '' });
    const rows = d.locator('tbody tr');
    let i = -1;
    for (let j = 0; j < (await rows.count()); j++) if ((await rows.nth(j).getByRole('textbox', { name: 'Nama' }).inputValue()) === STATUS) i = j;
    expect(i, 'status QA ada').toBeGreaterThanOrEqual(0);
    await rows.nth(i).getByRole('textbox', { name: 'Nama' }).fill(STATUS + ' EDIT');
    expect(await simpanStatus(page, p, d)).toMatch(/berhasil|disimpan/i);
    const { d: d2 } = await bukaStatus(page);
    expect(await namaStatus(d2)).toContain(STATUS + ' EDIT');
    await page.keyboard.press('Escape');
    void t;
  });

  test('[Positif] KR-23 Hapus status QA (tombol Hapus status) → Simpan → hilang dari daftar & pilihan form Kru', async ({ page }) => {
    const h = await hapusStatusQA(page);
    expect(h).toMatch(/berhasil|disimpan/i);
    const { d } = await bukaStatus(page);
    expect((await namaStatus(d)).some((x) => /^QA STATUS/i.test(x))).toBe(false);
    await page.keyboard.press('Escape');
    const k = hal(page);
    await k.goto();
    await k.bukaTambah('Data Kru');
    expect((await k.opsi(k.form.getByRole('combobox', { name: 'Status Kepegawaian' }))).some((x) => /^QA STATUS/i.test(x))).toBe(false);
    await k.tutup();
  });
});

/* ================================================================== */
const NRP = `${AW_KR}${X}`;
const NRP2 = `${AW_KR}Z${X}`;
const USER = `${AW_USER}${X.toLowerCase()}`;
const USER2 = `${AW_USER}z${X.toLowerCase()}`;
const PASS = `Qa!${Math.random().toString(36).slice(2, 8)}9X`; // acak per run, tidak dicetak / disimpan
let kruOk = false;
let akunDiPengguna = 0; // akun login kru tampil di menu Pengguna (CMS)?

async function isiKru(p: MasterLain, d: { nrp?: string; nama?: string; user: string; pass?: string; konfirmasi?: string }) {
  const f = p.form;
  if (d.nrp !== undefined) await f.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).fill(d.nrp);
  if (d.nama !== undefined) await f.getByRole('textbox', { name: 'Nama', exact: true }).fill(d.nama);
  await f.getByRole('textbox', { name: 'Telepon' }).fill('081200000099');
  await f.getByRole('textbox', { name: 'Email' }).fill(`${d.user}@example.invalid`);
  await f.getByRole('textbox', { name: 'Nomor KTP' }).fill('3200000000009999');
  await f.getByRole('textbox', { name: 'Alamat' }).fill('Jl. QA Automation');
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Status Kepegawaian' }), 'TEST');
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('2/3', { exact: true })).toBeVisible();
  await f.getByRole('textbox', { name: 'Nomor SIM' }).fill('QA000000000099');
  await f.getByRole('button', { name: 'Selanjutnya' }).click();
  await expect(f.getByText('3/3', { exact: true })).toBeVisible();
  await f.getByRole('textbox', { name: 'Username' }).fill(d.user);
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Role' }), 'DRIVER');
  await f.getByRole('textbox', { name: 'Password', exact: true }).fill(d.pass ?? PASS);
  await f.getByRole('textbox', { name: 'Konfirmasi Password' }).fill(d.konfirmasi ?? d.pass ?? PASS);
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
}
async function diPengguna(page: Page, username: string) {
  const p = new MasterLain(page, '/users', 'Pengguna');
  await p.goto({ search: username });
  return p.barisTeks(username).count();
}

test.describe('Kru — aksi data kru (akun login QA, dihapus lagi)', () => {
  test('[Negatif] KR-30 Password ≠ Konfirmasi Password → ditolak, tidak tersimpan', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await isiKru(p, { nrp: NRP, nama: `QA KRU ${X}`, user: USER, konfirmasi: PASS + 'beda' });
    const h = await p.simpan();
    const pesan = (await p.pesan()).join(' / ');
    await p.tutup().catch(() => {});
    expect(h, `pesan: ${pesan}`).not.toMatch(/berhasil/i);
    expect((await barisAPI(page.request, 'crews', NRP)).filter((x) => nrpOf(x) === NRP)).toHaveLength(0);
  });

  test('[Positif] KR-31 Tambah kru QA (role DRIVER, Outlet ADONARA) → toast; baris NRP/nama/telepon; [Dampak] akun muncul di menu Pengguna', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await isiKru(p, { nrp: NRP, nama: `QA KRU ${X}`, user: USER });
    expect(await p.simpan()).toMatch(/berhasil/i);
    kruOk = true;
    await p.goto({ search: NRP });
    const r = p.barisTeks(NRP);
    await expect(r).toContainText(`QA KRU ${X}`);
    await expect(r).toContainText('081200000099');
    akunDiPengguna = await diPengguna(page, USER);
    console.log(`[INFO] KR-31 akun login kru ${akunDiPengguna ? 'TAMPIL' : 'tidak tampil'} di menu Pengguna CMS (akun aplikasi kru terpisah dari pengguna CMS)`);
  });

  test('[Negatif] KR-32 NRP & username yang sudah dipakai → ditolak', async ({ page }) => {
    test.skip(!kruOk, 'KR-31 gagal');
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await isiKru(p, { nrp: NRP, nama: 'QA KRU DUP', user: USER });
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await barisAPI(page.request, 'crews', NRP)).filter((x) => nrpOf(x) === NRP)).toHaveLength(1);
  });

  test('[Positif] KR-33 Edit Data: telepon diganti → tersimpan', async ({ page }) => {
    test.skip(!kruOk, 'KR-31 gagal');
    const p = hal(page);
    await p.goto({ search: NRP });
    await p.menuBaris(NRP);
    await p.menu.getByRole('menuitem', { name: 'Edit Data' }).click();
    await expect(p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' })).toHaveValue(NRP);
    await p.form.getByRole('textbox', { name: 'Telepon' }).fill('081200000088');
    for (let i = 0; i < 2; i++) { await p.form.getByRole('button', { name: 'Selanjutnya' }).click(); await page.waitForTimeout(600); }
    const tombol = (await p.form.getByRole('button', { name: 'Perbarui' }).count()) ? 'Perbarui' : 'Simpan';
    const h = await p.simpan(tombol);
    console.log(`[INFO] KR-33 edit: ${h}`);
    await p.tutup().catch(() => {});
    expect(h).toMatch(/berhasil|disimpan|diperbarui/i);
    await p.goto({ search: NRP });
    await expect(p.barisTeks(NRP)).toContainText('081200000088');
  });

  test('[Positif] KR-34 Duplikasi → form terisi; simpan dengan NRP & username baru → 2 kru QA', async ({ page }) => {
    test.skip(!kruOk, 'KR-31 gagal');
    const p = hal(page);
    await p.goto({ search: NRP });
    await p.menuBaris(NRP);
    await p.menu.getByRole('menuitem', { name: 'Duplikasi' }).click();
    await expect(p.form).toBeVisible();
    const nrpAwal = await p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).inputValue();
    const namaAwal = await p.form.getByRole('textbox', { name: 'Nama', exact: true }).inputValue();
    const telpAwal = await p.form.getByRole('textbox', { name: 'Telepon' }).inputValue();
    console.log(`[INFO] KR-34 duplikasi terisi: NRP "${nrpAwal}", nama "${namaAwal}", telepon "${telpAwal}"`);
    await cekTemuan(page, {
      id: 'KR-T02',
      judul: 'Duplikasi kru membuka form kosong (data kru asal tidak tersalin)',
      langkah: [`Kru → ${NRP} → Duplikasi`],
      ekspektasi: 'Form Tambah terisi data kru asal (kecuali NRP/username), seperti Duplikasi di Kendaraan',
      aktual: `NRP "${nrpAwal}", Nama "${namaAwal}", Telepon "${telpAwal}"`,
      cek: async () => expect(namaAwal || telpAwal).not.toBe(''),
    });
    if (!telpAwal) {
      // form kosong → isi ulang langkah 1 agar tetap bisa disimpan sebagai kru QA kedua
      await isiKru(p, { nrp: NRP2, nama: `QA KRU Z${X}`, user: USER2 });
      const h0 = await p.simpan();
      await p.tutup().catch(() => {});
      expect(h0).toMatch(/berhasil/i);
      await p.goto({ search: AW_KR });
      expect(await p.totalData()).toBe(2);
      return;
    }
    await p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).fill(NRP2);
    await p.form.getByRole('textbox', { name: 'Nama', exact: true }).fill(`QA KRU Z${X}`);
    for (let i = 0; i < 2; i++) { await p.form.getByRole('button', { name: 'Selanjutnya' }).click(); await page.waitForTimeout(600); }
    await p.form.getByRole('textbox', { name: 'Username' }).fill(USER2);
    await p.form.getByRole('textbox', { name: 'Password', exact: true }).fill(PASS);
    await p.form.getByRole('textbox', { name: 'Konfirmasi Password' }).fill(PASS);
    const h = await p.simpan();
    console.log(`[INFO] KR-34 simpan: ${h}`);
    await p.tutup().catch(() => {});
    expect(h).toMatch(/berhasil/i);
    await p.goto({ search: AW_KR });
    expect(await p.totalData()).toBe(2);
  });

  test('[Positif] KR-35 Sembunyikan → filter Tersembunyi; Tampilkan → kembali; Nonaktifkan → Aktifkan', async ({ page }) => {
    test.skip(!kruOk, 'KR-31 gagal');
    const p = hal(page);
    await p.goto({ search: NRP });
    const sem = await p.aksiBaris(NRP, 'Sembunyikan');
    expect(sem.toast).toMatch(/berhasil/i);
    await p.goto({ search: NRP });
    await p.filterAktivasi('Tersembunyi');
    const diFilter = await p.barisTeks(NRP).count();
    const menu = diFilter ? await p.menuBaris(NRP) : [];
    await page.keyboard.press('Escape');
    await cekTemuan(page, {
      id: 'KR-T03',
      judul: 'Sembunyikan kru tidak mengubah status (menu tetap "Sembunyikan", tidak ada "Tampilkan")',
      langkah: [`Kru → ${NRP} → Sembunyikan → konfirmasi (toast berhasil)`, 'Filter Status: Tersembunyi → buka menu baris'],
      ekspektasi: 'Kru ada di filter Tersembunyi dan menu berganti "Tampilkan" (seperti Kendaraan)',
      aktual: `Toast "${sem.toast}"; di filter Tersembunyi: ${diFilter ? 'ada' : 'TIDAK ada'}; menu: ${menu.join(' | ') || '-'}`,
      cek: async () => { expect(diFilter).toBe(1); expect(menu).toContain('Tampilkan'); },
    });
    if (menu.includes('Tampilkan')) expect((await p.aksiBaris(NRP, 'Tampilkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: NRP });
    expect((await p.aksiBaris(NRP, 'Nonaktifkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: NRP });
    await expect(p.barisTeks(NRP)).toContainText(/Nonaktif|Tidak Aktif/);
    expect((await p.aksiBaris(NRP, 'Aktifkan')).toast).toMatch(/berhasil/i);
  });

  test('[Positif/Dampak] KR-36 Hapus massal 2 kru QA → hilang; akun login di menu Pengguna ikut terhapus', async ({ page }) => {
    test.skip(!kruOk, 'KR-31 gagal');
    const p = hal(page);
    const { toast } = await p.hapusMassal(AW_KR, 2);
    expect(toast).toMatch(/berhasil/i);
    expect((await barisAPI(page.request, 'crews', AW_KR)).filter((x) => nrpOf(x).startsWith(AW_KR))).toHaveLength(0);
    if (!akunDiPengguna) { console.log('[INFO] KR-36 akun kru tidak terlihat di menu Pengguna CMS → dampak ke akun tidak dicek'); return; }
    const sisaAkun = (await diPengguna(page, USER)) + (await diPengguna(page, USER2));
    await cekTemuan(page, {
      id: 'KR-T01',
      judul: 'Akun login kru tidak ikut terhapus saat data kru dihapus',
      langkah: ['Kru → tambah kru (membuat akun login) → hapus kru', 'Menu Pengguna → cari username kru'],
      ekspektasi: 'Akun login ikut terhapus / dinonaktifkan',
      aktual: sisaAkun ? `${sisaAkun} akun masih ada di menu Pengguna (dibersihkan oleh pengaman test)` : 'Akun ikut terhapus',
      cek: async () => expect(sisaAkun).toBe(0),
    });
  });
});
