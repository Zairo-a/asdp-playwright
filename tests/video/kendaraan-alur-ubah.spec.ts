import { test, expect, type APIRequestContext } from '@playwright/test';
import { MasterLain, acak } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, lihatDiPenjadwalan } from './pages/alur';
import { rekamBabak, namaVideo, babakHapusMassal, sorotToast, type Babak } from './pages/jelajah';

/**
 * VIDEO ALUR POSITIF — KENDARAAN (ALLOW_WRITE=1, project "video")
 * Tambah kendaraan (wizard 3 langkah, Aktif) → [dampak belum pasti] pilihan "Kendaraan" di Penjadwalan
 * → Edit warna & plat → Hapus. Data fiktif "QAKV…", tanpa unggah dokumen. ID: VID-KD-01
 * Dampak ke Penjadwalan dicatat ✅/⚠️ apa adanya (belum ada test yang memastikan aturan ini).
 */
const AW = 'QAKDV';
const X = acak(3);
const KODE = `${AW}${X}`;
const PLAT = `QA ${Math.floor(1000 + Math.random() * 8999)} V${X.slice(0, 1)}`;
const PLAT_EDIT = `QA ${Math.floor(1000 + Math.random() * 8999)} E${X.slice(0, 1)}`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req: APIRequestContext = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const r = await req.fetch(`/api/proxy/cms/vehicles?page=1&limit=100&search=${AW}`, { headers: H });
    const rows: any[] = (await r.json().catch(() => null))?.result?.content?.[0]?.rows ?? [];
    const ids = rows.map((x) => String(x.vehicle_code ?? x.id)).filter((k) => k.startsWith(AW));
    if (ids.length) await req.fetch('/api/proxy/cms/vehicles/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids }) });
  } finally {
    await req.dispose();
  }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kendaraan-alur-positif'); });

test('[Video] VID-KD-01 Kendaraan: tambah → (dampak ke Penjadwalan) → edit → hapus', async ({ page }) => {
  const n = new Narasi(page, 'Kendaraan');
  const p = new MasterLain(page, '/vehicles', 'Kendaraan');
  const f = () => p.form;
  await rekamAlur(n, {
    judul: 'Kendaraan',
    mulai: '/vehicles',
    dampakSingkat: 'pilihan "Kendaraan" di Penjadwalan',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah" → "Data Kendaraan"');
      await p.bukaTambah('Data Kendaraan');
      await n.langkah(`Langkah 1/3 · Kode "${KODE}", Plat "${PLAT}", Tipe REGULER, tahun 2020, warna Putih`);
      await f().getByRole('textbox', { name: 'Kode Kendaraan' }).fill(KODE);
      await f().getByRole('textbox', { name: 'Plat Nomor' }).fill(PLAT);
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Tipe Kendaraan' }), 'REGULER');
      await f().getByRole('textbox', { name: 'Tahun Pembuatan' }).fill('2020');
      await f().getByRole('textbox', { name: 'Warna' }).fill('Putih');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Transmisi' }), 'Manual');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Layout Kursi' }), /FR/);
      await n.sorot(f(), 1_500);
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('2/3', { exact: true })).toBeVisible();
      await n.langkah('Langkah 2/3 · Unit Bisnis Travel / Shuttle, Outlet ADONARA, kilometer 1000');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Unit Bisnis' }), 'Travel / Shuttle');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
      await f().getByRole('textbox', { name: 'Kilometer Akhir' }).fill('1000');
      await n.sorot(f(), 1_200);
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('3/3', { exact: true })).toBeVisible();
      await n.langkah('Langkah 3/3 · Biaya STNK Rp 150.000, keterangan');
      await f().getByRole('textbox', { name: 'Biaya STNK Rp.' }).fill('150000');
      await f().getByRole('textbox', { name: 'Keterangan Tambahan' }).fill('Data uji video QA');
      await n.sorot(f(), 1_200);
      await simpanForm(n, p);
      await p.goto({ search: KODE });
      const r = p.barisTeks(KODE);
      await expect(r).toContainText(PLAT);
      await expect(r).toContainText('ADONARA');
      await n.langkah(`✅ Kendaraan "${KODE}" (${PLAT}) muncul di daftar`);
      await n.sorot(r, 2_000);
    },
    async ubah() {
      await p.goto({ search: KODE });
      await menuBaris(n, p, p.barisTeks(KODE), 'Edit Data');
      await expect(f().getByRole('textbox', { name: 'Kode Kendaraan' })).toHaveValue(KODE);
      await n.langkah(`Ganti Plat → "${PLAT_EDIT}", Warna → Merah`);
      await f().getByRole('textbox', { name: 'Plat Nomor' }).fill(PLAT_EDIT);
      await f().getByRole('textbox', { name: 'Warna' }).fill('Merah');
      await n.sorot(f(), 1_500);
      for (let i = 0; i < 2; i++) { await f().getByRole('button', { name: 'Selanjutnya' }).click(); await n.jeda(600); }
      await simpanForm(n, p, 'Perbarui'); // form Edit memakai tombol "Perbarui"
      await p.goto({ search: KODE });
      await expect(p.barisTeks(KODE)).toContainText(PLAT_EDIT);
      await n.langkah(`✅ Plat di daftar sudah "${PLAT_EDIT}"`);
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
      return [await lihatDiPenjadwalan(n, 'Kendaraan', KODE, t)];
    },
  });
});

/**
 * VIDEO ALUR POSITIF 3 — KENDARAAN: fitur khusus kendaraan. ID: VID-KD-03
 * Tambah cepat → Lihat Detail (surat & biaya) → Duplikasi jadi kendaraan ke-2 → Sembunyikan → ada di filter
 * "Tersembunyi" → Tampilkan → hapus massal keduanya (batal dulu). Data "${AW}Q…" dihapus di akhir video.
 */
test('[Video] VID-KD-03 Kendaraan: detail → duplikasi → sembunyikan & tampilkan → hapus massal', async ({ page }) => {
  test.setTimeout(14 * 60_000);
  namaVideo('kendaraan-alur-3-duplikasi-sembunyikan');
  const n = new Narasi(page, 'Kendaraan');
  const p = new MasterLain(page, '/vehicles', 'Kendaraan');
  const f = () => p.form;
  const awal = `${AW}Q${acak(2)}`;
  const K1 = `${awal}A`;
  const K2 = `${awal}B`;
  const plat = `QA ${Math.floor(1000 + Math.random() * 8999)} Q`;

  const tambah: Babak = {
    judul: `Tambah kendaraan ${K1}`,
    async jalan() {
      await p.goto();
      await n.langkah('Klik "Tambah" → "Data Kendaraan" (3 langkah)');
      await p.bukaTambah('Data Kendaraan');
      await f().getByRole('textbox', { name: 'Kode Kendaraan' }).fill(K1);
      await f().getByRole('textbox', { name: 'Plat Nomor' }).fill(plat);
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Tipe Kendaraan' }), 'REGULER');
      await f().getByRole('textbox', { name: 'Tahun Pembuatan' }).fill('2021');
      await f().getByRole('textbox', { name: 'Warna' }).fill('Biru');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Transmisi' }), 'Manual');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Layout Kursi' }), /FR/);
      await n.sorot(f(), 1_200);
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('2/3', { exact: true })).toBeVisible();
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Unit Bisnis' }), 'Travel / Shuttle');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
      await f().getByRole('textbox', { name: 'Kilometer Akhir' }).fill('2500');
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('3/3', { exact: true })).toBeVisible();
      await n.langkah('Langkah 3/3 · Biaya STNK Rp 150.000');
      await f().getByRole('textbox', { name: 'Biaya STNK Rp.' }).fill('150000');
      await f().getByRole('textbox', { name: 'Keterangan Tambahan' }).fill('Data uji video QA');
      await simpanForm(n, p);
      await p.goto({ search: K1 });
      await expect(p.barisTeks(K1)).toContainText(plat);
      await n.sorot(p.barisTeks(K1), 1_800);
      await n.langkah(`✅ ${K1} (${plat}) tersimpan`, 1_200);
    },
  };
  const detail: Babak = {
    judul: 'Lihat Detail: surat & biaya',
    async jalan() {
      await p.goto({ search: K1 });
      const tombol = p.barisTeks(K1).getByRole('button', { name: 'Lihat Detail' });
      await n.sorot(tombol, 1_000);
      await tombol.click();
      const d = page.getByRole('dialog').filter({ hasText: 'Surat Kendaraan dan Detail Biaya' });
      await expect(d).toBeVisible();
      await expect(d).toContainText(/Biaya STNK\s*Rp\.?\s*150\.000/);
      await n.sorot(d, 2_500);
      await n.langkah('✅ Dialog detail menampilkan Biaya STNK Rp 150.000', 1_500);
      await page.keyboard.press('Escape');
    },
  };
  const duplikasi: Babak = {
    judul: `Duplikasi → ${K2}`,
    async jalan() {
      await p.goto({ search: K1 });
      await menuBaris(n, p, p.barisTeks(K1), 'Duplikasi');
      await expect(f().getByRole('heading', { name: 'Tambah Data Kendaraan' })).toBeVisible();
      await expect(f().getByRole('textbox', { name: 'Kode Kendaraan' })).toHaveValue('');
      await n.sorot(f(), 1_800);
      await n.langkah(`Form sudah terisi dari ${K1} (kode kosong) → isi Kode "${K2}" & plat baru`);
      await f().getByRole('textbox', { name: 'Kode Kendaraan' }).fill(K2);
      await f().getByRole('textbox', { name: 'Plat Nomor' }).fill(plat + ' D');
      for (let i = 0; i < 2; i++) { await f().getByRole('button', { name: 'Selanjutnya' }).click(); await n.jeda(600); }
      await simpanForm(n, p);
      await p.goto({ search: awal });
      await expect.poll(() => p.totalData()).toBe(2);
      await n.sorot(p.tabel, 1_800);
      await n.langkah(`✅ Sekarang ada 2 kendaraan: ${K1} & ${K2}`, 1_500);
    },
  };
  const sembunyi: Babak = {
    judul: 'Sembunyikan → filter Tersembunyi → Tampilkan',
    async jalan() {
      await p.goto({ search: K2 });
      await menuBaris(n, p, p.barisTeks(K2), 'Sembunyikan');
      await expect(p.konfirmasi).toBeVisible();
      await n.sorot(p.konfirmasi, 2_000);
      await p.konfirmasi.getByRole('button', { name: /^(Sembunyikan|Ya.*)$/ }).last().click();
      await sorotToast(n, p);
      await p.goto({ search: K2 });
      await n.langkah('Filter → centang "Tersembunyi"');
      await p.filterAktivasi('Tersembunyi');
      await expect(p.barisTeks(K2)).toHaveCount(1);
      await n.sorot(p.barisTeks(K2), 1_800);
      await n.langkah(`✅ ${K2} ada di daftar Tersembunyi · sekarang "Tampilkan"`);
      await menuBaris(n, p, p.barisTeks(K2), 'Tampilkan');
      if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
        await n.sorot(p.konfirmasi, 1_500);
        await p.konfirmasi.getByRole('button', { name: /^(Tampilkan|Ya.*)$/ }).last().click();
      }
      await sorotToast(n, p);
      await p.goto({ search: K2 });
      await p.menuBaris(K2);
      await expect(p.menu.getByRole('menuitem', { name: 'Sembunyikan', exact: true })).toBeVisible();
      await n.sorot(p.menu, 1_500);
      await page.keyboard.press('Escape');
      await n.langkah(`✅ ${K2} tampil lagi (menu kembali "Sembunyikan")`, 1_500);
    },
  };
  await page.goto('/vehicles');
  await rekamBabak(n, 'Kendaraan · Detail, Duplikasi & Sembunyikan', 'CMS ASDP (dev) · 2 kendaraan uji QA, dihapus di akhir video', [
    tambah, detail, duplikasi, sembunyi, babakHapusMassal(n, p, awal, 2),
  ]);
});
