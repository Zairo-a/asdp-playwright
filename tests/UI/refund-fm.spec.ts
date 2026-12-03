import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)

/**
 * REFUND (/refunds) & FORCE MAJEURE (/force-majeure) — READ-ONLY + validasi wizard (TIDAK mengajukan / menandai)
 * Mengajukan refund / menandai force majeure butuh booking LUNAS pelanggan → menggerakkan uang / membuat refund
 *   sungguhan. Di dev belum ada booking QA → aksi akhir = N/A sampai ada booking QA (modul Reservasi).
 * ID: RF-0x/1x, FM-0x/1x
 */

const main = (page: Page) => page.locator('main:not(:has(main))');
const dlg = (page: Page) => page.getByRole('dialog', { name: 'Ajukan Refund' });

test.describe('Refund — tampilan & validasi', () => {
  test('[Positif] RF-01 halaman tampil: kartu ringkasan (Belum lengkap, Di RMS, Pembayaran gagal, Nilai tiket, Dikembalikan), kolom, cari, filter', async ({ page }) => {
    await page.goto('/refunds');
    const m = main(page);
    await expect(m.getByRole('button', { name: 'Ajukan Refund' })).toBeVisible({ timeout: 40_000 });
    for (const k of ['Belum lengkap', 'Di RMS', 'Pembayaran gagal', 'Nilai tiket', 'Dikembalikan']) await expect(m.getByText(k, { exact: true }).first()).toBeVisible();
    const h = (await m.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Aksi');
    expect(h).toEqual(['No. Refund', 'Kode Booking', 'No. Tiket', 'Jenis', 'Rute & Jadwal', 'Nilai Tiket', 'Potongan', 'Dikembalikan', 'Media', 'Status', 'Diajukan']);
    await expect(m.getByRole('searchbox', { name: 'Cari refund' })).toBeVisible();
    await expect(m.getByRole('button', { name: 'Filter' })).toBeVisible();
  });

  test('[Negatif] RF-02 cari no. refund acak → 0 data, pesan "Belum ada pengajuan yang cocok."', async ({ page }) => {
    await page.goto('/refunds');
    const m = main(page);
    await expect(m.getByRole('searchbox', { name: 'Cari refund' })).toBeVisible({ timeout: 40_000 });
    await m.getByRole('searchbox', { name: 'Cari refund' }).fill('QAZZ' + Date.now());
    await expect(m.getByText('Belum ada pengajuan yang cocok.')).toBeVisible({ timeout: 15_000 });
  });

  test('[Negatif] RF-10 wizard Ajukan Refund: Jadwal & Kode booking terkunci sebelum Rute; Berikutnya terkunci tanpa tiket; kode booking tidak ada → tidak ditemukan (TIDAK diajukan)', async ({ page }) => {
    await page.goto('/refunds');
    const m = main(page);
    await m.getByRole('button', { name: 'Ajukan Refund' }).click({ timeout: 40_000 });
    const d = dlg(page);
    await expect(d).toBeVisible();
    await expect(d.getByRole('combobox', { name: 'Jadwal keberangkatan' })).toBeDisabled();
    await expect(d.getByRole('combobox', { name: 'Kode booking / No. tiket' })).toBeDisabled();
    await expect(d.getByRole('button', { name: 'Berikutnya' })).toBeDisabled();
    await expect(d.getByText(/1\/4 · 0 tiket dipilih/)).toBeVisible();
    await d.getByRole('combobox', { name: 'Rute' }).click();
    await page.getByRole('option', { name: /LMB-PGA/ }).first().click();
    // tanpa booking aktif, jadwal tetap terkunci dengan keterangan "tidak ada …" → itu perilaku benar
    const jadwal = d.getByRole('combobox', { name: 'Jadwal keberangkatan' });
    await expect.poll(async () => (await jadwal.isEnabled()) || /tidak ada/i.test(await jadwal.innerText()), { timeout: 15_000 }).toBe(true);
    console.log(`[INFO] RF-10 jadwal setelah rute: ${(await jadwal.isEnabled()) ? 'bisa dipilih' : await jadwal.innerText()}`);
    // Perbaikan 26 Nov: dulu jadwal tidak pernah dipilih → kolom kode booking tetap terkunci dan bagian
    // "kode booking tidak ada → tidak ditemukan" tidak pernah dijalankan, tapi test tetap lulus.
    test.skip(!(await jadwal.isEnabled()), `Blocked data: tidak ada jadwal LMB-PGA untuk refund ("${await jadwal.innerText()}")`);
    await jadwal.click();
    await page.getByRole('option').first().click();
    const kb = d.getByRole('combobox', { name: 'Kode booking / No. tiket' });
    await expect(kb, 'kode booking harus bisa diisi setelah rute & jadwal dipilih').toBeEnabled({ timeout: 15_000 });
    await kb.click();
    await page.keyboard.type('QAZZ000000');
    await d.getByRole('button', { name: 'Cari' }).click().catch(() => {});
    // Hanya di dialog / daftar pilihan kode booking — JANGAN tabel halaman di belakang ("Belum ada pengajuan yang cocok.")
    const pola = /tidak ditemukan|tidak ada|belum ada|no results/i;
    const cocok = d.getByText(pola).or(page.getByRole('listbox').getByText(pola)).or(page.locator('[cmdk-empty]')).first();
    await expect(cocok, 'kode booking yang tidak ada harus memberi pesan "tidak ditemukan"').toBeVisible({ timeout: 15_000 });
    console.log(`[INFO] RF-10 kode booking tidak ada: ${(await cocok.innerText()).replace(/\s+/g, ' ').trim()}`);
    await expect(d.getByRole('button', { name: 'Berikutnya' })).toBeDisabled();
    await d.getByRole('button', { name: 'Batal' }).click();
    const y = page.getByRole('button', { name: /^Ya, (Batalkan|tutup)$/i });
    if (await y.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) await y.click();
  });
});

test.describe('Force Majeure — tampilan & validasi (TIDAK menandai tiket)', () => {
  test('[Positif] FM-01 tab Tandai & Riwayat; teks "refund dibuat otomatis tanpa potongan"; Keberangkatan terkunci sebelum Rute; belum ada tiket dipilih', async ({ page }) => {
    await page.goto('/force-majeure');
    const m = main(page);
    await expect(m.getByRole('tab', { name: 'Tandai' })).toBeVisible({ timeout: 40_000 });
    await expect(m).toContainText('Pengajuan refund dibuat otomatis tanpa potongan');
    await expect(m.getByRole('combobox', { name: 'Keberangkatan' })).toBeDisabled();
    await expect(m.getByText('Belum ada tiket dipilih')).toBeVisible();
    await m.getByRole('combobox', { name: 'Rute' }).click();
    await page.getByRole('option', { name: /LMB-PGA/ }).first().click();
    const kb = m.getByRole('combobox', { name: 'Keberangkatan' });
    await expect.poll(async () => (await kb.isEnabled()) || /tidak ada/i.test(await kb.innerText()), { timeout: 15_000 }).toBe(true);
    console.log(`[INFO] FM-01 keberangkatan setelah rute: ${(await kb.isEnabled()) ? 'bisa dipilih' : await kb.innerText()}`);
    const tandai = m.getByRole('button', { name: /Tandai/ }).filter({ hasNotText: /^Tandai$/ });
    if (await tandai.count()) await expect(tandai.first(), 'tombol tandai terkunci tanpa tiket').toBeDisabled();
  });

  test('[Positif] FM-02 tab Riwayat menampilkan daftar penandaan (atau kosong) dengan kolom', async ({ page }) => {
    await page.goto('/force-majeure');
    const m = main(page);
    await m.getByRole('tab', { name: 'Riwayat' }).click({ timeout: 40_000 });
    await page.waitForTimeout(2_000);
    const h = (await m.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    console.log(`[INFO] FM-02 kolom Riwayat: ${h.join(' | ')} · baris: ${await m.locator('tbody tr').count()}`);
    expect(h.length).toBeGreaterThan(2);
  });
});
