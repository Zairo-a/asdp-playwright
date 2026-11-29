import { test, expect, type Page } from '@playwright/test';
import { MasterLain, acak } from '../UI/pages/master-lain.pages';
import { Narasi, simpanVideo } from './pages/narasi';
import { rekamAlur, simpanForm, menuBaris, konfirmasiHapus, lihatDiPenjadwalan, type Tahap } from './pages/alur';

/**
 * VIDEO ALUR POSITIF — KRU (ALLOW_WRITE=1, project "video")
 * Tambah kru (3 langkah, role DRIVER, outlet ADONARA, akun login QA) → [dampak belum pasti] akun di menu Pengguna
 * & pilihan "Kru" di Penjadwalan → Edit telepon → Hapus. Kru "QAKRV…" & akun "qakruv…" DIHAPUS (juga lewat API
 * sebelum & sesudah). Password acak per run, tidak dicetak. Dampak dicatat ✅/⚠️ apa adanya. ID: VID-KR-01
 */
const X = acak(3);
const AW_KR = 'QAKRV';
const AW_USER = 'qakruv';
const NRP = `${AW_KR}${X}`;
const NAMA = `QA VIDEO KRU ${X}`;
const USER = `${AW_USER}${X.toLowerCase()}`;
const PASS = `Qa!${Math.random().toString(36).slice(2, 8)}9X`;
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function baris(req: any, path: string, cari: string): Promise<any[]> {
  const r = await req.fetch(`/api/proxy/cms/${path}?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  return (await r.json().catch(() => null))?.result?.content?.[0]?.rows ?? [];
}
async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    const kru = (await baris(req, 'crews', AW_KR)).filter((x) => String(x.nrp ?? x.code ?? '').toUpperCase().startsWith(AW_KR));
    if (kru.length) await req.fetch('/api/proxy/cms/crews/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: kru.map((x) => x.id ?? x.nrp) }) });
    const usr = (await baris(req, 'users', AW_USER)).filter((x) => String(x.username ?? '').toLowerCase().startsWith(AW_USER));
    if (usr.length) await req.fetch('/api/proxy/cms/users/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: usr.map((x) => x.id) }) });
  } finally {
    await req.dispose();
  }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));
test.afterEach(async ({ page }) => { await simpanVideo(page, 'kru-alur-positif'); });

test('[Video] VID-KR-01 Kru: tambah → (akun di Pengguna, pilihan Kru di Penjadwalan) → edit → hapus', async ({ page }) => {
  const n = new Narasi(page, 'Kru');
  const p = new MasterLain(page, '/crews', 'Kru');
  const f = () => p.form;

  const diPengguna = async (pg: Page, t: Tahap) => {
    const u = new MasterLain(pg, '/users', 'Pengguna');
    await n.langkah(`Buka menu Pengguna → cari akun login kru "${USER}"`);
    await u.goto({ search: USER });
    const ada = (await u.barisTeks(USER).count()) > 0;
    if (ada) await n.sorot(u.barisTeks(USER), 2_000);
    else await n.sorot(u.ringkasan, 1_500);
    const harap = t !== 'hapus';
    await n.langkah(`${ada === harap ? '✅' : '⚠️'} Akun "${USER}" ${ada ? 'ADA' : 'TIDAK ADA'} di menu Pengguna`, 2_000);
    return `Dampak ${t} ke Pengguna ${ada === harap ? '✅' : '⚠️ perlu dicek'}`;
  };

  await rekamAlur(n, {
    judul: 'Kru',
    mulai: '/crews',
    dampakSingkat: 'akun di Pengguna & pilihan Kru di Penjadwalan',
    async tambah() {
      await p.goto();
      await n.langkah('Klik "Tambah" → "Data Kru"');
      await p.bukaTambah('Data Kru');
      await n.langkah(`Langkah 1/3 · NRP "${NRP}", Nama "${NAMA}", kontak, status kepegawaian`);
      await f().getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' }).fill(NRP);
      await f().getByRole('textbox', { name: 'Nama', exact: true }).fill(NAMA);
      await f().getByRole('textbox', { name: 'Telepon' }).fill('081200000077');
      await f().getByRole('textbox', { name: 'Email' }).fill(`${USER}@example.invalid`);
      await f().getByRole('textbox', { name: 'Nomor KTP' }).fill('3200000000007777');
      await f().getByRole('textbox', { name: 'Alamat' }).fill('Jl. Uji Video');
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Status Kepegawaian' }), 'TEST');
      await n.sorot(f(), 1_500);
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('2/3', { exact: true })).toBeVisible();
      await n.langkah('Langkah 2/3 · Nomor SIM');
      await f().getByRole('textbox', { name: 'Nomor SIM' }).fill('QA000000000077');
      await f().getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(f().getByText('3/3', { exact: true })).toBeVisible();
      await n.langkah(`Langkah 3/3 · akun login: username "${USER}", role DRIVER, password (disamarkan), outlet ADONARA`);
      await f().getByRole('textbox', { name: 'Username' }).fill(USER);
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Role' }), 'DRIVER');
      await f().getByRole('textbox', { name: 'Password', exact: true }).fill(PASS);
      await f().getByRole('textbox', { name: 'Konfirmasi Password' }).fill(PASS);
      await p.pilihOpsi(f().getByRole('combobox', { name: 'Outlet' }), 'ADONARA');
      await n.sorot(f(), 1_500);
      await simpanForm(n, p);
      await p.goto({ search: NRP });
      await expect(p.barisTeks(NRP)).toContainText(NAMA);
      await n.langkah(`✅ Kru "${NAMA}" (NRP ${NRP}) muncul di daftar`);
      await n.sorot(p.barisTeks(NRP), 2_000);
    },
    async ubah() {
      await p.goto({ search: NRP });
      await menuBaris(n, p, p.barisTeks(NRP), 'Edit Data');
      await expect(f().getByRole('textbox', { name: 'Nomor Registrasi Pegawai (NRP)' })).toHaveValue(NRP);
      await n.langkah('Ganti Telepon → 081200000066');
      await f().getByRole('textbox', { name: 'Telepon' }).fill('081200000066');
      await n.sorot(f().getByRole('textbox', { name: 'Telepon' }), 1_500);
      for (let i = 0; i < 2; i++) { await f().getByRole('button', { name: 'Selanjutnya' }).click(); await n.jeda(600); }
      const tombol = (await f().getByRole('button', { name: 'Perbarui' }).count()) ? 'Perbarui' : 'Simpan';
      await simpanForm(n, p, tombol, /berhasil|disimpan|diperbarui/i);
      await p.goto({ search: NRP });
      await expect(p.barisTeks(NRP)).toContainText('081200000066');
      await n.langkah('✅ Telepon di daftar sudah 081200000066');
      await n.sorot(p.barisTeks(NRP), 2_000);
    },
    async hapus() {
      await p.goto({ search: NRP });
      await menuBaris(n, p, p.barisTeks(NRP), 'Hapus Data');
      await konfirmasiHapus(n, p);
      await p.goto({ search: NRP });
      await expect(p.barisTeks(NRP)).toHaveCount(0);
      await n.langkah(`✅ Cari "${NRP}" → tidak ada lagi`);
      await n.sorot(p.ringkasan, 1_500);
    },
    async dampak(t) {
      return [await diPengguna(page, t), await lihatDiPenjadwalan(n, 'Kru', NAMA, t)];
    },
  });
});
