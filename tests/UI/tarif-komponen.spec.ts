import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { PajakPage, KomponenPage, GrupKomponenPage } from './pages/tarif-komponen.pages';

/**
 * TARIF FASE 2 — PAJAK, KOMPONEN TARIF & COA, GRUP KOMPONEN — READ-ONLY (tidak menyimpan apa pun)
 * Form Ubah data asli hanya dibuka lalu ditutup tanpa simpan.
 * ID: PJ-0x, KM-0x, GR-0x
 */

test.describe('Pajak — tampilan', () => {
  test('[Positif] PJ-01 halaman tampil: kolom, toolbar (Tampilan, Hapus, Tambah), data PPN 11% Dipungut IDN', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    for (const b of [p.cari, p.btnFilter, p.btnTampilan, p.btnTambah]) await expect(b).toBeVisible();
    expect(await p.header()).toEqual(['Kode', 'Nama', 'Tarif Berlaku', 'Perlakuan', 'Negara', 'Versi', 'Status']);
    const ppn = p.barisKode('PPN');
    await expect(ppn).toContainText('11,00%');
    await expect(ppn).toContainText('Dipungut');
    await expect(ppn).toContainText('IDN');
  });

  test('[Positif] PJ-02 cari "PPN" → baris berkode/bernama PPN; [Negatif] kata acak → 0 data', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto({ search: 'PPN' });
    await expect(p.barisKode('PPN')).toHaveCount(1);
    await p.goto({ search: 'zzqa' + Date.now() });
    expect(await p.totalData()).toBe(0);
  });

  test('[Positif] PJ-03 menu baris: Ubah Data, Nonaktifkan/Aktifkan, Hapus Data', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    const m = await p.menuBaris('PPN');
    await page.keyboard.press('Escape');
    expect(m).toEqual(expect.arrayContaining(['Ubah Data', 'Hapus Data']));
    expect(m.some((x) => /^(Nonaktifkan|Aktifkan)$/.test(x))).toBe(true);
  });

  test('[Positif] PJ-04 Ubah PPN → kode terkunci, "Tarif berlaku sekarang" terkunci, tabel versi tarif, tombol "+ Versi tarif baru"; ditutup tanpa simpan', async ({ page }) => {
    const p = new PajakPage(page);
    await p.goto();
    await p.bukaUbah('PPN');
    await expect(p.kode).toHaveValue('PPN');
    await expect(p.kode).toBeDisabled();
    await expect(p.form.getByRole('textbox', { name: 'Tarif berlaku sekarang' })).toBeDisabled();
    await expect(p.form.getByRole('textbox', { name: 'Tarif berlaku sekarang' })).toHaveValue(/11,00%/);
    await expect(p.tabelVersi).toContainText('v1');
    await expect(p.form.getByRole('button', { name: '+ Versi tarif baru' })).toBeVisible();
    await p.tutup();
  });
});

test.describe('Komponen Tarif & COA — tampilan', () => {
  test('[Positif] KM-01 halaman tampil: kolom & data TARIF_DASAR (Tarif dasar, COA 4100001, Penyeberangan)', async ({ page }) => {
    const p = new KomponenPage(page);
    await p.goto();
    expect(await p.header()).toEqual(['Kode', 'Nama', 'Jenis', 'Cara Hitung', 'Pajak', 'COA', 'Segmen Pendapatan']);
    const r = p.barisKode('TARIF_DASAR');
    await expect(r).toContainText('Tarif dasar');
    await expect(r).toContainText('4100001');
    await expect(r).toContainText('Penyeberangan');
  });

  test('[Positif] KM-02 pilihan form: Jenis 6, Satuan Rp/%, Dikenakan per 2, Segmen 4; pajak = pajak AKTIF di master Pajak', async ({ page }) => {
    const pj = new PajakPage(page);
    await pj.goto();
    const aktif: string[] = [];
    for (const r of await pj.rows.all()) {
      const t = (await r.innerText()).replace(/\s+/g, ' ');
      if (/ Aktif\s*$/.test(t)) aktif.push((await r.locator('td').nth(2).innerText()).trim());
    }
    const p = new KomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    expect(await p.opsi(p.jenis)).toEqual(['Tarif dasar', 'Jasa pelabuhan', 'Asuransi', 'Surcharge', 'Fee', 'Lainnya']);
    expect(await p.opsi(p.satuan)).toEqual(['Rp', '%']);
    expect((await p.opsi(p.dikenakan)).length).toBe(2);
    expect(await p.opsi(p.segmen)).toEqual(['Penyeberangan', 'Pelabuhan', 'Titipan', 'Lain-lain']);
    await p.form.getByRole('button', { name: 'Tambah pajak' }).click();
    const opsiPajak = await p.opsi(p.barisPajak.last());
    await p.tutup();
    for (const n of aktif) expect(opsiPajak.join(' | '), `pajak aktif "${n}" ada di pilihan`).toContain(n);
    expect(opsiPajak.join(' | ')).not.toContain('ytyyy'); // YTY = Nonaktif
  });

  test('[Positif] KM-03 Ubah TARIF_DASAR → kode terkunci, isian terisi; ditutup tanpa simpan', async ({ page }) => {
    const p = new KomponenPage(page);
    await p.goto();
    await p.bukaUbah('TARIF_DASAR');
    await expect(p.kode).toHaveValue('TARIF_DASAR');
    await expect(p.kode).toBeDisabled();
    await expect(p.nama).toHaveValue('Tarif Dasar');
    await expect(p.coa).toHaveValue('4100001');
    await expect(p.barisPajak.first()).toContainText('Pajak Pertambahan Nilai');
    await p.tutup();
  });
});

test.describe('Grup Komponen — tampilan', () => {
  test('[Positif] GR-01 halaman tampil: kolom; STANDAR berisi 5 komponen berurutan (Tarif Dasar pertama)', async ({ page }) => {
    const p = new GrupKomponenPage(page);
    await p.goto();
    expect(await p.header()).toEqual(['Kode', 'Nama', 'Komponen (urutan hitung)', 'Status']);
    await expect(p.barisKode('STANDAR')).toContainText(/1\s*Tarif Dasar\s*2\s*Jasa Pelabuhan/);
  });

  test('[Positif] GR-02 pilihan Komponen di form = komponen AKTIF; komponen yang sudah dipilih tidak ditawarkan lagi', async ({ page }) => {
    const p = new GrupKomponenPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.form.getByRole('button', { name: 'Tambah komponen' }).click();
    const o1 = await p.opsi(p.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }));
    expect(o1).toContain('Tarif Dasar');
    await p.pilihOpsi(p.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }), 'Tarif Dasar');
    await p.form.getByRole('button', { name: 'Tambah komponen' }).click();
    const o2 = await p.opsi(p.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }));
    await p.tutup();
    expect(o2, 'komponen yang sudah dipilih tidak muncul lagi').not.toContain('Tarif Dasar');
    expect(o2.length).toBe(o1.length - 1);
  });

  test('[Positif] GR-03 Ubah STANDAR → kode & urutan komponen terisi sama dengan daftar; ditutup tanpa simpan', async ({ page }) => {
    const p = new GrupKomponenPage(page);
    await p.goto();
    await p.bukaUbah('STANDAR');
    await expect(p.kode).toHaveValue('STANDAR');
    const u = await p.urutanForm();
    await p.tutup();
    expect(u.slice(0, 2)).toEqual(['Tarif Dasar', 'Jasa Pelabuhan']);
    expect(u.length).toBe(5);
  });
});
