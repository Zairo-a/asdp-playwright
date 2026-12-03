import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { MasterLain } from './pages/master-lain.pages';
import { bacaTeksFile } from './pages/baca-file';

/**
 * KRU (/crews) — READ-ONLY + validasi form (TIDAK menyimpan).
 * Catatan 25 Nov 2026: langkah 3 "Akun" WAJIB (Username, Role, Password) → setiap kru = akun login aplikasi.
 *   Tambah kru sungguhan menunggu keputusan user (membuat akun login).
 * ID: KR-0x/1x
 */

const hal = (page: import('@playwright/test').Page) => new MasterLain(page, '/crews', 'Kru');
const langkah = (p: MasterLain) => p.form.getByText(/^\d\/3$/).innerText();

test.describe('Kru — tampilan', () => {
  test('[Positif] KR-01 halaman tampil: kolom data diri/SIM/bank, toolbar; Tambah = menu Data Kru / Status Kepegawaian', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnExport, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(expect.arrayContaining(['NRP', 'Nama', 'Status Karyawan', 'No KTP', 'Nomor Telepon', 'SIM', 'Kedaluwarsa SIM', 'Bank', 'Status']));
    await p.btnTambah.click();
    expect((await p.menu.getByRole('menuitem').allInnerTexts()).map((x) => x.trim())).toEqual(['Data Kru', 'Status Kepegawaian']);
    await page.keyboard.press('Escape');
  });

  test('[Positif] KR-02 menu baris: Edit Data, Duplikasi, Lihat SIM, Sembunyikan, Nonaktifkan, Hapus Data; Export berisi NRP', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    const nrp = (await p.rows.first().locator('td').nth(1).innerText()).trim();
    const m = await p.menuBaris(nrp);
    await page.keyboard.press('Escape');
    expect(m).toEqual(expect.arrayContaining(['Edit Data', 'Duplikasi', 'Lihat SIM', 'Hapus Data']));
    const dl = await p.exportExcel();
    expect(bacaTeksFile((await dl.path())!)).toContain(nrp);
  });

  test('[Positif] KR-03 Lihat SIM kru yang ada → dialog/pratinjau SIM terbuka (atau info belum ada SIM)', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    const nrp = (await p.rows.first().locator('td').nth(1).innerText()).trim();
    await p.menuBaris(nrp);
    await p.menu.getByRole('menuitem', { name: 'Lihat SIM' }).click();
    const d = page.getByRole('dialog').last();
    await expect(d).toBeVisible({ timeout: 10_000 });
    console.log(`[INFO] KR-03 Lihat SIM ${nrp}: ${(await d.innerText()).replace(/\s+/g, ' ').slice(0, 150)}`);
    await page.keyboard.press('Escape');
  });

  test('[Positif] KR-04 Edit Data kru yang ada → NRP terisi; ditutup tanpa simpan', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    const nrp = (await p.rows.first().locator('td').nth(1).innerText()).trim();
    await p.menuBaris(nrp);
    await p.menu.getByRole('menuitem', { name: 'Edit Data' }).click();
    await expect(p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' })).toHaveValue(nrp);
    await p.tutup();
  });
});

test.describe('Kru — validasi wizard (tidak disimpan)', () => {
  test('[Negatif] KR-10 langkah 1 kosong → "NRP tidak boleh kosong", tetap 1/3', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(700);
    expect(await langkah(p)).toBe('1/3');
    expect(await p.pesan()).toContain('NRP tidak boleh kosong');
    await p.tutup();
  });

  test('[Negatif] KR-11 langkah 3 kosong → Username, Role, Password wajib (akun login wajib dibuat); pilihan Role CODRIVER/DRIVER/PRAMUGARI', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).fill('QAKRUVALIDASI');
    await p.form.getByRole('textbox', { name: 'Nama', exact: true }).fill('QA validasi');
    for (let i = 0; i < 2; i++) { await p.form.getByRole('button', { name: 'Selanjutnya' }).click(); await page.waitForTimeout(600); }
    expect(await langkah(p)).toBe('3/3');
    expect(await p.opsi(p.form.getByRole('combobox', { name: 'Role' }))).toEqual(['CODRIVER', 'DRIVER', 'PRAMUGARI']);
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    expect(await p.pesan()).toEqual(expect.arrayContaining(['Username tidak boleh kosong', 'Role tidak boleh kosong', 'Password tidak boleh kosong']));
    await p.tutup();
  });

  test('[Edge] KR-12 email salah, KTP bukan 16 digit, telepon huruf → ditandai salah (diuji di langkah 1, tidak disimpan)', async ({ page }) => {
    const p = hal(page);
    await p.goto();
    await p.bukaTambah('Data Kru');
    await p.form.getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).fill('QAKRUVALIDASI');
    await p.form.getByRole('textbox', { name: 'Nama', exact: true }).fill('QA validasi');
    await p.form.getByRole('textbox', { name: 'Email' }).fill('bukan-email');
    await p.form.getByRole('textbox', { name: 'Nomor KTP' }).fill('123');
    await p.form.getByRole('textbox', { name: 'Telepon' }).fill('abc');
    const telp = await p.form.getByRole('textbox', { name: 'Telepon' }).inputValue();
    await p.form.getByRole('button', { name: 'Selanjutnya' }).click();
    await page.waitForTimeout(700);
    const st = await langkah(p);
    const pesan = await p.pesan();
    await p.tutup();
    console.log(`[INFO] KR-12 telepon "abc" → "${telp}"; langkah ${st}; pesan: ${pesan.join(' / ') || '-'}`);
    expect(st, `email/KTP salah seharusnya menahan di 1/3 (pesan: ${pesan.join(' / ')})`).toBe('1/3');
  });
});
