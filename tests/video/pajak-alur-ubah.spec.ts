import { test, expect } from '@playwright/test';
import { PajakPage, KomponenPage, bersihkanTarifQA, unik } from '../UI/pages/tarif-komponen.pages';
import { Narasi, simpanVideo, tunjukkanOpsi } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, esc, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — PAJAK (ALLOW_WRITE=1, project "video")
 * Tambah pajak (Antarctica, "Dicatat saja" 5% — tidak menambah harga tiket) → muncul di pilihan pajak form Komponen Tarif
 * → Ubah nama → nama baru di form Komponen → Hapus → hilang. Form Komponen TIDAK disimpan. Data "QAPJV…". ID: VID-PJ-01
 */
const AW = 'QAPJV';
const KODE = AW + unik();
const NAMA = `QA Video Pajak ${KODE.slice(-5)}`;
const NAMA_EDIT = `${NAMA} Edit`;

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try { await bersihkanTarifQA(req, AW); } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'pajak-alur-positif'); });

test('[Video] VID-PJ-01 Pajak: tambah → muncul di form Komponen Tarif → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Pajak');
  const p = new PajakPage(page);

  const dampak = async (t: Tahap) => {
    const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
    const k = new KomponenPage(page);
    await n.langkah('Buka Komponen Tarif & COA → Tambah (form hanya dibuka, tidak disimpan)');
    await k.goto();
    await k.bukaTambah();
    await n.langkah(`Klik "Tambah pajak" → buka pilihan "Pajak dari Master Pajak", cari "${nama}"`, 800);
    const cb = await k.barisPajakBaru();
    const ada = await tunjukkanOpsi(n, k.popover, cb, nama, new RegExp(`^${esc(nama)} \\(`));
    await n.langkah(`✅ Pajak "${nama}" ${ada ? 'ADA' : 'TIDAK ADA'} di pilihan pajak Komponen`, 2_000);
    await k.tutup();
    expect(ada, `pilihan pajak Komponen (${t})`).toBe(t !== 'hapus');
    return [`Dampak ${t} ke Komponen Tarif ✅`];
  };

  await rekamAlur(n, {
    judul: 'Pajak',
    mulai: '/tariff-taxes',
    dampakSingkat: 'pilihan pajak di form Komponen Tarif',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Negara Antarctica, Kode "${KODE}", Nama "${NAMA}", "Dicatat saja" 5%, berlaku hari ini`);
      await p.isi({ negara: 'Antarctica', kode: KODE, nama: NAMA, perlakuan: 'Dicatat saja', tarif: '5', dari: new Date() });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      const r = p.barisKode(KODE);
      await expect(r).toContainText('5,00%');
      await expect(r).toContainText('Aktif');
      await n.langkah(`✅ Pajak "${NAMA}" muncul: 5,00%, Dicatat saja, versi v1, Aktif`);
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
