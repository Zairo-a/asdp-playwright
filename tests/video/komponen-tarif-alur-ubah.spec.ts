import { test, expect } from '@playwright/test';
import { KomponenPage, GrupKomponenPage, bersihkanTarifQA, unik } from '../UI/pages/tarif-komponen.pages';
import { AturanHargaPage, hariDepan } from '../UI/pages/aturan-harga.pages';
import { Narasi, simpanVideo, tunjukkanOpsi } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, esc, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — KOMPONEN TARIF & COA (ALLOW_WRITE=1, project "video")
 * Tambah komponen (Lainnya, Rp 0, per transaksi — tidak menambah harga) → muncul di pilihan Grup Komponen
 * & langkah 2 Aturan Harga (dicatat ✅/⚠️) → Ubah nama → ikut berubah → Hapus → hilang.
 * Form Grup & Aturan Harga hanya dibuka, TIDAK disimpan/diajukan. Data "QA_KMV…". ID: VID-KM-01
 */
const AW = 'QA_KMV';
const KODE = AW + unik();
const NAMA = `QA Video Komponen ${KODE.slice(-5)}`;
const NAMA_EDIT = `${NAMA} Edit`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try { await bersihkanTarifQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'komponen-tarif-alur-positif'); });

test('[Video] VID-KM-01 Komponen Tarif: tambah → muncul di Grup Komponen & Aturan Harga → ubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Komponen Tarif & COA');
  const p = new KomponenPage(page);

  const dampak = async (t: Tahap) => {
    const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
    const harap = t !== 'hapus';
    const g = new GrupKomponenPage(page);
    await n.langkah('Buka Grup Komponen → Tambah → "Tambah komponen" (tidak disimpan)');
    await g.goto();
    await g.bukaTambah();
    await g.form.getByRole('button', { name: 'Tambah komponen' }).click();
    await n.jeda(500);
    const diGrup = await tunjukkanOpsi(n, g.popover, g.barisKomponen.last().getByRole('combobox', { name: 'Komponen' }), nama, new RegExp(esc(nama), 'i'));
    await n.langkah(`✅ "${nama}" ${diGrup ? 'ADA' : 'TIDAK ADA'} di pilihan komponen Grup`, 2_000);
    await g.tutup();
    expect(diGrup, `pilihan komponen Grup (${t})`).toBe(harap);

    const a = new AturanHargaPage(page);
    await n.langkah('Buka Aturan Harga → Tambah → langkah 2 "Komponen" (tidak diajukan)');
    await a.goto();
    await a.bukaTambah();
    await a.isiLangkah1({ kode: 'QA_DYN_Z', nama: 'QA tidak diajukan', dari: hariDepan(1) });
    await a.berikutnya();
    await n.jeda(1_000);
    const teks = a.form.getByText(new RegExp(esc(nama), 'i'));
    const diAturan = (await teks.count()) > 0;
    if (diAturan) await n.sorot(teks.first(), 2_000);
    await n.langkah(`${diAturan === harap ? '✅' : '⚠️'} "${nama}" ${diAturan ? 'ADA' : 'TIDAK ADA'} di langkah 2 Aturan Harga`, 2_000);
    await a.tutup();
    return [`Dampak ${t} ke Grup Komponen ✅`, `Dampak ${t} ke Aturan Harga ${diAturan === harap ? '✅' : '⚠️ perlu dicek'}`];
  };

  await rekamAlur(n, {
    judul: 'Komponen Tarif & COA',
    mulai: '/tariff-components',
    dampakSingkat: 'Grup Komponen & Aturan Harga',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Kode "${KODE}", Nama "${NAMA}", jenis Lainnya, Rp 0 per transaksi, COA 9999999`);
      await p.isi({ kode: KODE, nama: NAMA, jenis: 'Lainnya', satuan: 'Rp', nilai: '0', per: /^Transaksi/, coa: '9999999', segmen: 'Lain-lain' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      const r = p.barisKode(KODE);
      await expect(r).toContainText('Lainnya');
      await expect(r).toContainText('9999999');
      await n.langkah(`✅ Komponen "${NAMA}" muncul: Lainnya, Tetap, COA 9999999`);
      await n.sorot(r, 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.barisKode(KODE), /^(Ubah|Edit) Data$/);
      await expect(p.kode).toBeDisabled();
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}" (kode terkunci)`);
      await p.nama.fill(NAMA_EDIT);
      await n.sorot(p.nama, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(p.barisKode(KODE)).toContainText(NAMA_EDIT);
      await n.langkah(`✅ Nama di daftar sudah "${NAMA_EDIT}"`);
      await n.sorot(p.barisKode(KODE), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.barisKode(KODE), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      expect(await p.totalData()).toBe(0);
      await n.langkah(`✅ Cari "${KODE}" → 0 data`);
      await n.sorot(p.ringkasan, 1_500);
    },
    dampak,
  });
});
