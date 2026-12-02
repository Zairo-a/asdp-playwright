import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › VOUCHER  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/voucher):
 *   daftar   GET  cms/vouchers?page&limit&search&voucher_type[]&bundling[]&status[]&activation[]&print_from&print_to
 *   detail   GET  cms/vouchers/{kode}         · pemakaian GET cms/vouchers/{kode}/usage   · template GET cms/vouchers/template
 *   buat     POST cms/vouchers   { code_prefix, voucher_type, voucher_value, max_discount, quota, print_count, date_from/to,
 *                                  departure_from/to, active_days[], location_mode, routes[], …, is_global, is_active, send_voucher }
 *   aksi     POST cms/vouchers/action  { action: delete|…, ids: [kode] }
 *
 * PENGAMAN KHUSUS (riwayat 25 Nov 2026: percobaan berulang lewat API membuat 22 voucher QA & server memutus koneksi):
 *  - Permintaan BUAT voucher dikirim SATU KALI (tanpa kirim-ulang otomatis). Kalau koneksi putus → test berhenti,
 *    voucher uji QAVC… langsung dibersihkan.
 *  - Jumlah cetak SELALU 1 dan Aktivasi OFF (tidak bisa dipakai pelanggan). TIDAK ada uji "jumlah cetak sangat besar".
 *  - Hanya voucher berprefix QAVC yang dihapus. Keputusan user 2 Des 2026: termasuk 1 voucher uji.
 * ID: VCA-01..21, temuan VCA-T…
 */

const V = 'cms/vouchers';
const PREFIX = 'QAVC';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const tgl = (hari: number) => { const d = new Date(); d.setDate(d.getDate() + hari); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const bulanIni = () => { const d = new Date(); const akhir = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); const p = (n: number) => String(n).padStart(2, '0'); return { print_from: `${d.getFullYear()}-${p(d.getMonth() + 1)}-01`, print_to: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(akhir)}` }; };

const voucherBaru = (ubah: Record<string, unknown> = {}) => ({
  code: null, code_prefix: PREFIX, voucher_type: 0, voucher_value: 1000, max_discount: null, quota: 1, print_count: 1,
  date_from: tgl(0), date_to: tgl(61), date_from_time: null, date_to_time: null,
  departure_from: tgl(60), departure_to: tgl(61), departure_from_time: null, departure_to_time: null,
  active_days: [1, 2, 3, 4, 5, 6, 7], exclusion_dates: null, location_mode: 'route',
  ports: [], routes: [82], schedules: [], services: [], passenger_categories: [], ship_types: [], vehicle_groups: [], business_types: [], channel_groups: [], touchpoints: [],
  payment: null, description: 'QA automation API - voucher uji, dihapus lagi', terms: null, image: '-', voucher_target: null,
  combine_promo: 0, discount_priority: 1, is_global: 0, is_active: 0, send_voucher: 0, customers: [], ...ubah, // prioritas wajib bila tidak digabung promo
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', V, { headers: h, params: { page: 1, limit: 100, ...bulanIni(), ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[], total: j.b?.result?.content?.[0]?.pagination?.total };
}
const vouchersQA = async (request: APIRequestContext, h: Hdr) => (await daftar(request, h, { search: PREFIX })).rows.filter((x) => String(x.code ?? '').startsWith(PREFIX));
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kode = (await vouchersQA(request, h)).map((x) => x.code);
  if (kode.length) await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: kode }, diam: true });
  return (await vouchersQA(request, h)).length;
}
/** Kirim BUAT voucher SATU KALI — tanpa kirim-ulang (riwayat 25 Nov). Koneksi putus → kembalikan s = 0. */
async function kirimSekali(request: APIRequestContext, h: Hdr, isi: unknown): Promise<{ s: number; b: any; galat?: string }> {
  try {
    const r = await request.fetch(V, { method: 'POST', headers: h, data: JSON.stringify(isi), timeout: 60_000 });
    let b: any; try { b = await r.json(); } catch { b = (await r.text().catch(() => '')).slice(0, 200); }
    console.log(`→ POST ${V} ${JSON.stringify(isi).slice(0, 260)}\n← ${r.status()} ${JSON.stringify({ message: b?.message, errors: b?.errors }).slice(0, 400)}`);
    return { s: r.status(), b };
  } catch (e) {
    console.log(`[PERINGATAN] POST ${V} terputus (tidak dikirim ulang): ${String(e).slice(0, 200)}`);
    return { s: 0, b: null, galat: String(e) };
  }
}

test.describe.configure({ mode: 'serial' });

let KODE = '';
let putus = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} voucher ${PREFIX}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Voucher API — baca', () => {
  test('[Positif] VCA-01 daftar: 14 kolom; filter tipe/bundling/status/aktivasi/periode cetak diterima; cari acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect((d.b?.result?.content?.[0]?.columns ?? []).map((c: any) => c.key)).toEqual(['code', 'departure_period', 'active_period', 'active_days', 'voucher_type', 'voucher_value', 'max_discount', 'payment', 'print_time', 'print_officer', 'quota_per_phone', 'quota', 'status', 'activation']);
    const salah: string[] = [];
    for (const [k, vals] of [['voucher_type[]', ['0', '1', '2']], ['bundling[]', ['1', '0']], ['status[]', ['1', '0']], ['activation[]', ['active', 'inactive']]] as const)
      for (const v of vals) { const r = await daftar(request, h, { [k]: v }); if (r.s !== 200) salah.push(`${k}=${v} → ${r.s}`); }
    const lama = await daftar(request, h, { print_from: '2020-01-01', print_to: '2020-01-31' });
    if (lama.s !== 200) salah.push(`periode cetak 2020 → ${lama.s}`);
    const terbalik = await daftar(request, h, { print_from: '2026-12-31', print_to: '2026-12-01' });
    if (terbalik.s >= 500) salah.push(`periode cetak terbalik → ${terbalik.s}`);
    const acakV = await daftar(request, h, { search: `ZZ${acak(8)}` });
    if (acakV.rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] VCA-01 ${d.rows.length} voucher bulan ini; periode terbalik → ${terbalik.s}; ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] VCA-02 template voucher: tipe sah (0 Diskon / 1 Harga Tetap / 2 Freepass) & nilai > 0', async ({ request }) => {
    const h = await authHdr(request);
    const t = await panggil(request, 'GET', `${V}/template`, { headers: h, diam: true });
    expect(t.s).toBe(200);
    const tpl: any[] = t.b?.result ?? [];
    console.log(`[INFO] VCA-02 ${tpl.length} template: ${tpl.map((x) => `${x.name?.join?.(' ') ?? x.name} tipe ${x.data?.voucher_type} (${x.source})`).join(' | ')}`);
    expect(tpl.length).toBeGreaterThan(0);
    const salah = tpl.filter((x) => ![0, 1, 2].includes(x.data?.voucher_type) || (x.source !== 'custom' && !(x.data?.voucher_value > 0))).map((x) => JSON.stringify(x.data)); // Custom: nilai diisi pengguna
    expect(salah).toEqual([]);
  });

  test('[Negatif] VCA-03 detail & pemakaian voucher yang tidak ada → 404 rapi', async ({ request }) => {
    const h = await authHdr(request);
    const kode = `QAVCTIDAKADA${acak(4)}`;
    const d = await panggil(request, 'GET', `${V}/${kode}`, { headers: h });
    const u = await panggil(request, 'GET', `${V}/${kode}/usage`, { headers: h });
    console.log(`[INFO] VCA-03 detail → ${d.s} "${d.b?.message ?? ''}"; pemakaian → ${u.s} "${u.b?.message ?? ''}"`);
    expect(d.s).toBe(404);
    expect(u.s, 'bukan error server').toBeLessThan(500);
    catatTemuan({
      id: 'VCA-T03', judul: 'Pemakaian voucher yang TIDAK ADA dijawab 200 "Success!" (daftar kosong), bukan 404', langkah: [LOGIN, `GET ${V}/${kode}/usage (kode tidak ada)`],
      ekspektasi: '404 "voucher tidak ditemukan" (sama seperti detail)', aktual: `${u.s} "${u.b?.message ?? ''}"`, lolos: u.s === 404,
    });
  });

  test('[Negatif] VCA-04 tanpa token / token palsu: daftar, detail, template, buat, aksi → 401; tidak ada voucher dibuat', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const sebelum = (await vouchersQA(request, h)).length;
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', V, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${V}/QAVCX`, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${V}/template`, { headers: hh })).s);
      hasil.push((await kirimSekali(request, hh, voucherBaru())).s);
      hasil.push((await panggil(request, 'POST', `${V}/action`, { headers: hh, data: { action: 'delete', ids: ['QAVCX'] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect((await vouchersQA(request, h)).length, 'tidak ada voucher QAVC dibuat').toBe(sebelum);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Voucher API — validasi buat', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] VCA-10 buat kosong → 422 dengan kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa voucher QAVC lama dibersihkan').toBe(0);
    const r = await kirimSekali(request, h, {});
    test.skip(r.s === 0, 'koneksi diputus server — test dihentikan (lihat riwayat 25 Nov)');
    expect(r.s).toBe(422);
    console.log(`[INFO] VCA-10 kolom wajib: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
    expect(Object.keys(r.b?.errors ?? {}).length, 'ada kolom wajib').toBeGreaterThan(0);
    expect((await vouchersQA(request, h)).length).toBe(0);
  });

  test('[Negatif] VCA-11 kuota 0; jumlah cetak 0; nilai 0 / minus; periode berangkat terbalik; prefix bersimbol → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    const kasus: [string, Record<string, unknown>][] = [
      ['kuota 0 — VC-11', { quota: 0 }],
      ['jumlah cetak 0 — VC-11', { print_count: 0 }],
      ['nilai voucher 0', { voucher_value: 0 }],
      ['nilai voucher minus (-1000)', { voucher_value: -1000 }],
      ['periode berangkat terbalik (akhir sebelum awal)', { departure_from: tgl(61), departure_to: tgl(60) }],
      ['periode aktif berakhir sebelum mulai', { date_from: tgl(10), date_to: tgl(5) }],
      ['prefix kode bersimbol / berspasi', { code_prefix: 'QAVC #!' }],
      ['tipe voucher yang tidak dikenal (9)', { voucher_type: 9 }],
    ];
    const hasil: string[] = [];
    for (const [nama, ubah] of kasus) {
      const r = await kirimSekali(request, h, voucherBaru(ubah));
      if (r.s === 0) { putus = true; hasil.push(`${nama} → koneksi diputus`); break; }
      const tercipta = await vouchersQA(request, h);
      if (tercipta.length) await bersihkan(request, h);
      hasil.push(`${nama} → ${r.s}${r.s === 422 ? ` (karena: ${Object.keys(r.b?.errors ?? {}).join(', ')})` : ''}${tercipta.length ? ` — TERCIPTA ${tercipta.length} voucher (${tercipta.map((x) => x.code).join(',')}, dihapus lagi)` : ''}`);
      catatTemuan({
        id: 'VCA-T11', judul: `Server menerima voucher dengan ${nama}`, langkah: [LOGIN, `POST ${V} ${JSON.stringify(ubah)} (prefix QAVC, cetak 1, Aktivasi OFF)`],
        ekspektasi: nama.startsWith('prefix') ? 'Ditolak 422, ATAU simbol/spasi dibuang dari kode voucher' : 'Ditolak 422; tidak ada voucher tercipta', aktual: hasil[hasil.length - 1],
        lolos: (r.s >= 400 && r.s < 500 && !tercipta.length) || (nama.startsWith('prefix') && tercipta.every((x) => /^[A-Z0-9]+$/.test(x.code))),
      });
      expect(r.s, `${nama}: bukan error server`).toBeLessThan(500);
    }
    console.log(`[INFO] VCA-11 ${hasil.join(' | ')}`);
    test.skip(putus, 'koneksi diputus server — test dihentikan, voucher QAVC dibersihkan di afterAll');
  });
});

/* =========================== C. BUAT & HAPUS 1 VOUCHER UJI =========================== */
test.describe('Voucher API — buat & hapus 1 voucher uji', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] VCA-20 buat 1 voucher uji (Diskon Rp 1.000, QAVC, LMB-PGA, H+60, cetak 1, Aktivasi OFF) → 1 baris, detail benar, pemakaian 0', async ({ request }) => {
    test.skip(putus, 'koneksi sempat diputus server di VCA-11');
    const h = await authHdr(request);
    expect((await vouchersQA(request, h)).length, 'mulai tanpa voucher QAVC').toBe(0);
    const r = await kirimSekali(request, h, voucherBaru());
    test.skip(r.s === 0, 'koneksi diputus server — tidak dikirim ulang');
    const v = await vouchersQA(request, h);
    console.log(`[INFO] VCA-20 → ${r.s} ${r.b?.message ?? ''}; voucher QAVC tercipta: ${v.map((x) => x.code).join(', ') || '-'}`);
    catatTemuan({
      id: 'VCA-T20', judul: 'Buat 1 voucher (jumlah cetak 1) menghasilkan jumlah voucher yang tidak sesuai', langkah: [LOGIN, `POST ${V} prefix QAVC, cetak 1, Aktivasi OFF`],
      ekspektasi: 'Tepat 1 voucher QAVC tercipta', aktual: `${r.s}; tercipta ${v.length}`, lolos: v.length === 1,
    });
    expect(r.s, `buat diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(v.length, 'voucher QAVC tercipta').toBeGreaterThan(0);
    KODE = v[0].code;
    const d = (await panggil(request, 'GET', `${V}/${encodeURIComponent(KODE)}`, { headers: h, diam: true })).b?.result;
    console.log(`[INFO] VCA-20 detail ${JSON.stringify(d).slice(0, 500)}`);
    expect(d, 'detail terbuka').toBeTruthy();
    expect(KODE.startsWith(PREFIX), 'kode berprefix QAVC').toBe(true);
    const teks = JSON.stringify(d);
    expect(teks, 'nilai Rp 1.000').toMatch(/1000/);
    expect(Number(d?.is_active ?? d?.activation === 'active'), 'Aktivasi OFF').toBe(0);
    const u = await panggil(request, 'GET', `${V}/${encodeURIComponent(KODE)}/usage`, { headers: h, diam: true });
    expect(u.s, 'pemakaian terbuka').toBe(200);
    const pakai = (u.b?.result?.content?.[0]?.rows ?? u.b?.result?.rows ?? []).length;
    expect(pakai, 'belum dipakai').toBe(0);
  });

  test('[Positif] VCA-21 hapus voucher uji → hilang; tidak ada sisa QAVC', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!KODE && (await vouchersQA(request, h)).length === 0, 'tidak ada voucher uji');
    const kode = KODE ? [KODE] : (await vouchersQA(request, h)).map((x) => x.code);
    const r = await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: kode } });
    expect(r.s, `hapus: ${r.b?.message}`).toBeLessThan(300);
    if (KODE) expect((await panggil(request, 'GET', `${V}/${encodeURIComponent(KODE)}`, { headers: h, diam: true })).s, 'detail tidak ada lagi').toBe(404);
    expect(await bersihkan(request, h), 'tidak ada sisa QAVC').toBe(0);
  });
});
