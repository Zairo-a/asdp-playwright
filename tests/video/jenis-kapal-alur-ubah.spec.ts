import { test, expect, type APIRequestContext } from '@playwright/test';
import { JenisKapalPage, acak } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, cekDiFormKapal } from './pages/alur';
import { rekamBabak, namaVideo, babakNonaktifAktif, babakHapusMassal, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF — JENIS KAPAL (ALLOW_WRITE=1, project "video")
 * Tambah → muncul di pilihan "Jenis kapal" form Kapal → Ubah nama → nama baru di form Kapal → Hapus → hilang.
 * Data uji "QAJV…" dibuat & dihapus di video; dibersihkan juga sebelum & sesudah. ID: VID-JK-01
 */
const AW = 'QAJV';
const KODE = AW + acak(4);
const NAMA = `QA Video Jenis ${KODE.slice(-4)}`;
const NAMA_EDIT = `${NAMA} Edit`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req: APIRequestContext = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const r = await req.fetch(`/api/proxy/cms/vessel-types?page=1&limit=100&search=${AW}`, { headers: H });
    const rows: any[] = (await r.json().catch(() => null))?.result?.content?.[0]?.rows ?? [];
    const ids = rows.filter((x) => String(x.code ?? x.vessel_type_code ?? '').startsWith(AW)).map((x) => x.id);
    if (ids.length) await req.fetch('/api/proxy/cms/vessel-types/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids }) });
  } finally {
    await req.dispose();
  }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'jenis-kapal-alur-positif'); });

test('[Video] VID-JK-01 Jenis Kapal: tambah → muncul di form Kapal → ubah → ikut berubah → hapus → hilang', async ({ page }) => {
  const n = new Narasi(page, 'Jenis Kapal');
  const p = new JenisKapalPage(page);
  await rekamAlur(n, {
    judul: 'Jenis Kapal',
    mulai: '/vessel-types',
    dampakSingkat: 'pilihan "Jenis kapal" di form Kapal',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah"');
      await p.bukaTambah();
      await n.langkah(`Isi Kode "${KODE}", Nama "${NAMA}", Deskripsi`);
      await p.isi({ kode: KODE, nama: NAMA, deskripsi: 'Data uji video QA' });
      await n.sorot(p.form, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(p.barisTeks(KODE)).toContainText(NAMA);
      await expect(p.barisTeks(KODE)).toContainText('Aktif');
      await n.langkah(`✅ "${NAMA}" muncul di daftar, status Aktif`);
      await n.sorot(p.barisTeks(KODE), 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.barisTeks(KODE), 'Ubah Data');
      await expect(p.kode).toHaveValue(KODE);
      await n.langkah(`Ganti Nama → "${NAMA_EDIT}" (kode tetap)`);
      await p.isi({ nama: NAMA_EDIT, deskripsi: 'Data uji video QA (diubah)' });
      await n.sorot(p.nama, 1_500);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      await expect(p.barisTeks(KODE)).toContainText(NAMA_EDIT);
      await n.langkah(`✅ Nama di daftar sudah "${NAMA_EDIT}"`);
      await n.sorot(p.barisTeks(KODE), 2_000);
    },
    async hapus() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.barisTeks(KODE), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: KODE });
      await expect(p.barisTeks(KODE)).toHaveCount(0);
      await n.langkah(`✅ Cari "${KODE}" → tidak ada lagi`);
      await n.sorot(p.ringkasan, 1_500);
    },
    async dampak(t) {
      const nama = t === 'tambah' ? NAMA : NAMA_EDIT;
      return [await cekDiFormKapal(n, 'Jenis kapal', nama, t !== 'hapus', t)];
    },
  });
});

/**
 * VIDEO ALUR POSITIF 3 — JENIS KAPAL: Nonaktif = tidak ditawarkan di form Kapal. ID: VID-JK-03
 * Tambah 2 jenis QA → Nonaktifkan satu → HILANG dari pilihan "Jenis kapal" form Kapal → Aktifkan → MUNCUL lagi
 * → hapus massal keduanya (batal dulu). Form Kapal hanya dibuka, tidak disimpan.
 */
test('[Video] VID-JK-03 Jenis Kapal: nonaktif → hilang dari form Kapal → aktif → muncul → hapus massal', async ({ page }) => {
  test.setTimeout(12 * 60_000);
  namaVideo('jenis-kapal-alur-3-status-form-kapal');
  const n = new Narasi(page, 'Jenis Kapal');
  const p = new JenisKapalPage(page);
  const awal = `${AW}Z${acak(2)}`;
  const kode = [`${awal}A`, `${awal}B`];
  const nama = (k: string) => `QA Video Jenis ${k.slice(-4)}`;
  const tambahDua: Babak = {
    judul: 'Tambah 2 jenis kapal QA',
    async jalan() {
      for (const k of kode) {
        await p.goto();
        await n.langkah(`Klik "Tambah" → Kode "${k}", Nama "${nama(k)}"`);
        await p.bukaTambah();
        await p.isi({ kode: k, nama: nama(k), deskripsi: 'Data uji video QA' });
        await n.sorot(p.form, 1_200);
        await simpanForm(n, p);
      }
      await p.goto({ search: awal });
      await expect.poll(() => p.totalData()).toBe(2);
      await n.sorot(p.tabel, 1_800);
      await n.langkah('✅ 2 jenis kapal QA tampil (Aktif, belum dipakai kapal)', 1_500);
    },
  };
  const diFormKapal = (harap: boolean) => async () => {
    await cekDiFormKapal(n, 'Jenis kapal', nama(kode[0]), harap, 'ubah');
    return `form Kapal: ${harap ? 'muncul' : 'tidak ditawarkan'} ✅`;
  };
  await page.goto('/vessel-types');
  await rekamBabak(n, 'Jenis Kapal · Status & Dampak ke Kapal', 'CMS ASDP (dev) · 2 jenis kapal uji QA, dihapus di akhir video', [
    tambahDua,
    babakNonaktifAktif(n, p, kode[0], diFormKapal(false), diFormKapal(true)),
    babakHapusMassal(n, p, awal, 2),
  ]);
});
