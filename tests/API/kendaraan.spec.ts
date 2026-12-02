import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KENDARAAN (kendaraan darat travel/shuttle untuk Penjadwalan)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/vehicles):
 *   daftar  GET  cms/vehicles?page&limit&search&business_units[]&status[] (active|inactive|hidden)   (result.content[0].rows)
 *   detail  GET  cms/vehicles/{kode}
 *   simpan  POST cms/vehicles  (tanpa id = tambah, dengan id = ubah)
 *           { vehicle_code, plate_number, vehicle_type_id, manufacture_year, color, seat_layout_id, business_unit_id, outlet_id,
 *             stnk_start/stnk_expired, …_cost, is_active, … }
 *   aksi    POST cms/vehicles/action  { action: activation|visibility|delete, ids: [kode] }
 *   tipe    GET/POST cms/vehicles/type  { brand, type, transportation_type: 0 darat|1 laut|2 udara, facilities }  · aksi cms/vehicles/type/action
 *   pilihan kendaraan di Penjadwalan: GET cms/option/vehicle   ·   pilihan tipe: GET cms/option/vehicle-type
 *
 * CATATAN (2 Des 2026): daftar Kendaraan ternyata berisi 35 kapal yang sama dengan menu Kapal → KDA-02/20/23 memeriksa
 * apakah kendaraan baru ikut muncul sebagai kapal.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya kendaraan uji QAKD… (NONAKTIF, data fiktif, tanpa unggah dokumen; aktif sebentar di KDA-23) dan tipe "QA Tipe …".
 *  - Dihapus lagi. Kendaraan, kapal, & tipe asli hanya DIBACA.
 * ID: KDA-01..30, temuan KDA-T…
 */

const K = 'cms/vehicles';
const AW = 'QAKD';
const CONTOH = '7565';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const tahunIni = new Date().getFullYear();
const kodeBaru = () => `${AW}${acak(4)}`;

let contoh: any = null;
let tipeId = 0, layoutId = 0;
const kendaraanBaru = (ubah: Record<string, unknown> = {}) => ({
  vehicle_code: kodeBaru(), plate_number: `QA ${Math.floor(1000 + Math.random() * 8999)} XX`, vehicle_type_id: tipeId, manufacture_year: '2020', color: 'Putih',
  transmission: 0, ownership: '', vehicle_group_id: null, seat_layout_id: layoutId, business_unit_id: 0, region_id: null, outlet_id: contoh?.outlet_id ?? null,
  route_id: null, is_active: 0, crew_ids: [], engine_number: '', chassis_number: '', gps_imei: '', last_mileage: 0,
  pkb_start: null, pkb_expired: null, stnk_start: '2026-01-01', stnk_expired: '2027-01-01', kir_start: null, kir_expired: null,
  route_permit_start: null, route_permit_expired: null, vehicle_insurance_start: null, vehicle_insurance_expired: null,
  passenger_insurance_start: null, passenger_insurance_expired: null,
  pkb_cost: 0, stnk_cost: 150000, kir_cost: 0, route_permit_cost: 0, gps_cost: 0, insurance_cost: 0, other_cost: 0, notes: 'QA automation API', ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', K, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${K}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: string[]) => panggil(request, 'POST', `${K}/action`, { headers: h, data: { action, ids } });
const opsiKendaraan = async (request: APIRequestContext, h: Hdr) => ((await panggil(request, 'GET', 'cms/option/vehicle', { headers: h, diam: true })).b?.result ?? []) as any[];
const diPenjadwalan = async (request: APIRequestContext, h: Hdr, kode: string) => (await opsiKendaraan(request, h)).some((x) => x.value === kode);
async function semuaKendaraan(request: APIRequestContext, h: Hdr) {
  const r: any[] = [];
  for (const st of ['active', 'inactive', 'hidden']) r.push(...(await daftar(request, h, { 'status[]': st })).rows);
  return [...new Map(r.map((x) => [x.id, x])).values()];
}
async function kodeKapal(request: APIRequestContext, h: Hdr, status?: string) {
  const r: string[] = [];
  for (const st of status ? [status] : ['active', 'inactive']) r.push(...((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st }, diam: true })).b?.result?.content?.[0]?.rows ?? []).map((x: any) => x.vehicle_code));
  return r;
}

/** Daftar tipe kendaraan — server mengembalikan ARRAY langsung (bukan tabel content[0].rows seperti menu lain). */
async function semuaTipe(request: APIRequestContext, h: Hdr): Promise<any[]> {
  const r = (await panggil(request, 'GET', `${K}/type`, { headers: h, params: { page: 1, limit: 100 }, diam: true })).b?.result;
  return Array.isArray(r) ? r : r?.content?.[0]?.rows ?? r?.rows ?? [];
}

async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kode = (await semuaKendaraan(request, h)).map((x) => x.vehicle?.code ?? x.id).filter((k: string) => String(k).toUpperCase().startsWith(AW));
  if (kode.length) await panggil(request, 'POST', `${K}/action`, { headers: h, data: { action: 'delete', ids: kode }, diam: true });
  const tipe = (await semuaTipe(request, h)).filter((t) => /^QA Tipe/i.test(t.type));
  if (tipe.length) await panggil(request, 'POST', `${K}/type/action`, { headers: h, data: { action: 'delete', ids: tipe.map((t) => t.id) }, diam: true });
  return (await semuaKendaraan(request, h)).filter((x) => String(x.vehicle?.code ?? x.id).toUpperCase().startsWith(AW)).length;
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await panggil(request, 'POST', K, { headers: h, data: isi });
  const kode = String(isi.vehicle_code ?? '');
  const d = (await detail(request, h, kode)) ?? (await detail(request, h, kode.toUpperCase()));
  if (d) await aksi(request, h, 'delete', [d.vehicle_code]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${K} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
    aktual: d ? `Diterima (${r.s}) dan tersimpan: ${d.vehicle_code} (sudah dihapus lagi)` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !d,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 55)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

test.describe.configure({ mode: 'serial' });

let KODE = '';
let siap = false;

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  contoh = await detail(request, h, CONTOH);
  tipeId = Number(((await panggil(request, 'GET', 'cms/option/vehicle-type', { headers: h, diam: true })).b?.result ?? [])[0]?.value ?? 0);
  layoutId = Number(((await panggil(request, 'GET', `${K}/layout`, { headers: h, params: { page: 1, limit: 100 }, diam: true })).b?.result?.content?.[0]?.rows ?? [])[0]?.id ?? 0);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} kendaraan uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kendaraan API — baca', () => {
  test('[Positif/Negatif] KDA-01 daftar: 11 kolom; filter Aktif/Nonaktif/Tersembunyi & unit bisnis; cari; kata acak → 0; filter "Sampah" (ditawarkan layar) → tidak boleh 422', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    const salah: string[] = [];
    const kunci = ['vehicle', 'vehicle_type', 'business_unit', 'ownership', 'layout', 'service', 'region', 'outlet', 'route', 'documents_cost', 'status'];
    for (const r of rows) if (kunci.some((k) => !(k in r))) salah.push(`${r.id}: kolom hilang`);
    for (const st of ['active', 'inactive', 'hidden']) {
      const f = await daftar(request, h, { 'status[]': st });
      if (f.s !== 200) salah.push(`filter ${st} → ${f.s}`);
    }
    const bu = ((await panggil(request, 'GET', 'cms/option/business-unit', { headers: h, diam: true })).b?.result ?? []) as any[];
    for (const b of bu.slice(0, 3)) {
      const f = (await daftar(request, h, { 'business_units[]': b.value })).rows;
      if (f.some((x) => x.business_unit !== b.label)) salah.push(`unit bisnis ${b.label}: ada baris unit lain`);
    }
    if (!(await daftar(request, h, { search: CONTOH })).rows.some((x) => x.id === CONTOH)) salah.push(`cari ${CONTOH} tidak ketemu`);
    for (const k of ['%', '\\', "'", '<script>']) if ((await daftar(request, h, { search: k })).s >= 500) salah.push(`cari ${k} → 5xx`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] KDA-01 ${rows.length} kendaraan; ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
    const sampah = await daftar(request, h, { 'status[]': 'trash' });
    catatTemuan({
      id: 'KDA-T01', judul: 'Filter status "Sampah" yang ditawarkan di layar Kendaraan ditolak server (422)',
      langkah: [LOGIN, `GET ${K}?status[]=trash`], ekspektasi: '200 — daftar kendaraan di Sampah (atau pilihan "Sampah" dihapus dari layar)',
      aktual: `${sampah.s} ${sampah.b?.message ?? ''}`, lolos: sampah.s === 200,
    });
  });

  test('[Positif] KDA-02 daftar Kendaraan (darat) vs daftar Kapal: tidak boleh berisi data yang sama; tipe kendaraan konsisten [perlu konfirmasi]', async ({ request }) => {
    const h = await authHdr(request);
    const kend = (await semuaKendaraan(request, h)).map((x) => x.vehicle?.code ?? x.id);
    const kapal = await kodeKapal(request, h);
    const sama = kend.filter((k) => kapal.includes(k));
    console.log(`[INFO] KDA-02 kendaraan ${kend.length}, kapal ${kapal.length}, kode yang sama ${sama.length}`);
    catatTemuan({
      id: 'KDA-T02', judul: 'Menu Kendaraan (darat, travel/shuttle) berisi data KAPAL — kedua menu memakai data yang sama [perlu konfirmasi]',
      langkah: [LOGIN, `GET ${K} (aktif, nonaktif, tersembunyi)`, 'GET cms/vessels (aktif & nonaktif)', 'Bandingkan kodenya'],
      ekspektasi: 'Kendaraan darat dan kapal adalah data terpisah', aktual: `${sama.length} dari ${kend.length} kendaraan juga ada di menu Kapal: ${sama.slice(0, 8).join(', ')}${sama.length > 8 ? ', …' : ''}`,
      lolos: sama.length === 0,
    });
    const tipe = await semuaTipe(request, h);
    const aneh = tipe.filter((t) => /kapal/i.test(t.brand) && /land|darat/i.test(t.transport)).map((t) => `${t.brand} ${t.type} (${t.transport})`);
    catatTemuan({
      id: 'KDA-T03', judul: 'Tipe kendaraan darat bermerek "KAPAL" (data tipe tercampur) [perlu konfirmasi]', langkah: [LOGIN, `GET ${K}/type`],
      ekspektasi: 'Tipe kendaraan darat bermerek kendaraan (mis. Toyota Hiace), bukan "KAPAL"', aktual: aneh.join(' | '), lolos: aneh.length === 0,
    });
  });

  test('[Positif] KDA-03 detail = daftar (plat, pelabuhan, layout, masa berlaku dokumen)', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows.slice(0, 15)) {
      const d = await detail(request, h, r.id);
      if (!d) { salah.push(`${r.id}: detail tidak terbuka`); continue; }
      if ((r.vehicle?.plate ?? '') !== (d.plate_number || '') && !(r.vehicle?.plate === null && !d.plate_number)) salah.push(`${r.id}: plat ${r.vehicle?.plate} ≠ ${d.plate_number}`);
      for (const k of ['stnk_expired', 'kir_expired', 'pkb_expired']) if ((r.documents_cost?.[k] ?? null) !== (d[k] ?? null)) salah.push(`${r.id}.${k}: ${r.documents_cost?.[k]} ≠ ${d[k]}`);
      if (!!d.is_active !== (r.status === 'Active')) salah.push(`${r.id}: status ${r.status} ≠ is_active ${d.is_active}`);
    }
    catatTemuan({
      id: 'KDA-T04', judul: 'Detail kendaraan berbeda dengan baris di daftar', langkah: [LOGIN, `GET ${K}`, `GET ${K}/{kode}`],
      ekspektasi: 'Sama', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Dampak] KDA-04 pilihan kendaraan di Penjadwalan = tepat kendaraan Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const aktif = (await daftar(request, h, { 'status[]': 'active' })).rows.map((x) => x.id).sort();
    const o = (await opsiKendaraan(request, h)).map((x) => x.value).sort();
    const lebih = o.filter((x) => !aktif.includes(x)), kurang = aktif.filter((x) => !o.includes(x));
    catatTemuan({
      id: 'KDA-T05', judul: 'Pilihan kendaraan di Penjadwalan tidak sama dengan kendaraan Aktif', langkah: [LOGIN, `GET ${K}?status[]=active`, 'GET cms/option/vehicle'],
      ekspektasi: 'Sama persis', aktual: `tidak aktif tapi ditawarkan: ${lebih.join(',') || '-'}; aktif tapi tidak ditawarkan: ${kurang.join(',') || '-'}`, lolos: !lebih.length && !kurang.length,
    });
  });

  test('[Negatif] KDA-05 tanpa token / token palsu: daftar, detail, tambah, aksi, tipe → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = kendaraanBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', K, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${K}/${CONTOH}`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', K, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${K}/action`, { headers: hh, data: { action: 'activation', ids: [CONTOH] } })).s);
      hasil.push((await panggil(request, 'POST', `${K}/type`, { headers: hh, data: { brand: 'QA', type: 'QA Tipe X', transportation_type: 0 } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await detail(request, h, String(isi.vehicle_code)), 'kendaraan uji tidak tersimpan').toBeNull();
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Kendaraan API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KDA-10 simpan kosong → 422 dengan 5 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', K, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['is_active', 'plate_number', 'seat_layout_id', 'vehicle_code', 'vehicle_type_id']);
  });

  test('[Negatif] KDA-11 tahun abc / 1800 / 5 tahun ke depan; tipe / layout / pelabuhan tidak ada; biaya minus; dokumen berakhir sebelum mulai; status ngawur → ditolak', async ({ request }) => {
    test.skip(!tipeId || !layoutId, 'tipe / layout kendaraan tidak ada');
    const h = await authHdr(request);
    const kasus: [string, Record<string, unknown>][] = [
      ['tahun pembuatan "abc" — KD-11', { manufacture_year: 'abc' }],
      ['tahun pembuatan 1800 — KD-11', { manufacture_year: '1800' }],
      [`tahun pembuatan ${tahunIni + 5} (masa depan) — KD-11`, { manufacture_year: String(tahunIni + 5) }],
      ['tipe kendaraan yang tidak ada', { vehicle_type_id: 999999 }],
      ['layout kursi yang tidak ada', { seat_layout_id: 999999 }],
      ['pelabuhan yang tidak ada', { outlet_id: 999999 }],
      ['biaya STNK minus', { stnk_cost: -150000 }],
      ['masa berlaku STNK berakhir SEBELUM tanggal mulai', { stnk_start: '2027-01-01', stnk_expired: '2026-01-01' }],
      ['status aktif yang tidak sah (is_active 5)', { is_active: 5 }],
      ['kode kendaraan berspasi / bersimbol', { vehicle_code: `QAKD ${acak(2)}#!` }],
    ];
    for (const [nama, ubah] of kasus) await harusDitolak(request, h, 'KDA-T11', `Server menerima kendaraan dengan ${nama}`, kendaraanBaru(ubah));
  });

  test('[Negatif] KDA-12 kode kendaraan sama dengan KAPAL yang sudah ada → ditolak; data kapal tidak berubah (pakai kapal UJI, bukan kapal asli)', async ({ request }) => {
    test.skip(!tipeId || !layoutId, 'tipe / layout kendaraan tidak ada');
    const h = await authHdr(request);
    const v = (await panggil(request, 'GET', 'cms/vessels/FETW354', { headers: h, diam: true })).b?.result;
    test.skip(!v, 'kapal contoh FETW354 tidak ada');
    const kapal = `${AW}V${acak(3)}`;
    const kelas = ((await panggil(request, 'GET', 'cms/option/service', { headers: h, diam: true })).b?.result ?? [])[0];
    const kv = await panggil(request, 'POST', 'cms/vessels', { headers: h, data: {
      vehicle_code: kapal, vessel_name: `QA AUTO KAPAL ${kapal}`, vessel_type_id: v.vessel_type_id, company_code: v.company_code, imo_number: null, grt: 100,
      manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50, skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31',
      capacity_mode: 'pax', vehicle_capacity_sup: 10, seat_layout_id: null, class_quotas: [{ service_id: Number(kelas?.value), quota: 10 }], vehicle_classes: [{ code: 'IVA', qty: 2 }], is_active: 0,
    } });
    expect(kv.s, `kapal uji (nonaktif) tersimpan: ${kv.b?.message}`).toBeLessThan(300);
    try {
      const sebelum = (await panggil(request, 'GET', `cms/vessels/${kapal}`, { headers: h, diam: true })).b?.result;
      const r = await panggil(request, 'POST', K, { headers: h, data: kendaraanBaru({ vehicle_code: kapal, plate_number: 'QA 0000 ZZ', notes: 'QA automation - kode kapal' }) });
      const sesudah = (await panggil(request, 'GET', `cms/vessels/${kapal}`, { headers: h, diam: true })).b?.result;
      const berubah = JSON.stringify(sebelum) !== JSON.stringify(sesudah);
      catatTemuan({
        id: 'KDA-T12', judul: 'Kendaraan baru dengan kode yang sama dengan sebuah KAPAL diterima / mengubah data kapal itu',
        langkah: [LOGIN, `POST cms/vessels kapal uji ${kapal} (nonaktif)`, `POST ${K} (tanpa id) { vehicle_code: "${kapal}" }`],
        ekspektasi: 'Ditolak 422 "kode sudah dipakai"; data kapal tidak berubah', aktual: `${r.s} ${r.b?.message ?? ''}; data kapal ${berubah ? 'BERUBAH' : 'tetap'}`,
        lolos: r.s === 422 && !berubah,
      });
    } finally {
      await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: [kapal] } });
      await panggil(request, 'POST', `${K}/action`, { headers: h, data: { action: 'delete', ids: [kapal] }, diam: true });
    }
  });

  test('[Positif] KDA-20 tambah kendaraan uji (Nonaktif) → daftar & detail benar; apakah ikut muncul di menu Kapal?', async ({ request }) => {
    test.skip(!tipeId || !layoutId, 'tipe / layout kendaraan tidak ada');
    const h = await authHdr(request);
    const isi = kendaraanBaru();
    const r = await panggil(request, 'POST', K, { headers: h, data: isi });
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    KODE = String(isi.vehicle_code); siap = true;
    const d = await detail(request, h, KODE);
    expect(d, 'detail ada').not.toBeNull();
    expect([d.plate_number, d.vehicle_type_id, d.seat_layout_id, String(d.color).toUpperCase(), d.is_active, Number(d.stnk_cost)]).toEqual([isi.plate_number, tipeId, layoutId, 'PUTIH', 0, 150000]);
    expect((await daftar(request, h, { 'status[]': 'inactive', search: KODE })).rows.some((x) => x.id === KODE), 'ada di filter Nonaktif').toBe(true);
    const diKapal = (await kodeKapal(request, h)).includes(KODE);
    catatTemuan({
      id: 'KDA-T20', judul: 'Kendaraan darat yang baru dibuat ikut muncul di menu KAPAL', langkah: [LOGIN, `POST ${K} kendaraan ${KODE} (travel/shuttle)`, 'GET cms/vessels'],
      ekspektasi: 'Kendaraan darat tidak tampil sebagai kapal', aktual: diKapal ? `${KODE} muncul di daftar Kapal` : 'Tidak muncul', lolos: !diKapal,
    });
  });

  test('[Negatif] KDA-12b kode kendaraan dobel (sesama kendaraan) → ditolak', async ({ request }) => {
    test.skip(!siap, 'KDA-20 gagal');
    const h = await authHdr(request);
    const plat = (await detail(request, h, KODE)).plate_number;
    const r = await panggil(request, 'POST', K, { headers: h, data: kendaraanBaru({ vehicle_code: KODE, plate_number: 'QA 9999 GG' }) });
    const d = await detail(request, h, KODE);
    catatTemuan({
      id: 'KDA-T13', judul: 'Kode kendaraan ganda diterima / menimpa kendaraan yang sudah ada (sama dengan KD-12)', langkah: [LOGIN, `POST ${K} (tanpa id) dengan kode ${KODE}`],
      ekspektasi: 'Ditolak 422; plat lama tetap', aktual: `${r.s} ${r.b?.message ?? ''}; plat sekarang ${d?.plate_number}`, lolos: r.s === 422 && d?.plate_number === plat,
    });
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Kendaraan API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] KDA-21 ubah warna & plat → tersimpan; ubah kode → terkunci / ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'KDA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, KODE);
    const isi = { ...d0, id: KODE, color: 'Merah', plate_number: 'QA 1234 ED' };
    for (const k of ['pkb_file', 'stnk_file', 'kir_file', 'route_permit_file', 'insurance_policy_file']) delete (isi as any)[k];
    const r = await panggil(request, 'POST', K, { headers: h, data: isi });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([String(d.color).toUpperCase(), d.plate_number]).toEqual(['MERAH', 'QA 1234 ED']);
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', K, { headers: h, data: { ...isi, vehicle_code: kodeLain } });
    const lama = await detail(request, h, KODE), baru = await detail(request, h, kodeLain);
    console.log(`[INFO] KDA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; lama ${lama ? 'ada' : 'hilang'}, baru ${baru ? 'ada' : 'tidak ada'}`);
    if (!lama && baru) KODE = kodeLain;
    if (lama && baru) await aksi(request, h, 'delete', [kodeLain]);
    catatTemuan({
      id: 'KDA-T21', judul: 'Ubah kode kendaraan dijawab "berhasil" tetapi hasilnya tidak jelas (diabaikan diam-diam / jadi data ganda) — layar mengunci kode (KD-22)',
      langkah: [LOGIN, `POST ${K} { id: ${KODE}, vehicle_code: ${kodeLain} }`], ekspektasi: 'Ditolak 4xx "kode tidak bisa diubah", ATAU kode berubah (lama hilang)',
      aktual: `${k.s} ${k.b?.message ?? ''}; lama ${lama ? 'masih ada' : 'hilang'}; baru ${baru ? 'ada' : 'tidak ada'}`, lolos: k.s >= 400 ? !!lama && !baru : !lama && !!baru,
    });
  });

  test('[Positif] KDA-22 sembunyikan → masuk filter Tersembunyi; tampilkan → kembali', async ({ request }) => {
    test.skip(!siap, 'KDA-20 gagal');
    const h = await authHdr(request);
    const r = await aksi(request, h, 'visibility', [KODE]);
    expect(r.s, `sembunyikan: ${r.b?.message}`).toBeLessThan(300);
    expect((await daftar(request, h, { 'status[]': 'hidden', search: KODE })).rows.some((x) => x.id === KODE), 'ada di filter Tersembunyi').toBe(true);
    const t = await aksi(request, h, 'visibility', [KODE]);
    expect(t.s, `tampilkan: ${t.b?.message}`).toBeLessThan(300);
    expect((await daftar(request, h, { 'status[]': 'hidden', search: KODE })).rows.some((x) => x.id === KODE), 'keluar dari Tersembunyi').toBe(false);
  });

  test('[Dampak] KDA-23 aktifkan → muncul di pilihan Penjadwalan (dan cek: ikut jadi kapal aktif?); nonaktifkan → hilang', async ({ request }) => {
    test.skip(!siap, 'KDA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    try {
      expect((await detail(request, h, KODE)).is_active, 'jadi aktif').toBe(1);
      expect(await diPenjadwalan(request, h, KODE), 'muncul di pilihan Penjadwalan').toBe(true);
      const jadiKapal = (await kodeKapal(request, h, 'active')).includes(KODE);
      catatTemuan({
        id: 'KDA-T23', judul: 'Kendaraan darat yang diaktifkan ikut muncul sebagai KAPAL aktif (bisa dipilih di "ganti kapal" Keberangkatan / "Kapal default" Jadwal)',
        langkah: [LOGIN, `POST ${K}/action activation [${KODE}]`, 'GET cms/vessels?status[]=active (sumber pilihan kapal Keberangkatan)'],
        ekspektasi: 'Kendaraan darat tidak muncul sebagai kapal', aktual: jadiKapal ? `${KODE} muncul sebagai kapal aktif` : 'Tidak muncul', lolos: !jadiKapal,
      });
    } finally {
      await aksi(request, h, 'activation', [KODE]);
    }
    expect((await detail(request, h, KODE)).is_active, 'nonaktif lagi').toBe(0);
    expect(await diPenjadwalan(request, h, KODE), 'hilang dari pilihan Penjadwalan').toBe(false);
  });

  test('[Positif] KDA-24 hapus massal 2 kendaraan uji → hilang dari daftar & pilihan; tidak ada sisa', async ({ request }) => {
    test.skip(!siap, 'KDA-20 gagal');
    const h = await authHdr(request);
    const b = kodeBaru();
    expect((await panggil(request, 'POST', K, { headers: h, data: kendaraanBaru({ vehicle_code: b }) })).s).toBeLessThan(300);
    const hp = await aksi(request, h, 'delete', [KODE, b]);
    expect(hp.s, `hapus massal: ${hp.b?.message}`).toBeLessThan(300);
    for (const x of [KODE, b]) {
      expect(await detail(request, h, x), `${x} terhapus`).toBeNull();
      expect(await diPenjadwalan(request, h, x), `${x} tidak ditawarkan`).toBe(false);
    }
    expect(await bersihkan(request, h), 'tidak ada sisa QAKD').toBe(0);
  });

  test('[Positif/Negatif] KDA-30 tipe kendaraan: simpan kosong → 422; tambah tipe uji → ada di daftar tipe & pilihan; hapus → hilang', async ({ request }) => {
    const h = await authHdr(request);
    const kosong = await panggil(request, 'POST', `${K}/type`, { headers: h, data: {} });
    expect(kosong.s).toBe(422);
    expect(Object.keys(kosong.b?.errors ?? {}).sort()).toEqual(['brand', 'transportation_type', 'type']);
    const nama = `QA Tipe ${acak(5)}`;
    const r = await panggil(request, 'POST', `${K}/type`, { headers: h, data: { brand: 'QA Merek', type: nama, transportation_type: 0, facilities: null } });
    expect(r.s, `tambah tipe: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const daftarTipe = () => semuaTipe(request, h);
    const t = (await daftarTipe()).find((x) => String(x.type).toUpperCase() === nama.toUpperCase());
    expect(t, 'ada di daftar tipe').toBeTruthy();
    expect(t.transport, 'transportasi darat').toMatch(/land/i);
    expect((((await panggil(request, 'GET', 'cms/option/vehicle-type', { headers: h, diam: true })).b?.result ?? []) as any[]).some((x) => String(x.value) === String(t.id)), 'ada di pilihan form Kendaraan').toBe(true);
    const sa = await panggil(request, 'POST', `${K}/type`, { headers: h, data: { brand: 'QA Merek', type: `QA Tipe ${acak(3)}`, transportation_type: 9 } });
    const tersimpanSalah = (await daftarTipe()).find((x) => /^QA Tipe/i.test(x.type) && x.id !== t.id);
    if (tersimpanSalah) await panggil(request, 'POST', `${K}/type/action`, { headers: h, data: { action: 'delete', ids: [tersimpanSalah.id] } });
    catatTemuan({
      id: 'KDA-T30', judul: 'Tipe kendaraan dengan jenis transportasi tidak dikenal (9) diterima', langkah: [LOGIN, `POST ${K}/type { transportation_type: 9 }`],
      ekspektasi: 'Ditolak 422 (hanya 0 darat / 1 laut / 2 udara)', aktual: `${sa.s} ${sa.b?.message ?? ''}`, lolos: sa.s === 422 && !tersimpanSalah,
    });
    const hp = await panggil(request, 'POST', `${K}/type/action`, { headers: h, data: { action: 'delete', ids: [t.id] } });
    expect(hp.s, `hapus tipe: ${hp.b?.message}`).toBeLessThan(300);
    expect((await daftarTipe()).some((x) => x.id === t.id), 'tipe uji terhapus').toBe(false);
  });
});
