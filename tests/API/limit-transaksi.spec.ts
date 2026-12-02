import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KUOTA › LIMIT TRANSAKSI  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/capacity-limits):
 *   daftar  GET  cms/capacity/customer-limits?page&limit&search&status[]   (result.content[0].rows; id = kode)
 *   detail  GET  cms/capacity/customer-limits/{kode}
 *   simpan  POST cms/capacity/customer-limits  (tanpa id = tambah, dengan id = ubah)
 *           { code, name, priority, customer_categories[], merchants[], list_channel[], outlets[], max_pending,
 *             max_per_window, window_unit: hour|day|week|month|year, max_outstanding, is_active }
 *   aksi    POST cms/capacity/customer-limits/action  { action: delete, ids: [kode] }
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Aturan AKTIF langsung membatasi booking pelanggan → aturan uji "QA-LIM-…" SELALU NONAKTIF (tidak pernah diaktifkan),
 *    sama seperti test layar yang disetujui user 25 Nov. Dihapus lagi. Aturan asli hanya DIBACA.
 * ID: LTA-01..22, temuan LTA-T…
 */

const L = 'cms/capacity/customer-limits';
const AW = 'QA-LIM-';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const kodeBaru = () => `${AW}${acak(4)}`;
const aturanBaru = (ubah: Record<string, unknown> = {}) => ({
  code: kodeBaru(), name: `QA Limit ${acak(4)}`, priority: 0, customer_categories: ['PMR'], merchants: [], list_channel: [], outlets: [1],
  max_pending: 99, max_per_window: null, window_unit: null, max_outstanding: null, is_active: 0, ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', L, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0] ?? {};
  return { ...j, rows: (tb.rows ?? []) as any[], kolom: (tb.columns ?? []).map((c: any) => c.key) };
}
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => { const j = await panggil(request, 'GET', `${L}/${encodeURIComponent(kode)}`, { headers: h, diam: true }); return j.s === 200 ? j.b?.result ?? null : null; };
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: string[]) => panggil(request, 'POST', `${L}/action`, { headers: h, data: { action, ids } });
const qaRows = async (request: APIRequestContext, h: Hdr) => (await daftar(request, h, { search: 'QA' })).rows.filter((x) => /^QA[- ]?LIM/i.test(String(x.code)));
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const ids = (await qaRows(request, h)).map((x) => x.code);
  if (ids.length) await panggil(request, 'POST', `${L}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  return (await qaRows(request, h)).length;
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const sebelum = new Set((await daftar(request, h)).rows.map((x) => x.code));
  const r = await panggil(request, 'POST', L, { headers: h, data: isi });
  const baru = (await daftar(request, h)).rows.filter((x) => !sebelum.has(x.code));
  if (baru.length) await aksi(request, h, 'delete', baru.map((x) => x.code));
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${L} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
    aktual: baru.length ? `Diterima (${r.s}) dan tersimpan: ${baru.map((x) => `${x.code} (${x.status})`).join(', ')} — sudah dihapus lagi` : `${r.s} ${r.b?.message ?? ''}`,
    lolos: r.s >= 400 && r.s < 500 && !baru.length,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 55)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
  return { r, baru };
}

test.describe.configure({ mode: 'serial' });

let KODE = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} aturan ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Limit Transaksi API — baca', () => {
  test('[Positif] LTA-01 daftar: 11 kolom; filter status; cari kode/nama; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(d.kolom).toEqual(['priority', 'code', 'name', 'customer_categories', 'merchants', 'list_channel', 'outlets', 'max_pending', 'max_per_window', 'max_outstanding', 'status']);
    console.log(`[INFO] LTA-01 ${d.rows.length} aturan: ${d.rows.map((r) => `${r.code} p${r.priority} ${r.status}`).join(' | ')}`);
    const salah: string[] = [];
    for (const [st, v] of [['active', 1], ['inactive', 0]] as const) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      if (f.some((x) => Number(x.is_active) !== v) || f.length !== d.rows.filter((x) => Number(x.is_active) === v).length) salah.push(`status ${st}: ${f.length}`);
    }
    const k = d.rows[0]?.code;
    if (k && !(await daftar(request, h, { search: k })).rows.some((x) => x.code === k)) salah.push(`cari ${k} tidak ketemu`);
    if (d.rows[0] && !(await daftar(request, h, { search: String(d.rows[0].name).toLowerCase().slice(0, 5) })).rows.some((x) => x.code === k)) salah.push('cari nama huruf kecil tidak ketemu');
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    expect(salah).toEqual([]);
  });

  test('[Positif] LTA-02 data wajar: maks per rentang punya satuan waktu; batas ≥ 1; prioritas 0–10; format kode; aturan aktif tidak kembar', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const salah: string[] = [];
    for (const r of rows) {
      if ((r.max_per_window !== null) !== (r.window_unit !== null)) salah.push(`${r.code}: maks per rentang ${r.max_per_window} tetapi satuan ${r.window_unit}`);
      for (const k of ['max_pending', 'max_per_window', 'max_outstanding']) if (r[k] !== null && !(Number(r[k]) >= 1)) salah.push(`${r.code}: ${k} ${r[k]}`);
      if (r.max_pending === null && r.max_per_window === null && r.max_outstanding === null) salah.push(`${r.code}: tanpa batas sama sekali`);
      if (!(r.priority >= 0 && r.priority <= 10)) salah.push(`${r.code}: prioritas ${r.priority}`);
      if (!/^[A-Z0-9_-]+$/.test(r.code)) salah.push(`kode "${r.code}"`);
    }
    catatTemuan({ id: 'LTA-T02', judul: 'Data aturan Limit Transaksi tidak wajar', langkah: [LOGIN, `GET ${L}`],
      ekspektasi: 'Maks per rentang ⇔ ada satuan waktu; batas ≥ 1; minimal satu batas; prioritas 0–10; kode huruf besar/angka/-/_', aktual: salah.join(' | '), lolos: salah.length === 0 });
    const cakupan = (r: any) => ['customer_categories', 'merchants', 'list_channel', 'outlets'].map((k) => (r[k] ?? []).map((x: any) => x.code).sort().join(',')).join('|');
    const aktif = rows.filter((r) => r.is_active);
    const kembar = aktif.filter((r, i) => aktif.findIndex((x) => x.priority === r.priority && cakupan(x) === cakupan(r)) !== i).map((r) => r.code);
    catatTemuan({ id: 'LTA-T03', judul: 'Dua aturan Limit Transaksi AKTIF dengan prioritas & cakupan sama — tidak jelas mana yang berlaku', langkah: [LOGIN, `GET ${L}?status[]=active`],
      ekspektasi: 'Tidak ada aturan aktif kembar', aktual: kembar.join(', '), lolos: kembar.length === 0 });
  });

  test('[Positif] LTA-03 detail = daftar', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.code);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      for (const k of ['name', 'priority', 'max_pending', 'max_per_window', 'window_unit', 'max_outstanding', 'is_active']) if (String(d[k]) !== String(r[k])) salah.push(`${r.code}.${k}: ${r[k]} ≠ ${d[k]}`);
      for (const k of ['customer_categories', 'merchants', 'list_channel', 'outlets']) if (JSON.stringify(d[k]) !== JSON.stringify(r[k])) salah.push(`${r.code}.${k} beda`);
    }
    expect(salah).toEqual([]);
  });

  test('[Negatif] LTA-04 tanpa token / token palsu: daftar, detail, simpan, aksi → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = aturanBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', L, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${L}/MTR-12`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', L, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${L}/action`, { headers: hh, data: { action: 'delete', ids: ['MTR-12'] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
    expect(await detail(request, h, String(isi.code)), 'aturan uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, 'MTR-12'))?.is_active, 'MTR-12 tetap ada & aktif').toBe(1);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Limit Transaksi API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] LTA-10 simpan kosong → 422 (kode, nama, prioritas, status, minimal satu batas)', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa aturan QA lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', L, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['code', 'is_active', 'max_pending', 'name', 'priority']);
  });

  test('[Negatif] LTA-11 kode huruf kecil / berspasi / bersimbol; batas 0 / -1 / huruf; rentang tanpa satuan; satuan ngawur; rujukan tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    const kasus: [string, Record<string, unknown>][] = [
      ['kode huruf kecil & berspasi & bersimbol ("qa lim!") — LT-11', { code: `qa lim! ${acak(2).toLowerCase()}` }],
      ['maks pending 0 — LT-11', { max_pending: 0 }],
      ['maks pending -1 — LT-11', { max_pending: -1 }],
      ['maks pending berupa huruf — LT-11', { max_pending: 'abc' }],
      ['maks per rentang TANPA satuan waktu', { max_per_window: 5, window_unit: null }],
      ['satuan waktu yang tidak dikenal', { max_per_window: 5, window_unit: 'abad' }],
      ['kategori pelanggan yang tidak ada', { customer_categories: ['QAXX'] }],
      ['pelabuhan yang tidak ada', { outlets: [999999] }],
      ['merchant yang tidak ada', { merchants: ['QAXXMERCHANT'] }],
      ['channel yang tidak ada', { list_channel: ['qaxx'] }],
      ['prioritas di luar 0–10 (99)', { priority: 99 }],
    ];
    for (const [nama, ubah] of kasus) await harusDitolak(request, h, 'LTA-T11', `Server menerima aturan limit dengan ${nama}`, aturanBaru(ubah));
  });

  test('[Edge] LTA-12 batas 1 → diterima; maks pending 999.999 → diterima; 1.000.000 → ditolak (LIM-B01/B03)', async ({ request }) => {
    const h = await authHdr(request);
    for (const [nama, v] of [['1 (minimum sah)', 1], ['999.999 (maksimum sah)', 999999]] as const) {
      const isi = aturanBaru({ max_pending: v });
      const r = await panggil(request, 'POST', L, { headers: h, data: isi });
      const d = await detail(request, h, String(isi.code));
      if (d) await aksi(request, h, 'delete', [String(isi.code)]);
      console.log(`[INFO] LTA-12 maks pending ${nama} → ${r.s}; tersimpan ${d?.max_pending}; aktif ${d?.is_active}`);
      expect(r.s, `${nama} diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
      expect([d?.max_pending, d?.is_active], `tersimpan ${v}, tetap nonaktif`).toEqual([v, 0]);
    }
    await harusDitolak(request, h, 'LTA-T12', 'Server menerima maks pending 1.000.000 (di atas batas 999.999 — LT-14)', aturanBaru({ max_pending: 1_000_000 }));
  });

  test('[Positif] LTA-20 tambah aturan uji NONAKTIF (Pemerintah · ADONARA, pending 99) → ada di daftar, detail benar', async ({ request }) => {
    const h = await authHdr(request);
    const isi = aturanBaru();
    const r = await panggil(request, 'POST', L, { headers: h, data: isi });
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    KODE = String(isi.code); siap = true;
    const d = await detail(request, h, KODE);
    expect(d, 'aturan uji ada').not.toBeNull();
    expect([d.name, d.priority, d.customer_categories.map((x: any) => x.code), d.outlets.map((x: any) => Number(x.code)), d.max_pending, d.is_active])
      .toEqual([isi.name, 0, ['PMR'], [1], 99, 0]);
    expect((await daftar(request, h, { 'status[]': 'inactive', search: KODE })).rows.some((x) => x.code === KODE), 'ada di filter Nonaktif').toBe(true);
  });

  test('[Negatif] LTA-13 kode aturan dobel → ditolak; aturan lama tidak berubah', async ({ request }) => {
    test.skip(!siap, 'LTA-20 gagal');
    const h = await authHdr(request);
    const nama = (await detail(request, h, KODE)).name;
    const r = await panggil(request, 'POST', L, { headers: h, data: aturanBaru({ code: KODE, name: 'QA Limit GANDA', max_pending: 7 }) });
    const d = await detail(request, h, KODE);
    catatTemuan({
      id: 'LTA-T13', judul: 'Kode aturan limit ganda diterima / menimpa aturan yang sudah ada (LT-12)', langkah: [LOGIN, `POST ${L} (tanpa id) dengan kode ${KODE}`],
      ekspektasi: 'Ditolak 422; aturan lama tetap', aktual: `${r.s} ${r.b?.message ?? ''}; nama sekarang "${d?.name}", pending ${d?.max_pending}`, lolos: r.s === 422 && d?.name === nama && d?.max_pending === 99,
    });
  });
});

/* =========================== C. UBAH & HAPUS =========================== */
test.describe('Limit Transaksi API — ubah & hapus', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif/Edge] LTA-21 ubah nama & maks 5 per Hari → tersimpan, tetap Nonaktif; ubah kode → terkunci / ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'LTA-20 gagal');
    const h = await authHdr(request);
    const namaBaru = `QA Limit EDIT ${acak(3)}`;
    const r = await panggil(request, 'POST', L, { headers: h, data: { id: KODE, ...aturanBaru({ code: KODE, name: namaBaru, max_per_window: 5, window_unit: 'day' }) } });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([d.name, d.max_per_window, d.window_unit, d.is_active]).toEqual([namaBaru, 5, 'day', 0]);
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', L, { headers: h, data: { id: KODE, ...aturanBaru({ code: kodeLain, name: namaBaru, max_per_window: 5, window_unit: 'day' }) } });
    const lama = await detail(request, h, KODE), baru = await detail(request, h, kodeLain);
    console.log(`[INFO] LTA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; lama ${lama ? 'ada' : 'hilang'}, baru ${baru ? 'ada' : 'tidak ada'}`);
    if (!lama && baru) KODE = kodeLain;
    if (lama && baru) await aksi(request, h, 'delete', [kodeLain]);
    catatTemuan({
      id: 'LTA-T21', judul: 'Ubah kode aturan limit dijawab "berhasil" tetapi hasilnya tidak jelas (diabaikan diam-diam / jadi aturan ganda) — layar mengunci kode',
      langkah: [LOGIN, `POST ${L} { id: ${KODE}, code: ${kodeLain} }`], ekspektasi: 'Ditolak 4xx "kode tidak bisa diubah", ATAU kode berubah (kode lama hilang)',
      aktual: `${k.s} ${k.b?.message ?? ''}; lama ${lama ? 'masih ada' : 'hilang'}; baru ${baru ? 'ada' : 'tidak ada'}`, lolos: k.s >= 400 ? !!lama && !baru : !lama && !!baru,
    });
    expect((await detail(request, h, KODE))?.is_active, 'tetap nonaktif').toBe(0);
  });

  test('[Positif] LTA-22 hapus aturan uji → hilang; tidak ada sisa QA-LIM', async ({ request }) => {
    test.skip(!siap, 'LTA-20 gagal');
    const h = await authHdr(request);
    const r = await aksi(request, h, 'delete', [KODE]);
    expect(r.s, `hapus: ${r.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, KODE), 'terhapus').toBeNull();
    expect(await bersihkan(request, h), 'tidak ada sisa QA-LIM').toBe(0);
  });
});
