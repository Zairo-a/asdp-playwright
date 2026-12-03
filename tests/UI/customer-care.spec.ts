import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterDataPage } from './pages/master-data.pages';
import { FERIZY, bukaWeb } from './pages/ferizy.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';
import { bacaTeksFile } from './pages/baca-file';

/**
 * CUSTOMER CARE — READ-ONLY
 *  CMS "Layanan Pelanggan": Hapus Akun & Data Pribadi (/deletion-requests), Kebijakan Retensi PDP (/retention-policies)
 *  Web Ferizy: Pusat Bantuan (/pusat-bantuan), Kontak (/contact)
 * AMAN: tombol "Proses Penghapusan" TIDAK PERNAH diklik (menghapus akun pelanggan sungguhan);
 *       kebijakan retensi tidak diubah (form ditutup tanpa simpan); form Kontak web TIDAK dikirim.
 * ID: CC-0x (hapus akun), CC-1x (retensi), CC-2x (web), CC-T0x (temuan)
 */

const FORM = '[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible';
async function tungguDel(page: import('@playwright/test').Page) {
  await page.goto('/deletion-requests');
  const rows = page.locator('main table tbody tr').filter({ hasText: 'DEL-' });
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  return rows;
}
const INGGRIS = /\b(Replaced|Blanked|anonymous|Requested by|through|Retention policies run|entities|System|anonymized|deleted|revoked|sessions|No document|requests|bookings|Account deletion|customer)\b/;

test.describe('Customer Care — Hapus Akun & Data Pribadi (CMS)', () => {
  test('[Positif] CC-01 halaman tampil: tombol Proses Penghapusan (tidak diklik), cari, filter, kolom', async ({ page }) => {
    await page.goto('/deletion-requests');
    const main = page.locator('main:not(:has(main))');
    await expect(main.getByRole('heading', { name: 'Hapus Akun & Data Pribadi' })).toBeVisible({ timeout: 30_000 });
    await expect(main.getByRole('button', { name: 'Proses Penghapusan' })).toBeVisible();
    await expect(main.getByRole('searchbox', { name: 'Cari permintaan' })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
    const h = (await main.locator('table thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(h).toEqual(['No', 'No. Permintaan', 'Akun', 'Sumber', 'Alasan', 'Diproses oleh', 'Tanggal', 'Status', 'Aksi']);
  });

  test('[Positif] CC-02 permintaan Selesai → nama akun sudah di-anonymize ("Pelanggan #kode")', async ({ page }) => {
    const rows = (await tungguDel(page)).filter({ hasText: 'Selesai' });
    const n = await rows.count();
    test.skip(n === 0, 'Belum ada permintaan Selesai');
    for (const r of await rows.all()) expect((await r.locator('td').nth(2).innerText()).trim()).toMatch(/^Pelanggan #[0-9a-f]+$/);
    await buktiTC(page, 'TC-FCC-09-01'); // sisi CMS: permintaan hapus akun Selesai, nama di-anonymize
  });

  test('[Positif] CC-03 cari no. permintaan → 1 baris; [Negatif] kata acak → tidak ada baris', async ({ page }) => {
    await page.goto('/deletion-requests');
    const rows = page.locator('main table tbody tr');
    const link = rows.first().getByRole('link').first();
    await expect(link).toBeVisible({ timeout: 30_000 });
    const no = (await link.innerText()).trim();
    const cari = page.getByRole('searchbox', { name: 'Cari permintaan' });
    await cari.fill(no);
    await page.waitForTimeout(2_000);
    await expect(rows.filter({ hasText: 'DEL-' })).toHaveCount(1);
    await cari.fill('ZZQATIDAKADA');
    await page.waitForTimeout(2_000);
    await expect(rows.filter({ hasText: 'DEL-' })).toHaveCount(0);
  });

  test('[Positif] CC-04 menu baris hanya "Lihat detail" & "Salin no. permintaan" (tidak ada aksi menghapus)', async ({ page }) => {
    await page.goto('/deletion-requests');
    const row = page.locator('main table tbody tr').filter({ hasText: 'DEL-' }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.getByRole('button', { name: 'Buka menu' }).click();
    const items = (await page.getByRole('menu').getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await page.keyboard.press('Escape');
    expect(items).toEqual(['Lihat detail', 'Salin no. permintaan']);
  });

  test('[Positif] CC-05 detail permintaan: data di-anonymize, jejak audit, log per entitas, link ke Kebijakan Retensi', async ({ page }) => {
    await page.goto('/deletion-requests');
    const link = page.locator('main table tbody tr').first().getByRole('link').first();
    await expect(link).toBeVisible({ timeout: 30_000 });
    const no = (await link.innerText()).trim();
    await link.click();
    const main = page.locator('main:not(:has(main))');
    await expect(main.getByRole('heading', { name: no, level: 1 })).toBeVisible({ timeout: 30_000 });
    for (const h of ['Data yang di-anonymize', 'Permintaan', 'Jejak audit', 'Log per entitas']) await expect(main.getByRole('heading', { name: h })).toBeVisible();
    await expect(main.getByRole('link', { name: /Kebijakan Retensi PDP/ })).toHaveAttribute('href', /\/retention-policies/);
    await buktiTC(page, 'TC-FCC-09-01'); // detail permintaan: data di-anonymize & jejak audit
  });

  test('[Negatif] CC-06 detail no. permintaan yang tidak ada → "Permintaan tidak ditemukan" + link Kembali', async ({ page }) => {
    await page.goto('/deletion-requests/999999');
    await expect(page.getByRole('heading', { name: 'Permintaan tidak ditemukan' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('link', { name: 'Kembali', exact: true })).toHaveAttribute('href', '/deletion-requests');
  });

  test('[Dampak] CC-07 log per entitas di detail = entitas di Kebijakan Retensi PDP', async ({ page }) => {
    await page.goto('/retention-policies');
    await expect(page.locator('main table tbody tr').filter({ hasText: 'Akun pelanggan' })).toBeVisible({ timeout: 30_000 });
    const kebijakan = (await page.locator('main table tbody tr td:nth-child(2)').allInnerTexts()).map((x) => x.trim()).sort();
    const rows = await tungguDel(page);
    const link = rows.filter({ hasText: 'Selesai' }).first().getByRole('link').first();
    test.skip(!(await link.count()), 'Belum ada permintaan Selesai');
    await link.click();
    await expect(page.getByRole('heading', { name: 'Log per entitas' })).toBeVisible({ timeout: 30_000 });
    const log = page.locator('main table').last();
    await expect(log).toBeVisible({ timeout: 30_000 });
    const entitas = (await log.locator('tbody tr td:first-child').allInnerTexts()).map((x) => x.trim()).sort();
    expect(entitas).toEqual(kebijakan);
  });

  test('[Temuan] CC-T01 teks di Hapus Akun (daftar & detail) seharusnya berbahasa Indonesia', async ({ page }) => {
    const rows = await tungguDel(page);
    const daftar = (await rows.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    const href = await rows.first().getByRole('link').first().getAttribute('href');
    let detail = '';
    if (href) {
      await page.goto(href);
      await expect(page.getByRole('heading', { name: 'Log per entitas' })).toBeVisible({ timeout: 30_000 });
      detail = (await page.locator('main:not(:has(main))').innerText()).replace(/\s+/g, ' ');
    }
    const contoh = [...new Set([...daftar.join(' ').matchAll(new RegExp(INGGRIS, 'g')), ...detail.matchAll(new RegExp(INGGRIS, 'g'))].map((m) => m[0]))];
    await cekTemuan(page, {
      id: 'CC-T01',
      judul: 'Hapus Akun & Data Pribadi: teks campur bahasa Inggris (alasan, "System", keterangan anonimisasi, jejak audit, log entitas)',
      langkah: ['CMS → Layanan Pelanggan → Hapus Akun & Data Pribadi', 'Lihat kolom Alasan / Diproses oleh', 'Buka detail permintaan'],
      ekspektasi: 'Semua teks berbahasa Indonesia (mis. "Sistem", "Diganti nama anonim", "Dikosongkan")',
      aktual: `Kata bahasa Inggris ditemukan: ${contoh.join(', ')}`,
      cek: async () => expect(contoh).toEqual([]),
      fokus: page.getByRole('heading', { name: 'Jejak audit' }),
    });
  });

  test('[Temuan] CC-T02 filter "Diproses oleh" sesuai data (permintaan Selesai tidak dihitung "Belum diproses")', async ({ page }) => {
    await tungguDel(page);
    const main = page.locator('main:not(:has(main))');
    const selesai = await main.locator('table tbody tr').filter({ hasText: 'Selesai' }).count();
    await main.getByRole('button', { name: 'Filter', exact: true }).click();
    const pop = page.locator('[data-slot="popover-content"]').last();
    await expect(pop).toBeVisible();
    const grup = pop.getByRole('group', { name: 'Diproses oleh' });
    const teks = (await grup.innerText()).replace(/\s+/g, ' ');
    const belum = Number(teks.match(/Belum diproses (\d+)/)?.[1] ?? 0);
    const total = await main.locator('table tbody tr').filter({ hasText: 'DEL-' }).count();
    await cekTemuan(page, {
      id: 'CC-T02',
      judul: 'Filter "Diproses oleh" menghitung permintaan yang sudah Selesai sebagai "Belum diproses"',
      langkah: ['Hapus Akun & Data Pribadi → Filter', 'Lihat grup "Diproses oleh"'],
      ekspektasi: `"Belum diproses" ≤ ${total - selesai} (ada ${selesai} permintaan Selesai yang diproses System)`,
      aktual: `Grup "Diproses oleh": ${teks}`,
      cek: async () => expect(belum).toBeLessThanOrEqual(total - selesai),
      fokus: grup,
    });
    await page.keyboard.press('Escape');
  });
});

test.describe('Customer Care — aksi Salin no. permintaan', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });
  test('[Positif] CC-08 menu baris "Salin no. permintaan" → toast "Disalin" & clipboard berisi no. permintaan baris itu', async ({ page }) => {
    await page.goto('/deletion-requests');
    const r = page.locator('main tbody tr').first();
    await expect(r.getByRole('button', { name: 'Buka menu' })).toBeVisible({ timeout: 30_000 });
    const no = (await r.innerText()).match(/DEL-\d{4}-\d+/)?.[0];
    expect(no, 'no. permintaan di baris').toBeTruthy();
    await r.getByRole('button', { name: 'Buka menu' }).click();
    await page.getByRole('menuitem', { name: 'Salin no. permintaan' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Disalin' }).first()).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(no);
  });
});

test.describe('Customer Care — Kebijakan Retensi PDP (CMS)', () => {
  test('[Positif] CC-10 halaman tampil: 5 entitas data, kolom & toolbar', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    const h = (await p.tabel.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(h).toEqual(['Entitas data', 'Aksi', 'Data pribadi yang diproses', 'Strategi anonimisasi', 'Masa simpan', 'Aktivasi', 'Aksi']);
    const entitas = (await p.rows.locator('td:nth-child(2)').allInnerTexts()).map((x) => x.trim());
    expect(entitas).toEqual(expect.arrayContaining(['Akun pelanggan', 'Booking & tiket', 'Dokumen permintaan', 'Pengajuan refund', 'Sesi & token login']));
  });

  test('[Positif] CC-11 aturan konsisten: aksi "Anonimkan" punya data pribadi & strategi; "Hapus"/"Lewati" tanpa strategi', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    for (const r of await p.rows.all()) {
      const c = (await r.locator('td').allInnerTexts()).map((x) => x.trim());
      const [entitas, aksi, data, strategi] = [c[1], c[2], c[3], c[4]];
      if (aksi === 'Anonimkan') { expect(data, entitas).not.toBe('—'); expect(strategi, entitas).not.toBe('—'); }
      else expect(strategi, entitas).toBe('—');
    }
  });

  test('[Positif] CC-12 cari "Booking" → hanya "Booking & tiket"', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    await p.cariData('Booking');
    // tunggu tabel selesai difilter (sebelumnya kadang terbaca sebelum pencarian diterapkan)
    await expect
      .poll(async () => (await p.rows.locator('td:nth-child(2)').allInnerTexts()).map((x) => x.trim()), { timeout: 15_000 })
      .toEqual(['Booking & tiket']);
  });

  test('[Negatif] CC-13 Tambah → Simpan kosong: "Pilih entitas data" & "Pilih minimal satu data pribadi"; Aksi terkunci sebelum entitas dipilih', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    await p.btnTambah.click();
    const f = page.locator(FORM);
    await expect(f).toBeVisible();
    await expect(f.getByRole('combobox', { name: 'Aksi' })).toBeDisabled();
    await f.getByRole('button', { name: 'Simpan', exact: true }).click();
    const pesan = (await f.getByRole('alert').allInnerTexts()).map((x) => x.trim());
    expect(pesan).toEqual(expect.arrayContaining(['Pilih entitas data', 'Pilih minimal satu data pribadi']));
    await p.batalForm('Close');
  });

  test('[Edge] CC-14 Masa simpan "-5" / "abc" → seharusnya ditolak (form tidak disimpan: entitas kosong)', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    await p.btnTambah.click();
    const f = page.locator(FORM);
    const masa = f.getByRole('textbox', { name: 'Masa simpan' });
    const hasil: string[] = [];
    let ditolakSemua = true;
    for (const v of ['-5', 'abc']) {
      await masa.fill(v);
      await f.getByRole('button', { name: 'Simpan', exact: true }).click();
      await page.waitForTimeout(600);
      const nilai = await masa.inputValue();
      const invalid = (await masa.getAttribute('aria-invalid')) === 'true';
      hasil.push(`"${v}" → kolom "${nilai}", ${invalid ? 'ditandai salah' : 'TIDAK ditandai salah'}`);
      if (nilai === v && !invalid) ditolakSemua = false;
    }
    await cekTemuan(page, {
      id: 'CC-T03',
      judul: 'Masa simpan Kebijakan Retensi menerima angka negatif / huruf tanpa pesan kesalahan',
      langkah: ['Kebijakan Retensi PDP → Tambah', 'Masa simpan = "-5", lalu "abc" → Simpan'],
      ekspektasi: 'Hanya angka ≥ 0 yang bisa diketik / ada pesan kesalahan pada Masa simpan',
      aktual: hasil.join('; '),
      cek: async () => expect(ditolakSemua).toBe(true),
      fokus: masa,
    });
    await p.batalForm('Close');
  });

  test('[Positif] CC-15 pilihan Entitas data = 5 entitas di daftar', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    const daftar = (await p.rows.locator('td:nth-child(2)').allInnerTexts()).map((x) => x.trim()).sort();
    await p.btnTambah.click();
    const f = page.locator(FORM);
    await f.getByRole('combobox', { name: 'Entitas data' }).click();
    await expect(page.getByRole('option').first()).toBeVisible();
    const opsi = (await page.getByRole('option').allInnerTexts()).map((x) => x.trim()).sort();
    await page.keyboard.press('Escape');
    expect(opsi).toEqual(daftar);
    await p.batalForm('Close');
  });
});

/*
 * AKSI Kebijakan Retensi: setiap entitas hanya boleh 1 kebijakan ("Entitas sudah ada sebelumnya.") dan kelima
 * kebijakan yang ada adalah data ASLI → tidak bisa membuat entri QA. Nonaktifkan / Hapus / Simpan Ubah TIDAK diuji
 * (akan mengubah kebijakan asli — aturan user). Yang diuji: tolak entitas ganda, Export, Ubah (dibuka lalu Batal).
 */
test.describe('Customer Care — aksi Kebijakan Retensi (tanpa mengubah kebijakan asli)', () => {
  const ENTITAS = ['Akun pelanggan', 'Booking & tiket', 'Dokumen permintaan', 'Pengajuan refund', 'Sesi & token login'];

  test('[Negatif] CC-16 Tambah kebijakan untuk entitas yang sudah ada (Aktivasi OFF) → "Entitas sudah ada sebelumnya.", jumlah tetap', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    const awal = await p.totalData();
    await p.btnTambah.click();
    const f = page.locator(FORM);
    await f.getByRole('combobox', { name: 'Entitas data' }).click();
    await page.getByRole('option', { name: 'Dokumen permintaan' }).click();
    await f.getByRole('combobox', { name: 'Aksi' }).click();
    await page.getByRole('option', { name: 'Lewati' }).click();
    await f.getByRole('textbox', { name: 'Data yang dipertahankan' }).fill('QA automation - tidak boleh tersimpan');
    await f.getByRole('textbox', { name: 'Masa simpan' }).fill('1825');
    await f.getByRole('switch', { name: 'Aktivasi' }).click();
    await expect(f.getByRole('switch', { name: 'Aktivasi' })).toHaveAttribute('aria-checked', 'false');
    await f.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(f.getByRole('alert').filter({ hasText: 'Entitas sudah ada sebelumnya.' })).toBeVisible({ timeout: 15_000 });
    await expect(f).toBeVisible();
    await p.batalForm('Close');
    await p.goto();
    expect(await p.totalData()).toBe(awal);
    await expect(p.rows.filter({ hasText: 'QA automation' })).toHaveCount(0);
  });

  test('[Positif] CC-17 Export Ke Excel → file .xlsx berisi kelima entitas', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    const dl = await p.exportExcel();
    expect(dl.suggestedFilename()).toMatch(/\.(xlsx|xls|csv)$/i);
    const isi = bacaTeksFile((await dl.path())!).replace(/&amp;/g, '&'); // isi xlsx = XML ("&" ditulis &amp;)
    for (const e of ENTITAS) expect(isi, e).toContain(e);
  });

  test('[Positif] CC-18 Ubah Data → form terisi sesuai baris (entitas, aksi, masa simpan, aktivasi); ditutup TANPA simpan, data tetap', async ({ page }) => {
    const p = new MasterDataPage(page, '/retention-policies', 'Kebijakan Retensi PDP');
    await p.goto();
    const r = p.rows.filter({ hasText: 'Dokumen permintaan' });
    const sebelum = (await r.innerText()).replace(/\s+/g, ' ').trim();
    await r.getByRole('button', { name: 'Buka menu' }).click();
    expect((await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim())).toEqual(['Ubah Data', 'Nonaktifkan', 'Hapus Data']);
    await p.menu.getByRole('menuitem', { name: 'Ubah Data' }).click();
    const f = page.locator(FORM);
    await expect(f).toBeVisible();
    await expect(f.getByRole('combobox', { name: 'Entitas data' })).toContainText('Dokumen permintaan');
    await expect(f.getByRole('combobox', { name: 'Aksi' })).toContainText('Lewati');
    await expect(f.getByRole('textbox', { name: 'Masa simpan' })).toHaveValue(/^1\.?825$/);
    await expect(f.getByRole('switch', { name: 'Aktivasi' })).toHaveAttribute('aria-checked', 'true');
    await f.getByRole('textbox', { name: 'Masa simpan' }).fill('1');
    await p.batalForm('Close'); // konfirmasi "Ya, Batalkan" → tidak disimpan
    await p.goto();
    expect((await p.rows.filter({ hasText: 'Dokumen permintaan' }).innerText()).replace(/\s+/g, ' ').trim()).toBe(sebelum);
  });
});

test.describe('Customer Care — Web Ferizy (Pusat Bantuan & Kontak)', () => {
  test('[Positif] CC-20 Pusat Bantuan tampil: pencarian, layanan mandiri, topik bantuan, hubungi kami', async ({ browser }) => {
    const { ctx, web } = await bukaWeb(browser);
    try {
      await web.goto(FERIZY + '/pusat-bantuan');
      await expect(web.getByRole('heading', { name: 'Ada yang bisa kami bantu?', level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(web.getByRole('searchbox', { name: 'Cari bantuan' })).toBeVisible();
      for (const r of ['Layanan mandiri', 'Topik bantuan', 'Hubungi kami']) await expect(web.getByRole('region', { name: r })).toBeVisible();
    } finally { await ctx.close(); }
  });

  test('[Positif] CC-21 semua link di Pusat Bantuan bisa dibuka (tidak 404 / error)', async ({ browser, playwright }) => {
    test.setTimeout(180_000);
    const { ctx, web } = await bukaWeb(browser);
    const rusak: string[] = [];
    try {
      await web.goto(FERIZY + '/pusat-bantuan');
      await expect(web.getByRole('region', { name: 'Topik bantuan' })).toBeVisible({ timeout: 30_000 });
      const links = [...new Set(await web.locator('main a[href]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href)))].filter((h) => h.startsWith('http') && h.includes(new URL(FERIZY).host));
      expect(links.length).toBeGreaterThan(5);
      const req = await playwright.request.newContext();
      for (const h of links) {
        const r = await req.get(h, { failOnStatusCode: false, timeout: 30_000 }).catch(() => null);
        if (!r || r.status() >= 400) rusak.push(`${h} → ${r?.status() ?? 'gagal'}`);
      }
      await req.dispose();
      await cekTemuan(web, {
        id: 'CC-T04',
        judul: 'Ada link di Pusat Bantuan yang rusak (404 / error)',
        langkah: ['Web Ferizy → Pusat Bantuan', 'Buka setiap link layanan mandiri / topik / dokumen'],
        ekspektasi: 'Semua link terbuka (status < 400)',
        aktual: rusak.join('; '),
        cek: async () => expect(rusak).toEqual([]),
      });
    } finally { await ctx.close(); }
  });

  test('[Negatif] CC-22 pencarian bantuan dengan kata acak → pesan "tidak ditemukan" (bukan halaman kosong)', async ({ browser }) => {
    const { ctx, web } = await bukaWeb(browser);
    try {
      await web.goto(FERIZY + '/pusat-bantuan');
      const s = web.getByRole('searchbox', { name: 'Cari bantuan' });
      await expect(s).toBeVisible({ timeout: 30_000 });
      await s.fill('zzqatidakada');
      await web.getByRole('button', { name: 'Cari', exact: true }).click();
      await web.waitForTimeout(3_000);
      await expect(web.locator('main').first()).toContainText(/tidak (ditemukan|ada)|belum ada|0 hasil|no result/i);
    } finally { await ctx.close(); }
  });

  test('[Temuan] CC-T05 halaman Kontak berisi data contoh & berbeda dengan kontak di Pusat Bantuan', async ({ browser }) => {
    const { ctx, web } = await bukaWeb(browser);
    try {
      await web.goto(FERIZY + '/pusat-bantuan');
      const hub = web.getByRole('region', { name: 'Hubungi kami' });
      await expect(hub).toBeVisible({ timeout: 30_000 });
      const pb = (await hub.innerText()).replace(/\s+/g, ' ');
      await web.goto(FERIZY + '/contact');
      const info = web.getByRole('complementary').filter({ hasText: 'Informasi Kontak' });
      await expect(info).toBeVisible({ timeout: 30_000 });
      const kontak = (await info.innerText()).replace(/\s+/g, ' ');
      const lokasi = (await web.getByRole('region', { name: 'Kunjungi kantor kami' }).innerText()).replace(/\s+/g, ' ');
      const contoh = [...`${kontak} ${lokasi}`.matchAll(/0812 3456 7890|halo@whitelabel\.co\.id|whitelabel|Jl\. Contoh No\. 123|Kota Anda|Provinsi 00000/g)].map((m) => m[0]);
      await cekTemuan(web, {
        id: 'CC-T05',
        judul: 'Halaman Kontak web masih berisi data contoh (telepon, email, alamat) dan tidak sama dengan Pusat Bantuan',
        langkah: ['Web Ferizy → Pusat Bantuan → bagian "Hubungi kami"', 'Web Ferizy → Kontak (/contact) → "Informasi Kontak" & "Kunjungi kantor kami"'],
        ekspektasi: `Data kontak resmi ASDP, sama dengan Pusat Bantuan (${pb.replace(/^Hubungi kami /, '').slice(0, 160)})`,
        aktual: `Kontak: ${[...new Set(contoh)].join(', ')}`,
        cek: async () => expect(contoh).toEqual([]),
        fokus: info,
      });
    } finally { await ctx.close(); }
  });

  test('[Negatif] CC-23 form Kontak: Nama, Email, Telepon, Pesan wajib & email "abc" tidak valid (dicek TANPA mengirim)', async ({ browser }) => {
    const { ctx, web } = await bukaWeb(browser);
    try {
      await web.goto(FERIZY + '/contact');
      const nama = web.getByRole('textbox', { name: 'Nama Lengkap' });
      await expect(nama).toBeVisible({ timeout: 30_000 });
      const email = web.getByRole('textbox', { name: /^Email/ });
      const telp = web.getByRole('textbox', { name: 'No. Telepon' });
      const pesan = web.getByRole('textbox', { name: 'Pesan' });
      const wajib = async (l: typeof nama) => l.evaluate((e) => (e as HTMLInputElement).required || e.getAttribute('aria-required') === 'true');
      const status = { nama: await wajib(nama), email: await wajib(email), telp: await wajib(telp), pesan: await wajib(pesan) };
      await email.fill('abc');
      const emailValid = await email.evaluate((e) => (e as HTMLInputElement).type === 'email' ? (e as HTMLInputElement).checkValidity() : null);
      await email.fill('');
      await cekTemuan(web, {
        id: 'CC-T06',
        judul: 'Form Kontak web tidak menandai kolom wajib / tidak memvalidasi format email di sisi form [perlu konfirmasi]',
        langkah: ['Web Ferizy → Kontak', 'Periksa kolom Nama, Email, No. Telepon, Pesan (tanpa menekan Kirim)', 'Isi Email "abc"'],
        ekspektasi: 'Kolom wajib ditandai (required) dan email "abc" dianggap tidak valid',
        aktual: `wajib: ${JSON.stringify(status)}; email "abc" valid menurut form: ${emailValid === null ? 'kolom bukan type=email' : emailValid}`,
        cek: async () => { expect(Object.values(status).every(Boolean)).toBe(true); expect(emailValid).toBe(false); },
        fokus: email,
      });
    } finally { await ctx.close(); }
  });
});
