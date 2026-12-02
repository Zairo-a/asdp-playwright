import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › GRUP KOMPONEN  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/tariff-component-groups):
 *   daftar  GET  cms/tariff/component-groups?search&status[]       (result.content[0].rows)
 *   detail  GET  cms/tariff/component-groups/{id}                  (components: [{ number, id, code, calc_type, is_active }])
 *   simpan  POST cms/tariff/component-groups  { (id), code, name, is_active, components: [id…] }  — urutan = urutan hitung
 *   aksi    POST cms/tariff/component-groups/action  { action: delete|activation, ids }
 * Aturan server: komponen PERSEN harus diletakkan SETELAH Tarif Dasar (TARIF_DASAR, id 4).
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya data uji: grup QAGRA… dan komponen QAKMA… (A persen 10%, B nominal). Tarif Dasar asli hanya DIRUJUK.
 *  - Grup/komponen asli hanya DIBACA. afterAll menghapus grup → komponen uji dan memastikan tidak ada sisa.
 * ID: GRA-01..40, temuan GRA-T…
 */

const G = 'cms/tariff/component-groups';
const K = 'cms/tariff/components';
const AW_GR = 'QAGRA';
const AW_KM = 'QAKMA';
const BASE = 4; // TARIF_DASAR
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';

const grupBaru = (komponen: number[], ubah: Record<string, unknown> = {}) => ({ code: `${AW_GR}${acak(5)}`, name: `QA Grup ${acak(5)}`, is_active: 1, components: komponen, ...ubah });

async function baris(request: APIRequestContext, h: Hdr, url: string, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', url, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, url: string, kode: string) =>
  (await baris(request, h, url, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, url: string, id: number) =>
  (await panggil(request, 'GET', `${url}/${id}`, { headers: h, diam: true })).b?.result ?? null;
const aksi = (request: APIRequestContext, h: Hdr, url: string, action: string, ids: number[]) =>
  panggil(request, 'POST', `${url}/action`, { headers: h, data: { action, ids } });
const urutan = (d: any) => ((d?.components ?? []) as any[]).sort((a, b) => a.number - b.number).map((c) => c.code).join(' → ');

async function bersihkan(request: APIRequestContext, h: Hdr) {
  for (const [url, aw] of [[G, AW_GR], [K, AW_KM]] as const) {
    const ids = (await baris(request, h, url, { search: aw })).rows.filter((x) => String(x.code).startsWith(aw)).map((x) => x.id);
    if (ids.length) await panggil(request, 'POST', `${url}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  }
  let sisa = 0;
  for (const [url, aw] of [[G, AW_GR], [K, AW_KM]] as const) sisa += (await baris(request, h, url, { search: aw })).rows.filter((x) => String(x.code).startsWith(aw)).length;
  return sisa;
}

async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', G, { headers: h, data: isi });
  return { ...j, baris: typeof isi.code === 'string' ? await cariKode(request, h, G, isi.code) : null };
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  const tersimpan = r.baris ?? (r.s < 300 ? (await baris(request, h, G, { search: String(isi.name) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, G, 'delete', [tersimpan.id]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${G} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: ${tersimpan.code} (${tersimpan.summary})` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  return r;
}

test.describe.configure({ mode: 'serial' });

let kmA = 0, kmB = 0, kmX = 0;   // A persen 10%, B nominal, X nominal NONAKTIF
let KODE_A = '', KODE_B = '';
let grId = 0, KODE_GR = '';
let siap = false, grOk = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} data uji QAGRA/QAKMA setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Grup Komponen API — baca', () => {
  test('[Positif] GRA-01 daftar grup: 200; kolom lengkap; jumlah komponen = isi; urutan 1..n tanpa lompat', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await baris(request, h, G);
    expect(s).toBe(200);
    expect(rows.length).toBeGreaterThan(0);
    const salah: string[] = [];
    for (const r of rows) {
      for (const k of ['id', 'code', 'name', 'components', 'summary', 'component_count', 'status', 'is_active']) if (!(k in r)) salah.push(`${r.code}: kolom ${k} tidak ada`);
      const no = (r.components as any[]).map((c) => c.number);
      if (r.component_count !== no.length) salah.push(`${r.code}: component_count ${r.component_count} ≠ isi ${no.length}`);
      if (no.join(',') !== no.map((_, i) => i + 1).join(',')) salah.push(`${r.code}: urutan ${no.join(',')}`);
    }
    console.log(`[INFO] GRA-01 ${rows.length} grup: ${rows.map((r) => `${r.code} [${(r.components as any[]).map((c) => c.code).join('→')}] ${r.status}`).join(' | ')}`);
    catatTemuan({
      id: 'GRA-T01', judul: 'Data daftar grup komponen tidak konsisten (kolom / jumlah / nomor urut)',
      langkah: [LOGIN, `GET ${G}?page=1&limit=100`], ekspektasi: 'Kolom lengkap; component_count = jumlah komponen; nomor urut 1..n',
      aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] GRA-02 semua grup taat aturan: komponen persen selalu SETELAH Tarif Dasar', async ({ request }) => {
    const h = await authHdr(request);
    const langgar: string[] = [];
    for (const r of (await baris(request, h, G)).rows) {
      const kom = ((await detail(request, h, G, r.id))?.components ?? []).sort((a: any, b: any) => a.number - b.number);
      const iBase = kom.findIndex((c: any) => c.id === BASE || c.kind === 'base');
      const persenSalah = kom.filter((c: any, i: number) => c.calc_type === 'percent' && (iBase < 0 || i < iBase));
      if (persenSalah.length) langgar.push(`${r.code} (${r.status}): ${kom.map((c: any) => `${c.code}${c.calc_type === 'percent' ? '%' : ''}`).join(' → ')}`);
    }
    console.log(`[INFO] GRA-02 pelanggaran: ${langgar.join(' | ') || '-'}`);
    catatTemuan({
      id: 'GRA-T02', judul: 'Grup komponen tersimpan melanggar aturan: komponen persen diletakkan sebelum Tarif Dasar (data lama tidak ikut divalidasi)',
      langkah: [LOGIN, `GET ${G}`, `GET ${G}/{id} tiap grup`, 'Cek posisi komponen persen terhadap Tarif Dasar'],
      ekspektasi: 'Tidak ada grup dengan komponen persen sebelum Tarif Dasar (aturan yang sekarang ditolak saat simpan)',
      aktual: langgar.join(' | '), lolos: langgar.length === 0,
    });
  });

  test('[Positif] GRA-03 detail = daftar; filter status & cari menyaring; [Negatif] kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await baris(request, h, G)).rows;
    const salah: string[] = [];
    for (const r of semua) {
      const d = await detail(request, h, G, r.id);
      if (d?.code !== r.code || d?.name !== r.name || d?.is_active !== r.is_active) salah.push(`${r.code}: detail ${d?.code}/${d?.name}/${d?.is_active}`);
      const a = (r.components as any[]).map((c) => c.id).join(','), b = ((d?.components ?? []) as any[]).sort((x, y) => x.number - y.number).map((c) => c.id).join(',');
      if (a !== b) salah.push(`${r.code}: komponen daftar ${a} ≠ detail ${b}`);
    }
    for (const st of ['active', 'inactive']) {
      const r = (await baris(request, h, G, { 'status[]': st })).rows;
      const harap = semua.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (r.length !== harap) salah.push(`status ${st}: ${r.length} (harusnya ${harap})`);
    }
    if (!(await baris(request, h, G, { search: 'STANDAR' })).rows.some((x) => x.code === 'STANDAR')) salah.push('cari STANDAR tidak ketemu');
    if ((await baris(request, h, G, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] GRA-03 ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Negatif] GRA-04 tanpa token / token palsu: daftar, detail, tambah, aksi → 401; tidak ada yang tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = grupBaru([BASE]);
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', G, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${G}/3`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', G, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${G}/action`, { headers: hh, data: { action: 'activation', ids: [3] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
    expect(await cariKode(request, h, G, String(isi.code)), 'grup uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, G, 3))?.is_active, 'status STANDAR tidak berubah').toBe(0);
  });
});

/* =========================== B. SIAPKAN & VALIDASI =========================== */
test.describe('Grup Komponen API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] GRA-20 siapkan komponen uji A (10%), B (Rp 1.000), X (nonaktif); tambah grup Tarif Dasar → A → B → urutan benar, Aktif', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const km = async (ubah: Record<string, unknown>) => {
      const isi = { code: `${AW_KM}${acak(5)}`, name: `QA Komponen ${acak(5)}`, kind: 'other', calc_type: 'fixed', value: 1000, charge_per: 'booking', coa_code: '4100099', revenue_segment: 'other', is_discountable: 0, is_active: 1, taxes: [], ...ubah };
      const r = await panggil(request, 'POST', K, { headers: h, data: isi });
      expect(r.s, `komponen uji: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
      return { id: (await cariKode(request, h, K, isi.code))!.id as number, kode: isi.code };
    };
    const a = await km({ kind: 'surcharge', calc_type: 'percent', value: 0.1, charge_per: 'item' });
    const b = await km({});
    const x = await km({ is_active: 0 });
    kmA = a.id; kmB = b.id; kmX = x.id; KODE_A = a.kode; KODE_B = b.kode;
    siap = true;
    const isi = grupBaru([BASE, kmA, kmB]);
    const r = await tambah(request, h, isi);
    expect(r.s, `grup diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    grId = r.baris.id; KODE_GR = String(isi.code);
    const d = await detail(request, h, G, grId);
    expect(urutan(d)).toBe(`TARIF_DASAR → ${KODE_A} → ${KODE_B}`);
    expect(d.is_active).toBe(1);
    expect(r.baris.component_count).toBe(3);
    grOk = true;
  });

  test('[Negatif] GRA-10 simpan kosong → 422 (4 kolom wajib); daftar komponen kosong → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', G, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['code', 'components', 'is_active', 'name']);
    await harusDitolak(request, h, 'GRA-T10', 'Grup komponen tanpa komponen sama sekali diterima', grupBaru([]));
  });

  test('[Negatif] GRA-11 kode grup dobel → ditolak', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', G, { headers: h, data: grupBaru([BASE], { code: KODE_GR, name: 'QA Grup Ganda' }) });
    const sama = (await baris(request, h, G, { search: KODE_GR })).rows.filter((x) => x.code === KODE_GR);
    catatTemuan({
      id: 'GRA-T11', judul: 'Kode grup komponen ganda diterima server', langkah: [LOGIN, `POST ${G} dengan kode ${KODE_GR} yang sudah ada`],
      ekspektasi: 'Ditolak 422; tetap 1 baris', aktual: `${r.s} ${r.b?.message ?? ''}; baris: ${sama.length} (${sama.map((x) => x.name).join(', ')})`,
      lolos: r.s === 422 && sama.length === 1 && sama[0].name !== 'QA Grup Ganda',
    });
  });

  test('[Negatif] GRA-12 komponen persen SEBELUM Tarif Dasar → ditolak "harus setelah Tarif Dasar"', async ({ request }) => {
    test.skip(!siap, 'GRA-20 gagal');
    const h = await authHdr(request);
    const r = await harusDitolak(request, h, 'GRA-T12', 'Grup dengan komponen persen sebelum Tarif Dasar diterima', grupBaru([kmA, BASE]));
    expect(JSON.stringify(r.b ?? {}), 'pesan menyebut urutan Tarif Dasar').toMatch(/base fare|tarif dasar/i);
  });

  test('[Negatif] GRA-14 kode huruf kecil / berspasi / terlalu panjang; komponen tidak ada; komponen dipasang 2× → ditolak', async ({ request }) => {
    test.skip(!siap, 'GRA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima kode grup huruf kecil', grupBaru([BASE], { code: `qagra${acak(4).toLowerCase()}` }));
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima kode grup berspasi / bertanda baca', grupBaru([BASE], { code: `${AW_GR} ${acak(3)}-X` }));
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima kode grup 300 karakter', grupBaru([BASE], { code: `${AW_GR}${'X'.repeat(295)}` }));
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima nama grup 300 karakter', grupBaru([BASE], { name: `QA ${'N'.repeat(297)}` }));
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima grup dengan komponen yang tidak ada (id 999999)', grupBaru([BASE, 999999]));
    await harusDitolak(request, h, 'GRA-T14', 'Server menerima komponen yang sama dipasang dua kali dalam satu grup', grupBaru([BASE, kmB, kmB]));
  });

  test('[Negatif] GRA-15 memasang komponen NONAKTIF ke grup baru → ditolak', async ({ request }) => {
    test.skip(!siap, 'GRA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'GRA-T15', 'Komponen NONAKTIF bisa dipasang ke grup baru lewat API (di layar tidak ditawarkan)', grupBaru([BASE, kmX]),
      'Ditolak 422 "komponen nonaktif tidak bisa dipakai"');
  });

  test('[Edge] GRA-13 grup hanya berisi Tarif Dasar → diterima "1 Tarif Dasar"', async ({ request }) => {
    const h = await authHdr(request);
    const r = await tambah(request, h, grupBaru([BASE]));
    expect(r.s, `diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(urutan(await detail(request, h, G, r.baris.id))).toBe('TARIF_DASAR');
    await aksi(request, h, G, 'delete', [r.baris.id]);
  });

  test('[Edge] GRA-16 grup TANPA Tarif Dasar (hanya komponen nominal) → diterima atau ditolak? [perlu konfirmasi]', async ({ request }) => {
    test.skip(!siap, 'GRA-20 gagal');
    const h = await authHdr(request);
    const r = await tambah(request, h, grupBaru([kmB]));
    if (r.baris) await aksi(request, h, G, 'delete', [r.baris.id]);
    console.log(`[INFO] GRA-16 grup tanpa Tarif Dasar → ${r.s} ${r.b?.message ?? ''}`);
    catatTemuan({
      id: 'GRA-T16', judul: 'Grup komponen tanpa Tarif Dasar diterima [perlu konfirmasi]',
      langkah: [LOGIN, `POST ${G} components: [${KODE_B}] (tanpa TARIF_DASAR)`],
      ekspektasi: 'Perlu konfirmasi PM: apakah setiap grup wajib berisi Tarif Dasar? Bila wajib → ditolak 422',
      aktual: `${r.s} ${r.b?.message ?? ''}`, lolos: r.s >= 400 && r.s < 500,
    });
    expect(r.s).toBeLessThan(500);
  });
});

/* =========================== C. UBAH & DAMPAK =========================== */
test.describe('Grup Komponen API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  const ubahGrup = (request: APIRequestContext, h: Hdr, d: any, ubah: Record<string, unknown>) =>
    panggil(request, 'POST', G, { headers: h, data: { id: d.id, code: d.code, name: d.name, is_active: d.is_active, components: ((d.components ?? []) as any[]).sort((a, b) => a.number - b.number).map((c) => c.id), ...ubah } });

  test('[Positif] GRA-21 ubah urutan (B naik di atas A) → "Tarif Dasar → B → A"; kode tetap; tidak jadi data ganda', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const r = await ubahGrup(request, h, await detail(request, h, G, grId), { components: [BASE, kmB, kmA] });
    expect(r.s, `ubah diterima: ${r.b?.message}`).toBeLessThan(300);
    const d = await detail(request, h, G, grId);
    expect(urutan(d)).toBe(`TARIF_DASAR → ${KODE_B} → ${KODE_A}`);
    expect(d.code).toBe(KODE_GR);
    expect((await baris(request, h, G, { search: AW_GR })).rows.filter((x) => x.id === grId).length).toBe(1);
  });

  test('[Positif] GRA-22 lepas komponen terakhir → grup berisi 2 komponen', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const r = await ubahGrup(request, h, await detail(request, h, G, grId), { components: [BASE, kmB] });
    expect(r.s, `ubah diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(urutan(await detail(request, h, G, grId))).toBe(`TARIF_DASAR → ${KODE_B}`);
    expect((await cariKode(request, h, G, KODE_GR))?.component_count).toBe(2);
  });

  test('[Edge] GRA-23 nama grup sama (kode beda) → ditolak', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const nama = (await detail(request, h, G, grId)).name;
    await harusDitolak(request, h, 'GRA-T23', 'Nama grup komponen yang sudah dipakai diterima (sama dengan GR-T04)', grupBaru([BASE], { name: nama }), 'Ditolak 422 "nama grup sudah dipakai"');
  });

  test('[Edge] GRA-24 ubah KODE grup → berubah, atau ditolak jelas (bukan diabaikan diam-diam)', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const kodeLain = `${AW_GR}${acak(5)}`;
    const r = await ubahGrup(request, h, await detail(request, h, G, grId), { code: kodeLain });
    const kode = (await detail(request, h, G, grId)).code;
    if (kode === kodeLain) KODE_GR = kodeLain;
    console.log(`[INFO] GRA-24 ${r.s} ${r.b?.message ?? ''}; kode sekarang ${kode}`);
    catatTemuan({
      id: 'GRA-T24', judul: 'Ubah kode grup dijawab "berhasil" tetapi kodenya tidak berubah (diabaikan diam-diam)',
      langkah: [LOGIN, `POST ${G} { id: ${grId}, code: ${kodeLain}, … }`],
      ekspektasi: 'Kode berubah, ATAU ditolak 4xx dengan pesan "kode tidak bisa diubah"', aktual: `${r.s} ${r.b?.message ?? ''}; kode sekarang ${kode}`,
      lolos: !(r.s < 300 && kode !== kodeLain),
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Dampak] GRA-30 komponen di dalam grup dinonaktifkan → tetap terbaca di detail grup & ditandai nonaktif', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, K, 'activation', [kmB])).s).toBeLessThan(300);
    try {
      expect((await detail(request, h, K, kmB)).is_active, 'B jadi nonaktif').toBe(0);
      const c = ((await detail(request, h, G, grId))?.components ?? []).find((x: any) => x.id === kmB);
      const ringkas = (await cariKode(request, h, G, KODE_GR))?.components?.find((x: any) => x.id === kmB);
      catatTemuan({
        id: 'GRA-T30', judul: 'Komponen nonaktif di dalam grup hilang / tidak ditandai nonaktif (sama dengan GR-T05)',
        langkah: [LOGIN, `Grup ${KODE_GR} berisi ${KODE_B}`, `POST ${K}/action activation → ${KODE_B} nonaktif`, `GET ${G}/${grId} dan GET ${G}`],
        ekspektasi: 'Komponen tetap ada di detail & daftar grup, dengan is_active 0',
        aktual: `detail: ${c ? `ada, is_active ${c.is_active}` : 'TIDAK ADA'}; daftar: ${ringkas ? `ada, is_active ${ringkas.is_active}` : 'TIDAK ADA'}`,
        lolos: !!c && c.is_active === 0 && !!ringkas && ringkas.is_active === 0,
      });
    } finally {
      await aksi(request, h, K, 'activation', [kmB]);
      expect((await detail(request, h, K, kmB)).is_active, 'B aktif lagi').toBe(1);
    }
  });

  test('[Dampak] GRA-31 perubahan grup tercatat di Riwayat Perubahan Tarif', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    const items: any[] = (await panggil(request, 'GET', 'cms/tariff/rates/versions', { headers: h, params: { page: 1, limit: 30 }, diam: true })).b?.result?.items ?? [];
    const terkait = items.filter((x) => JSON.stringify(x).includes(KODE_GR) || /group|grup/i.test(String(x.source)));
    catatTemuan({
      id: 'GRA-T31', judul: 'Perubahan grup komponen tidak tercatat di Riwayat Perubahan Tarif (sama dengan GR-T06)',
      langkah: [LOGIN, `Grup ${KODE_GR}: tambah, ubah urutan, lepas komponen (GRA-20..22)`, 'GET cms/tariff/rates/versions'],
      ekspektasi: 'Ada entri riwayat perubahan grup (jejak audit)',
      aktual: terkait.length ? `Ada ${terkait.length} entri` : `Tidak ada entri; 5 terbaru: ${items.slice(0, 5).map((x) => `#${x.id} ${x.source}`).join(', ')}`,
      lolos: terkait.length > 0,
    });
  });

  test('[Positif] GRA-40 nonaktifkan → aktifkan grup; hapus grup → hilang; komponen uji dihapus; tidak ada sisa', async ({ request }) => {
    test.skip(!grOk, 'GRA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, G, 'activation', [grId])).s).toBeLessThan(300);
    expect((await detail(request, h, G, grId)).is_active, 'grup jadi nonaktif').toBe(0);
    expect((await baris(request, h, G, { 'status[]': 'inactive', search: KODE_GR })).rows.some((x) => x.id === grId), 'ada di filter nonaktif').toBe(true);
    expect((await aksi(request, h, G, 'activation', [grId])).s).toBeLessThan(300);
    expect((await detail(request, h, G, grId)).is_active, 'grup aktif lagi').toBe(1);
    const hp = await aksi(request, h, G, 'delete', [grId]);
    expect(hp.s, `hapus grup: ${hp.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, G, grId), 'grup terhapus').toBeNull();
    expect(await bersihkan(request, h), 'tidak ada sisa QAGRA/QAKMA').toBe(0);
  });
});
