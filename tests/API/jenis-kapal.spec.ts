import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › JENIS KAPAL  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/vessel-types):
 *   daftar  GET  cms/vessel-types?page&limit&search&status[]     (result.content[table].rows; vessel_count = "Dipakai N kapal")
 *   detail  GET  cms/vessel-types/{id}
 *   simpan  POST cms/vessel-types  (tanpa id = tambah, dengan id = ubah) { code, name, description, load_types: [passenger|vehicle|package], is_active }
 *   aksi    POST cms/vessel-types/action  { action: delete|activation, ids }
 *   pilihan jenis kapal di form Kapal: GET cms/option/vessel-type   ·   kapal: cms/vessels (vessel_type_id)
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya jenis kapal uji QAJK… dan kapal uji NONAKTIF QAJKP… (hanya untuk JKA-23) — dihapus lagi.
 *  - Jenis kapal & kapal asli hanya DIBACA.
 * ID: JKA-01..24, temuan JKA-T…
 */

const J = 'cms/vessel-types';
const AW = 'QAJK';
const AW_KAPAL = 'QAJKP';
const KAPAL_CONTOH = 'FETW354';
const MUATAN = ['passenger', 'vehicle', 'package'];
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const kodeBaru = () => `${AW}_${acak(4)}`;
const jenisBaru = (ubah: Record<string, unknown> = {}) => ({ code: kodeBaru(), name: `QA JENIS ${acak(5)}`, description: 'QA automation API', load_types: ['passenger', 'vehicle'], is_active: 1, ...ubah });

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', J, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = (j.b?.result?.content ?? []).find((c: any) => c.type === 'table') ?? j.b?.result?.content?.[0];
  return { ...j, rows: (tb?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, kode: string) => (await daftar(request, h, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, id: number) => {
  const j = await panggil(request, 'GET', `${J}/${id}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: number[]) => panggil(request, 'POST', `${J}/action`, { headers: h, data: { action, ids } });
const diOpsi = async (request: APIRequestContext, h: Hdr, id: number) =>
  (((await panggil(request, 'GET', 'cms/option/vessel-type', { headers: h, diam: true })).b?.result ?? []) as any[]).find((x) => String(x.value) === String(id)) ?? null;
async function semuaKapal(request: APIRequestContext, h: Hdr) {
  const k: any[] = [];
  for (const st of ['active', 'inactive']) k.push(...((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st }, diam: true })).b?.result?.content?.[0]?.rows ?? []));
  return k;
}

async function bersihkan(request: APIRequestContext, h: Hdr) {
  for (const st of ['active', 'inactive']) {
    const kapal = ((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st, search: AW_KAPAL }, diam: true })).b?.result?.content?.[0]?.rows ?? [])
      .filter((x: any) => String(x.vehicle_code).startsWith(AW_KAPAL)).map((x: any) => x.vehicle_code);
    if (kapal.length) await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: kapal }, diam: true });
  }
  const ids = (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).toUpperCase().startsWith(AW)).map((x) => x.id);
  if (ids.length) await panggil(request, 'POST', `${J}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  return (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).toUpperCase().startsWith(AW)).length;
}
async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', J, { headers: h, data: isi });
  const kode = String(isi.code ?? '');
  return { ...j, baris: (await cariKode(request, h, kode)) ?? (await cariKode(request, h, kode.toUpperCase())) };
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  const tersimpan = r.baris ?? (r.s < 300 ? (await daftar(request, h, { search: String(isi.name).slice(0, 40) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, 'delete', [tersimpan.id]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${J} ${JSON.stringify(isi).slice(0, 240)}`], ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: "${tersimpan.code}" muatan ${JSON.stringify(tersimpan.load_types)}` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 55)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

test.describe.configure({ mode: 'serial' });

let jId = 0, KODE = '', NAMA = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} jenis kapal uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Jenis Kapal API — baca', () => {
  test('[Positif] JKA-01 daftar: kolom lengkap; filter status; cari kode/nama (huruf kecil); karakter khusus bukan 500; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    console.log(`[INFO] JKA-01 ${rows.length} jenis: ${rows.map((r) => `${r.code}=${r.name} [${(r.load_types ?? []).join('+')}] dipakai ${r.vessel_count}${r.is_active ? '' : '(nonaktif)'}`).join(' | ')}`);
    const salah: string[] = [];
    for (const r of rows) if (['id', 'code', 'name', 'description', 'load_types', 'vessel_count', 'status', 'is_active'].some((k) => !(k in r))) salah.push(`${r.code}: kolom hilang`);
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      const harap = rows.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (f.length !== harap || f.some((x) => Number(x.is_active) !== (st === 'active' ? 1 : 0))) salah.push(`filter ${st}: ${f.length} (harusnya ${harap})`);
    }
    if (!(await daftar(request, h, { search: 'FERRY' })).rows.some((x) => x.code === 'FAST_FERRY')) salah.push('cari FERRY tidak menemukan FAST_FERRY');
    const kecil = (await daftar(request, h, { search: 'ropax' })).rows;
    if (!kecil.length || kecil.some((x) => !/ropax/i.test(`${x.code} ${x.name} ${x.description}`))) salah.push(`cari "ropax": ${kecil.map((x) => x.code).join(',')}`);
    for (const k of ['%', '\\', "'", '<script>']) if ((await daftar(request, h, { search: k })).s >= 500) salah.push(`cari ${k} → 5xx`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] JKA-01 ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] JKA-02 data wajar: jenis muatan tidak kosong & sah; nama unik; kode huruf besar/angka/_', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const kosong = rows.filter((r) => !(r.load_types ?? []).length).map((r) => `${r.code} ("${r.name}", dipakai ${r.vessel_count} kapal)`);
    const ngawur = rows.filter((r) => (r.load_types ?? []).some((x: string) => !MUATAN.includes(x))).map((r) => `${r.code}: ${JSON.stringify(r.load_types)}`);
    catatTemuan({
      id: 'JKA-T01', judul: 'Jenis kapal tersimpan TANPA jenis muatan (penumpang/kendaraan/paket) — bahkan ada yang dipakai kapal',
      langkah: [LOGIN, `GET ${J}?limit=100`, 'Periksa load_types tiap jenis'], ekspektasi: 'Setiap jenis kapal punya minimal 1 jenis muatan yang sah',
      aktual: [...kosong, ...ngawur].join(' | '), lolos: !kosong.length && !ngawur.length,
    });
    const nama = rows.map((r) => String(r.name).trim().toUpperCase());
    const kembar = [...new Set(nama.filter((x, i) => nama.indexOf(x) !== i))];
    const kodeAneh = rows.filter((r) => !/^[A-Z0-9_]+$/.test(r.code)).map((r) => r.code);
    catatTemuan({
      id: 'JKA-T02', judul: 'Nama jenis kapal kembar / kode jenis kapal bersimbol di master', langkah: [LOGIN, `GET ${J}?limit=100`],
      ekspektasi: 'Nama unik; kode hanya HURUF BESAR, angka, _', aktual: [...kembar.map((k) => `nama kembar "${k}"`), ...kodeAneh.map((k) => `kode "${k}"`)].join(' | '),
      lolos: !kembar.length && !kodeAneh.length,
    });
  });

  test('[Positif] JKA-03 detail = daftar; "Dipakai N kapal" = jumlah kapal sungguhan berjenis itu', async ({ request }) => {
    const h = await authHdr(request);
    const kapal = await semuaKapal(request, h);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.id);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      for (const k of ['code', 'name', 'description', 'is_active', 'vessel_count']) if (String(d[k] ?? '') !== String(r[k] ?? '')) salah.push(`${r.code}.${k}: ${r[k]} ≠ ${d[k]}`);
      if (JSON.stringify([...(d.load_types ?? [])].sort()) !== JSON.stringify([...(r.load_types ?? [])].sort())) salah.push(`${r.code}: muatan daftar ≠ detail`);
      const nyata = kapal.filter((v) => v.vessel_type === r.name).length;
      if (nyata !== r.vessel_count) salah.push(`${r.code}: "Dipakai ${r.vessel_count} kapal" tetapi kapal berjenis "${r.name}" ada ${nyata}`);
    }
    console.log(`[INFO] JKA-03 ${kapal.length} kapal; ${salah.join(' | ') || 'semua cocok'}`);
    catatTemuan({
      id: 'JKA-T03', judul: 'Detail jenis kapal / jumlah "Dipakai N kapal" tidak cocok dengan data kapal', langkah: [LOGIN, `GET ${J}`, `GET ${J}/{id}`, 'GET cms/vessels (aktif & nonaktif)'],
      ekspektasi: 'Detail = daftar; vessel_count = jumlah kapal berjenis itu', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] JKA-04 kapal sesuai jenisnya: kuota penumpang → jenis memuat "penumpang"; golongan kendaraan → memuat "kendaraan" [perlu konfirmasi]', async ({ request }) => {
    const h = await authHdr(request);
    const jenis = new Map((await daftar(request, h)).rows.map((r) => [r.id, r]));
    const salah: string[] = [];
    for (const v of await semuaKapal(request, h)) {
      const d = (await panggil(request, 'GET', `cms/vessels/${encodeURIComponent(v.vehicle_code)}`, { headers: h, diam: true })).b?.result;
      const j = jenis.get(d?.vessel_type_id);
      if (!d || !j) continue;
      const pax = (d.class_quotas ?? []).reduce((s: number, q: any) => s + (q.quota ?? 0), 0);
      const kend = (d.vehicle_classes ?? []).reduce((s: number, g: any) => s + (g.qty ?? 0), 0);
      if (pax > 0 && !j.load_types.includes('passenger')) salah.push(`${d.vehicle_code} (${j.code}: ${j.load_types.join('+') || 'tanpa muatan'}) punya kuota penumpang ${pax}`);
      if (kend > 0 && !j.load_types.includes('vehicle')) salah.push(`${d.vehicle_code} (${j.code}: ${j.load_types.join('+') || 'tanpa muatan'}) punya ${kend} unit golongan kendaraan`);
    }
    console.log(`[INFO] JKA-04 ketidaksesuaian: ${salah.length}`);
    catatTemuan({
      id: 'JKA-T04', judul: 'Kapal menyimpan muatan yang tidak sesuai jenis kapalnya (mis. jenis "kendaraan saja" punya kuota penumpang) [perlu konfirmasi]',
      langkah: [LOGIN, `GET ${J} (load_types)`, 'GET cms/vessels/{kode} → class_quotas & vehicle_classes'],
      ekspektasi: 'Kuota penumpang hanya untuk jenis bermuatan penumpang; golongan kendaraan hanya untuk jenis bermuatan kendaraan',
      aktual: salah.slice(0, 6).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Dampak] JKA-05 pilihan jenis kapal di form Kapal = tepat jenis Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const aktif = (await daftar(request, h, { 'status[]': 'active' })).rows.map((r) => String(r.id)).sort();
    const o = (((await panggil(request, 'GET', 'cms/option/vessel-type', { headers: h, diam: true })).b?.result ?? []) as any[]).map((x) => String(x.value)).sort();
    expect(o).toEqual(aktif);
  });

  test('[Negatif] JKA-06 tanpa token / token palsu: daftar, detail, tambah, aksi, pilihan → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = jenisBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', J, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${J}/1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', J, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${J}/action`, { headers: hh, data: { action: 'activation', ids: [1] } })).s);
      hasil.push((await panggil(request, 'GET', 'cms/option/vessel-type', { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await cariKode(request, h, String(isi.code)), 'jenis uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, 1))?.is_active, 'ROPAX_REG tetap aktif').toBe(1);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Jenis Kapal API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] JKA-10 simpan kosong → 422 dengan 3 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', J, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['code', 'is_active', 'name']);
  });

  test('[Negatif] JKA-11 kode bersimbol / 21 karakter; nama 51 karakter; jenis muatan ngawur / kosong; status 5 → ditolak; huruf kecil → ditolak atau dinormalkan', async ({ request }) => {
    const h = await authHdr(request);
    const kecil = `qajk_${acak(3).toLowerCase()}`;
    const rk = await tambah(request, h, jenisBaru({ code: kecil }));
    const tersimpanKecil = (await daftar(request, h, { search: kecil })).rows.find((x) => x.code === kecil);
    for (const x of [rk.baris, tersimpanKecil]) if (x) await aksi(request, h, 'delete', [x.id]);
    catatTemuan({
      id: 'JKA-T11', judul: 'Kode jenis kapal huruf kecil tersimpan apa adanya (tidak dinormalkan ke huruf besar)', langkah: [LOGIN, `POST ${J} { code: "${kecil}" }`],
      ekspektasi: 'Ditolak 422, ATAU tersimpan sebagai huruf besar', aktual: `${rk.s}; tersimpan ${tersimpanKecil ? `"${tersimpanKecil.code}"` : rk.baris ? `"${rk.baris.code}"` : '-'}`, lolos: !tersimpanKecil,
    });
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima kode jenis kapal berspasi / bersimbol', jenisBaru({ code: `QAJK ${acak(2)}#!` }));
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima kode jenis kapal 21 karakter (layar maks 20)', jenisBaru({ code: `${AW}_${'X'.repeat(16)}` }));
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima nama jenis kapal 51 karakter (layar maks 50)', jenisBaru({ name: `QA ${'N'.repeat(48)}` }));
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima jenis muatan yang tidak dikenal ("pesawat")', jenisBaru({ load_types: ['pesawat'] }));
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima jenis kapal TANPA jenis muatan (load_types kosong) — penyebab JKA-T01', jenisBaru({ load_types: [] }), 'Ditolak 422 "pilih minimal satu jenis muatan"');
    await harusDitolak(request, h, 'JKA-T12', 'Server menerima status aktif yang tidak sah (is_active 5)', jenisBaru({ is_active: 5 }));
  });

  test('[Positif] JKA-20 tambah jenis uji Aktif → ada di daftar ("Dipakai 0") & pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const isi = jenisBaru();
    const r = await tambah(request, h, isi);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.baris, 'muncul di daftar').not.toBeNull();
    jId = r.baris.id; KODE = String(isi.code); NAMA = String(isi.name); siap = true;
    const d = await detail(request, h, jId);
    expect([d.code, d.name, d.is_active, d.vessel_count, [...d.load_types].sort().join('+')]).toEqual([KODE, NAMA, 1, 0, 'passenger+vehicle']);
    expect((await diOpsi(request, h, jId))?.label, 'ada di pilihan form Kapal').toBe(NAMA);
  });

  test('[Negatif] JKA-12 kode jenis kapal dobel → ditolak', async ({ request }) => {
    test.skip(!siap, 'JKA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', J, { headers: h, data: jenisBaru({ code: KODE, name: 'QA JENIS GANDA' }) });
    const sama = (await daftar(request, h, { search: KODE })).rows.filter((x) => x.code === KODE);
    catatTemuan({
      id: 'JKA-T13', judul: 'Kode jenis kapal ganda diterima server', langkah: [LOGIN, `POST ${J} dengan kode ${KODE} yang sudah ada`],
      ekspektasi: 'Ditolak 422; tetap 1 baris', aktual: `${r.s} ${r.b?.message ?? ''}; baris ${sama.length} (${sama.map((x) => x.name).join(', ')})`,
      lolos: r.s === 422 && sama.length === 1 && sama[0].name !== 'QA JENIS GANDA',
    });
  });

  test('[Edge] JKA-13 nama jenis kapal sama (kode beda) → ditolak', async ({ request }) => {
    test.skip(!siap, 'JKA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'JKA-T14', 'Nama jenis kapal yang sudah dipakai diterima', jenisBaru({ name: NAMA }), 'Ditolak 422 "nama jenis kapal sudah dipakai"');
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Jenis Kapal API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif/Edge] JKA-21 ubah nama, deskripsi & jenis muatan → tersimpan; ubah kode → terkunci / ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'JKA-20 gagal');
    const h = await authHdr(request);
    const namaBaru = `${NAMA} EDIT`;
    const r = await panggil(request, 'POST', J, { headers: h, data: { id: jId, code: KODE, name: namaBaru, description: 'QA deskripsi diubah', load_types: ['passenger', 'vehicle', 'package'], is_active: 1 } });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, jId);
    expect([d.name, d.description, [...d.load_types].sort().join('+')]).toEqual([namaBaru, 'QA deskripsi diubah', 'package+passenger+vehicle']);
    expect((await diOpsi(request, h, jId))?.label, 'pilihan form Kapal ikut').toBe(namaBaru);
    NAMA = namaBaru;
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', J, { headers: h, data: { id: jId, code: kodeLain, name: NAMA, description: d.description, load_types: d.load_types, is_active: 1 } });
    const kode = (await detail(request, h, jId)).code;
    console.log(`[INFO] JKA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; kode sekarang ${kode}`);
    if (kode === kodeLain) KODE = kodeLain;
    catatTemuan({
      id: 'JKA-T15', judul: 'Ubah kode jenis kapal dijawab "berhasil" tetapi kodenya tidak berubah (diabaikan diam-diam)', langkah: [LOGIN, `POST ${J} { id: ${jId}, code: ${kodeLain} }`],
      ekspektasi: 'Kode berubah, ATAU ditolak 4xx "kode tidak bisa diubah"', aktual: `${k.s} ${k.b?.message ?? ''}; kode sekarang ${kode}`, lolos: !(k.s < 300 && kode !== kodeLain),
    });
  });

  test('[Dampak] JKA-22 nonaktifkan → hilang dari pilihan form Kapal; aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!siap, 'JKA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [jId])).s).toBeLessThan(300);
    expect((await detail(request, h, jId)).is_active, 'jadi nonaktif').toBe(0);
    expect(await diOpsi(request, h, jId), 'hilang dari pilihan').toBeNull();
    expect((await aksi(request, h, 'activation', [jId])).s).toBeLessThan(300);
    expect((await detail(request, h, jId)).is_active, 'aktif lagi').toBe(1);
    expect(await diOpsi(request, h, jId), 'muncul lagi').not.toBeNull();
  });

  test('[Negatif] JKA-23 jenis dipakai kapal uji → "Dipakai 1 kapal"; hapus ditolak; kapal uji dihapus lagi', async ({ request }) => {
    test.skip(!siap, 'JKA-20 gagal');
    const h = await authHdr(request);
    const v = (await panggil(request, 'GET', `cms/vessels/${KAPAL_CONTOH}`, { headers: h, diam: true })).b?.result;
    test.skip(!v, `kapal contoh ${KAPAL_CONTOH} tidak ada`);
    const kelas = ((await panggil(request, 'GET', 'cms/option/service', { headers: h, diam: true })).b?.result ?? [])[0];
    const kodeKapal = `${AW_KAPAL}${acak(3)}`;
    const k = await panggil(request, 'POST', 'cms/vessels', { headers: h, data: {
      vehicle_code: kodeKapal, vessel_name: `QA AUTO KAPAL ${kodeKapal}`, vessel_type_id: jId, company_code: v.company_code,
      imo_number: null, grt: 100, manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50,
      skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
      seat_layout_id: null, class_quotas: [{ service_id: Number(kelas?.value), quota: 10 }], vehicle_classes: [{ code: 'IVA', qty: 2 }], is_active: 0,
    } });
    expect(k.s, `kapal uji (nonaktif) tersimpan: ${k.b?.message} ${JSON.stringify(k.b?.errors ?? {})}`).toBeLessThan(300);
    try {
      expect((await detail(request, h, jId)).vessel_count, '"Dipakai 1 kapal"').toBe(1);
      const hp = await aksi(request, h, 'delete', [jId]);
      const masih = await detail(request, h, jId);
      catatTemuan({
        id: 'JKA-T16', judul: 'Jenis kapal yang masih dipakai kapal bisa dihapus', langkah: [LOGIN, `Kapal uji ${kodeKapal} berjenis ${KODE}`, `POST ${J}/action { action: delete, ids: [${jId}] }`],
        ekspektasi: 'Ditolak 4xx "jenis kapal masih dipakai"; jenis tetap ada', aktual: `${hp.s} ${hp.b?.message ?? ''}; jenis ${masih ? 'masih ada' : 'TERHAPUS'}`,
        lolos: hp.s >= 400 && hp.s < 500 && !!masih,
      });
      expect(hp.s).toBeLessThan(500);
      if (!masih) siap = false;
    } finally {
      await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: [kodeKapal] } });
    }
  });

  test('[Positif] JKA-24 hapus massal 2 jenis uji → hilang dari daftar & pilihan; tidak ada sisa', async ({ request }) => {
    const h = await authHdr(request);
    const b = await tambah(request, h, jenisBaru());
    expect(b.s).toBeLessThan(300);
    const ids = [b.baris.id, ...(siap ? [jId] : [])];
    const hp = await aksi(request, h, 'delete', ids);
    expect(hp.s, `hapus massal: ${hp.b?.message}`).toBeLessThan(300);
    for (const id of ids) {
      expect(await detail(request, h, id), `jenis ${id} terhapus`).toBeNull();
      expect(await diOpsi(request, h, id), `jenis ${id} hilang dari pilihan`).toBeNull();
    }
    expect(await bersihkan(request, h), 'tidak ada sisa QAJK / QAJKP').toBe(0);
  });
});
