import { test, expect, type APIRequestContext } from '@playwright/test';
import { MasterLain, acak } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, lihatDiPenjadwalan } from './pages/alur';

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
