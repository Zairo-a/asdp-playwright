import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import {
  PREFIX_ROLE, PREFIX_USER, TEKS_TANPA_IZIN, aturIzinGrup, aturStatusAkun, bersihkanAkunQA, buatAkunQA, buatRoleQA,
  loginSebagai, menuSidebar, passwordAcak, rolesAPI, tungguHasilLogin, usersAPI,
} from './pages/akun-qa.pages';

/**
 * OTORISASI BERBASIS ROLE — Phase 3 (QA-UPGRADE-PHASE-2.md §A) · butuh ALLOW_WRITE=1
 * Data uji (semua dibuat & dihapus di file ini, lewat sesi automation):
 *   role "QA AUTH <X> KOSONG" (tanpa izin), "QA AUTH <X> KONTEN" (izin grup Konten Website)
 *   akun "qaauth<x>a" (role KOSONG, aktif) · "qaauth<x>b" (role KONTEN, aktif) · "qaauth<x>c" (role KOSONG, nonaktif = target uji API)
 * Password acak per run, tidak dicetak. Izin hanya diubah pada role QA (dialog ringkasan dijaga).
 * Pelanggaran akses = GAGAL (bukan temuan yang tetap hijau). Ekspektasi yang belum pasti → cekTemuan [perlu konfirmasi].
 * Sumber: FCM-02-09/10, FUAM-01-06, FUAM-02-04/05/06.
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
test.setTimeout(180_000);

const X = acak(4);
const ROLE_KOSONG = `${PREFIX_ROLE} ${X} KOSONG`;
const ROLE_KONTEN = `${PREFIX_ROLE} ${X} KONTEN`;
const A = `${PREFIX_USER}${X.toLowerCase()}a`;
const B = `${PREFIX_USER}${X.toLowerCase()}b`;
const C = `${PREFIX_USER}${X.toLowerCase()}c`;
const PASS = passwordAcak();
const MENU_KONTEN = ['Blog / Artikel', 'Banner Promo', 'FAQ', 'Galeri', 'Popup'];
const MENU_UMUM = ['Dashboard', 'Overview'];
/** Halaman P1 yang TIDAK boleh terbuka untuk role tanpa izin (path → judul halaman). */
const HALAMAN_TERLARANG: [string, string][] = [
  ['/users', 'Pengguna'], ['/roles', 'Role'], ['/permissions', 'Izin Akses'], ['/refund-configs', 'Konfigurasi Refund'],
  ['/refunds', 'Refund'], ['/capacity-limits', 'Limit Transaksi'], ['/tariff-price-rules', 'Aturan Harga'],
];
/** Endpoint daftar yang harus menolak sesi tanpa izin. */
const API_TERLARANG = ['users', 'roles', 'refund-configs', 'capacity/customer-limits', 'tariff/taxes'];

let siap = false;
let idC = '';

test.beforeAll(async ({ playwright, browser }) => {
  await bersihkanAkunQA(playwright);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  try {
    await buatRoleQA(page, ROLE_KOSONG);
    const idKonten = await buatRoleQA(page, ROLE_KONTEN);
    await aturIzinGrup(page, ROLE_KONTEN, idKonten, 'Konten Website', true);
    await buatAkunQA(page, { user: A, role: ROLE_KOSONG, pass: PASS, aktif: true });
    await buatAkunQA(page, { user: B, role: ROLE_KONTEN, pass: PASS, aktif: true });
    idC = await buatAkunQA(page, { user: C, role: ROLE_KOSONG, pass: PASS, aktif: false });
    siap = true;
  } finally {
    await ctx.close();
  }
});
test.afterAll(async ({ playwright }) => {
  const sisa = await bersihkanAkunQA(playwright);
  expect(sisa, 'data QA AUTH harus bersih').toEqual({ akun: 0, role: 0 });
});

async function halamanDitolak(page: Page, path: string, judul: string) {
  await page.goto(path);
  const main = page.locator('main').first();
  await expect(main.getByText(judul, { exact: true }).first().or(main.getByText(TEKS_TANPA_IZIN))).toBeVisible({ timeout: 30_000 });
  // beri waktu data/penolakan termuat (tanpa jeda tetap: tunggu penolakan maks 15 dtk)
  const ditolak = await main.getByText(TEKS_TANPA_IZIN).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
  return ditolak;
}

test('[Negatif] AUTH-01 role TANPA izin → hanya menu umum (Dashboard, Overview); [perlu konfirmasi] login seharusnya ditolak (FCM-02-10)', async ({ browser }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const { ctx, page } = await loginSebagai(browser, A, PASS);
  try {
    const h = await tungguHasilLogin(page);
    console.log(`[INFO] AUTH-01 login role tanpa izin: ${h.berhasil ? 'MASUK' : 'DITOLAK'} (${h.url}) ${h.pesan}`);
    if (h.berhasil) {
      const menu = await menuSidebar(page);
      expect(menu, 'menu yang tampil untuk role tanpa izin').toEqual(MENU_UMUM);
    }
    await cekTemuan(page, {
      id: 'AUTH-T01',
      judul: 'Akun dengan role tanpa izin apa pun tetap bisa login ke CMS [perlu konfirmasi]',
      langkah: ['Buat role tanpa izin', 'Buat akun aktif dengan role itu', 'Login'],
      ekspektasi: 'Gagal login ke CMS dan diarahkan ke homepage (TC-FCM-02-10)',
      aktual: `Login berhasil, masuk ${new URL(h.url).pathname}; menu: ${(await menuSidebar(page)).join(', ')}`,
      cek: async () => expect(h.berhasil).toBe(false),
    });
  } finally { await ctx.close(); }
});

test('[Positif] AUTH-02 role dengan izin Konten Website → menu konten tampil, menu lain tidak (FUAM-02-05)', async ({ browser }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const { ctx, page } = await loginSebagai(browser, B, PASS);
  try {
    expect((await tungguHasilLogin(page)).berhasil, 'akun aktif berizin harus bisa login').toBe(true);
    await expect.poll(() => menuSidebar(page), { timeout: 15_000 }).toEqual(expect.arrayContaining(MENU_KONTEN));
    const menu = await menuSidebar(page);
    const lain = menu.filter((m) => !MENU_UMUM.includes(m) && !MENU_KONTEN.includes(m));
    expect(lain, 'menu di luar izin Konten Website').toEqual([]);
  } finally { await ctx.close(); }
});

test('[Negatif] AUTH-03 buka URL langsung halaman P1 tanpa izin → "tidak memiliki izin" (FUAM-02-05)', async ({ browser }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const { ctx, page } = await loginSebagai(browser, B, PASS);
  try {
    expect((await tungguHasilLogin(page)).berhasil).toBe(true);
    const bocor: string[] = [];
    for (const [path, judul] of HALAMAN_TERLARANG) {
      const ditolak = await halamanDitolak(page, path, judul);
      console.log(`[INFO] AUTH-03 ${path}: ${ditolak ? 'ditolak' : 'TERBUKA'}`);
      if (!ditolak) {
        bocor.push(path);
        await test.info().attach(`AUTH-03 ${path} terbuka`, { body: await page.screenshot(), contentType: 'image/png' });
      }
    }
    expect(bocor, 'halaman P1 yang terbuka tanpa izin').toEqual([]);
  } finally { await ctx.close(); }
});

test('[Negatif] AUTH-05 panggilan API langsung tanpa izin → 403; hapus akun lewat API ditolak & data tetap ada', async ({ browser, page }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const { ctx, page: qa } = await loginSebagai(browser, A, PASS);
  try {
    expect((await tungguHasilLogin(qa)).berhasil).toBe(true);
    const status: Record<string, number> = {};
    for (const ep of API_TERLARANG) {
      status[ep] = (await qa.request.fetch(`/api/proxy/cms/${ep}?page=1&limit=1`, { headers: { Accept: 'application/json' } })).status();
    }
    console.log(`[INFO] AUTH-05 status GET: ${JSON.stringify(status)}`);
    const hapus = await qa.request.fetch('/api/proxy/cms/users/action', {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      data: JSON.stringify({ action: 'delete', ids: [idC] }),
    });
    console.log(`[INFO] AUTH-05 POST hapus akun QA lewat sesi tanpa izin: ${hapus.status()}`);
    for (const ep of API_TERLARANG) expect.soft(status[ep], `GET ${ep}`).toBe(403);
    expect.soft(hapus.status(), 'POST users/action delete').toBe(403);
    expect((await usersAPI(page.request, C)).some((x) => x.username === C), 'akun target tetap ada').toBe(true);
  } finally { await ctx.close(); }
});

test('[Negatif] AUTH-07 akun Nonaktif → login ditolak (FUAM-01-06)', async ({ browser }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const { ctx, page } = await loginSebagai(browser, C, PASS);
  try {
    const h = await tungguHasilLogin(page);
    console.log(`[INFO] AUTH-07 pesan: ${h.pesan || '(tidak ada pesan)'}`);
    expect(h.berhasil, 'akun nonaktif tidak boleh masuk').toBe(false);
    await cekTemuan(page, {
      id: 'AUTH-T02',
      judul: 'Login akun Nonaktif ditolak tanpa pesan yang menjelaskan alasannya',
      langkah: ['Akun CMS berstatus Nonaktif', 'Login dengan username & password benar'],
      ekspektasi: 'Ditolak dengan pesan (mis. akun tidak aktif)',
      aktual: h.pesan ? `Pesan: ${h.pesan}` : 'Tetap di halaman login tanpa pesan',
      cek: async () => expect(h.pesan).not.toBe(''),
    });
  } finally { await ctx.close(); }
});

test('[Positif] USR-S02 akun Nonaktif → Aktifkan → bisa login (state transition)', async ({ browser, page }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  await aturStatusAkun(page, C, true);
  const { ctx, page: qa } = await loginSebagai(browser, C, PASS);
  try {
    expect((await tungguHasilLogin(qa)).berhasil, 'akun yang diaktifkan kembali harus bisa login').toBe(true);
  } finally { await ctx.close(); }
  await aturStatusAkun(page, C, false);
});

test('[Negatif] AUTH-09 hapus role yang masih dipakai akun → ditolak, role tetap ada (FUAM-02-06)', async ({ page }) => {
  test.skip(!siap, 'persiapan akun QA gagal');
  const p = new MasterLain(page, '/roles', 'Role');
  await p.goto({ search: ROLE_KOSONG });
  const { dialog, toast } = await p.aksiBaris(ROLE_KOSONG, 'Hapus Role');
  console.log(`[INFO] AUTH-09 dialog: ${dialog} | toast: ${toast}`);
  expect((await rolesAPI(page.request, ROLE_KOSONG)).some((x) => x.name === ROLE_KOSONG), 'role yang dipakai akun harus tetap ada').toBe(true);
  expect(toast).not.toMatch(/berhasil dihapus/i);
});
