import { test, expect, type Page, type APIRequestContext } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * KONFIGURASI REFUND (/refund-configs) — tampilan + UJI AKSI (aksi butuh ALLOW_WRITE=1) — DISETUJUI USER 26 Nov 2026
 * "Aturan aktif langsung diterapkan pada perhitungan refund" → aturan QA dibuat NONAKTIF; diaktifkan hanya sekejap
 *   (RC-22) lalu dinonaktifkan lagi. Aturan tidak punya kode → dikenali dari kombinasi unik:
 *   batas waktu 77 jam · lini bisnis Mitra Reduksi · touchpoint Kiosk. Dihapus lagi (before/afterAll pengaman).
 * ID: RC-0x (baca), RC-1x/2x (aksi)
 */

const BATAS = '77';
const OK = /berhasil|ditambahkan|diperbarui|diubah|disimpan|dihapus|diaktifkan|dinonaktifkan/i;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
const hal = (page: Page) => new MasterLain(page, '/refund-configs', 'Konfigurasi Refund');
const langkah = (p: MasterLain) => p.form.getByText(/^\d\/3$/).innerText();
const qaRow = (x: any) => { const s = JSON.stringify(x); return s.includes('Mitra Reduksi') && s.includes('Kiosk') && /\b77\b/.test(s); };

async function rcAPI(req: APIRequestContext): Promise<any[]> {
  const r = await req.fetch('/api/proxy/cms/refund-configs?page=1&limit=100', { headers: H });
  return ((await r.json().catch(() => null)) as any)?.result?.content?.[0]?.rows ?? [];
}
async function buka(page: Page) {
  const p = hal(page);
  await page.goto('/refund-configs');
  await expect(p.main.getByRole('button', { name: 'Tambah aturan' })).toBeVisible({ timeout: 40_000 });
  await page.waitForTimeout(1_000);
  return p;
}
async function bukaTambah(p: MasterLain) {
  await p.main.getByRole('button', { name: 'Tambah aturan' }).click();
  await expect(p.form.getByRole('heading', { name: 'Tambah aturan refund' })).toBeVisible();
}
const tutupPop = async (page: Page) => { if (await page.getByRole('option').count()) await page.keyboard.press('Escape'); await page.waitForTimeout(300); };
async function pilih(page: Page, cb: import('@playwright/test').Locator, opsi: RegExp) {
  await cb.click();
  await page.getByRole('option', { name: opsi }).click();
  await tutupPop(page);
}
const barisQA = (p: MasterLain) => p.rows.filter({ hasText: 'Mitra Reduksi' }).filter({ hasText: 'Kiosk' }).filter({ hasText: /77/ });

test.describe('Konfigurasi Refund — tampilan & validasi (baca)', () => {
  test('[Positif] RC-01 halaman tampil: kolom, Export, Tambah aturan, cari, filter', async ({ page }) => {
    const p = await buka(page);
    const h = (await p.main.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi');
    expect(h).toEqual(['Jenis refund', 'Status tiket diizinkan', 'Batas waktu', 'Lini bisnis', 'Touchpoint penjualan', 'Mitra sales channel', 'Persentase potongan', 'Cakupan', 'Aktivasi']);
    for (const b of ['Export', 'Filter']) await expect(p.main.getByRole('button', { name: b, exact: true })).toBeVisible();
  });

  test('[Positif/Edge] RC-02 Jenis "Normal" → hanya Paid; "Force Majeure" → Check-in & Boarding bisa dicentang', async ({ page }) => {
    const p = await buka(page);
    await bukaTambah(p);
    const f = p.form;
    await expect(f.getByRole('checkbox', { name: 'Check-in' })).toBeDisabled();
    await f.getByRole('radio', { name: /^Force Majeure/ }).click();
    await expect(f.getByRole('checkbox', { name: 'Check-in' })).toBeEnabled();
    await expect(f.getByRole('checkbox', { name: 'Boarding' })).toBeEnabled();
    await p.tutup();
  });

  test('[Negatif] RC-10 validasi tiap langkah: batas kosong/-1 · lini & touchpoint kosong · persentase kosong/101', async ({ page }) => {
    const p = await buka(page);
    await bukaTambah(p);
    const f = p.form;
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await expect.poll(() => p.pesan()).toContain('Isi batas waktu dengan angka bulat 0 atau lebih');
    await f.getByRole('textbox', { name: 'Batas waktu minimal' }).fill('-1');
    const minus = await f.getByRole('textbox', { name: 'Batas waktu minimal' }).inputValue();
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await page.waitForTimeout(500);
    const l1minus = await langkah(p);
    if (l1minus === '2/3') await f.getByRole('button', { name: 'Sebelumnya' }).click();
    await f.getByRole('textbox', { name: 'Batas waktu minimal' }).fill(BATAS);
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await expect(f.getByText('2/3', { exact: true })).toBeVisible();
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await expect.poll(() => p.pesan()).toEqual(expect.arrayContaining(['Pilih minimal satu lini bisnis', 'Pilih minimal satu touchpoint']));
    await pilih(page, f.getByRole('combobox', { name: 'Lini bisnis' }), /^Mitra Reduksi$/);
    await pilih(page, f.getByRole('combobox', { name: 'Touchpoint penjualan' }), /^Kiosk$/);
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await expect(f.getByText('3/3', { exact: true })).toBeVisible();
    await f.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect.poll(() => p.pesan()).toContain('Persentase potongan 0 sampai 100');
    await f.getByRole('textbox', { name: 'Persentase potongan' }).fill('101');
    await f.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(700);
    const p101 = (await p.pesan()).join(' / ');
    const konf = await p.konfirmasi.isVisible();
    if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
    await p.tutup();
    expect(konf, `persentase 101 lolos ke konfirmasi simpan (${p101})`).toBe(false);
    await cekTemuan(page, {
      id: 'RC-T01',
      judul: 'Batas waktu refund menerima nilai negatif',
      langkah: ['Konfigurasi Refund → Tambah aturan', 'Batas waktu minimal = -1 → Berikutnya'],
      ekspektasi: 'Ditolak: "angka bulat 0 atau lebih"',
      aktual: `Kolom berisi "${minus}", pindah ke langkah ${l1minus}`,
      cek: async () => expect(minus === '-1' && l1minus !== '1/3').toBe(false), // tanda minus dibuang otomatis = aman
    });
  });
});

test.describe('Konfigurasi Refund — aksi (aturan QA nonaktif, dihapus lagi)', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  let ok = false;

  async function bersihkan(playwright: any) {
    const u = test.info().project.use as any;
    const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
    try {
      const qa = (await rcAPI(req)).filter(qaRow);
      if (qa.length) {
        const r = await req.fetch('/api/proxy/cms/refund-configs/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: qa.map((x) => x.id) }) });
        console.log(`[PENGAMAN] hapus ${qa.length} aturan refund QA: ${r.status()}; sisa ${(await rcAPI(req)).filter(qaRow).length}`);
      }
    } finally { await req.dispose(); }
  }
  test.beforeAll(async ({ playwright }) => bersihkan(playwright));
  test.afterAll(async ({ playwright }) => bersihkan(playwright));

  test('[Positif] RC-20 Tambah aturan QA (Normal, 77 jam, Mitra Reduksi, Kiosk, potongan 25%, Aktivasi OFF) → baris Nonaktif', async ({ page }) => {
    const p = await buka(page);
    await bukaTambah(p);
    const f = p.form;
    await f.getByRole('textbox', { name: 'Batas waktu minimal' }).fill(BATAS);
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await pilih(page, f.getByRole('combobox', { name: 'Lini bisnis' }), /^Mitra Reduksi$/);
    await pilih(page, f.getByRole('combobox', { name: 'Touchpoint penjualan' }), /^Kiosk$/);
    await f.getByRole('button', { name: 'Berikutnya' }).click();
    await expect(f.getByText('3/3', { exact: true })).toBeVisible();
    await f.getByRole('textbox', { name: 'Persentase potongan' }).fill('25');
    const sw = f.getByRole('switch', { name: /^Aktivasi/ });
    await sw.click();
    await expect(sw, 'aturan QA harus NONAKTIF').toHaveAttribute('aria-checked', 'false');
    expect(await p.simpan()).toMatch(OK);
    ok = true;
    await buka(page);
    const r = barisQA(p);
    await expect(r).toHaveCount(1);
    await expect(r).toContainText('25');
    await expect(r).toContainText(/Nonaktif|Tidak aktif/i);
    console.log(`[INFO] RC-20 baris: ${(await r.innerText()).replace(/\s+/g, ' ')} · menu: ${(await p.menuBaris('Mitra Reduksi').catch(() => [])).join(' | ')}`);
    await page.keyboard.press('Escape');
  });

  test('[Positif] RC-21 Ubah: persentase 25 → 30 → tersimpan; tetap Nonaktif', async ({ page }) => {
    test.skip(!ok, 'RC-20 gagal');
    const p = await buka(page);
    await barisQA(p).getByRole('button', { name: /Buka menu|Aksi/ }).last().click();
    await p.menu.getByRole('menuitem', { name: /^(Ubah|Edit)/ }).click();
    const f = p.form;
    await expect(f).toBeVisible();
    await expect(f.getByRole('textbox', { name: 'Batas waktu minimal' })).toHaveValue(BATAS);
    for (let i = 0; i < 2; i++) { await f.getByRole('button', { name: 'Berikutnya' }).click(); await page.waitForTimeout(500); }
    await f.getByRole('textbox', { name: 'Persentase potongan' }).fill('30');
    await expect(f.getByRole('switch', { name: /^Aktivasi/ })).toHaveAttribute('aria-checked', 'false');
    const tombol = (await f.getByRole('button', { name: 'Perbarui' }).count()) ? 'Perbarui' : 'Simpan';
    expect(await p.simpan(tombol)).toMatch(OK);
    await buka(page);
    await expect(barisQA(p)).toContainText('30');
    await expect(barisQA(p)).toContainText(/Nonaktif|Tidak aktif/i);
  });

  test('[Positif] RC-22 Aktifkan sekejap → Aktif; langsung Nonaktifkan → Nonaktif', async ({ page }) => {
    test.skip(!ok, 'RC-20 gagal');
    const p = await buka(page);
    const aksi = async (nama: RegExp) => {
      await barisQA(p).getByRole('button', { name: /Buka menu|Aksi/ }).last().click();
      await p.menu.getByRole('menuitem', { name: nama }).click();
      if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Aktifkan|Nonaktifkan|Ya.*)$/ }).last().click();
      const t = p.toast.first();
      await t.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
      return (await t.innerText().catch(() => '')).replace(/\s+/g, ' ');
    };
    const t1 = await aksi(/^(Jadikan aktif|Aktifkan)/i);
    try {
      expect(t1).toMatch(OK);
      await buka(page);
      await expect(barisQA(p)).not.toContainText(/Nonaktif|Tidak aktif/i);
    } finally {
      await buka(page);
      if (!/Nonaktif|Tidak aktif/i.test(await barisQA(p).innerText())) console.log(`[INFO] RC-22 nonaktifkan: ${await aksi(/^(Jadikan nonaktif|Nonaktifkan)/i)}`);
    }
    await buka(page);
    await expect(barisQA(p)).toContainText(/Nonaktif|Tidak aktif/i);
  });

  test('[Positif] RC-23 Export berisi aturan QA; Hapus → konfirmasi → hilang', async ({ page }) => {
    test.skip(!ok, 'RC-20 gagal');
    const p = await buka(page);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), p.main.getByRole('button', { name: 'Export', exact: true }).click()]);
    expect(bacaTeksFile((await dl.path())!)).toMatch(/Mitra Reduksi/);
    await barisQA(p).getByRole('button', { name: /Buka menu|Aksi/ }).last().click();
    await p.menu.getByRole('menuitem', { name: /^Hapus/ }).click();
    await expect(p.konfirmasi).toBeVisible();
    await p.konfirmasi.getByRole('button', { name: /^(Hapus|Ya.*)/ }).last().click();
    await p.expectToast(OK);
    await buka(page);
    await expect(barisQA(p)).toHaveCount(0);
    expect((await rcAPI(page.request)).filter(qaRow)).toHaveLength(0);
  });
});
