import { test, expect, type Page } from '@playwright/test';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';

/**
 * FCAP — PENAMBAHAN KUOTA (/capacity-quota-increase) — READ-ONLY
 * Saat ini halaman selalu crash ("This page couldn’t load") → KQ-T01.
 * Test daftar/form lain otomatis DILEWATI (Blocked) sampai halaman bisa dibuka; tidak ada data yang diubah.
 * ID: KQ-0x, KQ-T0x
 */

const API = '/api/proxy/cms/capacity/quota-increase?page=1&per_page=25';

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

test.describe('Penambahan Kuota', () => {
  test('[Temuan] KQ-T01 halaman Penambahan Kuota bisa dibuka (tidak crash)', async ({ page, request }) => {
    const { crash, err } = await buka(page);
    const r = await request.fetch(API, { headers: { Accept: 'application/json' } });
    const j: any = await r.json().catch(() => null);
    const rows: any[] = j?.result?.rows ?? j?.result?.content?.[0]?.rows ?? [];
    const tanpaFisik = rows.filter((x) => x && x.physical_at_request == null).length;
    await buktiTC(page, 'TC-FKM-05-01'); // bukti kondisi halaman (Blocked)
    await buktiTC(page, 'TC-FCAP-07-01');
    await cekTemuan(page, {
      id: 'KQ-T01',
      judul: 'Halaman Penambahan Kuota crash "This page couldn’t load" (physical_at_request undefined)',
      langkah: ['Login CMS', 'Menu FCAP → Penambahan Kuota (/capacity-quota-increase)'],
      ekspektasi: 'Halaman Penambahan Kuota tampil dengan daftar pengajuan',
      aktual: `Halaman crash "This page couldn’t load". Error: ${[...new Set(err)].filter((e) => /physical_at_request|TypeError/.test(e)).slice(0, 2).join(' | ') || err.slice(0, 2).join(' | ') || '(tidak ada)'}. API ${r.status()} — ${rows.length} data, ${tanpaFisik} tanpa "physical_at_request" (${rows.filter((x) => x && x.physical_at_request == null).map((x) => `${x.code} [${x.status}]`).join(', ')})`,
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
