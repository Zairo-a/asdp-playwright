import { test, expect, type Page } from '@playwright/test';
import { PajakPage, KomponenPage, GrupKomponenPage, bersihkanTarifQA, barisTarifAPI, unik } from './pages/tarif-komponen.pages';
import { AturanHargaPage, hariDepan } from './pages/aturan-harga.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * TARIF FASE 2 — UJI AKSI PAJAK, KOMPONEN, GRUP (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 * Data uji (SEMUA dihapus lagi di afterAll; sisa run gagal dibersihkan di beforeAll):
 *   pajak  QAPJ<5 digit>  negara Antarctica, "Dicatat saja" 5%  (tidak menambah harga tiket)
 *   komponen QA_KM<5>_A / _B  jenis Lainnya, Rp 0, per transaksi, COA 9999999
 *   grup   QA_GR<5>  berisi kedua komponen QA
 * Tidak ada yang dipakai Price Plan (menu Price Plan masih "coming soon") → harga tiket tidak berubah.
 * Aturan Harga hanya DIBUKA (langkah 2) untuk melihat pilihan komponen, tidak diajukan.
 * ID: PJ-1x/2x/3x, KM-1x/2x/3x, GR-1x/2x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const U = unik();
const PJ = `QAPJ${U}`;
const PJ_NAMA = `QA Pajak ${U}`;
const KM_A = `QA_KM${U}_A`;
const KM_B = `QA_KM${U}_B`;
const GR = `QA_GR${U}`;
const BERLAKU = new Date();
let pjOk = false;
let kmOk = false;
let grOk = false;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    let sisa = 0;
    for (const aw of ['QAPJ', 'QA_KM', 'QA_GR']) sisa += await bersihkanTarifQA(req, aw);
    if (sisa) console.log(`[PERINGATAN] ${sisa} data uji tarif QA belum terhapus`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

const opsiPajak = (nama: string) => new RegExp(`^${nama} \\(`);

/* ================================================================== */
test.describe('Pajak — negatif & aksi', () => {
  test('[Negatif] PJ-10 Simpan form kosong → pesan wajib (Negara, Kode, Nama, Tarif, Berlaku dari); tidak tersimpan', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    const pesan = await p.pesan();
    const konf = await p.konfirmasi.isVisible();
    await p.tutup();
    expect(konf, 'form kosong tidak boleh sampai konfirmasi simpan').toBe(false);
    expect(pesan.length, `pesan: ${pesan.join(' / ')}`).toBeGreaterThanOrEqual(3);
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });

  test('[Negatif] PJ-11 Tarif awal -1 / 101 / "abc" ditolak (0–100)', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ negara: 'Antarctica', kode: PJ + 'X', nama: 'QA tarif salah', perlakuan: 'Dicatat saja', dari: BERLAKU });
    const hasil: string[] = [];
    for (const v of ['-1', '101', 'abc']) {
      await p.tarif.fill(v);
      const nilai = await p.tarif.inputValue();
      await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await page.waitForTimeout(800);
      const konf = await p.konfirmasi.isVisible();
      if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
      hasil.push(`"${v}" → kolom "${nilai}", ${konf ? 'LOLOS ke konfirmasi simpan' : `ditolak: ${(await p.pesan()).join(' / ')}`}`);
    }
    await p.tutup();
    await cekTemuan(page, {
      id: 'PJ-T01',
      judul: 'Tarif pajak di luar 0–100 / bukan angka tidak ditolak',
      langkah: ['Pajak → Tambah → isi lengkap', 'Tarif awal = -1, lalu 101, lalu "abc" → Simpan'],
      ekspektasi: 'Ditolak dengan pesan "0 sampai 100" (tidak sampai konfirmasi simpan)',
      aktual: hasil.join('; '),
      cek: async () => { for (const h of hasil) expect(h).not.toContain('LOLOS'); },
    });
    expect((await barisTarifAPI(page.request, 'taxes', PJ + 'X')).length, 'tidak ada yang tersimpan').toBe(0);
  });

  // 1 Des 2026 — edge: batas bawah & atas yang SAH (0 dan 100) harus diterima (pasangan PJ-11 yang menolak -1 / 101)
  test('[Edge] PJ-13 Tarif awal tepat 0% dan 100% (batas) → tersimpan: 0,00% & 100,00%', async ({ page }) => {
    const p = new PajakPage(page);
    for (const [akhiran, tarif, tampil] of [['A', '0', '0,00%'], ['B', '100', '100,00%']] as const) {
      await p.goto();
      await p.bukaTambah();
      await p.isi({ negara: 'Antarctica', kode: PJ + akhiran, nama: `QA Pajak batas ${tarif}%`, perlakuan: 'Dicatat saja', tarif, dari: BERLAKU });
      expect(await p.simpan(), `tarif ${tarif}% harus diterima`).toMatch(/berhasil/i);
      await p.goto({ search: PJ + akhiran });
      await expect(p.barisKode(PJ + akhiran), `tarif ${tarif}% tampil ${tampil}`).toContainText(tampil);
    }
  });

  test('[Positif] PJ-20 Tambah pajak QA (Antarctica, Dicatat saja, 5%, berlaku hari ini) → baris: 5,00%, ATA, v1, Aktif', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ negara: 'Antarctica', kode: PJ, nama: PJ_NAMA, perlakuan: 'Dicatat saja', tarif: '5', dari: BERLAKU });
    expect(await p.simpan()).toMatch(/berhasil/i);
    pjOk = true;
    await p.goto({ search: PJ });
    const r = p.barisKode(PJ);
    await expect(r).toContainText('5,00%');
    await expect(r).toContainText('Dicatat saja');
    await expect(r).toContainText('ATA');
    await expect(r).toContainText(/v1 sejak/);
    await expect(r).toContainText('Aktif');
  });

  test('[Negatif] PJ-12 kode pajak yang sudah dipakai → ditolak, tidak ada data ganda', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new PajakPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ negara: 'Antarctica', kode: PJ, nama: 'QA dup', perlakuan: 'Dicatat saja', tarif: '1', dari: BERLAKU });
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await barisTarifAPI(page.request, 'taxes', PJ)).filter((x) => x.code === PJ)).toHaveLength(1);
  });

  test('[Positif] PJ-21 Ubah nama pajak → tersimpan; kode tetap terkunci', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new PajakPage(page);
    await p.goto({ search: PJ });
    await p.bukaUbah(PJ);
    await expect(p.kode).toBeDisabled();
    await p.nama.fill(PJ_NAMA + ' diubah');
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: PJ });
    await expect(p.barisKode(PJ)).toContainText(PJ_NAMA + ' diubah');
    await p.bukaUbah(PJ);
    await p.nama.fill(PJ_NAMA);
    expect(await p.simpan()).toMatch(/berhasil/i);
  });

  test('[Positif] PJ-22..24 Versi tarif baru 7% H+30 → "Terjadwal" (Ubah/Batalkan); Ubah jadi 8%; Batalkan → versi hilang/dibatalkan, tarif berlaku tetap 5%', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new PajakPage(page);
    await p.goto({ search: PJ });
    await p.bukaUbah(PJ);
    await p.form.getByRole('button', { name: '+ Versi tarif baru' }).click();
    const v = page.getByRole('dialog', { name: 'Versi Tarif Baru' });
    await expect(v).toBeVisible();
    await expect(v).toContainText('Paling cepat besok');
    await v.getByRole('textbox', { name: 'Tarif (%)' }).fill('7');
    await p.pilihTanggal(v.getByRole('button', { name: 'Berlaku dari' }), hariDepan(30));
    await v.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
    await expect(v).toBeHidden({ timeout: 15_000 });
    const v2 = p.tabelVersi.getByRole('row', { name: /^v2 / });
    await expect(v2).toContainText('7,00%', { timeout: 15_000 });
    await expect(v2).toContainText('Terjadwal');
    await expect(v2.getByRole('button', { name: 'Ubah' })).toBeVisible();
    await expect(v2.getByRole('button', { name: 'Batalkan' })).toBeVisible();
    // Ubah versi terjadwal
    await v2.getByRole('button', { name: 'Ubah' }).click();
    const vu = page.getByRole('dialog').filter({ has: page.getByRole('textbox', { name: 'Tarif (%)' }) }).last();
    await vu.getByRole('textbox', { name: 'Tarif (%)' }).fill('8');
    await vu.getByRole('button', { name: 'Simpan', exact: true }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
    await expect(v2).toContainText('8,00%', { timeout: 15_000 });
    // Batalkan versi terjadwal
    await v2.getByRole('button', { name: 'Batalkan' }).click();
    if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      const area = p.konfirmasi.getByRole('textbox');
      if (await area.count()) await area.first().fill('QA automation');
      await p.konfirmasi.getByRole('button', { name: /^(Batalkan.*|Ya.*)$/ }).last().click();
    }
    await expect.poll(async () => (await v2.count()) === 0 || /Dibatalkan/.test(await v2.innerText()), { timeout: 15_000 }).toBe(true);
    await p.tutup();
    await p.goto({ search: PJ });
    await expect(p.barisKode(PJ)).toContainText('5,00%');
    await expect(p.barisKode(PJ)).not.toContainText('terjadwal');
  });

  test('[Negatif] PJ-25 Versi tarif baru dengan tanggal hari ini (bukan masa depan) → tidak bisa dipilih / ditolak', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new PajakPage(page);
    await p.goto({ search: PJ });
    await p.bukaUbah(PJ);
    await p.form.getByRole('button', { name: '+ Versi tarif baru' }).click();
    const v = page.getByRole('dialog', { name: 'Versi Tarif Baru' });
    await v.getByRole('textbox', { name: 'Tarif (%)' }).fill('9');
    await v.getByRole('button', { name: 'Berlaku dari' }).click();
    const pop = p.popover.last();
    const hariIni = pop.getByRole('button', { name: /^Hari ini, / });
    const nonaktif = await hariIni.isDisabled();
    if (!nonaktif) await hariIni.click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    let lolos = false;
    if (!nonaktif) {
      await v.getByRole('button', { name: 'Simpan', exact: true }).click();
      if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*)$/ }).last().click();
      await page.waitForTimeout(2_000);
      lolos = !(await v.isVisible());
    }
    if (await v.isVisible()) await v.getByRole('button', { name: 'Batal' }).click().catch(() => {});
    await p.tutup().catch(() => {});
    expect(nonaktif || !lolos, 'versi berlaku hari ini harus ditolak ("Paling cepat besok")').toBe(true);
  });

  test('[Dampak] PJ-30 pajak QA (Aktif) muncul di pilihan pajak form Komponen; Nonaktifkan → hilang; Aktifkan → muncul lagi', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new PajakPage(page);
    const k = new KomponenPage(page);
    const diKomponen = async () => {
      await k.goto();
      await k.bukaTambah();
      const o = await k.opsi(await k.barisPajakBaru());
      await k.tutup();
      console.log('[INFO] PJ-30 opsi pajak: ' + o.join(' | '));
      return o.some((x) => x.startsWith(PJ_NAMA + ' ('));
    };
    expect(await diKomponen(), 'Aktif → ada').toBe(true);
    await p.goto({ search: PJ });
    expect((await p.aksiBaris(PJ, 'Nonaktifkan')).toast).toMatch(/berhasil|nonaktif/i);
    await p.goto({ search: PJ });
    await expect(p.barisKode(PJ)).toContainText('Nonaktif');
    expect(await diKomponen(), 'Nonaktif → hilang').toBe(false);
    await p.goto({ search: PJ });
    expect((await p.aksiBaris(PJ, 'Aktifkan')).toast).toMatch(/berhasil|aktif/i);
    expect(await diKomponen(), 'Aktif lagi → ada').toBe(true);
  });
});

/* ================================================================== */
test.describe('Komponen — negatif & aksi', () => {
  test('[Negatif] KM-10 Simpan form kosong → "Kode wajib diisi" dll; tidak tersimpan', async ({ page }) => {
    const p = new KomponenPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    const pesan = await p.pesan();
    const konf = await p.konfirmasi.isVisible();
    await p.tutup();
    expect(konf).toBe(false);
    expect(pesan).toContain('Kode wajib diisi');
    expect(pesan.length, pesan.join(' / ')).toBeGreaterThanOrEqual(3);
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });

  test('[Negatif/Edge] KM-11 kode huruf kecil/berspasi & persen 150 / nilai -5 → ditolak atau dinormalkan', async ({ page }) => {
    const p = new KomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill('qa km spasi');
    const kodeTampil = await p.kode.inputValue();
    await p.isi({ nama: 'QA salah', jenis: 'Lainnya', satuan: '%', nilai: '150', per: /^Transaksi/, coa: '9999999', segmen: 'Lain-lain' });
    const hasil: string[] = [`kode "qa km spasi" → "${kodeTampil}"`];
    for (const [sat, v] of [['%', '150'], ['Rp', '-5']] as const) {
      await p.pilihOpsi(p.satuan, sat);
      await p.nilai.fill(v);
      const nilai = await p.nilai.inputValue();
      await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await page.waitForTimeout(800);
      const konf = await p.konfirmasi.isVisible();
      if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
      hasil.push(`${sat} ${v} → kolom "${nilai}", ${konf ? 'LOLOS ke konfirmasi simpan' : `ditolak: ${(await p.pesan()).join(' / ')}`}`);
    }
    await p.tutup();
    console.log(`[INFO] KM-11 ${hasil.join(' · ')}`);
    await cekTemuan(page, {
      id: 'KM-T01',
      judul: 'Komponen menerima kode tidak sesuai format / persen > 100 / nilai negatif',
      langkah: ['Komponen Tarif & COA → Tambah', 'Kode "qa km spasi"; Nilai 150 %; lalu Nilai -5 Rp → Simpan'],
      ekspektasi: 'Kode hanya huruf besar & garis bawah; % maks 100; nilai tidak boleh negatif',
      aktual: hasil.join('; '),
      cek: async () => {
        expect(hasil.slice(1).join(' ')).not.toContain('LOLOS');
      },
    });
    expect((await barisTarifAPI(page.request, 'components', 'QA salah')).length).toBe(0);
  });

  test('[Positif] KM-20 Tambah 2 komponen QA (Lainnya, Rp 0, per transaksi, pajak QA) → baris: Lainnya, Tetap, pajak QA (dicatat), COA, Lain-lain', async ({ page }) => {
    test.skip(!pjOk, 'PJ-20 gagal');
    const p = new KomponenPage(page);
    for (const kode of [KM_A, KM_B]) {
      await p.goto();
      await p.bukaTambah();
      await p.isi({ kode, nama: `QA Komponen ${kode}`, jenis: 'Lainnya', satuan: 'Rp', nilai: '0', per: /^Transaksi/, pajak: [opsiPajak(PJ_NAMA)], coa: '9999999', segmen: 'Lain-lain' });
      await expect(p.form).toContainText('Pajak dicatat saja, tanpa penerapan.');
      expect(await p.simpan()).toMatch(/berhasil/i);
    }
    kmOk = true;
    await p.goto({ search: `QA_KM${U}` });
    expect(await p.totalData()).toBe(2);
    const r = p.barisKode(KM_A);
    await expect(r).toContainText('Lainnya');
    await expect(r).toContainText('Tetap');
    await expect(r).toContainText(PJ_NAMA);
    await expect(r).toContainText('9999999');
    await expect(r).toContainText('Lain-lain');
  });

  test('[Negatif] KM-12 kode komponen yang sudah dipakai → ditolak; pajak yang sama tidak bisa dipilih 2×', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const p = new KomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ kode: KM_A, nama: 'QA dup', jenis: 'Lainnya', nilai: '0', per: /^Transaksi/, pajak: [opsiPajak(PJ_NAMA)], coa: '9999999', segmen: 'Lain-lain' });
    const opsi2 = await p.opsi(await p.barisPajakBaru());
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await barisTarifAPI(page.request, 'components', KM_A)).filter((x) => x.code === KM_A)).toHaveLength(1);
    await cekTemuan(page, {
      id: 'KM-T02',
      judul: 'Pajak yang sudah dipasang masih ditawarkan lagi di baris pajak berikutnya (bisa dobel)',
      langkah: ['Komponen → Tambah → Tambah pajak: pilih pajak QA', 'Tambah pajak lagi → buka pilihan'],
      ekspektasi: 'Pajak yang sudah dipilih tidak muncul lagi (seperti pilihan komponen di Grup)',
      aktual: `Pilihan baris ke-2: ${opsi2.join(' | ')}`,
      cek: async () => expect(opsi2.some((x) => x.startsWith(PJ_NAMA + ' ('))).toBe(false),
    });
  });

  test('[Positif] KM-21 Ubah komponen A: nilai 10 %, Bisa didiskon ON, pajak QA dihapus → tersimpan & tampil di daftar', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const p = new KomponenPage(page);
    await p.goto({ search: KM_A });
    await p.bukaUbah(KM_A);
    await expect(p.kode).toBeDisabled();
    await p.pilihOpsi(p.satuan, '%');
    await p.nilai.fill('10');
    await p.diskon.click();
    await expect(p.diskon).toHaveAttribute('aria-checked', 'true');
    await p.form.getByRole('button', { name: 'Hapus baris pajak' }).first().click();
    await expect(p.barisPajak).toHaveCount(0);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: KM_A });
    const r = p.barisKode(KM_A);
    await expect(r).toContainText(/Persen dari tarif dasar \(10%\)/);
    await expect(r).not.toContainText(PJ_NAMA);
    const api = (await barisTarifAPI(page.request, 'components', KM_A)).find((x) => x.code === KM_A);
    expect(api?.is_discountable).toBeTruthy();
  });

  test('[Dampak] KM-30 komponen QA (Aktif) muncul di pilihan Grup Komponen & di langkah 2 Aturan Harga; Nonaktifkan B → hilang dari keduanya', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const nama = (k: string) => `QA Komponen ${k}`;
    const g = new GrupKomponenPage(page);
    const diGrup = async () => {
      await g.goto();
      await g.bukaTambah();
      await g.form.getByRole('button', { name: 'Tambah komponen' }).click();
      const o = await g.opsi(g.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }));
      await g.tutup();
      return o;
    };
    const diAturan = async () => {
      const a = new AturanHargaPage(page);
      await a.goto();
      await a.bukaTambah();
      await a.isiLangkah1({ kode: 'QA_DYN_Z', nama: 'QA tidak diajukan', dari: hariDepan(1) });
      await a.berikutnya();
      const t = (await a.form.innerText()).replace(/\s+/g, ' ');
      await a.tutup();
      return t;
    };
    const g1 = await diGrup();
    expect(g1).toEqual(expect.arrayContaining([nama(KM_A), nama(KM_B)]));
    const a1 = await diAturan();
    const k = new KomponenPage(page);
    await k.goto({ search: KM_B });
    expect((await k.aksiBaris(KM_B, 'Nonaktifkan')).toast).toMatch(/berhasil|nonaktif/i);
    const g2 = await diGrup();
    const a2 = await diAturan();
    await k.goto({ search: KM_B });
    expect((await k.aksiBaris(KM_B, 'Aktifkan')).toast).toMatch(/berhasil|aktif/i);
    expect(g2, 'nonaktif → tidak ada di Grup').not.toContain(nama(KM_B));
    await cekTemuan(page, {
      id: 'KM-T03',
      judul: 'Komponen baru tidak muncul / komponen nonaktif masih muncul di langkah 2 Aturan Harga',
      langkah: ['Komponen: tambah QA (Aktif) → Aturan Harga → Tambah aturan → langkah 2', 'Nonaktifkan komponen → cek lagi'],
      ekspektasi: 'Komponen Aktif muncul sebagai pilihan komponen; Nonaktif tidak muncul',
      aktual: `Aktif: ${a1.includes(nama(KM_B)) ? 'muncul' : 'TIDAK muncul'}; Nonaktif: ${a2.includes(nama(KM_B)) ? 'MASIH muncul' : 'hilang'}`,
      cek: async () => { expect(a1).toContain(nama(KM_B)); expect(a2).not.toContain(nama(KM_B)); },
    });
  });
});

/* ================================================================== */
test.describe('Grup Komponen — negatif & aksi', () => {
  test('[Negatif] GR-10 Simpan tanpa kode & tanpa komponen → "Kode wajib diisi" + pesan komponen; tidak tersimpan', async ({ page }) => {
    const p = new GrupKomponenPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    const pesan1 = await p.pesan();
    await p.kode.fill(`QA_GR${U}X`);
    await p.nama.fill('QA tanpa komponen');
    await p.form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await page.waitForTimeout(800);
    const konf = await p.konfirmasi.isVisible();
    if (konf) await p.konfirmasi.getByRole('button', { name: 'Batal' }).click();
    const pesan2 = await p.pesan();
    await p.tutup();
    expect(pesan1).toContain('Kode wajib diisi');
    await cekTemuan(page, {
      id: 'GR-T01',
      judul: 'Grup komponen tanpa komponen bisa disimpan',
      langkah: ['Grup Komponen → Tambah → isi kode & nama, tanpa komponen → Simpan'],
      ekspektasi: 'Ditolak: "Tambahkan minimal satu komponen"',
      aktual: konf ? 'Lolos ke konfirmasi "Simpan …?" (dibatalkan oleh test)' : `Ditolak: ${pesan2.join(' / ')}`,
      cek: async () => expect(konf).toBe(false),
    });
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });

  // 1 Des 2026 — edge: grup paling sederhana = hanya "Tarif Dasar" (tanpa komponen QA) → sah & tersimpan
  test('[Edge] GR-13 grup hanya berisi "Tarif Dasar" (1 baris) → tersimpan, urutan "1 Tarif Dasar"', async ({ page }) => {
    const p = new GrupKomponenPage(page);
    const kode = `QA_GR${U}T`;
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(kode);
    await p.nama.fill(`QA Grup ${U} hanya tarif dasar`);
    await p.tambahKomponen('Tarif Dasar');
    expect(await p.urutanForm()).toEqual(['Tarif Dasar']);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: kode });
    await expect(p.barisKode(kode)).toContainText(/1\s*Tarif Dasar/);
    await expect(p.barisKode(kode)).not.toContainText(/2\s/);
  });

  test('[Negatif] GR-12 komponen persen (A, 10%) diletakkan SEBELUM Tarif Dasar → ditolak "harus diletakkan setelah Tarif Dasar"', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(GR);
    await p.nama.fill(`QA Grup ${U}`);
    await p.tambahKomponen(`QA Komponen ${KM_A}`);
    await p.tambahKomponen('Tarif Dasar');
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).toContain('harus diletakkan setelah Tarif Dasar');
    expect((await barisTarifAPI(page.request, 'component-groups', GR)).filter((x) => x.code === GR)).toHaveLength(0);
  });

  test('[Positif] GR-20 Tambah grup QA: Tarif Dasar → A (10%) → B → baris "1 Tarif Dasar 2 A 3 B", Aktif', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(GR);
    await p.nama.fill(`QA Grup ${U}`);
    await p.tambahKomponen('Tarif Dasar');
    await p.tambahKomponen(`QA Komponen ${KM_A}`);
    await p.tambahKomponen(`QA Komponen ${KM_B}`);
    expect(await p.urutanForm()).toEqual(['Tarif Dasar', `QA Komponen ${KM_A}`, `QA Komponen ${KM_B}`]);
    expect(await p.simpan()).toMatch(/berhasil/i);
    grOk = true;
    await p.goto({ search: GR });
    await expect(p.barisKode(GR)).toContainText(new RegExp(`1\\s*Tarif Dasar\\s*2\\s*QA Komponen ${KM_A}\\s*3\\s*QA Komponen ${KM_B}`));
    await expect(p.barisKode(GR)).toContainText('Aktif');
  });

  test('[Negatif] GR-11 kode grup yang sudah dipakai → ditolak', async ({ page }) => {
    test.skip(!grOk, 'GR-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(GR);
    await p.nama.fill('QA dup');
    await p.tambahKomponen(`QA Komponen ${KM_A}`);
    const h = await p.simpan();
    await p.tutup().catch(() => {});
    expect(h).not.toMatch(/berhasil/i);
    expect((await barisTarifAPI(page.request, 'component-groups', GR)).filter((x) => x.code === GR)).toHaveLength(1);
  });

  test('[Positif] GR-21 Ubah urutan hitung (B naik di atas A via keyboard) → tersimpan "1 Tarif Dasar 2 B 3 A"', async ({ page }) => {
    test.skip(!grOk, 'GR-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto({ search: GR });
    await p.bukaUbah(GR);
    const geser = p.barisKomponen.nth(2).getByRole('button', { name: /^Geser untuk mengubah urutan/ });
    await geser.focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(300);
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    expect(await p.urutanForm(), 'urutan di form setelah digeser').toEqual(['Tarif Dasar', `QA Komponen ${KM_B}`, `QA Komponen ${KM_A}`]);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: GR });
    await expect(p.barisKode(GR)).toContainText(new RegExp(`1\\s*Tarif Dasar\\s*2\\s*QA Komponen ${KM_B}\\s*3\\s*QA Komponen ${KM_A}`));
  });

  test('[Positif] GR-22 Hapus baris komponen terakhir dari grup → grup berisi 2 komponen', async ({ page }) => {
    test.skip(!grOk, 'GR-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto({ search: GR });
    await p.bukaUbah(GR);
    await p.barisKomponen.nth(2).getByRole('button', { name: 'Hapus komponen' }).click();
    await expect(p.barisKomponen).toHaveCount(2);
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: GR });
    await expect(p.barisKode(GR)).toContainText(new RegExp(`2\\s*QA Komponen ${KM_B}`));
    await expect(p.barisKode(GR)).not.toContainText(`QA Komponen ${KM_A}`);
  });

  test('[Dampak] KM-32 komponen yang dipakai grup → Hapus ditolak (komponen tetap ada)', async ({ page }) => {
    test.skip(!grOk, 'GR-20 gagal');
    const k = new KomponenPage(page);
    await k.goto({ search: `QA_KM${U}` });
    const dipakai = (await barisTarifAPI(page.request, 'component-groups', GR)).find((x) => x.code === GR);
    const kodeDipakai = JSON.stringify(dipakai ?? {}).includes(KM_A) ? KM_A : KM_B;
    const { dialog, toast } = await k.aksiBaris(kodeDipakai, 'Hapus Data');
    const masih = (await barisTarifAPI(page.request, 'components', kodeDipakai)).some((x) => x.code === kodeDipakai);
    await cekTemuan(page, {
      id: 'KM-T04',
      judul: 'Komponen yang masih dipakai Grup Komponen bisa dihapus',
      langkah: [`Grup ${GR} berisi komponen ${kodeDipakai}`, `Komponen Tarif & COA → ${kodeDipakai} → Hapus Data → Hapus`],
      ekspektasi: 'Ditolak: komponen masih dipakai grup (seperti kategori notifikasi yang dipakai template)',
      aktual: `Dialog: "${dialog}"; toast: "${toast}"; komponen ${masih ? 'masih ada' : 'TERHAPUS'}`,
      cek: async () => expect(masih).toBe(true),
    });
  });

  test('[Dampak] PJ-31 pajak yang dipasang di komponen → Hapus ditolak (pajak tetap ada)', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const p = new PajakPage(page);
    await p.goto({ search: PJ });
    const { dialog, toast } = await p.aksiBaris(PJ, 'Hapus Data');
    const masih = (await barisTarifAPI(page.request, 'taxes', PJ)).some((x) => x.code === PJ);
    await cekTemuan(page, {
      id: 'PJ-T02',
      judul: 'Pajak yang masih dipasang di komponen tarif bisa dihapus',
      langkah: [`Komponen ${KM_B} memakai pajak ${PJ}`, `Pajak → ${PJ} → Hapus Data → Hapus`],
      ekspektasi: 'Ditolak: pajak masih dipakai komponen',
      aktual: `Dialog: "${dialog}"; toast: "${toast}"; pajak ${masih ? 'masih ada' : 'TERHAPUS'}`,
      cek: async () => expect(masih).toBe(true),
    });
  });

  test('[Positif] GR-23..24 Nonaktifkan → Aktifkan grup; Hapus grup → hilang', async ({ page }) => {
    test.skip(!grOk, 'GR-20 gagal');
    const p = new GrupKomponenPage(page);
    await p.goto({ search: GR });
    expect((await p.aksiBaris(GR, 'Nonaktifkan')).toast).toMatch(/berhasil|nonaktif/i);
    await p.goto({ search: GR });
    await expect(p.barisKode(GR)).toContainText('Nonaktif');
    expect((await p.aksiBaris(GR, 'Aktifkan')).toast).toMatch(/berhasil|aktif/i);
    await p.goto({ search: GR });
    await expect(p.barisKode(GR)).not.toContainText('Nonaktif');
    const { dialog, toast } = await p.aksiBaris(GR, 'Hapus Data');
    expect(dialog).toContain(GR);
    expect(toast).toMatch(/berhasil/i);
    await p.goto({ search: GR });
    expect(await p.totalData()).toBe(0);
  });

  test('[Positif] KM-23 Hapus massal komponen QA (Pilih semua → Hapus (n)) → hilang; lalu Hapus pajak QA → hilang', async ({ page }) => {
    test.skip(!kmOk, 'KM-20 gagal');
    const k = new KomponenPage(page);
    await k.goto({ search: `QA_KM${U}` });
    const n = await k.totalData();
    test.skip(n === 0, 'komponen QA sudah terhapus (lihat KM-T04)');
    const { toast } = await k.hapusMassal(`QA_KM${U}`, n);
    expect(toast).toMatch(/berhasil|dihapus/i);
    const p = new PajakPage(page);
    await p.goto({ search: PJ });
    if (await p.barisKode(PJ).count()) {
      expect((await p.aksiBaris(PJ, 'Hapus Data')).toast).toMatch(/berhasil/i);
      await p.goto({ search: PJ });
    }
    expect(await p.totalData()).toBe(0);
  });
});

export type _P = Page;
