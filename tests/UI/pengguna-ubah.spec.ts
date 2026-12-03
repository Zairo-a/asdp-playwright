import { test, expect, type Page, type APIRequestContext } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain, acak } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * PENGGUNA (/users) — tampilan + UJI AKSI (aksi butuh ALLOW_WRITE=1) — DISETUJUI USER 26 Nov 2026
 * Data uji: akun CMS QA "qausr…" (role GUEST = paling rendah, outlet ADONARA, status NONAKTIF saat dibuat,
 *   password acak per run — tidak dicetak/disimpan) + duplikatnya. Akun pengguna asli TIDAK disentuh.
 * SEMUA akun QA dihapus lagi (before/afterAll lewat API sebagai pengaman).
 * ID: PG-0x (baca), PG-1x/2x (aksi)
 */

const X = acak(4);
const NRP = `QAUSR${X}`;
const NRP2 = `QAUSRZ${X}`;
const NAMA = `QA USER ${X}`;
const USER = `qausr${X.toLowerCase()}`;
const USER2 = `qausrz${X.toLowerCase()}`;
const PASS = `Qa!${Math.random().toString(36).slice(2, 8)}7Y`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
const hal = (page: Page) => new MasterLain(page, '/users', 'Pengguna');
const langkah = (p: MasterLain) => p.form.getByText(/^\d\/2$/).innerText();

async function usersAPI(req: APIRequestContext, cari: string): Promise<any[]> {
  const r = await req.fetch(`/api/proxy/cms/users?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  return ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
const qaUser = (x: any) => /^qausr/i.test(String(x.username ?? ''));

test.describe('Pengguna — tampilan (baca)', () => {
  test('[Positif] PG-01 halaman tampil: kolom NRP/Nama/Username/Role/Outlet/Status/2FA, toolbar; menu baris', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(expect.arrayContaining(['NRP', 'Nama', 'Username', 'Role', 'Outlet', 'Status', '2FA']));
    await p.goto({ search: 'dev_asdp' });
    expect(await p.menuBaris('dev_asdp')).toEqual(['Edit Data', 'Duplikasi', 'Sembunyikan', 'Nonaktifkan', 'Hapus Data']);
    await page.keyboard.press('Escape');
  });

  test('[Positif] PG-02 cari username → 1 baris; Export berisi username', async ({ page }) => {
    const p = hal(page);
    await p.goto({ search: 'dev_asdp' });
    await expect(p.barisTeks('dev_asdp')).toHaveCount(1);
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain('dev_asdp');
  });

  // 1 Des 2026 — edge pencarian: kata kunci HURUF BESAR untuk username huruf kecil (baca saja)
  test('[Edge] PG-04 cari username dengan HURUF BESAR ("DEV_ASDP") → akun dev_asdp tetap ditemukan', async ({ page }) => {
    const p = hal(page);
    await p.goto({ search: 'DEV_ASDP' });
    const n = await p.barisTeks('dev_asdp').count();
    await cekTemuan(page, {
      id: 'PG-T03',
      judul: 'Pencarian Pengguna peka huruf besar/kecil: "DEV_ASDP" tidak menemukan akun dev_asdp',
      langkah: ['Pengguna → kolom Cari data… → ketik "DEV_ASDP"'],
      ekspektasi: 'Akun dev_asdp tetap tampil (pencarian tidak peka huruf besar/kecil, seperti modul lain)',
      aktual: `${n} baris dev_asdp ditemukan`,
      cek: async () => expect(n).toBe(1),
    });
  });

  test('[Negatif] PG-03 wizard: langkah 1 kosong → NRP & Nama wajib; langkah 2 kosong → Username, Email, Password, Role, Outlet wajib (tidak disimpan)', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Lanjut' }).click();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['NRP tidak boleh kosong', 'Nama tidak boleh kosong']));
    await p.form.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' }).fill('QAUSRVALID');
    await p.form.getByRole('textbox', { name: 'Nama', exact: true }).fill('QA validasi');
    await p.form.getByRole('button', { name: 'Lanjut' }).click();
    await expect(p.form.getByText('2/2', { exact: true })).toBeVisible();
    expect(await p.opsi(p.form.getByRole('combobox', { name: 'Role' }))).toEqual(expect.arrayContaining(['GUEST', 'SUPERADMIN']));
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['Username tidak boleh kosong', 'Email tidak boleh kosong', 'Password tidak boleh kosong', 'Role tidak boleh kosong', 'Outlet tidak boleh kosong']));
    await p.tutup();
  });
});

test.describe('Pengguna — aksi (akun QA GUEST, dihapus lagi)', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  let ok = false;
  let guestAwal = -1;

  async function bersihkan(playwright: any) {
    const u = test.info().project.use as any;
    const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
    try {
      const qa = (await usersAPI(req, 'qausr')).filter(qaUser);
      if (qa.length) {
        const r = await req.fetch('/api/proxy/cms/users/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: qa.map((x) => x.id) }) });
        console.log(`[PENGAMAN] hapus ${qa.length} akun QA: ${r.status()}; sisa ${(await usersAPI(req, 'qausr')).filter(qaUser).length}`);
      }
    } finally { await req.dispose(); }
  }
  test.beforeAll(async ({ playwright }) => bersihkan(playwright));
  test.afterAll(async ({ playwright }) => bersihkan(playwright));

  async function jumlahGuest(page: Page) {
    const r = new MasterLain(page, '/roles', 'Role');
    await r.goto({ search: 'GUEST' });
    return Number((await r.barisTeks('GUEST').first().locator('td').nth(5).innerText()).trim());
  }
  async function isi(p: MasterLain, d: { nrp: string; nama: string; user: string; konfirmasi?: string; email?: string }) {
    const f = p.form;
    await f.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' }).fill(d.nrp);
    await f.getByRole('textbox', { name: 'Nama', exact: true }).fill(d.nama);
    await f.getByRole('textbox', { name: 'Telepon' }).fill('081200000077');
    await f.getByRole('textbox', { name: 'Alamat' }).fill('Jl. QA Automation');
    await f.getByRole('button', { name: 'Lanjut' }).click();
    await expect(f.getByText('2/2', { exact: true })).toBeVisible();
    await f.getByRole('textbox', { name: 'Username' }).fill(d.user);
    await f.getByRole('textbox', { name: 'Email' }).fill(d.email ?? `${d.user}@example.invalid`);
    await f.getByRole('textbox', { name: 'Password', exact: true }).fill(PASS);
    await f.getByRole('textbox', { name: 'Konfirmasi Password' }).fill(d.konfirmasi ?? PASS);
    await p.pilihOpsi(f.getByRole('combobox', { name: 'Role' }), /^GUEST$/);
    await p.pilihOpsi(f.getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
    const st = f.getByRole('switch', { name: 'Status' });
    if ((await st.getAttribute('aria-checked')) === 'true') await st.click(); // akun QA dibuat NONAKTIF
  }

  test('[Negatif] PG-10 email salah & password ≠ konfirmasi → ditolak, tidak tersimpan', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await isi(p, { nrp: NRP, nama: NAMA, user: USER, email: 'bukan-email', konfirmasi: PASS + 'x' });
    const h = await p.simpan();
    const pesan = (await p.pesan()).join(' / ');
    await p.tutup().catch(() => {});
    console.log(`[INFO] PG-10 ${h} · ${pesan}`);
    expect(h).not.toMatch(/berhasil/i);
    expect((await usersAPI(page.request, USER)).filter(qaUser)).toHaveLength(0);
  });

  test('[Positif] PG-20 Tambah akun QA (GUEST, ADONARA, Nonaktif) → baris; [Dampak] Jumlah Pengguna role GUEST +1', async ({ page }) => {
    guestAwal = await jumlahGuest(page);
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await isi(p, { nrp: NRP, nama: NAMA, user: USER });
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok = true;
    await p.goto({ search: USER });
    const r = p.barisTeks(USER);
    await expect(r).toContainText(NAMA);
    await expect(r).toContainText('GUEST');
    await expect(r).toContainText('ADONARA');
    await expect(r).toContainText(/Nonaktif/);
    expect(await jumlahGuest(page)).toBe(guestAwal + 1);
  });

  test('[Negatif] PG-11 NRP / username yang sudah dipakai → ditolak', async ({ page }) => {
    test.skip(!ok, 'PG-20 gagal');
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await isi(p, { nrp: NRP, nama: 'QA DUP', user: USER });
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await usersAPI(page.request, USER)).filter((x) => x.username === USER)).toHaveLength(1);
  });

  test('[Positif] PG-21 Edit Data: telepon diganti → tersimpan', async ({ page }) => {
    test.skip(!ok, 'PG-20 gagal');
    const p = hal(page);
    await p.goto({ search: USER });
    await p.menuBaris(USER);
    await p.menu.getByRole('menuitem', { name: 'Edit Data' }).click();
    await expect(p.form.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' })).toHaveValue(NRP);
    await p.form.getByRole('textbox', { name: 'Telepon' }).fill('081200000066');
    await p.form.getByRole('button', { name: 'Lanjut' }).click();
    await expect(p.form.getByText('2/2', { exact: true })).toBeVisible();
    const tombol = (await p.form.getByRole('button', { name: 'Perbarui' }).count()) ? 'Perbarui' : 'Simpan';
    const h = await p.simpan(tombol);
    console.log(`[INFO] PG-21 edit: ${h} · ${(await p.pesan()).join(' / ')}`);
    await p.tutup().catch(() => {});
    expect(h).toMatch(/berhasil|diperbarui|disimpan/i);
    await p.goto({ search: USER });
    await expect(p.barisTeks(USER)).toContainText('081200000066');
  });

  test('[Positif] PG-22 Duplikasi → data non-unik tersalin (Alamat, Role GUEST, Outlet ADONARA), NRP/username kosong; simpan baru → 2 akun QA', async ({ page }) => {
    test.skip(!ok, 'PG-20 gagal');
    const p = hal(page);
    const f = p.form;
    await p.goto({ search: USER });
    await p.menuBaris(USER);
    await p.menu.getByRole('menuitem', { name: 'Duplikasi' }).click();
    await expect(f).toBeVisible();
    // Perbaikan 26 Nov: dulu hanya dicetak (NRP & Nama kosong) tanpa dicek → test lulus tanpa menguji "form terisi".
    const alamat = await f.getByRole('textbox', { name: 'Alamat' }).inputValue();
    await f.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' }).fill(NRP2);
    await f.getByRole('textbox', { name: 'Nama', exact: true }).fill(`${NAMA} Z`);
    await f.getByRole('button', { name: 'Lanjut' }).click();
    await expect(f.getByText('2/2', { exact: true })).toBeVisible();
    const salin = {
      alamat,
      role: (await f.getByRole('combobox', { name: 'Role' }).innerText()).trim(),
      outlet: (await f.getByRole('combobox', { name: 'Outlet' }).innerText()).trim(),
      username: await f.getByRole('textbox', { name: 'Username' }).inputValue(),
    };
    console.log(`[INFO] PG-22 hasil duplikasi: ${JSON.stringify(salin)}`);
    expect(salin.username, 'username harus unik → tidak boleh ikut tersalin').not.toBe(USER);
    await cekTemuan(page, {
      id: 'PG-T02',
      judul: 'Duplikasi pengguna tidak menyalin data yang boleh sama (Alamat / Role / Outlet) [perlu konfirmasi]',
      langkah: [`Pengguna → ${USER} → Duplikasi`, 'Lihat Alamat (langkah 1), lalu Role & Outlet (langkah 2)'],
      ekspektasi: 'Alamat "Jl. QA Automation", Role GUEST, Outlet ADONARA terisi dari data asal',
      aktual: `Alamat "${salin.alamat}", Role "${salin.role}", Outlet "${salin.outlet}"`,
      cek: async () => {
        expect(salin.alamat).toBe('Jl. QA Automation');
        expect(salin.role).toMatch(/GUEST/);
        expect(salin.outlet).toMatch(/ADONARA/);
      },
    });
    // lanjut isi langkah 2 (sama seperti isi(), tanpa kembali ke langkah 1)
    await f.getByRole('textbox', { name: 'Username' }).fill(USER2);
    await f.getByRole('textbox', { name: 'Email' }).fill(`${USER2}@example.invalid`);
    await f.getByRole('textbox', { name: 'Password', exact: true }).fill(PASS);
    await f.getByRole('textbox', { name: 'Konfirmasi Password' }).fill(PASS);
    await p.pilihOpsi(f.getByRole('combobox', { name: 'Role' }), /^GUEST$/);
    await p.pilihOpsi(f.getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
    const st = f.getByRole('switch', { name: 'Status' });
    if ((await st.getAttribute('aria-checked')) === 'true') await st.click(); // akun QA dibuat NONAKTIF
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: 'qausr' });
    expect((await usersAPI(page.request, 'qausr')).filter(qaUser)).toHaveLength(2);
  });

  test('[Positif] PG-23 Sembunyikan → filter Tersembunyi & menu "Tampilkan"; Aktifkan → Nonaktifkan', async ({ page }) => {
    test.skip(!ok, 'PG-20 gagal');
    const p = hal(page);
    await p.goto({ search: USER2 });
    const sem = await p.aksiBaris(USER2, 'Sembunyikan');
    expect(sem.toast).toMatch(/berhasil/i);
    await p.goto({ search: USER2 });
    await p.filterAktivasi('Tersembunyi');
    const ada = await p.barisTeks(USER2).count();
    const menu = ada ? await p.menuBaris(USER2) : [];
    await page.keyboard.press('Escape');
    await cekTemuan(page, {
      id: 'PG-T01',
      judul: 'Sembunyikan pengguna tidak mengubah status (menu tetap "Sembunyikan")',
      langkah: [`Pengguna → ${USER2} → Sembunyikan → konfirmasi`, 'Filter Tersembunyi → menu baris'],
      ekspektasi: 'Pengguna di filter Tersembunyi dengan menu "Tampilkan"',
      aktual: `di filter: ${ada ? 'ada' : 'TIDAK ada'}; menu: ${menu.join(' | ') || '-'}`,
      cek: async () => { expect(ada).toBe(1); expect(menu).toContain('Tampilkan'); },
    });
    if (menu.includes('Tampilkan')) expect((await p.aksiBaris(USER2, 'Tampilkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: USER });
    expect((await p.aksiBaris(USER, 'Aktifkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: USER });
    expect((await p.aksiBaris(USER, 'Nonaktifkan')).toast).toMatch(/berhasil/i);
    await p.goto({ search: USER });
    await expect(p.barisTeks(USER)).toContainText(/Nonaktif/);
  });

  test('[Positif/Dampak] PG-24 Hapus massal 2 akun QA → hilang; Jumlah Pengguna GUEST kembali', async ({ page }) => {
    test.skip(!ok, 'PG-20 gagal');
    const p = hal(page);
    const { toast } = await p.hapusMassal('qausr', 2);
    expect(toast).toMatch(/berhasil/i);
    expect((await usersAPI(page.request, 'qausr')).filter(qaUser)).toHaveLength(0);
    expect(await jumlahGuest(page)).toBe(guestAwal);
  });
});
