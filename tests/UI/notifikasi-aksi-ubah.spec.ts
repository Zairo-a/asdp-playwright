import { test, expect, type Page, type Locator, type Browser } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import * as fs from 'fs';
import * as path from 'path';
import { KategoriNotifPage, TemplateNotifPage, KirimNotifPage, TriggerNotifPage, bersihkanNotifQA, barisNotif, unik } from './pages/notifikasi.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';
import { catatPemulihan } from './pages/pemulihan';
import { bacaTeksFile } from './pages/baca-file';
import { FERIZY } from './pages/ferizy.pages';

/**
 * MANAJEMEN NOTIFIKASI — UJI AKSI SEMUA MODUL (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 *
 * Data uji (dibuat & dihapus otomatis): kategori "QAN…", template "NTF-QA…" (Push + In-App), trigger QA
 *   ("Tarif berubah", penerima role CMS TES978 — bukan pelanggan).
 * Kampanye (TIDAK BISA DIHAPUS) → NA-30..33, NA-36, NA-37, NA-50 hanya jalan bila ALLOW_PERMANEN=1:
 *   1 draft + 1 duplikat (NA-30/31), 1 terjadwal H+30 yang dijeda → dilanjutkan → DIBATALKAN (NA-32),
 *   1 "Kirim sekarang" In-App ke AKUN UJI WEB SAJA (NA-33).
 * PENGAMAN PENERIMA: penerima selalu "Tertarget" + unggah CSV berisi 1 kontak = ASDP_WEB_IDENTIFIER (.env).
 *   Test berhenti SEBELUM "Konfirmasi Kirim" bila perkiraan penerima ≠ 1. Tidak pernah Broadcast.
 * Dampak web (NA-40..42) memakai sesi pelanggan di web-auth.json (buat dengan simpan-login-web.bat —
 *   login web dijaga Cloudflare Turnstile, jadi login dilakukan manusia). Tanpa file itu → dilewati.
 * ID: NA-xx, temuan NA-Txx
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const U = unik();
const AW_KAT = 'QAN';
const AW_TPL = 'NTF-QA';
const KAT = AW_KAT + U + 'A';
const KAT2 = AW_KAT + U + 'H';
const NAMA_KAT = 'QA Kategori ' + KAT;
const NAMA_KAT2 = 'QA Kategori ' + KAT2;
const TPL = AW_TPL + U + 'A';
const NAMA_TPL = 'QA Template ' + TPL;
const JUDUL = 'QA Notif ' + U;
const ISI1 = 'Halo {nama}, uji QA ' + U;
const ISI2 = 'Halo {nama}, uji QA ' + U + ' v2';
const ROLE = /^TES978$/;
const K_DRAFT = 'QA Draft ' + U;
const K_JADWAL = 'QA Jadwal ' + U;
const K_KIRIM = 'QA Kirim ' + U;

const ID_WEB = process.env.ASDP_WEB_IDENTIFIER ?? '';
/** Kampanye TIDAK BISA DIHAPUS → test yang membuat kampanye hanya jalan bila ALLOW_PERMANEN=1 (keputusan user 25 Nov). */
const PERMANEN = process.env.ALLOW_PERMANEN === '1';
const ALASAN_PERMANEN = 'Membuat kampanye permanen (tidak bisa dihapus) → set ALLOW_PERMANEN=1 untuk menjalankan';
const WEB_AUTH = path.join(process.cwd(), 'web-auth.json');
const TMP = path.join(process.cwd(), 'test-results', 'notif-qa');

let katOk = false;
let tplOk = false;
let inAppOk = false;
let trgOk = false;
let terkirim = false;
let pulihInApp = false;

/** Pemulihan rantai (lihat pages/pemulihan.ts): NA-12 gagal → cek varian In-App sebenarnya tersimpan; kalau belum, tambah ulang 1×. */
async function pastikanInApp(page: Page) {
  if (inAppOk || pulihInApp || !tplOk) return inAppOk;
  pulihInApp = true;
  const t = new TemplateNotifPage(page);
  const adaInApp = async () => {
    await t.goto({ search: TPL });
    return (await t.rows.filter({ hasText: 'In-App' }).count()) === 1;
  };
  try {
    if (!(await adaInApp())) {
      await t.aksiBaris(TPL, 'Tambah varian kanal');
      await expect(t.form).toBeVisible();
      if (!/In-App/.test(await t.kanal.innerText())) await t.pilihOpsi(t.kanal, 'In-App');
      await t.simpan();
    }
    inAppOk = await adaInApp();
  } catch { /* tetap tidak pulih */ }
  catatPemulihan('NA-12', inAppOk);
  return inAppOk;
}

/* ---------------- bantu ---------------- */

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    // PENGAMAN: kampanye QA yang masih terjadwal/dijeda/berjalan dibatalkan (yang terjadwal tidak boleh sampai terkirim;
    //   yang "Berjalan" tertahan antrean dev — NA-T07 — dan menahan template QA agar tidak bisa dihapus)
    for (const x of (await barisNotif(req, 'campaigns')).filter((x) => /^QA /.test(x.name) && ['scheduled', 'paused', 'running'].includes(x.status))) {
      await req.fetch('/api/proxy/cms/notifications-management/campaigns/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ action: 'cancel', ids: [x.id] }) });
      console.log(`[PENGAMAN] kampanye QA "${x.name}" (${x.status}) dibatalkan`);
    }
    const sisa = await bersihkanNotifQA(req, AW_KAT, AW_TPL);
    if (sisa) console.log(`[INFO] ${sisa} data QA notifikasi belum terhapus (dicoba lagi di run berikutnya)`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

/** Klik lalu tangkap toast yang muncul sesudahnya ('' kalau tidak ada toast dalam `ms`). */
async function klikToast(page: Page, el: Locator, ms = 8_000) {
  const toast = page.locator('[data-sonner-toast]');
  const sebelum = await toast.count();
  await el.click();
  const t = toast.nth(sebelum);
  const ada = await t.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);
  return ada ? (await t.innerText()).replace(/\s+/g, ' ').trim() : '';
}

/** File CSV penerima (dibuat saat test, tidak dicetak). */
function csv(nama: string, isi: string) {
  fs.mkdirSync(TMP, { recursive: true });
  const f = path.join(TMP, nama);
  fs.writeFileSync(f, isi + '\n');
  return f;
}

/** Wizard Kirim Notifikasi: langkah 1–2 (template QA, kanal In-App saja, Tertarget + CSV). Kembalikan perkiraan penerima. */
async function wizardSampaiPenerima(p: KirimNotifPage, nama: string, fileCsv: string) {
  await p.goto();
  await p.bukaTambah();
  await p.namaNotif.fill(nama);
  await p.pilihOpsi(p.template, new RegExp(TPL));
  const push = p.form.getByRole('checkbox', { name: 'Push' });
  if (await push.isChecked()) await push.click();
  await expect(p.form.getByRole('checkbox', { name: 'In-App' })).toBeChecked();
  await p.berikutnya();
  await p.form.getByRole('radio', { name: /^Tertarget/ }).click({ force: true });
  const [fc] = await Promise.all([p.page.waitForEvent('filechooser', { timeout: 10_000 }), p.form.getByRole('button', { name: /Unggah CSV/ }).click()]);
  await fc.setFiles(fileCsv);
  await expect(p.form.getByRole('button', { name: new RegExp(`kontak dari ${path.basename(fileCsv)}`) })).toBeVisible({ timeout: 15_000 });
  await p.page.waitForTimeout(1_500);
  const teks = await p.form.getByText(/^Perkiraan penerima: \d+$/).innerText();
  return Number(teks.match(/\d+/)![0]);
}

const kamp = async (page: Page, nama: string) => (await barisNotif(page.request, 'campaigns')).find((x) => x.name === nama);

/* ---------------- sesi web pelanggan ---------------- */

const adaSesiWeb = () => fs.existsSync(WEB_AUTH);
async function bukaWebLogin(browser: Browser) {
  const ctx = await browser.newContext({ storageState: WEB_AUTH, baseURL: FERIZY });
  const page = await ctx.newPage();
  const me = await ctx.request.get(FERIZY + '/api/auth/me').then((r) => r.json()).catch(() => null);
  return { ctx, page, login: !!me?.member, me };
}
/** Isi kotak masuk lonceng (API web yang dipakai header). */
async function inboxWeb(page: Page): Promise<any[]> {
  const j: any = await page.request.get(FERIZY + '/api/auth/notifications').then((r) => r.json()).catch(() => null);
  const d = j?.data ?? j?.items ?? j?.notifications ?? j?.result ?? j;
  return Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : Array.isArray(d?.rows) ? d.rows : [];
}
const teksItem = (x: any) => JSON.stringify(x);

/* ================================================================== */
test.describe('Aksi — Kategori', () => {
  test('[Positif] NA-01 tambah 2 kategori QA → Export Ke Excel: file terunduh & berisi kedua kode', async ({ page }) => {
    const k = new KategoriNotifPage(page);
    for (const [kode, nama] of [[KAT, NAMA_KAT], [KAT2, NAMA_KAT2]]) {
      await k.goto();
      await k.bukaTambah();
      await k.isi({ kode, nama, deskripsi: 'QA automation aksi' });
      expect(await k.simpan()).toMatch(/berhasil/i);
    }
    katOk = true;
    await k.goto({ search: AW_KAT + U });
    await expect(k.rows).toHaveCount(2);
    const dl = await k.exportExcel();
    expect(dl.suggestedFilename()).toMatch(/\.(xlsx|xls|csv)$/i);
    const isi = bacaTeksFile((await dl.path())!);
    expect(isi).toContain(KAT);
    expect(isi).toContain(KAT2);
  });

  test('[Positif] NA-02 Nonaktifkan lalu Aktifkan kembali kategori → status & menu berganti; Aktif lagi muncul di opsi Template', async ({ page }) => {
    test.skip(!katOk, 'NA-01 gagal');
    const k = new KategoriNotifPage(page);
    await k.goto({ search: KAT2 });
    expect(await k.ubahStatus(KAT2, false)).toMatch(/berhasil|dinonaktifkan/i);
    await k.goto({ search: KAT2 });
    await expect(k.barisTeks(KAT2)).toContainText('Nonaktif');
    expect(await k.menuBaris(KAT2)).toContain('Aktifkan');
    await page.keyboard.press('Escape');
    expect(await k.ubahStatus(KAT2, true)).toMatch(/berhasil|diaktifkan/i);
    await k.goto({ search: KAT2 });
    await expect(k.barisTeks(KAT2)).not.toContainText('Nonaktif');
    const t = new TemplateNotifPage(page);
    await t.goto();
    await t.bukaTambah();
    expect(await t.opsi(t.kategori)).toContain(NAMA_KAT2);
    await t.batalForm('Close');
  });

  test('[Positif] NA-03 Hapus massal: centang kategori QA kedua → tombol Hapus di toolbar → konfirmasi → hilang dari daftar', async ({ page }) => {
    test.skip(!katOk, 'NA-01 gagal');
    const k = new KategoriNotifPage(page);
    await k.goto({ search: KAT2 });
    await k.barisTeks(KAT2).getByRole('checkbox').click();
    const btn = k.main.getByRole('button', { name: /^Hapus/ }).first();
    await expect(btn).toBeEnabled();
    await btn.click();
    await expect(k.konfirmasi).toBeVisible();
    const dialog = (await k.konfirmasi.innerText()).replace(/\s+/g, ' ');
    const toast = await klikToast(page, k.konfirmasi.getByRole('button', { name: /^(Hapus|Ya.*)/ }).last(), 15_000);
    expect(toast, `dialog: ${dialog}`).toMatch(/berhasil|dihapus/i);
    await k.goto({ search: KAT2 });
    await expect.poll(() => k.totalData()).toBe(0);
    await k.goto({ search: KAT });
    await expect(k.barisTeks(KAT), 'kategori lain tidak ikut terhapus').toHaveCount(1);
  });
});

/* ================================================================== */
test.describe('Aksi — Template', () => {
  test('[Positif] NA-10 tambah template Push → Pratinjau dari menu baris: judul, isi dengan {nama} = data contoh', async ({ page }) => {
    test.skip(!katOk, 'NA-01 gagal');
    const t = new TemplateNotifPage(page);
    await t.goto();
    await t.bukaTambah();
    await t.isi({ kategori: NAMA_KAT, kode: TPL, nama: NAMA_TPL, judul: JUDUL, isi: ISI1 });
    expect(await t.simpan()).toMatch(/berhasil/i);
    tplOk = true;
    await t.goto({ search: TPL });
    await t.aksiBaris(TPL, 'Pratinjau');
    const dlg = page.getByRole('dialog', { name: new RegExp(`${NAMA_TPL} · Push`) });
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText(JUDUL);
    await expect(dlg).toContainText(`Halo Budi, uji QA ${U}`);
    await expect(dlg).not.toContainText('{nama}');
    await buktiTC(page, 'TC-FNM-01-01');
    await dlg.getByRole('button', { name: 'Tutup' }).click();
    await expect(dlg).toBeHidden();
  });

  test('[Positif] NA-11 Ubah isi template → menu "Riwayat versi (v2)"; riwayat memuat v1 dengan isi lama', async ({ page }) => {
    test.skip(!tplOk, 'NA-10 gagal');
    const t = new TemplateNotifPage(page);
    await t.goto({ search: TPL });
    await t.aksiBaris(TPL, 'Ubah');
    await expect(t.form).toBeVisible();
    await t.isiPesan.fill(ISI2);
    expect(await t.simpan()).toMatch(/berhasil/i);
    await t.goto({ search: TPL });
    expect(await t.menuBaris(TPL)).toContain('Riwayat versi (v2)');
    await t.menu.getByRole('menuitem', { name: /Riwayat versi/ }).click();
    const dlg = page.getByRole('dialog', { name: new RegExp(`Riwayat Versi · ${TPL}`) });
    await expect(dlg).toContainText('Versi saat ini: v2.');
    const v1 = dlg.getByRole('row', { name: /^v1 / });
    await expect(v1).toContainText(ISI1);
    await expect(v1).toContainText(JUDUL);
    await dlg.getByRole('button', { name: 'Tutup' }).click();
  });

  test('[Positif] NA-12 Tambah varian kanal In-App → 2 baris kode sama (Push & In-App), kode terkunci', async ({ page }) => {
    test.skip(!tplOk, 'NA-10 gagal');
    const t = new TemplateNotifPage(page);
    await t.goto({ search: TPL });
    await t.aksiBaris(TPL, 'Tambah varian kanal');
    await expect(t.form).toBeVisible();
    await expect(t.kode).toHaveValue(TPL);
    await expect(t.kode).not.toBeEditable();
    if (!/In-App/.test(await t.kanal.innerText())) await t.pilihOpsi(t.kanal, 'In-App');
    await expect(t.form.getByRole('figure', { name: /In-App · lonceng notifikasi/ })).toBeVisible();
    expect(await t.simpan()).toMatch(/berhasil/i);
    inAppOk = true;
    await t.goto({ search: TPL });
    await expect(t.barisTeks(TPL)).toHaveCount(2);
    await expect(t.rows.filter({ hasText: 'In-App' })).toHaveCount(1);
    await expect(t.rows.filter({ hasText: 'Push' })).toHaveCount(1);
  });

  test('[Negatif] NA-13 Tambah varian kanal yang sudah ada (Push) → ditolak "sudah punya varian Push"', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const t = new TemplateNotifPage(page);
    await t.goto({ search: TPL });
    await t.rows.filter({ hasText: 'In-App' }).getByRole('button', { name: 'Buka menu' }).click();
    await t.menu.getByRole('menuitem', { name: 'Tambah varian kanal' }).click();
    await expect(t.form).toBeVisible();
    await t.pilihOpsi(t.kanal, 'Push');
    expect(await t.simpan()).not.toMatch(/berhasil/i);
    await expect.poll(() => t.pesan()).toContain(`${TPL} sudah punya varian Push.`);
    await t.batalForm('Close');
  });

  test('[Dampak] NA-14 Nonaktifkan varian In-App → kanal In-App tidak bisa dipilih di Kirim Notifikasi; Aktifkan lagi → bisa', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const t = new TemplateNotifPage(page);
    const ubah = async (aktif: boolean) => {
      await t.goto({ search: TPL });
      await t.rows.filter({ hasText: 'In-App' }).getByRole('button', { name: 'Buka menu' }).click();
      await t.menu.getByRole('menuitem', { name: aktif ? 'Aktifkan' : 'Nonaktifkan', exact: true }).click();
      if (await t.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
        await t.konfirmasi.getByRole('button', { name: aktif ? /^(Aktifkan|Ya.*)$/ : /^(Nonaktifkan|Ya.*)$/ }).click();
      }
      await t.expectToast(/berhasil|diaktifkan|dinonaktifkan/i);
    };
    const kanalDiKirim = async () => {
      const k = new KirimNotifPage(page);
      await k.goto();
      await k.bukaTambah();
      await k.pilihOpsi(k.template, new RegExp(TPL));
      const n = await k.form.getByRole('checkbox', { name: 'In-App' }).count();
      await k.batalForm('Close');
      return n;
    };
    await ubah(false);
    await t.goto({ search: TPL });
    await expect(t.rows.filter({ hasText: 'In-App' })).toContainText('Nonaktif');
    expect(await kanalDiKirim(), 'In-App nonaktif → tidak tersedia').toBe(0);
    await ubah(true);
    await t.goto({ search: TPL });
    await expect(t.rows.filter({ hasText: 'In-App' })).not.toContainText('Nonaktif');
    expect(await kanalDiKirim(), 'In-App aktif lagi → tersedia').toBe(1);
  });
});

/* ================================================================== */
test.describe('Aksi — Trigger Otomatis', () => {
  test('[Positif] NA-20 tambah trigger QA "Tarif berubah" → penerima role TES978 (CMS), nonaktif; kanal Push & In-App', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const g = new TriggerNotifPage(page);
    await g.goto();
    await g.bukaTambah();
    await g.pilihOpsi(g.event, 'Tarif berubah');
    await g.pilihOpsi(g.template, new RegExp(TPL));
    await expect(g.form.getByRole('checkbox', { name: 'In-App' })).toBeChecked();
    await expect(g.penerima(/^Pengguna CMS dengan role/)).toBeChecked();
    await g.pilihOpsi(g.role, ROLE);
    await g.aktif.click();
    await expect(g.aktif).toHaveAttribute('aria-checked', 'false');
    expect(await g.simpan()).toMatch(/berhasil/i);
    trgOk = true;
    await g.goto();
    const r = g.barisTeks(TPL);
    await expect(r).toHaveCount(1);
    await expect(r).toContainText('Role: TES978');
    await expect(r).toContainText('Push, In-App');
    await expect(r).toContainText('Nonaktif');
  });

  test('[Positif] NA-21 Ubah trigger: delay 0 → 15 menit → tersimpan, kolom Delay berubah', async ({ page }) => {
    test.skip(!trgOk, 'NA-20 gagal');
    const g = new TriggerNotifPage(page);
    await g.goto();
    await g.aksiBaris(TPL, 'Ubah');
    await expect(g.form.getByRole('heading', { name: 'Ubah Trigger' })).toBeVisible();
    await expect(g.role).toContainText('TES978');
    await g.delay.fill('15');
    expect(await g.simpan()).toMatch(/berhasil/i);
    const api = (await barisNotif(page.request, 'triggers')).find((x) => x.template_code === TPL);
    expect(api?.delay_minutes, 'delay tersimpan di server').toBe(15);
    // daftar kadang masih menampilkan data lama sesaat setelah simpan → muat ulang beberapa kali (maks ±20 dtk)
    let sel = '';
    for (let i = 0; i < 4 && !/15/.test(sel); i++) {
      if (i) await page.waitForTimeout(5_000);
      await g.goto();
      sel = await g.barisTeks(TPL).locator('td').nth(5).innerText();
    }
    await cekTemuan(page, {
      id: 'NA-T06',
      judul: 'Kolom Delay di daftar Trigger Otomatis masih "-" setelah delay diubah (daftar tidak diperbarui)',
      langkah: ['Trigger Otomatis → Ubah trigger QA → Delay 15 menit → Simpan', 'Lihat kolom Delay di daftar'],
      ekspektasi: `Kolom Delay "15 menit" (server: delay_label "${api?.delay_label}") dalam ±20 detik setelah simpan`,
      aktual: `Kolom Delay "${sel.trim()}"`,
      fokus: g.barisTeks(TPL).locator('td').nth(5),
      cek: async () => expect(sel).toMatch(/15/),
    });
  });

  test('[Positif] NA-22 Aktifkan trigger → Aktif; langsung Nonaktifkan → Nonaktif', async ({ page }) => {
    test.skip(!trgOk, 'NA-20 gagal');
    const g = new TriggerNotifPage(page);
    await g.goto();
    expect(await g.ubahStatus(TPL, true)).toMatch(/berhasil|diaktifkan/i);
    try {
      await g.goto();
      await expect(g.barisTeks(TPL)).not.toContainText('Nonaktif');
      expect(await g.menuBaris(TPL)).toContain('Nonaktifkan');
      await page.keyboard.press('Escape');
    } finally {
      await g.goto();
      expect(await g.ubahStatus(TPL, false)).toMatch(/berhasil|dinonaktifkan/i);
    }
    await g.goto();
    await expect(g.barisTeks(TPL)).toContainText('Nonaktif');
  });

  test('[Positif] NA-23 Lihat log trigger → halaman "Log Trigger · Tarif berubah": ringkasan Terkirim/Gagal/Dilewati, tabel, Kembali ke daftar', async ({ page }) => {
    test.skip(!trgOk, 'NA-20 gagal');
    const g = new TriggerNotifPage(page);
    await g.goto();
    await g.aksiBaris(TPL, 'Lihat log');
    await expect(page).toHaveURL(/\/notification-triggers\/\d+\/logs/);
    await expect(page.getByRole('heading', { name: 'Log Trigger · Tarif berubah' })).toBeVisible();
    const main = page.locator('main:not(:has(main))');
    await expect(main).toContainText(TPL);
    for (const s of ['Terkirim', 'Gagal', 'Dilewati']) await expect(main.getByText(s, { exact: true })).toBeVisible();
    await expect(main.getByRole('columnheader', { name: 'Penerima' })).toBeVisible();
    await main.getByRole('link', { name: 'Kembali ke daftar' }).click();
    await expect(page).toHaveURL(/\/notification-triggers$/);
  });

  test('[Positif] NA-24 Hapus massal trigger: centang → Hapus di toolbar → konfirmasi → trigger QA hilang', async ({ page }) => {
    test.skip(!trgOk, 'NA-20 gagal');
    const g = new TriggerNotifPage(page);
    await g.goto();
    const awal = await g.totalData();
    await g.barisTeks(TPL).getByRole('checkbox').click();
    await g.main.getByRole('button', { name: /^Hapus/ }).first().click();
    await expect(g.konfirmasi).toBeVisible();
    const toast = await klikToast(page, g.konfirmasi.getByRole('button', { name: /^(Hapus|Ya.*)/ }).last(), 15_000);
    expect(toast).toMatch(/berhasil|dihapus/i);
    trgOk = false;
    await g.goto();
    await expect(g.barisTeks(TPL)).toHaveCount(0);
    expect(await g.totalData()).toBe(awal - 1);
  });
});

/* ================================================================== */
test.describe('Aksi — Kirim Notifikasi (penerima: akun uji web saja)', () => {
  test.beforeAll(() => { if (!ID_WEB) console.log('[PERINGATAN] ASDP_WEB_IDENTIFIER kosong di .env'); });

  test('[Negatif] NA-34 CSV berisi kontak yang tidak terdaftar → perkiraan penerima 0; tidak dikirim', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const p = new KirimNotifPage(page);
    const n = await wizardSampaiPenerima(p, 'QA Negatif ' + U, csv('qa-tidak-terdaftar.csv', `qa.tidak.terdaftar.${U}@example.invalid`));
    // tanpa daftar & tanpa segmen/rute → perkiraan 0 → coba lanjut
    await p.form.getByRole('button', { name: 'Hapus daftar' }).click();
    await expect(p.form.getByText('Perkiraan penerima: 0')).toBeVisible({ timeout: 10_000 });
    await p.berikutnya();
    const lanjut = (await p.form.getByText(/^\d\/4$/).innerText()) + ' ' + (await p.pesan()).join(' / ');
    const bisaKirim = /^[34]\/4/.test(lanjut);
    await p.batalForm('Close');
    await cekTemuan(page, {
      id: 'NA-T03',
      judul: 'Kontak CSV yang tidak terdaftar tetap dihitung sebagai penerima',
      langkah: ['Kirim Notifikasi → Tambah → template QA (In-App)', 'Penerima: Tertarget, unggah CSV berisi 1 email yang tidak terdaftar'],
      ekspektasi: 'Perkiraan penerima: 0',
      aktual: `Perkiraan penerima: ${n}`,
      cek: async () => expect(n).toBe(0),
    });
    await cekTemuan(page, {
      id: 'NA-T04',
      judul: 'Kampanye tertarget dengan 0 penerima tetap bisa lanjut ke langkah berikutnya',
      langkah: ['Tertarget tanpa segmen/rute, unggah CSV lalu "Hapus daftar" → Perkiraan penerima: 0', 'Klik Berikutnya'],
      ekspektasi: 'Tetap di 2/4 dengan pesan "Pilih minimal satu penerima"',
      aktual: `Pindah ke langkah ${lanjut}`,
      cek: async () => expect(bisaKirim).toBe(false),
    });
  });

  test('[Negatif] NA-35 Waktu tertentu: kosong → "Pilih tanggal dan jam"; waktu lampau → ditolak (min = sekarang)', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const p = new KirimNotifPage(page);
    const n = await wizardSampaiPenerima(p, 'QA Jadwal Negatif ' + U, csv('qa-penerima.csv', ID_WEB));
    expect(n).toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Waktu tertentu/ }).click({ force: true });
    const tb = p.form.getByRole('textbox', { name: 'Tanggal & jam' });
    await p.berikutnya();
    await expect(p.form.getByText('3/4', { exact: true })).toBeVisible();
    await expect.poll(() => p.pesan()).toContain('Pilih tanggal dan jam');
    expect(await tb.getAttribute('min')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    await tb.fill('2026-01-01T10:00');
    await p.berikutnya();
    const langkah = await p.form.getByText(/^\d\/4$/).innerText();
    const pesan = (await p.pesan()).join(' / ');
    await p.batalForm('Close');
    await cekTemuan(page, {
      id: 'NA-T05',
      judul: 'Jadwal "Waktu tertentu" dengan tanggal lampau diterima',
      langkah: ['Kirim Notifikasi → langkah 3 Jadwal → Waktu tertentu', 'Ketik 01-01-2026 10:00 (lampau) → Berikutnya'],
      ekspektasi: 'Tetap di 3/4 dengan pesan waktu tidak boleh lampau',
      aktual: `${langkah} ${pesan || '(tanpa pesan)'}`,
      cek: async () => expect(langkah).toBe('3/4'),
    });
  });

  test('[Positif] NA-30 Simpan draft (Tertarget, 1 kontak) → baris Draft; menu Lanjutkan & Duplikat; Lanjutkan membuka wizard berisi data draft', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const p = new KirimNotifPage(page);
    const n = await wizardSampaiPenerima(p, K_DRAFT, csv('qa-penerima.csv', ID_WEB));
    expect(n, 'pengaman: hanya 1 penerima (akun uji web)').toBe(1);
    const toast = await klikToast(page, p.btnDraft);
    await expect(p.form).toBeHidden();
    await p.goto();
    const r = p.barisTeks(K_DRAFT);
    await expect(r).toHaveCount(1);
    await expect(r).toContainText('Draft');
    await expect(r).toContainText('In-App');
    expect(await p.menuBaris(K_DRAFT)).toEqual(['Lanjutkan', 'Duplikat']);
    await p.menu.getByRole('menuitem', { name: 'Lanjutkan' }).click();
    await expect(p.form).toBeVisible();
    await expect(p.namaNotif).toHaveValue(K_DRAFT);
    await expect(p.template).toContainText(TPL);
    await p.batalForm('Close');
    await cekTemuan(page, {
      id: 'NA-T01',
      judul: 'Simpan draft Kirim Notifikasi tanpa pesan konfirmasi (toast)',
      langkah: ['Kirim Notifikasi → Tambah → isi langkah 1–2', 'Klik "Simpan draft"'],
      ekspektasi: 'Toast "Draft berhasil disimpan"',
      aktual: toast || '(tidak ada toast; form langsung tertutup)',
      cek: async () => expect(toast).toMatch(/berhasil|disimpan/i),
    });
  });

  test('[Positif] NA-31 Duplikat draft → muncul kampanye baru berstatus Draft dengan template & penerima sama', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const p = new KirimNotifPage(page);
    await p.goto();
    const awal = await p.totalData();
    test.skip(!(await p.barisTeks(K_DRAFT).count()), 'NA-30 gagal');
    await p.menuBaris(K_DRAFT);
    const toast = await klikToast(page, p.menu.getByRole('menuitem', { name: 'Duplikat' }));
    if (await p.form.isVisible().catch(() => false)) {
      // duplikat bisa membuka wizard terisi → simpan sebagai draft
      await expect(p.namaNotif).toHaveValue(new RegExp(K_DRAFT));
      await p.btnDraft.click();
      await expect(p.form).toBeHidden();
    }
    await p.goto();
    expect(await p.totalData()).toBe(awal + 1);
    const salinan = (await barisNotif(page.request, 'campaigns')).filter((x) => String(x.name).includes(K_DRAFT));
    expect(salinan.length, JSON.stringify(salinan.map((x) => x.name))).toBe(2);
    for (const x of salinan) {
      expect(x.template_code).toBe(TPL);
      expect(x.recipients).toBe(1);
      expect(x.status).toBe('draft');
    }
    console.log(`[INFO] NA-31 toast duplikat: ${toast || '(tidak ada)'}`);
  });

  test('[Positif] NA-32 Konfirmasi Kirim terjadwal H+30 → Terjadwal; Jeda → Dijeda; Lanjutkan → Terjadwal; Batalkan → Dibatalkan (tidak pernah terkirim)', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const p = new KirimNotifPage(page);
    const n = await wizardSampaiPenerima(p, K_JADWAL, csv('qa-penerima.csv', ID_WEB));
    expect(n, 'pengaman: hanya 1 penerima (akun uji web)').toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Waktu tertentu/ }).click({ force: true });
    const d = new Date(Date.now() + 30 * 86_400_000);
    const tgl = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await p.form.getByRole('textbox', { name: 'Tanggal & jam' }).fill(`${tgl}T10:00`);
    await p.berikutnya();
    const ring = p.form.getByRole('heading', { name: 'Ringkasan' }).locator('xpath=..');
    await expect(p.form).toContainText('1 pengguna');
    await expect(p.form).toContainText(`${tgl} 10:00`);
    await expect(p.form).toContainText('Tertarget');
    const tKirim = await klikToast(page, p.btnKirim);
    await expect(p.form).toBeHidden();
    const toasts: Record<string, string> = { kirim: tKirim };
    const status = async () => (await kamp(page, K_JADWAL))?.status_label ?? '(tidak ada)';
    expect(await status()).toBe('Terjadwal');
    await p.goto();
    await expect(p.barisTeks(K_JADWAL)).toContainText('Terjadwal');
    await buktiTC(page, 'TC-FNM-04-01');
    expect(await p.menuBaris(K_JADWAL)).toEqual(['Ubah', 'Jeda', 'Lihat log', 'Duplikat', 'Batalkan']);
    await page.keyboard.press('Escape');

    const menuDijeda: string[] = [];
    for (const [aksi, hasil] of [['Jeda', 'Dijeda'], ['Lanjutkan', 'Terjadwal']] as const) {
      await p.goto();
      const m = await p.menuBaris(K_JADWAL);
      if (aksi === 'Lanjutkan') menuDijeda.push(...m);
      const item = p.menu.getByRole('menuitem', { name: new RegExp(`^${aksi}`) });
      expect(await item.count(), `menu: ${m.join(' | ')}`).toBeGreaterThan(0);
      toasts[aksi] = await klikToast(page, item.first());
      await expect.poll(status, { timeout: 15_000 }).toBe(hasil);
      await p.goto();
      await expect(p.barisTeks(K_JADWAL)).toContainText(hasil);
      await buktiTC(page, 'TC-FNM-04-02'); // _1 = Dijeda, _2 = Terjadwal lagi setelah Lanjutkan
    }
    await p.goto();
    await p.menuBaris(K_JADWAL);
    await p.menu.getByRole('menuitem', { name: 'Batalkan', exact: true }).click();
    const dlg = page.getByRole('alertdialog', { name: `Batalkan ${K_JADWAL}?` });
    await expect(dlg).toContainText('Pesan yang sudah terkirim tidak bisa ditarik');
    toasts.batal = await klikToast(page, dlg.getByRole('button', { name: 'Batalkan pengiriman' }));
    expect(toasts.batal).toMatch(/dibatalkan/i);
    await expect.poll(status, { timeout: 15_000 }).toBe('Dibatalkan');
    console.log(`[INFO] NA-32 menu saat Dijeda: ${menuDijeda.join(' | ')}`);
    await p.goto();
    expect(await p.menuBaris(K_JADWAL)).toEqual(['Lihat log', 'Duplikat']);
    await page.keyboard.press('Escape');
    await cekTemuan(page, {
      id: 'NA-T02',
      judul: 'Konfirmasi Kirim / Jeda / Lanjutkan kampanye tanpa pesan konfirmasi (toast)',
      langkah: ['Konfirmasi Kirim kampanye terjadwal', 'Menu baris → Jeda', 'Menu baris → Lanjutkan'],
      ekspektasi: 'Setiap aksi menampilkan toast berhasil (seperti Batalkan → "Pengiriman dibatalkan")',
      aktual: `Konfirmasi Kirim: "${toasts.kirim || '-'}"; Jeda: "${toasts.Jeda || '-'}"; Lanjutkan: "${toasts.Lanjutkan || '-'}"`,
      cek: async () => { for (const k of ['kirim', 'Jeda', 'Lanjutkan']) expect(toasts[k], k).not.toBe(''); },
    });
    void ring;
  });

  test('[Positif] NA-33 Kirim sekarang (In-App) ke akun uji web → status Terkirim/Selesai; Lihat log: 1 penerima Terkirim', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    test.skip(!ID_WEB, 'ASDP_WEB_IDENTIFIER kosong');
    test.setTimeout(300_000);
    const p = new KirimNotifPage(page);
    const n = await wizardSampaiPenerima(p, K_KIRIM, csv('qa-penerima.csv', ID_WEB));
    expect(n, 'pengaman: hanya 1 penerima (akun uji web)').toBe(1);
    await p.berikutnya();
    await expect(p.form.getByRole('radio', { name: /^Kirim sekarang/ })).toBeChecked();
    await p.berikutnya();
    await expect(p.form.getByText('4/4', { exact: true })).toBeVisible();
    await expect(p.form).toContainText('1 pengguna');
    await expect(p.form.getByRole('figure', { name: /In-App/ })).toContainText(`uji QA ${U}`);
    const t0 = Date.now();
    await p.btnKirim.click();
    // server dev kadang lambat (>15 dtk) menjawab Konfirmasi Kirim → tunggu form tertutup ATAU kampanye tercatat
    await expect.poll(async () => !(await p.form.isVisible()) || !!(await kamp(page, K_KIRIM)), { timeout: 90_000, intervals: [3_000] }).toBe(true);
    await expect(p.form).toBeHidden({ timeout: 60_000 });
    console.log(`[INFO] NA-33 Konfirmasi Kirim selesai dalam ${Math.round((Date.now() - t0) / 1000)} dtk`);
    expect((await kamp(page, K_KIRIM))?.recipients, 'kampanye tercatat untuk 1 penerima').toBe(1);
    terkirim = true;
    // tunggu maks. ±3 menit sampai pengiriman ke 1 penerima selesai
    let st = '';
    for (let i = 0; i < 18 && !/Terkirim|Selesai|Dikirim|Gagal/i.test(st); i++) {
      if (i) await page.waitForTimeout(10_000);
      st = (await kamp(page, K_KIRIM))?.status_label ?? '(tidak ada)';
    }
    await p.goto();
    await expect(p.barisTeks(K_KIRIM)).toContainText(st);
    await p.aksiBaris(K_KIRIM, 'Lihat log');
    const main = page.locator('main:not(:has(main))');
    await expect(main.getByRole('heading', { level: 1 })).toContainText(K_KIRIM, { timeout: 30_000 });
    await main.getByRole('button', { name: 'Muat ulang' }).click().catch(() => {});
    await page.waitForTimeout(2_000);
    const log = (await main.locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' | ');
    await buktiTC(page, 'TC-FNM-AL-02-01');
    await cekTemuan(page, {
      id: 'NA-T07',
      judul: 'Kirim Notifikasi "Kirim sekarang" tertahan di status "Berjalan" — 0 terkirim, log kosong',
      langkah: ['Kirim Notifikasi → template QA (In-App) → Tertarget, CSV 1 kontak (akun uji web)', 'Jadwal: Kirim sekarang → Konfirmasi Kirim', 'Tunggu 3 menit → lihat status & Lihat log'],
      ekspektasi: 'Status Terkirim/Selesai, log berisi 1 penerima "Terkirim"',
      aktual: `Status "${st}"; log: ${log || '(kosong)'}`,
      cek: async () => { expect(st).toMatch(/Terkirim|Selesai|Dikirim/i); expect(log).toMatch(/Terkirim/); },
    });
  });
});

/* ================================================================== */
test.describe('Aksi — Kirim Notifikasi lanjutan (Ubah, Berulang, Relatif, Batas, Segmen)', () => {
  const tglH = (n: number) => {
    const d = new Date(Date.now() + n * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const langkah = (p: KirimNotifPage) => p.form.getByText(/^\d\/4$/).innerText();
  const batalkanAPI = async (page: Page, nama: string) => {
    const x = await kamp(page, nama);
    if (x && ['scheduled', 'paused', 'running'].includes(x.status)) {
      await page.request.post('/api/proxy/cms/notifications-management/campaigns/action', { data: { action: 'cancel', ids: [x.id] } });
    }
  };

  test('[Positif] NA-36 Ubah kampanye terjadwal: nama & jam diganti → tersimpan, tetap Terjadwal, penerima tetap 1; lalu Batalkan', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const awal = `QA Ubah ${U}`;
    const baru = `QA Ubah ${U} diubah`;
    const tgl = tglH(40);
    const p = new KirimNotifPage(page);
    expect(await wizardSampaiPenerima(p, awal, csv('qa-penerima.csv', ID_WEB)), 'pengaman: 1 penerima').toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Waktu tertentu/ }).click({ force: true });
    await p.form.getByRole('textbox', { name: 'Tanggal & jam' }).fill(`${tgl}T10:00`);
    await p.berikutnya();
    await p.btnKirim.click();
    await expect(p.form).toBeHidden({ timeout: 60_000 });
    let judulForm = '';
    try {
      await expect.poll(async () => (await kamp(page, awal))?.status_label).toBe('Terjadwal');
      await p.goto();
      await p.aksiBaris(awal, 'Ubah');
      await expect(p.form).toBeVisible();
      judulForm = (await p.form.getByRole('heading', { level: 2 }).innerText()).trim();
      await expect(p.namaNotif).toHaveValue(awal);
      await expect(p.template).toContainText(TPL);
      await p.namaNotif.fill(baru);
      await p.berikutnya();
      await expect(p.form.getByText('Perkiraan penerima: 1')).toBeVisible({ timeout: 15_000 });
      await p.berikutnya();
      const tb = p.form.getByRole('textbox', { name: 'Tanggal & jam' });
      await expect(tb).toHaveValue(`${tgl}T10:00`);
      await tb.fill(`${tgl}T14:30`);
      await p.berikutnya();
      await expect(p.form).toContainText(`${tgl} 14:30`);
      await expect(p.form).toContainText('1 pengguna');
      await p.btnKirim.click();
      await expect(p.form).toBeHidden({ timeout: 60_000 });
      await expect.poll(async () => (await kamp(page, baru))?.next_run_at ?? '', { timeout: 20_000 }).toBe(`${tgl} 14:30`);
      const x = await kamp(page, baru);
      expect(x.status_label).toBe('Terjadwal');
      expect(x.recipients).toBe(1);
      expect(await kamp(page, awal), 'tidak membuat kampanye baru (nama lama hilang)').toBeUndefined();
      await p.goto();
      await expect(p.barisTeks(baru)).toContainText('14:30');
    } finally {
      await batalkanAPI(page, baru);
      await batalkanAPI(page, awal);
    }
    expect((await kamp(page, baru))?.status_label ?? (await kamp(page, awal))?.status_label).toBe('Dibatalkan');
    await cekTemuan(page, {
      id: 'NA-T09',
      judul: 'Form Ubah kampanye masih berjudul "Buat Notifikasi"',
      langkah: ['Kirim Notifikasi → kampanye Terjadwal → ⋯ → Ubah'],
      ekspektasi: 'Judul form "Ubah Notifikasi · <nama>"',
      aktual: `Judul form: "${judulForm}"`,
      cek: async () => expect(judulForm).toMatch(/^Ubah/),
    });
  });

  test('[Positif] NA-37 Jadwal Berulang (Mingguan, jam 08:15, tanpa tanggal berakhir) → Terjadwal, jadwal "Berulang"; menu → Batalkan', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const nama = `QA Berulang ${U}`;
    const p = new KirimNotifPage(page);
    expect(await wizardSampaiPenerima(p, nama, csv('qa-penerima.csv', ID_WEB)), 'pengaman: 1 penerima').toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Berulang/ }).click({ force: true });
    const frek = p.form.getByRole('combobox', { name: 'Frekuensi' });
    await expect(frek).toContainText('Harian');
    expect((await p.opsi(frek)).join('|')).toMatch(/Harian.*Mingguan.*Bulanan/);
    await p.pilihOpsi(frek, 'Mingguan');
    await p.form.getByRole('textbox', { name: 'Jam kirim' }).fill('08:15');
    await p.berikutnya();
    expect(await langkah(p), `langkah 3 tertahan: ${(await p.pesan()).join(' / ')}`).toBe('4/4');
    await expect(p.form).toContainText(/Berulang/);
    await expect(p.form).toContainText('08:15');
    await p.btnKirim.click();
    await expect(p.form).toBeHidden({ timeout: 60_000 });
    try {
      await expect.poll(async () => (await kamp(page, nama))?.status_label, { timeout: 20_000 }).toBe('Terjadwal');
      const x = await kamp(page, nama);
      expect(x.schedule_label).toBe('Berulang');
      expect(x.recipients).toBe(1);
      console.log(`[INFO] NA-37 jadwal: ${x.schedule} · next_run_at ${x.next_run_at}`);
      await p.goto();
      await expect(p.barisTeks(nama)).toContainText('Terjadwal');
      await buktiTC(page, 'TC-FNM-04-01');
      expect(await p.menuBaris(nama)).toEqual(['Ubah', 'Jeda', 'Lihat log', 'Duplikat', 'Batalkan']);
      await p.menu.getByRole('menuitem', { name: 'Batalkan', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Batalkan pengiriman' }).click();
      await expect.poll(async () => (await kamp(page, nama))?.status_label, { timeout: 15_000 }).toBe('Dibatalkan');
    } finally {
      await batalkanAPI(page, nama);
    }
  });

  test('[Negatif] NA-38 Jadwal Relatif keberangkatan: 0/0/0 & minus ditolak; tanpa rute (hanya CSV) seharusnya ditolak — tidak disimpan', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const nama = `QA Relatif ${U}`;
    const p = new KirimNotifPage(page);
    expect(await wizardSampaiPenerima(p, nama, csv('qa-penerima.csv', ID_WEB))).toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Relatif keberangkatan/ }).click({ force: true });
    const hari = p.form.getByRole('spinbutton', { name: 'hari' });
    await expect(hari).toHaveValue('1');
    await expect(p.form).toContainText('Hanya untuk penerima tertarget');
    const coba = async () => {
      await p.berikutnya();
      const h = `${await langkah(p)} ${(await p.pesan()).join(' / ')}`.trim();
      if (h.startsWith('4/4')) await p.form.getByRole('button', { name: 'Sebelumnya' }).click();
      return h;
    };
    await hari.fill('0');
    await p.form.getByRole('spinbutton', { name: 'jam' }).fill('0');
    await p.form.getByRole('spinbutton', { name: 'menit' }).fill('0');
    const nol = await coba();
    await hari.fill('-2');
    const minus = await coba();
    await hari.fill('1');
    await p.berikutnya();
    const tanpaRute = `${await langkah(p)} ${(await p.pesan()).join(' / ')}`.trim();
    const ringkas = tanpaRute.startsWith('4/4') ? (await p.form.getByRole('definition').allInnerTexts()).join(' | ').replace(/\s+/g, ' ') : '';
    await p.batalForm('Close');
    expect(await kamp(page, nama), 'tidak disimpan').toBeUndefined();
    await cekTemuan(page, {
      id: 'NA-T10',
      judul: 'Jadwal "Relatif keberangkatan" menerima H-0 0 jam 0 menit atau nilai minus',
      langkah: ['Kirim Notifikasi → langkah 3 → Relatif keberangkatan', 'Isi hari/jam/menit 0/0/0, lalu -2 hari → Berikutnya'],
      ekspektasi: 'Ditolak: waktu kirim harus sebelum keberangkatan, tidak boleh minus',
      aktual: `0/0/0 → ${nol}; -2 hari → ${minus}`,
      cek: async () => { expect(nol).toMatch(/^3\/4/); expect(minus).toMatch(/^3\/4/); },
    });
    await cekTemuan(page, {
      id: 'NA-T08',
      judul: 'Jadwal "Relatif keberangkatan" bisa dipakai tanpa memilih rute/keberangkatan (penerima hanya daftar CSV) [perlu konfirmasi]',
      langkah: ['Penerima: Tertarget, hanya unggah CSV (tanpa segmen/rute)', 'Jadwal: Relatif keberangkatan H-1 → Berikutnya'],
      ekspektasi: 'Ditolak: "Pilih rute/keberangkatan" — waktu kirim relatif butuh jadwal keberangkatan',
      aktual: `${tanpaRute}${ringkas ? ` · Ringkasan: ${ringkas}` : ''}`,
      cek: async () => expect(tanpaRute).toMatch(/^3\/4/),
    });
  });

  test('[Negatif] NA-39 Batas per pengguna: 0 / -1 / 11 ditolak "Isi 1–10"; 10 diterima & tampil di Ringkasan — tidak dikirim', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const nama = `QA Batas ${U}`;
    const p = new KirimNotifPage(page);
    expect(await wizardSampaiPenerima(p, nama, csv('qa-penerima.csv', ID_WEB))).toBe(1);
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Waktu tertentu/ }).click({ force: true });
    await p.form.getByRole('textbox', { name: 'Tanggal & jam' }).fill(`${tglH(30)}T10:00`);
    const b = p.form.getByRole('spinbutton', { name: 'Batas per pengguna' });
    await expect(b).toHaveValue('1');
    for (const v of ['0', '-1', '11']) {
      await b.fill(v);
      await p.berikutnya();
      expect(await langkah(p), `batas ${v}`).toBe('3/4');
      await expect.poll(() => p.pesan(), { message: `batas ${v}` }).toContain('Isi 1–10');
    }
    await buktiTC(page, 'TC-FNM-04-03'); // batas 11 ditolak "Isi 1–10"
    await b.fill('10');
    await p.berikutnya();
    expect(await langkah(p)).toBe('4/4');
    await expect(p.form).toContainText('maks. 10 notifikasi per pengguna per hari');
    await buktiTC(page, 'TC-FNM-04-03'); // _2 = Ringkasan "maks. 10 per pengguna per hari"
    await p.batalForm('Close');
    expect(await kamp(page, nama), 'tidak disimpan').toBeUndefined();
  });

  test('[Dampak] NA-3A Penerima per segmen/rute/keberangkatan: perkiraan = API estimate, syarat tambahan tidak menambah penerima; Ringkasan Tertarget — TIDAK dikirim', async ({ page }) => {
    test.skip(!(await pastikanInApp(page)), 'NA-12 gagal, varian In-App tidak bisa dipulihkan');
    const nama = `QA Segmen ${U}`;
    const est: number[] = [];
    page.on('response', async (r) => {
      if (/campaigns\/estimate/.test(r.url())) est.push((await r.json().catch(() => null))?.result?.estimated_recipients);
    });
    const p = new KirimNotifPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.namaNotif.fill(nama);
    await p.pilihOpsi(p.template, new RegExp(TPL));
    const push = p.form.getByRole('checkbox', { name: 'Push' });
    if (await push.isChecked()) await push.click();
    await p.berikutnya();
    await p.form.getByRole('radio', { name: /^Tertarget/ }).click({ force: true });
    const perkiraan = async () => {
      await page.waitForTimeout(1_500);
      return Number((await p.form.getByText(/^Perkiraan penerima: \d+$/).innerText()).match(/\d+/)![0]);
    };
    expect(await perkiraan(), 'Tertarget tanpa pilihan apa pun').toBe(0);
    const hasil: string[] = [];
    await p.form.getByRole('button', { name: 'Retail' }).click();
    await expect(p.form.getByRole('button', { name: 'Retail' })).toHaveAttribute('aria-pressed', 'true');
    const nRetail = await perkiraan();
    hasil.push(`Retail=${nRetail}`);
    expect(nRetail, 'sama dengan API estimate terakhir').toBe(est.at(-1));
    await p.form.getByRole('button', { name: /LMB-PGA/ }).click();
    const nRute = await perkiraan();
    hasil.push(`+LMB-PGA hari ini=${nRute}`);
    expect(nRute).toBe(est.at(-1));
    expect(nRute, 'menambah syarat rute tidak boleh menambah penerima').toBeLessThanOrEqual(nRetail);
    await p.pilihOpsi(p.form.getByRole('combobox', { name: 'Keberangkatan' }), 'Semua keberangkatan');
    const nSemua = await perkiraan();
    hasil.push(`+Semua keberangkatan=${nSemua}`);
    expect(nSemua).toBe(est.at(-1));
    expect(nSemua, 'Semua keberangkatan ≥ Hari ini').toBeGreaterThanOrEqual(nRute);
    console.log(`[INFO] NA-3A perkiraan: ${hasil.join(' · ')}`);
    // [Negatif] segmen saja (rute dilepas) → wajib pilih rute atau unggah daftar
    await p.form.getByRole('button', { name: /LMB-PGA/ }).click();
    await expect.poll(perkiraan).toBe(nRetail);
    await p.berikutnya();
    expect(await langkah(p), 'segmen tanpa rute tidak boleh lanjut').toBe('2/4');
    await expect(p.form.getByText('Pilih minimal satu rute atau unggah daftar')).toBeVisible();
    // rute dipilih lagi → lanjut hanya bila perkiraan > 0 (0 penerima ditolak, lihat NA-34)
    await p.form.getByRole('button', { name: /LMB-PGA/ }).click();
    expect(await perkiraan()).toBe(nSemua);
    await p.berikutnya();
    if (nSemua > 0) {
      await p.berikutnya();
      expect(await langkah(p)).toBe('4/4');
      await expect(p.form).toContainText(`${nSemua} pengguna`);
      await expect(p.form).toContainText(/Tertarget/);
      await expect(p.btnKirim).toBeVisible(); // TIDAK diklik
    } else {
      const st = await langkah(p);
      let akhir = st;
      if (st === '3/4') {
        await p.berikutnya();
        akhir = await langkah(p);
        if (akhir === '4/4') akhir += ` · Ringkasan "${(await p.form.getByRole('definition').nth(2).innerText()).replace(/\s+/g, ' ')}" · Konfirmasi Kirim ${(await p.btnKirim.isEnabled()) ? 'AKTIF' : 'nonaktif'}`;
      }
      await cekTemuan(page, {
        id: 'NA-T11',
        judul: 'Kampanye dengan segmen + rute yang perkiraan penerimanya 0 tetap bisa lanjut sampai Konfirmasi Kirim',
        langkah: ['Kirim Notifikasi → Tertarget → segmen Retail + rute LMB-PGA, Keberangkatan "Semua keberangkatan"', 'Perkiraan penerima: 0 → Berikutnya → Berikutnya'],
        ekspektasi: 'Tetap di 2/4 dengan pesan tidak ada penerima (seperti saat tidak memilih apa pun)',
        aktual: `Pindah ke ${akhir}`,
        cek: async () => expect(st).toBe('2/4'),
      });
    }
    await p.batalForm('Close');
    expect(await kamp(page, nama), 'tidak disimpan').toBeUndefined();
  });
});

/* ================================================================== */
test.describe('Dampak — web Ferizy (lonceng notifikasi pelanggan)', () => {
  test.beforeEach(() => test.skip(!adaSesiWeb(), 'web-auth.json belum ada → jalankan simpan-login-web.bat (login manual karena Turnstile)'));

  test('[Dampak] NA-40 notifikasi NA-33 muncul di kotak masuk lonceng web: judul & isi sama, {nama} terisi', async ({ browser }) => {
    test.skip(!terkirim, 'NA-33 tidak mengirim');
    const w = await bukaWebLogin(browser);
    try {
      test.skip(!w.login, 'sesi web-auth.json kedaluwarsa → jalankan simpan-login-web.bat lagi');
      let item: any;
      await expect.poll(async () => { item = (await inboxWeb(w.page)).find((x) => teksItem(x).includes(JUDUL)); return !!item; },
        { timeout: 120_000, intervals: [10_000] }).toBe(true);
      const s = teksItem(item);
      expect(s).toContain(`uji QA ${U} v2`);
      expect(s).not.toContain('{nama}');
      // tampilan: buka lonceng di header
      await w.page.goto(FERIZY + '/');
      const bel = w.page.getByRole('button', { name: /notifikasi/i }).first();
      await expect(bel).toBeVisible({ timeout: 30_000 });
      await bel.click();
      const panel = w.page.getByRole('dialog', { name: /notifikasi/i });
      await expect(panel).toContainText(JUDUL, { timeout: 15_000 });
      await expect(panel).toContainText(`uji QA ${U} v2`);
      await expect(panel).not.toContainText('{nama}');
    } finally { await w.ctx.close(); }
  });

  test('[Dampak] NA-41 lonceng: label belum dibaca ada; "Tandai semua dibaca" → tidak ada lagi yang belum dibaca', async ({ browser }) => {
    test.skip(!terkirim, 'NA-33 tidak mengirim');
    const w = await bukaWebLogin(browser);
    try {
      test.skip(!w.login, 'sesi web kedaluwarsa');
      await w.page.goto(FERIZY + '/');
      const bel = w.page.getByRole('button', { name: /notifikasi/i }).first();
      await expect(bel).toBeVisible({ timeout: 30_000 });
      const labelAwal = (await bel.getAttribute('aria-label')) ?? (await bel.innerText());
      expect(labelAwal, 'ada notifikasi belum dibaca').toMatch(/\d/);
      await bel.click();
      const panel = w.page.getByRole('dialog', { name: /notifikasi/i });
      await panel.getByRole('button', { name: /tandai semua/i }).click();
      await expect.poll(async () => (await bel.getAttribute('aria-label')) ?? '', { timeout: 15_000 }).not.toMatch(/\d/);
    } finally { await w.ctx.close(); }
  });

  test('[Dampak] NA-42 kampanye yang dibatalkan (NA-32) & draft (NA-30) TIDAK muncul di kotak masuk web', async ({ browser }) => {
    const w = await bukaWebLogin(browser);
    try {
      test.skip(!w.login, 'sesi web kedaluwarsa');
      const isi = (await inboxWeb(w.page)).map(teksItem).join('\n');
      expect(isi).not.toContain(K_JADWAL);
      expect(isi).not.toContain(K_DRAFT);
      // hanya 1 notifikasi QA run ini (dari NA-33)
      expect(isi.split(JUDUL).length - 1).toBeLessThanOrEqual(1);
    } finally { await w.ctx.close(); }
  });
});

/* ================================================================== */
test.describe('Aksi — penutup', () => {
  test('[Dampak] NA-50 template yang sudah dipakai kampanye: menu Hapus & dampak penghapusan pada kampanye', async ({ page }) => {
    test.skip(!PERMANEN, ALASAN_PERMANEN);
    test.skip(!tplOk, 'NA-10 gagal');
    const t = new TemplateNotifPage(page);
    await t.goto({ search: TPL });
    const menu = await t.menuBaris(TPL);
    await page.keyboard.press('Escape');
    const api = (await barisNotif(page.request, 'templates', TPL)).map((x) => ({ kanal: x.channel_label, usage: x.usage, del: x.actions?.delete }));
    console.log('[INFO] NA-50 template QA:', JSON.stringify(api), 'menu:', menu.join('|'));
    expect(api.some((x) => (x.usage?.campaigns ?? 0) > 0), 'pemakaian kampanye tercatat').toBe(true);
  });
});
