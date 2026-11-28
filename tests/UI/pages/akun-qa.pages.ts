import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { MasterLain, acak } from './master-lain.pages';
import { fetchUlang } from './jaringan';

/**
 * AKUN QA BERIZIN TERBATAS — untuk uji otorisasi (Phase 3, 27 Nov 2026)
 * - Role  "QA AUTH <X>"  (dibuat lewat CMS, izin hanya diubah pada role QA ini)
 * - Akun  "qaauth<x>"    (role QA AUTH, outlet ADONARA, password acak per run — tidak dicetak/disimpan)
 * Semua dibersihkan lewat API (akun dulu, baru role) di before/afterAll.
 */

export const PREFIX_ROLE = 'QA AUTH';
export const PREFIX_USER = 'qaauth';
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };

export const passwordAcak = () => `Qa!${Math.random().toString(36).slice(2, 8)}${acak(2)}7y`;

export async function rolesAPI(req: APIRequestContext, cari: string): Promise<any[]> {
  const r = await fetchUlang(req, `/api/proxy/cms/roles?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  return ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
export async function usersAPI(req: APIRequestContext, cari: string): Promise<any[]> {
  const r = await fetchUlang(req, `/api/proxy/cms/users?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  return ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
const userQA = (x: any) => new RegExp(`^${PREFIX_USER}`, 'i').test(String(x.username ?? ''));
const roleQA = (x: any) => new RegExp(`^${PREFIX_ROLE} `).test(String(x.name ?? ''));

/** Hapus semua akun & role QA AUTH (sesi automation). Mengembalikan sisa {akun, role}. */
export async function bersihkanAkunQA(playwright: any) {
  const u = test.info().project.use as any;
  const req: APIRequestContext = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const akun = (await usersAPI(req, PREFIX_USER)).filter(userQA);
    if (akun.length) await fetchUlang(req, '/api/proxy/cms/users/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: akun.map((x) => x.id) }) });
    const role = (await rolesAPI(req, PREFIX_ROLE)).filter(roleQA);
    for (const x of role) await fetchUlang(req, '/api/proxy/cms/roles/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: String(x.id) }) });
    const sisa = { akun: (await usersAPI(req, PREFIX_USER)).filter(userQA).length, role: (await rolesAPI(req, PREFIX_ROLE)).filter(roleQA).length };
    if (akun.length || role.length) console.log(`[PENGAMAN] hapus ${akun.length} akun & ${role.length} role QA AUTH; sisa ${JSON.stringify(sisa)}`);
    return sisa;
  } finally {
    await req.dispose();
  }
}

/** Buat role QA lewat CMS → id role. */
export async function buatRoleQA(page: Page, nama: string): Promise<string> {
  const p = new MasterLain(page, '/roles', 'Role');
  await p.goto();
  await p.bukaTambah();
  await p.form.getByRole('textbox', { name: 'Nama Role' }).fill(nama);
  expect(await p.simpan(), `simpan role ${nama}`).toMatch(/berhasil/i);
  const id = String((await rolesAPI(page.request, nama)).find((x) => x.name === nama)?.id ?? '');
  expect(id, `id role ${nama}`).not.toBe('');
  return id;
}

/**
 * Centang/cabut satu grup izin untuk role QA di halaman Izin Akses.
 * PENGAMAN: dialog ringkasan harus hanya berisi role QA ini — selain itu dibatalkan & test dihentikan.
 */
export async function aturIzinGrup(page: Page, role: string, idRole: string, grup: string, centang: boolean) {
  const m = page.locator('main:not(:has(main))');
  const cb = m.getByRole('checkbox', { name: `${grup} - ${role}` });
  await page.goto(`/permissions?role_id=${idRole}`);
  await expect(cb).toBeVisible({ timeout: 40_000 });
  if ((await cb.isChecked()) === centang) return;
  if (centang) await cb.check(); else await cb.uncheck();
  const n = await page.locator('[data-sonner-toast]').count();
  await m.getByRole('button', { name: 'Simpan', exact: true }).click();
  const k = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: 'Simpan Perubahan?' })).first();
  await expect(k).toBeVisible({ timeout: 10_000 });
  const peran = [...(await k.innerText()).matchAll(/Role:\s*([^\n]+)/g)].map((x) => x[1].trim());
  if (!peran.length || peran.some((r) => r !== role)) {
    await k.getByRole('button', { name: 'Batal' }).click();
    throw new Error(`DIBATALKAN: ringkasan izin memuat role selain QA → ${[...new Set(peran)].join(', ') || '(kosong)'}`);
  }
  await k.getByRole('button', { name: /^(Simpan Perubahan|Simpan|Ya.*)$/ }).last().click();
  const t = page.locator('[data-sonner-toast]').nth(n);
  await t.waitFor({ state: 'visible', timeout: 15_000 });
  expect((await t.innerText()).replace(/\s+/g, ' ')).toMatch(/berhasil|disimpan/i);
}

/** Buat akun QA dengan role tertentu lewat wizard Pengguna. */
export async function buatAkunQA(page: Page, d: { user: string; role: string; pass: string; aktif: boolean }) {
  const p = new MasterLain(page, '/users', 'Pengguna');
  await p.goto();
  await p.bukaTambah();
  const f = p.form;
  await f.getByRole('textbox', { name: 'Nomor Registrasi (NRP)' }).fill(d.user.toUpperCase());
  await f.getByRole('textbox', { name: 'Nama', exact: true }).fill(`QA AUTH ${d.user.slice(PREFIX_USER.length).toUpperCase()}`);
  await f.getByRole('button', { name: 'Lanjut' }).click();
  await expect(f.getByText('2/2', { exact: true })).toBeVisible();
  await f.getByRole('textbox', { name: 'Username' }).fill(d.user);
  await f.getByRole('textbox', { name: 'Email' }).fill(`${d.user}@example.invalid`);
  await f.getByRole('textbox', { name: 'Password', exact: true }).fill(d.pass);
  await f.getByRole('textbox', { name: 'Konfirmasi Password' }).fill(d.pass);
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Role' }), new RegExp(`^${d.role}$`));
  await p.pilihOpsi(f.getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
  const st = f.getByRole('switch', { name: 'Status' });
  if (((await st.getAttribute('aria-checked')) === 'true') !== d.aktif) await st.click();
  expect(await p.simpan(), `simpan akun ${d.user}`).toMatch(/berhasil/i);
  const row = (await usersAPI(page.request, d.user)).find((x) => x.username === d.user);
  expect(row, `akun ${d.user} tersimpan`).toBeTruthy();
  return String(row.id);
}

/** Ubah status Aktif/Nonaktif akun QA lewat menu baris. */
export async function aturStatusAkun(page: Page, user: string, aktif: boolean) {
  const p = new MasterLain(page, '/users', 'Pengguna');
  await p.goto({ search: user });
  const { toast } = await p.aksiBaris(user, aktif ? 'Aktifkan' : 'Nonaktifkan');
  expect(toast).toMatch(/berhasil|diaktifkan|dinonaktifkan|disimpan/i);
}

/** Browser context baru TANPA sesi automation, lalu login sebagai akun tertentu. */
export async function loginSebagai(browser: Browser, user: string, pass: string) {
  const u = test.info().project.use as any;
  // storageState KOSONG eksplisit: tanpa ini context mewarisi auth.json (sesi automation) dari config
  const ctx = await browser.newContext({ baseURL: u.baseURL, viewport: u.viewport, timezoneId: u.timezoneId, locale: u.locale, userAgent: u.userAgent, storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Username / Email' }).fill(user);
  await page.locator('input[type="password"]').fill(pass);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  return { ctx, page };
}

/** Teks semua tautan menu di sidebar (kosong bila sidebar tidak ada). */
export async function menuSidebar(page: Page): Promise<string[]> {
  const nav = page.locator('aside, [data-sidebar="sidebar"], nav').first();
  if (!(await nav.count())) return [];
  return (await nav.getByRole('link').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * Tunggu hasil login: berhasil = URL keluar dari /login dalam `batasMs`; gagal = tetap di /login.
 * Semua pesan (alert/toast) yang sempat muncul dikumpulkan sebagai bukti.
 */
export async function tungguHasilLogin(page: Page, batasMs = 20_000) {
  const pesan = new Set<string>();
  const sel = page.getByRole('alert').or(page.locator('[data-sonner-toast]'));
  const akhir = Date.now() + batasMs;
  while (Date.now() < akhir) {
    for (const t of await sel.allInnerTexts().catch(() => [] as string[])) {
      const s = t.replace(/\s+/g, ' ').trim();
      if (s) pesan.add(s);
    }
    if (!/\/login/.test(new URL(page.url()).pathname)) break;
    await page.waitForTimeout(250);
  }
  const berhasil = !/\/login/.test(new URL(page.url()).pathname);
  return { berhasil, url: page.url(), pesan: [...pesan].join(' | ') };
}

export const TEKS_TANPA_IZIN = /tidak memiliki izin/i;
