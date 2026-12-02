import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KAPAL (Kendaraan Kapal)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/vessels):
 *   daftar  GET  cms/vessels?limit&search&vessel_types[]&status[]     (result.content[0].rows; id = kode kapal)
 *   detail  GET  cms/vessels/{kode}   (safety_limit, skkp_expired, class_quotas[], vehicle_classes[], total_capacity)
 *   simpan  POST cms/vessels          (tanpa id = tambah, dengan id = ubah)
 *           { vehicle_code, vessel_name, vessel_type_id, company_code, imo_number, grt, manufacture_year, outlet_id, crew_count,
 *             lifejacket_count, skkp_number, skkp_max_persons, skkp_expired_at, capacity_mode: pax|seat, vehicle_capacity_sup,
 *             seat_layout_id, class_quotas[{ service_id, quota }], vehicle_classes[{ code, qty }], is_active }
 *   aksi    POST cms/vessels/action  { action: delete|activation, ids: [kode] }
 *   kapal aktif (pilihan "ganti kapal" Keberangkatan / "Kapal default" Jadwal): GET cms/vessels?status[]=active
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya kapal uji berkode QAKP… (meniru jenis & pangkalan kapal contoh) — dihapus lagi.
 *  - Kapal asli hanya DIBACA.
 * ID: KPA-01..23, temuan KPA-T…
 */

const V = 'cms/vessels';
const AW = 'QAKP';
const CONTOH = 'FETW354';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const tahunIni = new Date().getFullYear();
const tgl = (hari: number) => { const d = new Date(); d.setDate(d.getDate() + hari); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const kodeBaru = () => `${AW}${acak(4)}`;

let contoh: any = null;      // detail kapal contoh (jenis, pangkalan)
let kelasAktif = 0;          // id kelas penumpang aktif untuk kuota
let kelasNonaktif = 0;
const kapalBaru = (ubah: Record<string, unknown> = {}) => ({
  vehicle_code: kodeBaru(), vessel_name: `QA AUTO KAPAL ${acak(4)}`, vessel_type_id: contoh?.vessel_type_id, company_code: contoh?.company_code ?? null,
  imo_number: null, grt: 100, manufacture_year: '2020', outlet_id: contoh?.outlet_id, crew_count: 2, lifejacket_count: 50,
  skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
  seat_layout_id: null, class_quotas: [{ service_id: kelasAktif, quota: 20 }], vehicle_classes: [{ code: 'IVA', qty: 2 }], is_active: 1, ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', V, { headers: h, params: { limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${V}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: string[]) => panggil(request, 'POST', `${V}/action`, { headers: h, data: { action, ids } });
const diAktif = async (request: APIRequestContext, h: Hdr, kode: string) => (await daftar(request, h, { 'status[]': 'active', search: kode })).rows.some((x) => x.vehicle_code === kode);

async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kode: string[] = [];
  for (const st of ['active', 'inactive']) kode.push(...(await daftar(request, h, { 'status[]': st, search: AW })).rows.map((x) => x.vehicle_code).filter((k) => k.toUpperCase().startsWith(AW)));
  if (kode.length) await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: kode }, diam: true });
  let sisa = 0;
  for (const st of ['active', 'inactive']) sisa += (await daftar(request, h, { 'status[]': st, search: AW })).rows.filter((x) => x.vehicle_code.toUpperCase().startsWith(AW)).length;
  return sisa;
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await panggil(request, 'POST', V, { headers: h, data: isi });
  const kode = String(isi.vehicle_code ?? '');
  const d = (await detail(request, h, kode)) ?? (await detail(request, h, kode.toUpperCase()));
  if (d) await aksi(request, h, 'delete', [d.vehicle_code]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${V} ${JSON.stringify(isi).slice(0, 300)}`], ekspektasi,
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
  const kelas = ((await panggil(request, 'GET', 'cms/services', { headers: h, params: { limit: 100 }, diam: true })).b?.result?.content ?? []).find((c: any) => c.type === 'table')?.rows ?? [];
  kelasAktif = kelas.find((k: any) => k.is_active && /^[A-Z]+$/.test(k.code) && k.code !== 'QAVIP')?.id ?? 0;
  kelasNonaktif = kelas.find((k: any) => !k.is_active && /^[A-Z]+$/.test(k.code))?.id ?? 0;
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} kapal uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kapal API — baca', () => {
  test('[Positif] KPA-01 daftar: 11 kolom; filter status & jenis kapal; cari kode/nama (huruf kecil); karakter khusus bukan 500; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const semua: any[] = [];
    for (const st of ['active', 'inactive']) semua.push(...(await daftar(request, h, { 'status[]': st })).rows);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    const salah: string[] = [];
    if (rows.length !== semua.length) salah.push(`tanpa filter ${rows.length} ≠ aktif + nonaktif ${semua.length}`);
    const kunci = ['vehicle_code', 'vessel_name', 'vessel_type', 'grt', 'imo_number', 'crew_count', 'lifejacket_count', 'passenger_capacity', 'vehicle_capacity_sup', 'skkp_expired_at', 'status'];
    for (const r of rows) if (kunci.some((k) => !(k in r))) salah.push(`${r.vehicle_code}: kolom hilang`);
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      if (f.some((x) => !!x.is_active !== (st === 'active'))) salah.push(`filter ${st} berisi status lain`);
    }
    const jenis = ((await panggil(request, 'GET', 'cms/option/vessel-type', { headers: h, diam: true })).b?.result ?? []) as any[];
    const j1 = jenis.find((j) => rows.some((r) => r.vessel_type === j.label));
    if (j1) {
      const f = (await daftar(request, h, { 'vessel_types[]': j1.value })).rows;
      const harap = rows.filter((r) => r.vessel_type === j1.label).length;
      if (f.length !== harap || f.some((x) => x.vessel_type !== j1.label)) salah.push(`jenis ${j1.label}: ${f.length} (harusnya ${harap})`);
    }
    if (!(await daftar(request, h, { search: CONTOH })).rows.some((x) => x.vehicle_code === CONTOH)) salah.push(`cari ${CONTOH} tidak ketemu`);
    const nama = String(rows.find((r) => /[a-z]/i.test(r.vessel_name))?.vessel_name ?? '').slice(0, 4).toLowerCase();
    if (nama) { const f = (await daftar(request, h, { search: nama })).rows; if (!f.length || f.some((x) => !`${x.vehicle_code} ${x.vessel_name}`.toLowerCase().includes(nama))) salah.push(`cari "${nama}"`); }
    for (const k of ['%', '\\', "'", '<script>']) if ((await daftar(request, h, { search: k })).s >= 500) salah.push(`cari ${k} → 5xx`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] KPA-01 ${rows.length} kapal; ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] KPA-02 data wajar: batas keselamatan; total kuota kelas ≤ batas; penanda SKKP kedaluwarsa; GRT > 0; IMO 7 digit; tahun ≤ tahun ini; format kode', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const lebih: string[] = [], rumus: string[] = [], skkp: string[] = [], aneh: string[] = [];
    for (const r of rows) {
      const d = await detail(request, h, r.vehicle_code);
      if (!d) continue;
      const harap = Math.max(0, Math.min((d.skkp_max_persons ?? 0) - (d.crew_count ?? 0), d.lifejacket_count ?? 0));
      if (d.safety_limit !== harap) rumus.push(`${d.vehicle_code}: batas ${d.safety_limit} ≠ min(${d.skkp_max_persons}−${d.crew_count}, ${d.lifejacket_count}) = ${harap}`);
      const total = (d.class_quotas ?? []).reduce((s: number, q: any) => s + (q.quota ?? 0), 0);
      if (d.capacity_mode === 'pax' && total > d.safety_limit) lebih.push(`${d.vehicle_code}${d.is_active === false || r.is_active === false ? '(nonaktif)' : ''}: kuota ${total} > batas ${d.safety_limit}`);
      const kedaluwarsa = !!d.skkp_expired_at && d.skkp_expired_at < tgl(0);
      if (!!d.skkp_expired !== kedaluwarsa) skkp.push(`${d.vehicle_code}: SKKP ${d.skkp_expired_at}, penanda ${d.skkp_expired}`);
      if (!(Number(d.grt) > 0)) aneh.push(`${d.vehicle_code}: GRT ${d.grt}`);
      if (d.imo_number && !/^\d{7}$/.test(d.imo_number)) aneh.push(`${d.vehicle_code}: IMO "${d.imo_number}"`);
      if (d.manufacture_year && (Number(d.manufacture_year) > tahunIni || Number(d.manufacture_year) < 1900)) aneh.push(`${d.vehicle_code}: tahun ${d.manufacture_year}`);
      if (!/^[A-Z0-9-]+$/.test(d.vehicle_code)) aneh.push(`kode "${d.vehicle_code}"`);
    }
    console.log(`[INFO] KPA-02 ${rows.length} kapal; kuota > batas ${lebih.length}; rumus salah ${rumus.length}; SKKP ${skkp.length}; lain ${aneh.length}`);
    catatTemuan({
      id: 'KPA-T01', judul: 'Kapal tersimpan dengan total kuota kelas penumpang MELEBIHI batas keselamatan (min(SKKP − ABK, pelampung))',
      langkah: [LOGIN, `GET ${V}`, `GET ${V}/{kode} → class_quotas & safety_limit`], ekspektasi: 'Total kuota kelas ≤ batas keselamatan',
      aktual: lebih.slice(0, 6).join(' | '), lolos: lebih.length === 0,
    });
    catatTemuan({ id: 'KPA-T02', judul: 'Batas keselamatan kapal tidak sesuai rumus min(SKKP − ABK, pelampung)', langkah: [LOGIN, `GET ${V}/{kode}`],
      ekspektasi: 'safety_limit = min(skkp_max_persons − crew_count, lifejacket_count)', aktual: rumus.slice(0, 5).join(' | '), lolos: rumus.length === 0 });
    catatTemuan({ id: 'KPA-T03', judul: 'Penanda "SKKP kedaluwarsa" tidak cocok dengan tanggal berlaku SKKP (sama dengan KP-T04)', langkah: [LOGIN, `GET ${V}/{kode}`],
      ekspektasi: `skkp_expired = (skkp_expired_at < ${tgl(0)})`, aktual: skkp.slice(0, 5).join(' | '), lolos: skkp.length === 0 });
    catatTemuan({ id: 'KPA-T04', judul: 'Data kapal tidak wajar (GRT ≤ 0 / IMO bukan 7 digit / tahun pembuatan di masa depan / kode bersimbol)', langkah: [LOGIN, `GET ${V}/{kode}`],
      ekspektasi: `GRT > 0; IMO 7 digit; tahun 1900–${tahunIni}; kode huruf besar/angka`, aktual: aneh.slice(0, 6).join(' | '), lolos: aneh.length === 0 });
  });

  test('[Positif] KPA-03 detail = daftar (ABK, pelampung, kapasitas penumpang, SUP, SKKP, status)', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.vehicle_code);
      if (!d) { salah.push(`${r.vehicle_code}: detail tidak terbuka`); continue; }
      for (const k of ['vessel_name', 'grt', 'crew_count', 'lifejacket_count', 'vehicle_capacity_sup', 'skkp_expired_at']) if (String(d[k] ?? '') !== String(r[k] ?? '')) salah.push(`${r.vehicle_code}.${k}: ${r[k]} ≠ ${d[k]}`);
      if (r.passenger_capacity?.total !== d.total_capacity) salah.push(`${r.vehicle_code}: kapasitas penumpang daftar ${r.passenger_capacity?.total} ≠ detail ${d.total_capacity}`);
      if (r.vessel_type !== d.vessel_type_name) salah.push(`${r.vehicle_code}: jenis ${r.vessel_type} ≠ ${d.vessel_type_name}`);
    }
    catatTemuan({
      id: 'KPA-T05', judul: 'Detail kapal berbeda dengan baris di daftar', langkah: [LOGIN, `GET ${V}`, `GET ${V}/{kode} tiap kapal`],
      ekspektasi: 'Sama persis', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] KPA-04 Setara SUP tiap golongan = unit × SUP golongan; jumlahnya ≤ kapasitas SUP kapal', async ({ request }) => {
    const h = await authHdr(request);
    const rumus: string[] = [], lebih: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.vehicle_code);
      let jumlah = 0;
      for (const g of d?.vehicle_classes ?? []) {
        if (g.sup_value !== null && Math.abs(g.total_sup - g.qty * g.sup_value) > 0.001) rumus.push(`${d.vehicle_code} ${g.code}: ${g.qty} × ${g.sup_value} ≠ ${g.total_sup}`);
        jumlah += g.total_sup ?? 0;
      }
      if (d && jumlah > d.vehicle_capacity_sup + 0.001) lebih.push(`${d.vehicle_code}: Σ SUP golongan ${Math.round(jumlah * 100) / 100} > kapasitas SUP ${d.vehicle_capacity_sup}`);
    }
    catatTemuan({ id: 'KPA-T06', judul: 'Setara SUP golongan di kapal tidak sama dengan unit × SUP golongan (sama dengan KP-26)', langkah: [LOGIN, `GET ${V}/{kode} → vehicle_classes`],
      ekspektasi: 'total_sup = qty × sup_value', aktual: rumus.slice(0, 5).join(' | '), lolos: rumus.length === 0 });
    catatTemuan({ id: 'KPA-T07', judul: 'Jumlah Setara SUP golongan di kapal melebihi kapasitas SUP kapal [perlu konfirmasi]', langkah: [LOGIN, `GET ${V}/{kode}`],
      ekspektasi: 'Σ total_sup ≤ vehicle_capacity_sup', aktual: lebih.slice(0, 6).join(' | '), lolos: lebih.length === 0 });
  });

  test('[Negatif] KPA-05 tanpa token / token palsu: daftar, detail, tambah, aksi → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = kapalBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', V, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${V}/${CONTOH}`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', V, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${V}/action`, { headers: hh, data: { action: 'activation', ids: [CONTOH] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
    expect(await detail(request, h, String(isi.vehicle_code)), 'kapal uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, CONTOH))?.vessel_name, 'kapal contoh tidak berubah').toBe(contoh?.vessel_name);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Kapal API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KPA-10 simpan kosong → 422 (11 kolom); nomor & tanggal SKKP seharusnya ikut wajib seperti di layar', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa kapal uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', V, { headers: h, data: {} });
    expect(r.s).toBe(422);
    const kunci = Object.keys(r.b?.errors ?? {});
    console.log(`[INFO] KPA-10 kolom wajib: ${kunci.join(', ')}`);
    for (const k of ['vehicle_code', 'vessel_name', 'vessel_type_id', 'grt', 'outlet_id', 'crew_count', 'lifejacket_count', 'skkp_max_persons', 'capacity_mode', 'vehicle_capacity_sup', 'is_active']) expect(kunci, `${k} wajib`).toContain(k);
    await harusDitolak(request, h, 'KPA-T10', 'Kapal tanpa nomor SKKP & tanggal berlaku SKKP diterima server (di layar keduanya wajib — KP-20)', kapalBaru({ skkp_number: null, skkp_expired_at: null }),
      'Ditolak 422 "nomor SKKP / masa berlaku SKKP wajib diisi"');
  });

  test('[Negatif] KPA-11 kode, GRT, IMO, tahun, ABK/pelampung/SKKP, tanggal SKKP, mode & layout yang tidak sah → ditolak', async ({ request }) => {
    test.skip(!contoh || !kelasAktif, 'kapal contoh / kelas aktif tidak ada');
    const h = await authHdr(request);
    const kecil = `qakp${acak(3).toLowerCase()}`;
    const rk = await panggil(request, 'POST', V, { headers: h, data: kapalBaru({ vehicle_code: kecil }) });
    const dk = await detail(request, h, kecil);
    const dK = dk ? null : await detail(request, h, kecil.toUpperCase());
    for (const d of [dk, dK]) if (d) await aksi(request, h, 'delete', [d.vehicle_code]);
    catatTemuan({
      id: 'KPA-T11', judul: 'Kode kapal huruf kecil tersimpan apa adanya (sama dengan KP-T02)', langkah: [LOGIN, `POST ${V} { vehicle_code: "${kecil}" }`],
      ekspektasi: 'Ditolak 422, ATAU tersimpan sebagai huruf besar', aktual: `${rk.s}; tersimpan ${dk ? `"${dk.vehicle_code}"` : dK ? `"${dK.vehicle_code}" (dinormalkan)` : '-'}`,
      lolos: !dk || dk.vehicle_code === dk.vehicle_code.toUpperCase(),
    });
    const kasus: [string, Record<string, unknown>][] = [
      ['kode berspasi & bersimbol', { vehicle_code: `QAKP ${acak(2)}#!` }],
      ['kode 21 karakter (layar maks 20)', { vehicle_code: `${AW}${'X'.repeat(17)}` }],
      ['GRT -5', { grt: -5 }], ['GRT 0', { grt: 0 }], ['GRT huruf', { grt: 'abc' }],
      ['IMO 6 digit', { imo_number: '123456' }], ['IMO berisi huruf', { imo_number: '12345AB' }], ['IMO 8 digit', { imo_number: '12345678' }],
      ['tahun pembuatan 2099 (masa depan) — KP-T03', { manufacture_year: '2099' }],
      ['ABK minus', { crew_count: -1 }], ['pelampung minus', { lifejacket_count: -1 }], ['maks SKKP minus', { skkp_max_persons: -1 }],
      ['masa berlaku SKKP tanggal lampau — KP-T05 [perlu konfirmasi]', { skkp_expired_at: tgl(-30) }],
      ['mode kapasitas tidak dikenal', { capacity_mode: 'abc' }],
      ['mode Kursi tanpa layout kursi — KP-28', { capacity_mode: 'seat', seat_layout_id: null }],
      ['kapasitas SUP minus', { vehicle_capacity_sup: -1 }],
    ];
    for (const [nama, ubah] of kasus) await harusDitolak(request, h, 'KPA-T12', `Server menerima kapal dengan ${nama}`, kapalBaru(ubah));
  });

  test('[Negatif] KPA-12 rujukan salah: jenis/pelabuhan/perusahaan tidak ada; golongan tidak ada / unit minus; kelas nonaktif / tidak ada; total kuota 0 → ditolak', async ({ request }) => {
    test.skip(!contoh || !kelasAktif, 'kapal contoh / kelas aktif tidak ada');
    const h = await authHdr(request);
    const kasus: [string, Record<string, unknown>][] = [
      ['jenis kapal yang tidak ada', { vessel_type_id: 999999 }],
      ['pelabuhan pangkalan yang tidak ada', { outlet_id: 999999 }],
      ['perusahaan yang tidak ada', { company_code: 'QA_TIDAK_ADA' }],
      ['golongan kendaraan yang tidak ada', { vehicle_classes: [{ code: 'ZZZQA', qty: 2 }] }],
      ['jumlah unit golongan minus — KP-25', { vehicle_classes: [{ code: 'IVA', qty: -2 }] }],
      ['kelas penumpang yang tidak ada', { class_quotas: [{ service_id: 999999, quota: 10 }] }],
      ['kuota kelas minus', { class_quotas: [{ service_id: kelasAktif, quota: -5 }] }],
      ['total kuota kelas 0 — KP-31', { class_quotas: [{ service_id: kelasAktif, quota: 0 }] }],
    ];
    if (kelasNonaktif) kasus.push(['kuota untuk kelas penumpang NONAKTIF (layar tidak menawarkan) — KP-T03', { class_quotas: [{ service_id: kelasAktif, quota: 10 }, { service_id: kelasNonaktif, quota: 5 }] }]);
    for (const [nama, ubah] of kasus) await harusDitolak(request, h, 'KPA-T13', `Server menerima kapal dengan ${nama}`, kapalBaru(ubah));
  });

  test('[Edge] KPA-13 total kuota kelas MELEBIHI batas keselamatan → ditolak? [perlu konfirmasi]', async ({ request }) => {
    test.skip(!contoh || !kelasAktif, 'kapal contoh / kelas aktif tidak ada');
    const h = await authHdr(request);
    // batas = min(SKKP 50 − ABK 2, pelampung 50) = 48 → kuota 60
    await harusDitolak(request, h, 'KPA-T14', 'Kapal dengan total kuota kelas (60) melebihi batas keselamatan (48) diterima — di layar hanya peringatan (KP-24) [perlu konfirmasi]',
      kapalBaru({ class_quotas: [{ service_id: kelasAktif, quota: 60 }] }), 'Ditolak 422 "kuota melebihi batas keselamatan" (keselamatan penumpang)');
  });

  test('[Positif] KPA-20 tambah kapal uji lengkap → detail sama dengan yang dikirim; ada di daftar kapal aktif', async ({ request }) => {
    test.skip(!contoh || !kelasAktif, 'kapal contoh / kelas aktif tidak ada');
    const h = await authHdr(request);
    const imo = String(9000000 + Math.floor(Math.random() * 999999)); // IMO wajib unik
    const isi = kapalBaru({ imo_number: imo, grt: 250.5 });
    const r = await panggil(request, 'POST', V, { headers: h, data: isi });
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    KODE = String(isi.vehicle_code); siap = true;
    const d = await detail(request, h, KODE);
    expect(d, 'detail ada').not.toBeNull();
    expect([d.vessel_name, Number(d.grt), d.imo_number, d.crew_count, d.lifejacket_count, d.skkp_max_persons, d.skkp_expired_at, d.capacity_mode, Number(d.vehicle_capacity_sup)])
      .toEqual([isi.vessel_name, 250.5, imo, 2, 50, 50, '2030-12-31', 'pax', 10]);
    expect(d.safety_limit, 'batas keselamatan = min(50 − 2, 50)').toBe(48);
    expect(d.class_quotas.map((q: any) => `${q.service_id}:${q.quota}`)).toEqual([`${kelasAktif}:20`]);
    expect(d.vehicle_classes.map((g: any) => `${g.code}:${g.qty}`)).toEqual(['IVA:2']);
    expect(await diAktif(request, h, KODE), 'ada di daftar kapal aktif (pilihan Keberangkatan / Jadwal)').toBe(true);
  });

  test('[Negatif] KPA-14 kode kapal dobel → ditolak, data lama tidak berubah', async ({ request }) => {
    test.skip(!siap, 'KPA-20 gagal');
    const h = await authHdr(request);
    const nama = (await detail(request, h, KODE)).vessel_name;
    const r = await panggil(request, 'POST', V, { headers: h, data: kapalBaru({ vehicle_code: KODE, vessel_name: 'QA KAPAL GANDA' }) });
    const d = await detail(request, h, KODE);
    catatTemuan({
      id: 'KPA-T15', judul: 'Kode kapal ganda diterima / menimpa kapal yang sudah ada (sama dengan KP-42)', langkah: [LOGIN, `POST ${V} (tanpa id) dengan kode ${KODE} yang sudah ada`],
      ekspektasi: 'Ditolak 422; nama kapal lama tetap', aktual: `${r.s} ${r.b?.message ?? ''}; nama sekarang "${d?.vessel_name}"`, lolos: r.s === 422 && d?.vessel_name === nama,
    });
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Kapal API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  const isiUbah = (d: any, ubah: Record<string, unknown> = {}) => ({
    id: d.vehicle_code, vehicle_code: d.vehicle_code, vessel_name: d.vessel_name, vessel_type_id: d.vessel_type_id, company_code: d.company_code,
    imo_number: d.imo_number, grt: d.grt, manufacture_year: d.manufacture_year, outlet_id: d.outlet_id, crew_count: d.crew_count,
    lifejacket_count: d.lifejacket_count, skkp_number: d.skkp_number, skkp_max_persons: d.skkp_max_persons, skkp_expired_at: d.skkp_expired_at,
    capacity_mode: d.capacity_mode, vehicle_capacity_sup: d.vehicle_capacity_sup, seat_layout_id: d.seat_layout_id,
    class_quotas: (d.class_quotas ?? []).map((q: any) => ({ service_id: q.service_id, quota: q.quota })),
    vehicle_classes: (d.vehicle_classes ?? []).map((g: any) => ({ code: g.code, qty: g.qty })), is_active: 1, ...ubah,
  });

  test('[Positif/Edge] KPA-21 ubah nama (karakter khusus), GRT & kuota → tersimpan; ubah kode → terkunci / ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'KPA-20 gagal');
    const h = await authHdr(request);
    const nama = `QA AUTO KAPAL & "Uji" \\ ${acak(3)}`;
    const r = await panggil(request, 'POST', V, { headers: h, data: isiUbah(await detail(request, h, KODE), { vessel_name: nama, grt: 321, class_quotas: [{ service_id: kelasAktif, quota: 30 }] }) });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([d.vessel_name, Number(d.grt), d.class_quotas[0]?.quota]).toEqual([nama, 321, 30]);
    expect((await daftar(request, h, { search: KODE })).rows.find((x) => x.vehicle_code === KODE)?.vessel_name, 'daftar ikut berubah').toBe(nama);
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', V, { headers: h, data: isiUbah(d, { vehicle_code: kodeLain }) });
    const lama = await detail(request, h, KODE), baru = await detail(request, h, kodeLain);
    console.log(`[INFO] KPA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; lama ${lama ? 'ada' : 'hilang'}, baru ${baru ? 'ada' : 'tidak ada'}`);
    if (!lama && baru) KODE = kodeLain;
    if (lama && baru) await aksi(request, h, 'delete', [kodeLain]);
    catatTemuan({
      id: 'KPA-T16', judul: 'Ubah kode kapal dijawab "berhasil" tetapi hasilnya tidak jelas (diabaikan diam-diam / jadi kapal ganda) — KP-T06',
      langkah: [LOGIN, `POST ${V} { id: ${KODE}, vehicle_code: ${kodeLain}, … }`], ekspektasi: 'Ditolak 4xx "kode kapal tidak bisa diubah", ATAU kode berubah (kode lama hilang)',
      aktual: `${k.s} ${k.b?.message ?? ''}; kode lama ${lama ? 'masih ada' : 'hilang'}; kode baru ${baru ? 'ada' : 'tidak ada'}`,
      lolos: k.s >= 400 ? !!lama && !baru : !lama && !!baru,
    });
  });

  test('[Dampak] KPA-22 nonaktifkan → hilang dari daftar kapal aktif; aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!siap, 'KPA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    expect(await diAktif(request, h, KODE), 'hilang dari kapal aktif').toBe(false);
    expect((await daftar(request, h, { 'status[]': 'inactive', search: KODE })).rows.some((x) => x.vehicle_code === KODE), 'ada di filter Nonaktif').toBe(true);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    expect(await diAktif(request, h, KODE), 'muncul lagi').toBe(true);
  });

  test('[Positif/Edge] KPA-23 hapus → hilang; kode yang sudah dihapus dipakai lagi? [perlu konfirmasi]; hapus massal 2 kapal uji', async ({ request }) => {
    test.skip(!siap, 'KPA-20 gagal');
    const h = await authHdr(request);
    const hp = await aksi(request, h, 'delete', [KODE]);
    expect(hp.s, `hapus: ${hp.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, KODE), 'terhapus').toBeNull();
    expect(await diAktif(request, h, KODE), 'hilang dari kapal aktif').toBe(false);
    const ulang = await panggil(request, 'POST', V, { headers: h, data: kapalBaru({ vehicle_code: KODE }) });
    console.log(`[INFO] KPA-23 pakai lagi kode ${KODE} → ${ulang.s} ${ulang.b?.message ?? ''}`);
    catatTemuan({
      id: 'KPA-T17', judul: 'Kode kapal yang sudah dihapus tidak bisa dipakai lagi (sama dengan KP-T08) [perlu konfirmasi]',
      langkah: [LOGIN, `POST ${V}/action delete [${KODE}]`, `POST ${V} kapal baru dengan kode ${KODE}`], ekspektasi: 'Diterima (kode bebas lagi), atau ditolak dengan pesan jelas "kode pernah dipakai"',
      aktual: `${ulang.s} ${ulang.b?.message ?? ''} ${JSON.stringify(ulang.b?.errors ?? {}).slice(0, 150)}`, lolos: ulang.s < 300,
    });
    const b = kodeBaru();
    expect((await panggil(request, 'POST', V, { headers: h, data: kapalBaru({ vehicle_code: b }) })).s).toBeLessThan(300);
    const ids = [b, ...((await detail(request, h, KODE)) ? [KODE] : [])];
    const m = await aksi(request, h, 'delete', ids);
    expect(m.s, `hapus massal: ${m.b?.message}`).toBeLessThan(300);
    for (const x of ids) expect(await detail(request, h, x), `${x} terhapus`).toBeNull();
    expect(await bersihkan(request, h), 'tidak ada sisa QAKP').toBe(0);
  });
});
