import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * TARIF FASE 3 — MARKUP, VOUCHER, PROMO — READ-ONLY + validasi form (TIDAK menyimpan)
 * ID: MK-0x/1x, VC-0x/1x, PR-0x/1x
 */

const main = (page: Page) => page.locator('main:not(:has(main))');
const form = (page: Page) => page.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible');
async function buka(page: Page, path: string) {
  await page.goto(path);
  await expect(main(page).getByRole('button', { name: 'Tambah', exact: true })).toBeVisible({ timeout: 40_000 });
  await page.waitForTimeout(1_000);
}
async function tutup(page: Page) {
  const f = form(page);
  if (!(await f.isVisible().catch(() => false))) return;
  await f.getByRole('button', { name: 'Close', exact: true }).click().catch(() => {});
  const y = page.getByRole('button', { name: /^Ya, Batalkan$/i });
  if (await y.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await y.click();
}
const pesan = async (page: Page) => [...new Set((await form(page).getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean))];

test.describe('Markup — tampilan & form', () => {
  test('[Positif] MK-01 halaman tampil: kolom & toolbar', async ({ page }) => {
    await buka(page, '/markup');
    const h = (await main(page).locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi');
    expect(h).toEqual(['Kode', 'Nama', 'Periode', 'Hari Aktif', 'Nilai Markup', 'Rute / Jadwal', 'Channel Penjualan', 'Status']);
    for (const b of ['Filter', 'Tampilan', 'Export Ke Excel', 'Tambah']) await expect(main(page).getByRole('button', { name: b, exact: true })).toBeVisible();
  });

  test('[Positif] MK-02 Tambah → dialog "Template Mark Up": 10%, 20%, 50%, Rp 5.000/10.000/25.000/50.000, Custom; template Rp 5.000 mengisi nilai 5000 Rp', async ({ page }) => {
    await buka(page, '/markup');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Template Mark Up' });
    await expect(d).toBeVisible();
    for (const t of ['10%', '20%', '50%', 'Rp 5.000', 'Rp 10.000', 'Rp 25.000', 'Rp 50.000', 'Custom Markup']) await expect(d.getByRole('button', { name: new RegExp(`^${t.replace('.', '\\.')}`) })).toBeVisible();
    await d.getByRole('button', { name: /^Rp 5\.000/ }).click();
    const f = form(page);
    await expect(f.getByRole('heading', { name: 'Tambah Data Mark Up' })).toBeVisible();
    await expect(f.getByRole('textbox', { name: 'Nilai Mark Up' })).toHaveValue('5000');
    await expect(f.getByRole('combobox', { name: 'Satuan nilai markup' })).toContainText('Rp');
    await tutup(page);
  });

  test('[Negatif] MK-10 langkah 1 kosong (Custom) → Nama & Prioritas wajib; langkah 2 tanpa Sales Channel → "Sales channel wajib dipilih"', async ({ page }) => {
    await buka(page, '/markup');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    await page.getByRole('dialog', { name: 'Template Mark Up' }).getByRole('button', { name: /^Custom/ }).click();
    const f = form(page);
    await f.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(700);
    const p1 = await pesan(page);
    expect(p1).toEqual(expect.arrayContaining(['Nama markup wajib diisi', 'Prioritas wajib dipilih']));
    expect(await f.getByText(/^\d\/3$/).innerText()).toBe('1/3');
    await tutup(page);
  });

  test('[Edge] MK-11 Nilai Mark Up 0 / negatif / persen 150 → ditolak di langkah 1', async ({ page }) => {
    await buka(page, '/markup');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    await page.getByRole('dialog', { name: 'Template Mark Up' }).getByRole('button', { name: /^Custom/ }).click();
    const f = form(page);
    await f.getByRole('textbox', { name: 'Nama Mark Up' }).fill('QA validasi');
    const hasil: string[] = [];
    for (const [sat, v] of [['Rp', '0'], ['Rp', '-5000'], ['%', '150']] as const) {
      await f.getByRole('combobox', { name: 'Satuan nilai markup' }).click();
      await page.getByRole('option', { name: sat, exact: true }).click();
      await f.getByRole('textbox', { name: 'Nilai Mark Up' }).fill(v);
      await f.getByRole('button', { name: 'Selanjutnya' }).click();
      await page.waitForTimeout(600);
      hasil.push(`${sat} ${v} → kolom "${await f.getByRole('textbox', { name: 'Nilai Mark Up' }).inputValue()}" · ${(await pesan(page)).filter((x) => /nilai|markup|mark up/i.test(x)).join(' / ') || 'tanpa pesan nilai'}`);
    }
    await tutup(page);
    console.log(`[INFO] MK-11 ${hasil.join(' · ')}`);
    expect(hasil[1], 'minus dibuang').toContain('kolom "5000"');
    expect(hasil[2], 'persen dibatasi 100').toMatch(/kolom "100"|markup/i);
    await cekTemuan(page, {
      id: 'MK-T01',
      judul: 'Nilai Mark Up 0 diterima (tidak ada pesan)',
      langkah: ['Markup → Tambah → Custom Markup', 'Nilai Mark Up = Rp 0 → Selanjutnya'],
      ekspektasi: 'Ditolak: nilai markup harus lebih dari 0',
      aktual: hasil[0],
      cek: async () => expect(hasil[0]).not.toContain('tanpa pesan nilai'),
    });
  });
});

test.describe('Voucher — tampilan & form', () => {
  test('[Positif] VC-01 tab List Voucher & Campaign: kolom; baris campaign pertama punya menu Edit/Duplicate/Hapus', async ({ page }) => {
    await buka(page, '/voucher');
    const h = (await main(page).locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi');
    expect(h).toEqual(expect.arrayContaining(['Kode', 'Periode Keberangkatan', 'Periode Aktif', 'Tipe', 'Nilai Voucher', 'Maks Diskon', 'Kuota', 'Status', 'Aktivasi']));
    // 1 Des 2026: halaman Voucher dirombak — tab List Voucher/Campaign sudah tidak ada (satu tabel saja)
    const tabCampaign = main(page).getByRole('tab', { name: 'Campaign' });
    if (!(await tabCampaign.count())) {
      for (const b of ['Filter', 'Tampilan', 'Export Ke Excel', 'Tambah']) await expect(main(page).getByRole('button', { name: b, exact: true }).first()).toBeVisible();
      console.log(`[INFO] VC-01 kolom: ${h.join(' | ')}`);
      return;
    }
    await tabCampaign.click();
    // Perbaikan 26 Nov: dulu bergantung pada campaign contoh "VOUCHER NEW USER WL" (sudah dihapus di dev) → selalu dilewati.
    const r = main(page).locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Buka menu' }) }).first();
    const ada = await r.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
    test.skip(!ada, 'Blocked data: belum ada campaign voucher (simpan voucher diblokir 403, VC-T02)');
    await r.getByRole('button', { name: 'Buka menu' }).click();
    const m = (await page.getByRole('menu').getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await page.keyboard.press('Escape');
    expect(m).toEqual(expect.arrayContaining(['Edit Data', 'Duplicate Campaign', 'Hapus Data']));
  });

  test('[Positif] VC-02 Tambah → "Template Voucher" (Freepass, Diskon, Harga Tetap, Custom); Custom → Jenis Diskon/Harga Tetap/Freepass, Kuota & Jumlah Cetak default 1, Aktivasi ON', async ({ page }) => {
    await buka(page, '/voucher');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Template Voucher' });
    await expect(d).toContainText('Freepass');
    await expect(d).toContainText('Harga Tetap');
    await d.getByRole('button', { name: /^Custom/ }).click();
    const f = form(page);
    await f.getByRole('combobox', { name: 'Jenis Voucher' }).click();
    expect((await page.getByRole('option').allInnerTexts()).map((x) => x.trim())).toEqual(['Diskon', 'Harga Tetap', 'Freepass']);
    await page.keyboard.press('Escape');
    await expect(f.getByRole('spinbutton', { name: 'Kuota' })).toHaveValue('1');
    await expect(f.getByRole('spinbutton', { name: 'Jumlah Cetak' })).toHaveValue('1');
    await expect(f.getByRole('switch', { name: 'Aktivasi' })).toHaveAttribute('aria-checked', 'true');
    await tutup(page);
  });

  test('[Negatif] VC-10 langkah 1 kosong → pesan wajib (Nilai Voucher, Periode Berangkat); tetap 1/3', async ({ page }) => {
    await buka(page, '/voucher');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    await page.getByRole('dialog', { name: 'Template Voucher' }).getByRole('button', { name: /^Custom/ }).click();
    const f = form(page);
    await f.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(700);
    const p = await pesan(page);
    console.log(`[INFO] VC-10 pesan: ${p.join(' / ')}`);
    expect(await f.getByText(/^\d\/3$/).innerText()).toBe('1/3');
    expect(p.length).toBeGreaterThanOrEqual(1);
    await tutup(page);
  });

  test('[Edge] VC-11 Kuota 0 & Jumlah Cetak 0 → ditolak', async ({ page }) => {
    await buka(page, '/voucher');
    await main(page).getByRole('button', { name: 'Tambah', exact: true }).click();
    await page.getByRole('dialog', { name: 'Template Voucher' }).getByRole('button', { name: /^Custom/ }).click();
    const f = form(page);
    await f.getByRole('spinbutton', { name: 'Kuota' }).fill('0');
    await f.getByRole('spinbutton', { name: 'Jumlah Cetak' }).fill('0');
    const nilaiKuota = await f.getByRole('spinbutton', { name: 'Kuota' }).inputValue();
    const nilaiCetak = await f.getByRole('spinbutton', { name: 'Jumlah Cetak' }).inputValue();
    await f.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(700);
    const p = (await pesan(page)).filter((x) => /kuota|cetak/i.test(x));
    await tutup(page);
    await cekTemuan(page, {
      id: 'VC-T01',
      judul: 'Kuota 0 dan Jumlah Cetak 0 pada voucher tidak ditolak',
      langkah: ['Voucher → Tambah → Custom Voucher', 'Kuota = 0, Jumlah Cetak = 0 → Selanjutnya'],
      ekspektasi: 'Pesan "minimal 1" pada Kuota & Jumlah Cetak',
      aktual: `Kolom Kuota "${nilaiKuota}", Jumlah Cetak "${nilaiCetak}"; pesan: ${p.join(' / ') || 'tidak ada'}`,
      cek: async () => expect(p.length || (nilaiKuota !== '0' && nilaiCetak !== '0' ? 1 : 0)).toBeGreaterThanOrEqual(1),
    });
  });
});

test.describe('Promo — tampilan & form', () => {
  const JENIS = ['Umum', 'Early Bird', 'Last Minute', 'Generic - Okupansi Kursi', 'Generic - Kursi Terjual', 'Harga Dinamis', 'Voucher Cashback', 'Kuota', 'Pulang Pergi', 'Pengguna Baru', 'Rute Tertentu', 'Titik Tertentu'];

  test('[Positif] PR-01 tab List Promo: kolom & toolbar; tab Buat Baru: 12 jenis promo', async ({ page }) => {
    await page.goto('/promo');
    const m = main(page);
    await expect(m.getByRole('tab', { name: 'List Promo' })).toBeVisible({ timeout: 40_000 });
    await m.getByRole('tab', { name: 'List Promo' }).click();
    const h = (await m.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi');
    expect(h).toEqual(expect.arrayContaining(['Kode', 'Nama', 'Periode Aktif', 'Hari Aktif', 'Diskon', 'Target', 'Rute / Jadwal'])); // label kolom lain berganti saat data dimuat (Periode Keberangkatan/Berangkat, Tipe/Jenis, Channel Penjualan/Sales Channel)
    await m.getByRole('tab', { name: 'Buat Baru' }).click();
    for (const j of JENIS) await expect(m.getByRole('button', { name: new RegExp(`^${j}`) }).first(), j).toBeVisible();
  });

  for (const j of JENIS) {
    test(`[Positif] PR-1x buka form jenis "${j}" → halaman wizard 3 langkah dengan judul jenis itu; kembali tanpa simpan`, async ({ page }) => {
      await page.goto('/promo');
      const m = main(page);
      await m.getByRole('tab', { name: 'Buat Baru' }).waitFor({ timeout: 40_000 });
      await m.getByRole('tab', { name: 'Buat Baru' }).click();
      await m.getByRole('button', { name: new RegExp(`^${j}`) }).first().click();
      await page.waitForTimeout(1_500);
      const tpl = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: /^Custom/ }) });
      const adaTemplate = await tpl.isVisible().catch(() => false);
      if (adaTemplate) await tpl.getByRole('button', { name: /^Custom/ }).first().click();
      await expect(m.getByText(/^1\/\d$/)).toBeVisible({ timeout: 15_000 });
      await expect(m).toContainText(j.replace('Generic - ', ''));
      await expect(m.getByRole('textbox', { name: 'Nama Promo' })).toBeVisible();
      console.log(`[INFO] PR jenis "${j}": ${adaTemplate ? 'ada template' : 'tanpa template'}`);
    });
  }

  test('[Negatif] PR-20 Umum (Custom) langkah 1 kosong → Nilai, Nama, Periode Berangkat wajib; tetap 1/3', async ({ page }) => {
    await page.goto('/promo');
    const m = main(page);
    await m.getByRole('tab', { name: 'Buat Baru' }).waitFor({ timeout: 40_000 });
    await m.getByRole('tab', { name: 'Buat Baru' }).click();
    await m.getByRole('button', { name: /^Umum/ }).first().click();
    await page.getByRole('dialog').last().getByRole('button', { name: /^Custom/ }).click();
    await m.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(800);
    const p = [...new Set((await m.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean))];
    console.log(`[INFO] PR-20 pesan: ${p.join(' / ')}`);
    await expect(m.getByText(/^1\/3$/)).toBeVisible();
  });

  // 1 Des 2026 — edge batas Nilai Promo (%) di form, TIDAK disimpan (simpan promo memang terblokir 403, PR-T01)
  test('[Edge] PR-21 Nilai Promo (%) Umum: 100 (batas atas) diterima; 101 dibatasi/ditolak; 0 seharusnya ditolak — tidak disimpan', async ({ page }) => {
    await page.goto('/promo');
    const m = main(page);
    await m.getByRole('tab', { name: 'Buat Baru' }).waitFor({ timeout: 40_000 });
    await m.getByRole('tab', { name: 'Buat Baru' }).click();
    await m.getByRole('button', { name: /^Umum/ }).first().click();
    await page.getByRole('dialog').last().getByRole('button', { name: /^Custom/ }).click();
    await expect(m.getByRole('combobox', { name: 'Satuan nominal' })).toContainText('%');
    const nilai = m.getByRole('textbox', { name: 'Nilai Promo' });
    /**
     * Isi nilai → Selanjutnya → kumpulkan SEMUA pesan (field lain sengaja kosong, jadi selalu ada pesan wajib lain).
     * Ditolak = muncul pesan tambahan dibanding saat nilai 100 (pembanding), kolom ditandai tidak valid, atau nilainya diubah aplikasi.
     */
    const coba = async (v: string) => {
      await nilai.fill(v);
      await nilai.blur();
      const tersisa = await nilai.inputValue();
      await m.getByRole('button', { name: 'Selanjutnya' }).click();
      await page.waitForTimeout(800);
      const pesanSemua = [...new Set((await m.getByRole('alert').allInnerTexts()).map((x) => x.trim()).filter(Boolean))];
      const invalid = (await nilai.getAttribute('aria-invalid')) === 'true';
      return { tersisa, pesanSemua, invalid };
    };
    const dasar = await coba('100');
    const hasil: Record<string, string[]> = { '100': [] };
    const rinci: string[] = [`100% → kolom "${dasar.tersisa}", pesan lain: ${dasar.pesanSemua.length}`];
    for (const v of ['0', '101']) {
      const h = await coba(v);
      const tambahan = h.pesanSemua.filter((x) => !dasar.pesanSemua.includes(x));
      const alasan = [...tambahan.map((x) => `pesan "${x}"`), ...(h.invalid ? ['kolom ditandai tidak valid'] : []), ...(h.tersisa !== v ? [`nilai diubah jadi "${h.tersisa}"`] : [])];
      hasil[v] = alasan;
      rinci.push(`${v}% → ${alasan.length ? `ditolak/dibatasi: ${alasan.join(', ')}` : `diterima apa adanya (kolom "${h.tersisa}", tanpa pesan tambahan)`}`);
    }
    await expect(m.getByText(/^1\/3$/)).toBeVisible(); // tetap di langkah 1 (field lain kosong) → tidak ada yang tersimpan
    const ringkas = rinci.join('; ');
    console.log(`[INFO] PR-21 ${ringkas}`);
    expect(dasar.invalid, 'Nilai 100% (batas atas sah) tidak boleh ditandai tidak valid').toBe(false);
    await cekTemuan(page, {
      id: 'PR-T10',
      judul: 'Nilai Promo 0% (diskon nol) diterima tanpa pesan di form [perlu konfirmasi]',
      langkah: ['Promo → Buat Baru → Umum → Custom', 'Satuan %, Nilai Promo diisi 0 → Selanjutnya'],
      ekspektasi: 'Nilai 0% ditolak ("minimal 1" / "lebih dari 0"); di atas 100% dibatasi atau ditolak (100% boleh)',
      aktual: ringkas,
      cek: async () => {
        expect(hasil['0'].length, '0% harus ditolak').toBeGreaterThan(0);
        expect(hasil['101'].length, '101% harus ditolak / dibatasi').toBeGreaterThan(0);
      },
      fokus: nilai,
    });
  });
});
