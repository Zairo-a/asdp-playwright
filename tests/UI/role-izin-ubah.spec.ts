import { test, expect, type Page, type APIRequestContext } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * ROLE & IZIN AKSES — UJI AKSI (butuh ALLOW_WRITE=1) — DISETUJUI USER 26 Nov 2026
 * Data uji: role "QA ROLE …" (level 0, TANPA pengguna) + duplikatnya. Izin hanya diubah pada role QA
 *   (1 grup dicentang → simpan → dicabut lagi). Izin role ASLI tidak pernah diubah.
 * SEMUA role QA dihapus lagi (before/afterAll lewat API sebagai pengaman).
 * ID: RL-1x/2x, IZ-1x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const X = acak(4);
const ROLE = `QA ROLE ${X}`;
const ROLE2 = `QA ROLE ${X} DUP`;
const GRUP = 'Konten Website';
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
let ok = false;
let idRole = '';

async function rolesAPI(req: APIRequestContext, cari: string): Promise<any[]> {
  const r = await req.fetch(`/api/proxy/cms/roles?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  return ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    // /i: termasuk role huruf kecil dari RL-12 bila sampai tersimpan
    const qa = (await rolesAPI(req, 'QA ROLE')).filter((x) => /^QA ROLE/i.test(String(x.name)));
    for (const x of qa) await req.fetch('/api/proxy/cms/roles/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: String(x.id) }) });
    const sisa = (await rolesAPI(req, 'QA ROLE')).filter((x) => /^QA ROLE/i.test(String(x.name))).length;
    if (qa.length) console.log(`[PENGAMAN] hapus ${qa.length} role QA; sisa ${sisa}`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

const hal = (page: Page) => new MasterLain(page, '/roles', 'Role');
const izin = (page: Page) => page.locator('main:not(:has(main))').getByRole('checkbox', { name: `${GRUP} - ${ROLE}` });
async function bukaIzinRole(page: Page) {
  await page.goto(`/permissions?role_id=${idRole}`);
  await expect(izin(page)).toBeVisible({ timeout: 40_000 });
}

test.describe('Role — aksi', () => {
  test('[Negatif] RL-10 Simpan nama kosong → ditolak; tidak tersimpan', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });

  test('[Positif] RL-20 Tambah role QA (level 0, perangkat & 2FA "Tidak") → baris: 0, Nonaktif, Nonaktif, 0 pengguna', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('textbox', { name: 'Nama Role' }).fill(ROLE);
    await expect(p.form.getByRole('switch', { name: 'Google 2FA' })).toHaveAttribute('aria-checked', 'false');
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok = true;
    idRole = String((await rolesAPI(page.request, ROLE)).find((x) => x.name === ROLE)?.id ?? '');
    expect(idRole, 'id role QA').not.toBe('');
    await p.goto({ search: ROLE });
    const c = (await p.barisTeks(ROLE).first().locator('td').allInnerTexts()).map((x) => x.trim());
    expect(c.slice(1, 6)).toEqual([ROLE, '0', 'Nonaktif', 'Nonaktif', '0']);
  });

  test('[Negatif] RL-11 nama role yang sudah ada → ditolak', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('textbox', { name: 'Nama Role' }).fill(ROLE);
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await rolesAPI(page.request, ROLE)).filter((x) => x.name === ROLE)).toHaveLength(1);
  });

  // 1 Des 2026 — edge: nama role sama dengan role yang ada tetapi beda huruf besar/kecil
  test('[Edge] RL-12 nama role sama tapi huruf kecil ("qa role …") → seharusnya ditolak (dianggap nama yang sama)', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const kecil = ROLE.toLowerCase();
    const p = hal(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('textbox', { name: 'Nama Role' }).fill(kecil);
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    const ganda = (await rolesAPI(page.request, ROLE)).filter((x) => String(x.name).toLowerCase() === kecil);
    // pengaman: kalau ikut tersimpan, hapus role huruf kecil itu sekarang juga (role asli QA tetap)
    for (const x of ganda.filter((y) => String(y.name) === kecil)) {
      await page.request.fetch('/api/proxy/cms/roles/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: String(x.id) }) });
    }
    await cekTemuan(page, {
      id: 'RL-T02',
      judul: 'Nama role yang sama tetapi beda huruf besar/kecil bisa disimpan (role kembar)',
      langkah: [`Role → Tambah → Nama Role "${kecil}" (sudah ada "${ROLE}") → Simpan`],
      ekspektasi: 'Ditolak: nama role sudah ada (tidak peka huruf besar/kecil)',
      aktual: `Hasil simpan: "${h}"; role bernama sama (abaikan huruf besar/kecil): ${ganda.length}`,
      cek: async () => expect(ganda.length).toBe(1),
    });
  });

  test('[Positif] RL-21 Edit Role: level 1 & Daftarkan Perangkat ON → tersimpan; lalu dikembalikan', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const p = hal(page);
    await p.goto({ search: ROLE });
    await p.menuBaris(ROLE);
    await p.menu.getByRole('menuitem', { name: 'Edit Role' }).click();
    await expect(p.form.getByRole('textbox', { name: 'Nama Role' })).toHaveValue(ROLE);
    await p.form.getByRole('spinbutton', { name: 'Level' }).fill('1');
    await p.form.getByRole('switch', { name: 'Daftarkan Perangkat' }).click();
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: ROLE });
    const c = (await p.barisTeks(ROLE).first().locator('td').allInnerTexts()).map((x) => x.trim());
    expect(c[2]).toBe('1');
    expect(c[3]).toMatch(/^Aktif$/);
  });

  test('[Dampak] RL-22 role QA muncul di pilihan Role form Pengguna', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const u = new MasterLain(page, '/users', 'Pengguna');
    await u.goto();
    await u.bukaTambah();
    // langkah 1 → 2 butuh isian; cukup buka pilihan role bila ada di langkah 1, kalau tidak isi minimal
    let cb = u.form.getByRole('combobox', { name: /^Role/ });
    if (!(await cb.count())) {
      await u.form.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' }).fill('QAUSRCEK');
      await u.form.getByRole('textbox', { name: 'Nama', exact: true }).fill('QA cek role');
      await u.form.getByRole('button', { name: 'Lanjut' }).click();
      await page.waitForTimeout(800);
      cb = u.form.getByRole('combobox', { name: /^Role/ });
    }
    const o = await u.opsi(cb.first());
    await u.tutup().catch(() => {});
    expect(o).toContain(ROLE);
  });
});

test.describe('Izin Akses — hanya role QA', () => {
  test('[Positif] IZ-10 menu "Permissions" role QA → tab Izin Akses ?role_id=…, kolom role QA, semua izin belum dicentang', async ({ page, context }) => {
    test.skip(!ok, 'RL-20 gagal');
    const p = hal(page);
    await p.goto({ search: ROLE });
    await p.menuBaris(ROLE);
    const tab = context.waitForEvent('page');
    await p.menu.getByRole('menuitem', { name: 'Permissions' }).click();
    const t = await tab;
    await expect(t).toHaveURL(new RegExp(`/permissions\\?role_id=${idRole}`));
    await expect(izin(t)).toBeVisible({ timeout: 40_000 });
    await expect(izin(t)).not.toBeChecked();
    await t.close();
  });

  test('[Positif] IZ-11 centang grup "Konten Website" untuk role QA → Simpan → setelah dimuat ulang tetap tercentang; cabut → Simpan → kosong lagi', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const m = page.locator('main:not(:has(main))');
    const simpan = async () => {
      const n = await page.locator('[data-sonner-toast]').count();
      await m.getByRole('button', { name: 'Simpan', exact: true }).click();
      const k = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: 'Simpan Perubahan?' })).first();
      await expect(k).toBeVisible({ timeout: 10_000 });
      // PENGAMAN: semua perubahan di ringkasan harus untuk role QA saja
      const peran = [...(await k.innerText()).matchAll(/Role:\s*([^\n]+)/g)].map((x) => x[1].trim());
      expect(peran.length, 'ringkasan perubahan').toBeGreaterThan(0);
      if (peran.some((r) => r !== ROLE)) {
        await k.getByRole('button', { name: 'Batal' }).click();
        throw new Error(`DIBATALKAN: ringkasan memuat role selain QA → ${[...new Set(peran)].join(', ')}`);
      }
      await k.getByRole('button', { name: /^(Simpan Perubahan|Simpan|Ya.*)$/ }).last().click();
      const t = page.locator('[data-sonner-toast]').nth(n);
      await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
      return (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
    };
    await bukaIzinRole(page);
    await izin(page).check();
    expect(await simpan()).toMatch(/berhasil|disimpan/i);
    await bukaIzinRole(page);
    await expect(izin(page)).toBeChecked();
    await izin(page).uncheck();
    expect(await simpan()).toMatch(/berhasil|disimpan/i);
    await bukaIzinRole(page);
    await expect(izin(page)).not.toBeChecked();
  });

  test('[Positif] RL-23 Duplikasi role QA → "Duplikat Permission" terisi role QA → simpan dengan nama baru → 2 role QA', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const p = hal(page);
    await p.goto({ search: ROLE });
    await p.menuBaris(ROLE);
    await p.menu.getByRole('menuitem', { name: 'Duplikasi' }).click();
    await expect(p.form.getByRole('combobox', { name: 'Duplikat Permission' })).toContainText(ROLE);
    await p.form.getByRole('textbox', { name: 'Nama Role' }).fill(ROLE2);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: `QA ROLE ${X}` });
    expect(await p.totalData()).toBe(2);
  });

  test('[Positif] RL-24 Hapus kedua role QA (Hapus Role + hapus massal) → hilang; [Dampak] tidak ada lagi di pilihan Izin Akses', async ({ page }) => {
    test.skip(!ok, 'RL-20 gagal');
    const p = hal(page);
    await p.goto({ search: ROLE2 });
    const { dialog, toast } = await p.aksiBaris(ROLE2, 'Hapus Role');
    expect(dialog).toContain('Hapus Role?');
    expect(toast).toMatch(/berhasil/i);
    const { toast: t2 } = await p.hapusMassal(ROLE, 1);
    expect(t2).toMatch(/berhasil/i);
    expect((await rolesAPI(page.request, `QA ROLE ${X}`)).length).toBe(0);
    await page.goto(`/permissions?role_id=${idRole}`);
    await page.waitForTimeout(4_000);
    const masih = await izin(page).count();
    await cekTemuan(page, {
      id: 'IZ-T01',
      judul: 'Izin Akses masih menampilkan kolom role yang sudah dihapus (lewat URL ?role_id=)',
      langkah: [`Hapus role ${ROLE}`, `Buka /permissions?role_id=${idRole}`],
      ekspektasi: 'Pesan role tidak ditemukan / kolom role tidak tampil',
      aktual: masih ? 'Kolom role terhapus masih tampil dengan checkbox' : 'Kolom tidak tampil',
      cek: async () => expect(masih).toBe(0),
    });
  });
});
