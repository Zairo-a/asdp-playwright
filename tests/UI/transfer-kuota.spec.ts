import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { TransferPage, STATUS_TRF, barisTransferAPI } from './pages/kuota.pages';
import { hariDepan } from './pages/aturan-harga.pages';
import { cekTemuan } from './pages/kapasitas.pages';
import { buktiTC } from './pages/bukti-tc';

/**
 * FKM — TRANSFER KUOTA ANTAR CHANNEL (/capacity-transfers) — READ-ONLY
 * Form "Ajukan Transfer Kuota" diisi lalu DITUTUP; hanya "Periksa kebijakan" (cek, tidak mengajukan).
 * ID: TF-0x (daftar/detail), TF-1x (form), TF-T0x (temuan)
 */

const RUTE = /LMB-PGA/;
const JADWAL = /LMB-PGA-1015/;
const TGL = hariDepan(20);

test.describe('Transfer Kuota — daftar & detail', () => {
  test('[Positif] TF-01 halaman tampil: Ajukan Transfer, cari, filter, 6 kotak status, kolom', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    for (const b of [t.btnAjukan, t.cari, t.main.getByRole('button', { name: 'Filter', exact: true })]) await expect(b).toBeVisible();
    for (const s of STATUS_TRF) await expect(t.tabStatus(s)).toBeVisible();
    const h = (await t.tabel.locator('thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    expect(h).toEqual(['ID Transfer', 'Keberangkatan', 'Item transfer · asal → tujuan', 'Alasan', 'Pemohon', 'Status']);
  });

  test('[Positif] TF-02 jumlah di 6 kotak status = jumlah data (API) per status', async ({ page, request }) => {
    const t = new TransferPage(page);
    await t.goto();
    const rows = await barisTransferAPI(request);
    const total = (await Promise.all(STATUS_TRF.map((s) => t.angka(s)))).reduce((a, b) => a + b, 0);
    expect(total, 'jumlah semua kotak status').toBe(rows.length);
  });

  test('[Positif] TF-03 klik kotak "Kedaluwarsa" → URL status=expired, semua baris Kedaluwarsa, jumlah = angka kotak', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    const n = await t.angka('Kedaluwarsa');
    await t.tabStatus('Kedaluwarsa').click();
    await expect(page).toHaveURL(/status=expired/);
    await page.waitForTimeout(1_500);
    if (n === 0) return;
    await expect(t.rows).toHaveCount(n);
    for (const s of await t.rows.locator('td:last-child').allInnerTexts()) expect(s.trim()).toBe('Kedaluwarsa');
  });

  test('[Positif] TF-04 cari ID transfer → hanya baris itu; [Negatif] kata acak → tidak ada baris', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    const id = (await t.rows.first().getByRole('link').first().innerText()).trim();
    await t.cari.fill(id);
    await page.waitForTimeout(2_000);
    await expect(t.rows.filter({ hasText: 'TRF-' })).toHaveCount(1);
    await expect(t.rows.first()).toContainText(id);
    await t.cari.fill('ZZQATIDAKADA');
    await page.waitForTimeout(2_000);
    await expect(t.rows.filter({ hasText: 'TRF-' })).toHaveCount(0);
  });

  test('[Positif] TF-05 klik ID → detail: Ringkasan, Dampak ke alokasi, Audit log, Alur approval, link kembali', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    const link = t.rows.first().getByRole('link').first();
    const id = (await link.innerText()).trim();
    await link.click();
    await expect(page).toHaveURL(/\/capacity-transfers\/\d+$/);
    await expect(page.getByRole('heading', { name: id, level: 1 })).toBeVisible({ timeout: 30_000 });
    for (const h of ['Ringkasan pengajuan', 'Dampak ke alokasi', 'Audit log', 'Alur approval']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
    await page.getByRole('link', { name: 'Kembali ke daftar pengajuan' }).click();
    await expect(page).toHaveURL(/\/capacity-transfers$/);
  });

  test('[Negatif] TF-06 buka detail ID yang tidak ada (/capacity-transfers/999999) → pesan tidak ditemukan, bukan crash', async ({ page }) => {
    await page.goto('/capacity-transfers/999999');
    await page.waitForTimeout(3_000);
    const crash = await page.getByRole('heading', { name: /This page couldn.t load/ }).isVisible();
    const teks = (await page.locator('main:not(:has(main))').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    await cekTemuan(page, {
      id: 'TF-T01',
      judul: 'Detail transfer yang tidak ada menampilkan halaman crash / kosong tanpa pesan',
      langkah: ['Buka /capacity-transfers/999999'],
      ekspektasi: 'Pesan "tidak ditemukan" + link kembali ke daftar',
      aktual: crash ? 'Halaman crash "This page couldn’t load"' : `Isi halaman: "${teks}"`,
      cek: async () => { expect(crash).toBe(false); expect(teks).toMatch(/tidak ditemukan|not found|tidak ada/i); },
    });
  });
});

test.describe('Transfer Kuota — form Ajukan (TANPA mengajukan)', () => {
  test('[Negatif] TF-10 Ajukan form kosong → tanggal, jadwal, kelas, dari, ke, jumlah, alasan wajib', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await expect(t.jadwal).toBeDisabled();
    await t.fBtn('Ajukan').click();
    await expect.poll(() => t.pesan()).toEqual(expect.arrayContaining([
      'Tanggal wajib dipilih', 'Jadwal wajib dipilih', 'Kelas atau golongan wajib diisi', 'Pilih kelompok asal', 'Pilih kelompok tujuan', 'Jumlah harus bilangan bulat lebih dari 0', 'Alasan wajib diisi',
    ]));
    await t.tutup();
  });

  test('[Negatif] TF-11 kalender: tanggal kemarin nonaktif ("Hari ini dan seterusnya")', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    expect(await t.tanggalNonaktif('Tanggal berangkat', hariDepan(-1))).toBe(true);
    await t.tutup();
  });

  test('[Positif] TF-12 pilih tanggal + jadwal → "Sisa bebas" tampil untuk Retail, Mitra, Korporasi, Blok, SKPT', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    const sisa = await t.sisaBebas();
    expect(Object.keys(sisa)).toEqual(['Retail', 'Mitra', 'Korporasi', 'Blok', 'SKPT']);
    await t.tutup();
  });

  test('[Negatif] TF-13 jumlah melebihi sisa (9999) → Periksa kebijakan: "Sisa Retail tidak mencukupi"', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    await t.pilihOpsi(t.kelas, /REGULER|./);
    await t.pilihOpsi(t.dari, 'Retail');
    await t.pilihOpsi(t.ke, 'Mitra');
    await t.jumlah.fill('9999');
    await t.alasan.fill('QA cek (tidak diajukan)');
    await t.btnPeriksa.click();
    const st = t.form.getByRole('status');
    await expect(st).toContainText('Kebijakan tidak terpenuhi', { timeout: 15_000 });
    await expect(st).toContainText(/Sisa Retail tidak mencukupi: diminta 9\.999/);
    await buktiTC(page, 'TC-FKM-08-02');
    await t.jumlah.fill('1');
    await t.btnPeriksa.click();
    await expect(st).toContainText('Kebijakan terpenuhi', { timeout: 15_000 });
    await expect(st).toContainText(/level approval/);
    await t.tutup();
  });

  test('[Negatif] TF-14 Dari = Ke (Retail → Retail) → seharusnya tidak bisa / ditolak', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    await t.pilihOpsi(t.kelas, /REGULER|./);
    await t.pilihOpsi(t.dari, 'Retail');
    const opsiKe = await t.opsi(t.ke);
    let hasil = 'Retail tidak ada di pilihan "Ke"';
    let ditolak = !opsiKe.includes('Retail');
    if (!ditolak) {
      await t.pilihOpsi(t.ke, 'Retail');
      await t.jumlah.fill('1');
      await t.alasan.fill('QA cek (tidak diajukan)');
      await t.btnPeriksa.click();
      await page.waitForTimeout(2_500);
      const st = (await t.form.getByRole('status').innerText({ timeout: 8_000 }).catch(() => '')).replace(/\s+/g, ' ');
      const pesan = await t.pesan();
      ditolak = /tidak terpenuhi|tidak diperbolehkan|sama/i.test(st) || pesan.some((p) => /sama|berbeda/i.test(p));
      hasil = `Periksa kebijakan: "${st || '(tidak ada)'}"; pesan form: ${pesan.join(' / ') || '(tidak ada)'}`;
    }
    await cekTemuan(page, {
      id: 'TF-T02',
      judul: 'Transfer dengan kelompok asal = tujuan (Retail → Retail) tidak dicegah',
      langkah: ['Transfer Kuota → Ajukan Transfer → pilih tanggal & jadwal', 'Item: Dari Retail, Ke Retail, Jumlah 1', 'Periksa kebijakan'],
      ekspektasi: '"Ke" tidak menawarkan kelompok yang sama, atau ditolak dengan pesan jelas',
      aktual: hasil,
      cek: async () => expect(ditolak).toBe(true),
      fokus: t.ke,
    });
    await t.tutup();
  });

  test('[Edge] TF-15 Jumlah "1,5" / "-5" / "0" → "Jumlah harus bilangan bulat lebih dari 0"', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    for (const v of ['1,5', '-5', '0']) {
      await t.jumlah.fill(v);
      await t.fBtn('Ajukan').click();
      await expect.poll(() => t.pesan(), { message: `jumlah ${v}` }).toContain('Jumlah harus bilangan bulat lebih dari 0');
    }
    await t.tutup();
  });

  test('[Edge] TF-16 Alasan 300 karakter → dibatasi 255 (penghitung "255 / 255")', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.alasan.fill('y'.repeat(300));
    expect((await t.alasan.inputValue()).length).toBe(255);
    await expect(t.form.getByText('255 / 255')).toBeVisible();
    await t.tutup();
  });

  test('[Positif] TF-17 Tambah item → 2 baris item & "Hapus item" aktif; Hapus item → kembali 1', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    const hapus = t.form.getByRole('button', { name: 'Hapus item' });
    await expect(hapus).toHaveCount(1);
    await expect(hapus).toBeDisabled();
    await t.fBtn('Tambah item').click();
    await expect(hapus).toHaveCount(2);
    await expect(hapus.first()).toBeEnabled();
    await hapus.last().click();
    await expect(hapus).toHaveCount(1);
    await t.tutup();
  });

  test('[Edge] TF-18 maksimal 50 item → setelah 50, "Tambah item" nonaktif / tidak menambah', async ({ page }) => {
    test.setTimeout(180_000);
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    const tambah = t.fBtn('Tambah item');
    for (let i = 1; i < 50 && (await tambah.isEnabled()); i++) await tambah.click();
    const hapus = t.form.getByRole('button', { name: 'Hapus item' });
    await expect(hapus).toHaveCount(50);
    if (await tambah.isEnabled()) await tambah.click();
    await expect(hapus).toHaveCount(50);
    await t.tutup();
  });

  test('[Positif] TF-19 Jenis "Kendaraan" → pilihan berganti ke golongan kendaraan', async ({ page }) => {
    const t = new TransferPage(page);
    await t.goto();
    await t.bukaAjukan();
    await t.pilihKeberangkatan(TGL, RUTE, JADWAL);
    await t.pilihOpsi(t.jenis, 'Kendaraan');
    const o = await t.opsi(t.kelas);
    expect(o.join(' | ')).toMatch(/Mobil Penumpang|Sepeda Motor|Truk/);
    expect(o.join(' | ')).not.toContain('REGULER');
    await t.tutup();
  });
});
