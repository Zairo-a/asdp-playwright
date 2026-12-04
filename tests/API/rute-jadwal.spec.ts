import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KATALOG › JADWAL & RUTE  (dibuat 4 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/routes):
 *   rute     GET  cms/route?page&limit&search&status_active[]      (result.content[0].rows)
 *            GET  cms/route/{id}
 *            POST cms/route  { code, pickup_outlet_id, dropoff_outlet_id, operational_capacity_pct, online_booking_cutoff_time,
 *                              online_booking_cutoff_type, goshow_cutoff_minutes, is_active, is_online, ... }  (dengan id = ubah)
 *            POST cms/route/action  { action: delete|activation|visibility, ids: [id] }
 *   jadwal   GET  cms/route/schedule?page&limit&route_ids[]&status_active[]&status[]
 *            GET  cms/route/schedule/{id}
 *            POST cms/route/schedule  { route_id, schedules: [{ code, departure_time }], business_unit, layout_id, vessel_code,
 *                              active_days[1..7], is_online, is_active, transit[], class_quotas[], date_start, date_stop, ... }
 *            POST cms/route/schedule/action  { action, ids }
 *   dampak   GET  cms/capacity/departures?route_id&date_from&date_to
 *
 * Test layar (96 test) sudah mencakup tampilan; di sini: apakah SERVER sendiri menjaga data (pintu belakang).
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya data uji: 2 pelabuhan "QA AUTO RUTEAPI A/B" (kode unik per run) + rute A → B + jadwalnya.
 *  - Dibersihkan di awal & akhir: jadwal → rute → pelabuhan. Rute asli hanya DIBACA.
 * ID: RJA-01..25, temuan RJA-T..
 */

const AWALAN = 'QA AUTO RUTEAPI';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const R = 'cms/route';
const S = 'cms/route/schedule';
const LANGKAH_LOGIN = 'Login API CMS (auth/login) → token Bearer';
const TIDAK_ADA = 99999999;
const RUTE_ASLI = 'LMB-PGA';
const TGL1 = '2027-05-02'; // Minggu
const TGL2 = '2027-05-03'; // Senin
const UNIK = Date.now().toString(36).slice(-3).toUpperCase() + String.fromCharCode(65 + Math.floor(Math.random() * 26));
const PEL_A = { kode: 'RA' + UNIK, nama: `${AWALAN} A` };
const PEL_B = { kode: 'RB' + UNIK, nama: `${AWALAN} B` };
const KODE_RUTE = `${PEL_A.kode}-${PEL_B.kode}`;

const rows = (b: any) => (b?.result?.content?.[0]?.rows ?? []) as any[];
const pg = (b: any) => b?.result?.content?.[0]?.pagination ?? b?.result?.pagination ?? {};
const pendek = (b: any) => `${b?.message ?? ''}`.slice(0, 160);
const menit = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

async function daftarRute(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', R, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: rows(j.b), pg: pg(j.b) };
}
async function daftarJadwal(request: APIRequestContext, h: Hdr, routeId: number | string, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', S, { headers: h, params: { page: 1, limit: 100, 'route_ids[]': routeId, ...params }, diam: true });
  return { ...j, rows: rows(j.b), pg: pg(j.b) };
}
const detailRute = async (request: APIRequestContext, h: Hdr, id: number | string) => (await panggil(request, 'GET', `${R}/${id}`, { headers: h, diam: true }));
const detailJadwal = async (request: APIRequestContext, h: Hdr, id: number | string) => (await panggil(request, 'GET', `${S}/${id}`, { headers: h, diam: true }));
async function ruteAsli(request: APIRequestContext, h: Hdr) {
  return (await daftarRute(request, h, { search: RUTE_ASLI })).rows.find((x) => x.code === RUTE_ASLI);
}

/* ---------------- data uji ---------------- */
let idA = 0;
let idB = 0;
let routeId = 0;
let jadwalId = 0;
let contoh: any = null; // detail jadwal asli sebagai contoh kapal / denah / kuota kelas

async function buatPelabuhan(request: APIRequestContext, h: Hdr, p: { kode: string; nama: string }) {
  const r = await panggil(request, 'POST', 'cms/outlets', {
    headers: h,
    data: {
      code: p.kode, name: p.nama, is_active: 1, is_port: 1, city_code: '3672', address: 'QA automation API', latitude: null, longitude: null,
      capacity_mode: 'per_vessel', daily_passenger_capacity: null, daily_vehicle_sup: null, free_passenger_quota: 0, docks: [],
    },
  });
  expect(r.s, `buat pelabuhan uji ${p.kode}: ${pendek(r.b)}`).toBe(200);
  return Number(r.b.result.id);
}
/** Badan rute uji (A → B) + `ubah`. */
const badanRute = (ubah: Record<string, unknown> = {}) => ({
  code: KODE_RUTE, pickup_outlet_id: idA, dropoff_outlet_id: idB, is_active: 1, is_online: 1,
  online_booking_cutoff_time: 60, online_booking_cutoff_type: 0, goshow_cutoff_minutes: 30, is_logistics_form: 0,
  plate_rebook_interval_minutes: 0, operational_capacity_pct: null, is_paid_index: 0, paid_index_rules: [], ...ubah,
});
/** jam "HH:MM" + n menit (dalam hari yang sama; jam tidak valid dikembalikan apa adanya). */
const tambahMenit = (hhmm: string, n: number) => {
  const m = menit(hhmm) + n;
  return Number.isNaN(m) || m >= 1440 || /^(2[4-9]|[3-9])/.test(hhmm) ? hhmm : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** Badan jadwal uji: berangkat `jam`, tiba `tiba` (bawaan: 1 jam sesudah berangkat, hari yang sama), kapal & denah dari jadwal contoh. */
const badanJadwal = (jam: string[], ubah: Record<string, unknown> = {}, tiba = tambahMenit(jam[0], 60)) => ({
  route_id: routeId,
  schedules: jam.map((j, i) => ({ code: `${KODE_RUTE}-${j.replace(':', '')}${i && jam[i - 1] === j ? '-' + i : ''}`, departure_time: j })),
  business_unit: 0, layout_id: contoh?.layout_id, vessel_code: contoh?.vessel_code, capacity_mode: contoh?.capacity_mode,
  class_quotas: contoh?.class_quotas?.map((c: any) => ({ service_id: c.service_id, quota: c.quota })) ?? [],
  vehicle_allocations: [], cargo_allocations: [], operational_capacity_pct: null,
  date_start: null, date_stop: null, active_days: [1, 2, 3, 4, 5, 6, 7], is_online: 1, is_active: 1,
  transit: [
    { outlet_id: idA, is_pickup: 1, is_dropoff: 0, days_at: 1, time: jam[0] },
    { outlet_id: idB, is_pickup: 0, is_dropoff: 1, days_at: 1, time: tiba },
  ],
  estimate_distance: 10, estimate_time_hour: 1, estimate_time_minute: 0, description: 'QA automation API',
  is_meal_voucher: 0, restaurant_ids: [], meal_services: [], ...ubah,
});
/** Kirim jadwal; kembalikan jawaban + jadwal BARU rute uji yang muncul sesudahnya. */
async function simpanJadwal(request: APIRequestContext, h: Hdr, isi: unknown) {
  const sebelum = new Set((await daftarJadwal(request, h, routeId)).rows.map((x) => x.id));
  const j = await panggil(request, 'POST', S, { headers: h, data: isi });
  const baru = (await daftarJadwal(request, h, routeId)).rows.filter((x) => !sebelum.has(x.id));
  return { ...j, baru };
}
async function hapusJadwal(request: APIRequestContext, h: Hdr, ids: number[]) {
  if (ids.length) await panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
}

/** Hapus SEMUA data uji ber-awalan AWALAN: jadwal → rute → pelabuhan. */
async function bersihkanQA(request: APIRequestContext, h: Hdr) {
  const pel = rows((await panggil(request, 'GET', 'cms/outlets', { headers: h, params: { search: AWALAN, limit: 50 }, diam: true })).b)
    .filter((o) => String(o.name ?? '').includes(AWALAN));
  const nama = new Set(pel.map((o) => o.name));
  const ruteQA = (await daftarRute(request, h, { search: 'R' })).rows.concat((await daftarRute(request, h)).rows)
    .filter((r) => [r.pickup_outlet?.name, r.dropoff_outlet?.name].some((n) => n && (nama.has(n) || String(n).includes(AWALAN))));
  for (const r of [...new Map(ruteQA.map((x) => [x.id, x])).values()]) {
    await hapusJadwal(request, h, (await daftarJadwal(request, h, r.id)).rows.map((x) => x.id));
    await panggil(request, 'POST', `${R}/action`, { headers: h, data: { action: 'delete', ids: [r.id] }, diam: true });
  }
  if (pel.length) await panggil(request, 'POST', 'cms/outlets/action', { headers: h, data: { action: 'delete', ids: pel.map((o) => o.id).join(',') }, diam: true });
  return { pelabuhan: pel.length, rute: ruteQA.length };
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  const asli = await ruteAsli(request, h);
  const j = (await daftarJadwal(request, h, asli?.id ?? 0)).rows.find((x) => x.status_active === 'Active') ?? null;
  contoh = j ? (await detailJadwal(request, h, j.id)).b?.result : null;
  if (BOLEH_UBAH) console.log(`[PENGAMAN] awal: ${JSON.stringify(await bersihkanQA(request, h))} data uji lama dihapus`);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  console.log(`[PENGAMAN] akhir: ${JSON.stringify(await bersihkanQA(request, await authHdr(request)))} data uji dihapus`);
});

/* =========================== A. BACA =========================== */
test.describe('Jadwal & Rute API — baca', () => {
  test('[Positif] RJA-01 daftar rute: kolom lengkap; cari kode; filter aktivasi; "jadwal aktif" = jumlah jadwal aktif sebenarnya', async ({ request }) => {
    const h = await authHdr(request);
    const semua = await daftarRute(request, h);
    expect(semua.s).toBe(200);
    expect(semua.rows.length, 'ada rute').toBeGreaterThan(0);
    const salah: string[] = [];
    const kunci = ['id', 'code', 'pickup_outlet', 'dropoff_outlet', 'schedules_active', 'online_booking_cutoff', 'operational_capacity', 'status', 'status_active', 'is_active'];
    for (const r of semua.rows) { const hilang = kunci.filter((k) => !(k in r)); if (hilang.length) salah.push(`${r.code}: kolom hilang ${hilang.join(',')}`); }
    const cari = await daftarRute(request, h, { search: RUTE_ASLI });
    if (!cari.rows.some((x) => x.code === RUTE_ASLI)) salah.push(`cari ${RUTE_ASLI} tidak menemukan rutenya`);
    if (cari.rows.some((x) => !`${x.code} ${x.pickup_outlet?.name} ${x.dropoff_outlet?.name}`.toUpperCase().includes(RUTE_ASLI.split('-')[0]))) salah.push(`cari ${RUTE_ASLI} berisi rute lain`);
    const peta: Record<string, string> = { active: 'Active', inactive: 'Inactive' };
    for (const [v, label] of Object.entries(peta)) {
      const f = await daftarRute(request, h, { 'status_active[]': v });
      expect(f.s, `filter ${v}`).toBe(200);
      const lain = f.rows.filter((x) => x.status_active !== label);
      console.log(`[INFO] RJA-01 filter ${v}: ${f.rows.length} rute`);
      if (lain.length) salah.push(`filter ${v} berisi ${lain.map((x) => `${x.code}(${x.status_active})`).slice(0, 3).join(', ')}`);
    }
    for (const r of semua.rows.filter((x) => x.schedules_active > 0).slice(0, 6)) {
      const j = await daftarJadwal(request, h, r.id);
      const aktif = j.rows.filter((x) => x.status_active === 'Active').length;
      if (aktif !== Number(r.schedules_active)) salah.push(`${r.code}: "jadwal aktif" ${r.schedules_active}, jadwal Active sebenarnya ${aktif}`);
    }
    catatTemuan({
      id: 'RJA-T01', judul: 'Daftar rute (API) tidak konsisten: kolom / pencarian / filter aktivasi / jumlah jadwal aktif',
      langkah: [LANGKAH_LOGIN, `GET ${R}`, `GET ${R}?search=${RUTE_ASLI}`, `GET ${R}?status_active[]=active|inactive`, `GET ${S}?route_ids[]={id}`],
      ekspektasi: 'Kolom lengkap; cari menemukan rutenya saja; filter sesuai; schedules_active = jumlah jadwal berstatus Active',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] RJA-02 detail rute = baris daftar; kapasitas efektif = nilai rute, atau global bila kosong', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    const daftar = (await daftarRute(request, h)).rows.slice(0, 15);
    for (const r of daftar) {
      const d = (await detailRute(request, h, r.id)).b?.result;
      if (!d) { salah.push(`${r.code}: detail kosong`); continue; }
      if (d.code !== r.code) salah.push(`${r.code}: kode detail ${d.code}`);
      if (d.pickup_outlet_name !== r.pickup_outlet?.name || d.dropoff_outlet_name !== r.dropoff_outlet?.name) salah.push(`${r.code}: pelabuhan detail ≠ daftar`);
      if (Number(d.effective_operational_capacity_pct) !== Number(r.operational_capacity?.pct)) salah.push(`${r.code}: kapasitas detail ${d.effective_operational_capacity_pct} ≠ daftar ${r.operational_capacity?.pct}`);
      if (d.operational_capacity_pct !== null && Number(d.effective_operational_capacity_pct) !== Number(d.operational_capacity_pct)) salah.push(`${r.code}: kapasitas rute ${d.operational_capacity_pct}% tapi efektif ${d.effective_operational_capacity_pct}%`);
      const sumber = d.operational_capacity_pct === null ? 'global' : 'route';
      if (r.operational_capacity?.source && r.operational_capacity.source !== sumber) salah.push(`${r.code}: sumber kapasitas "${r.operational_capacity.source}", seharusnya "${sumber}"`);
      if (Number(d.schedules_active) !== Number(r.schedules_active)) salah.push(`${r.code}: jadwal aktif detail ${d.schedules_active} ≠ daftar ${r.schedules_active}`);
    }
    console.log(`[INFO] RJA-02 ${daftar.length} rute dibandingkan`);
    catatTemuan({
      id: 'RJA-T02', judul: 'Detail rute (API) berbeda dengan baris daftar',
      langkah: [LANGKAH_LOGIN, `GET ${R}`, `GET ${R}/{id} untuk ${daftar.length} rute`],
      ekspektasi: 'Kode, pelabuhan, kapasitas efektif & sumbernya, jumlah jadwal aktif sama',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] RJA-03 daftar jadwal per rute: hanya rute itu; jumlah = schedules_count; filter Online/Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const asli = await ruteAsli(request, h);
    expect(asli, `rute ${RUTE_ASLI} ada`).toBeTruthy();
    const d = (await detailRute(request, h, asli.id)).b?.result;
    const j = await daftarJadwal(request, h, asli.id);
    expect(j.s).toBe(200);
    const salah: string[] = [];
    const lain = j.rows.filter((x) => !String(x.code).startsWith(RUTE_ASLI));
    if (lain.length) salah.push(`berisi jadwal rute lain: ${lain.map((x) => x.code).slice(0, 3).join(', ')}`);
    if (j.rows.length !== Number(d.schedules_count)) salah.push(`jumlah jadwal ${j.rows.length} ≠ schedules_count ${d.schedules_count}`);
    for (const [k, v, label] of [['status_active[]', 'active', 'Active'], ['status[]', '1', 'Online']] as const) {
      const f = await daftarJadwal(request, h, asli.id, { [k]: v });
      const kolom = k.startsWith('status_active') ? 'status_active' : 'status';
      const beda = f.rows.filter((x) => x[kolom] !== label);
      const harap = j.rows.filter((x) => x[kolom] === label).length;
      console.log(`[INFO] RJA-03 ${k}=${v}: ${f.s}, ${f.rows.length} jadwal (harap ${harap})`);
      if (f.s !== 200) salah.push(`filter ${k}=${v} → ${f.s}`);
      else if (beda.length || f.rows.length !== harap) salah.push(`filter ${k}=${v}: ${f.rows.length} jadwal, ${beda.length} bukan ${label} (harap ${harap})`);
    }
    catatTemuan({
      id: 'RJA-T03', judul: 'Daftar jadwal rute (API) berisi jadwal lain / jumlah atau filter tidak sesuai',
      langkah: [LANGKAH_LOGIN, `GET ${S}?route_ids[]=${asli.id}`, 'Bandingkan dengan schedules_count & filter Online / Aktif'],
      ekspektasi: 'Hanya jadwal rute itu, jumlah = schedules_count, filter sesuai',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] RJA-04 detail jadwal masuk akal: titik naik/turun, jam tiba = berangkat + estimasi, kuota kelas ≤ kapasitas', async ({ request }) => {
    const h = await authHdr(request);
    const asli = await ruteAsli(request, h);
    const d = (await detailRute(request, h, asli.id)).b?.result;
    const jadwal = (await daftarJadwal(request, h, asli.id)).rows.slice(0, 14);
    const salah: string[] = [];
    for (const s of jadwal) {
      const x = (await detailJadwal(request, h, s.id)).b?.result;
      if (!x) { salah.push(`${s.code}: detail kosong`); continue; }
      const t = (x.transit ?? []) as any[];
      if (x.departure_time !== s.departure_time) salah.push(`${s.code}: jam detail ${x.departure_time} ≠ daftar ${s.departure_time}`);
      if (!t.length || t[0].outlet_id !== d.pickup_outlet_id || !t[0].is_pickup) salah.push(`${s.code}: titik pertama bukan pelabuhan asal (naik)`);
      const akhir = t[t.length - 1];
      if (!akhir || akhir.outlet_id !== d.dropoff_outlet_id || !akhir.is_dropoff) salah.push(`${s.code}: titik terakhir bukan pelabuhan tujuan (turun)`);
      if (t[0] && t[0].time !== x.departure_time) salah.push(`${s.code}: jam naik ${t[0]?.time} ≠ jam berangkat ${x.departure_time}`);
      if (akhir?.time) {
        const harap = (menit(x.departure_time) + Number(x.estimate_time_hour) * 60 + Number(x.estimate_time_minute)) ;
        const tiba = menit(akhir.time) + (Number(akhir.days_at ?? 1) - 1) * 1440;
        if (tiba !== harap) salah.push(`${s.code}: tiba ${akhir.time} (hari ke-${akhir.days_at}) ≠ berangkat ${x.departure_time} + ${x.estimate_time_hour}j${x.estimate_time_minute}m`);
        if (tiba <= menit(x.departure_time)) salah.push(`${s.code}: tiba ${akhir.time} tidak sesudah berangkat ${x.departure_time}`);
      }
      const totalKelas = ((x.class_quotas ?? []) as any[]).reduce((a, c) => a + Number(c.quota || 0), 0);
      if (x.pax_capacity && totalKelas > Number(x.pax_capacity)) salah.push(`${s.code}: Σ kuota kelas ${totalKelas} > kapasitas ${x.pax_capacity}`);
      if (x.operational_capacity_pct === null && Number(x.effective_operational_capacity_pct) !== Number(x.route_operational_capacity_pct)) salah.push(`${s.code}: kapasitas efektif ${x.effective_operational_capacity_pct}% ≠ rute ${x.route_operational_capacity_pct}%`);
    }
    console.log(`[INFO] RJA-04 ${jadwal.length} jadwal ${RUTE_ASLI} diperiksa`);
    catatTemuan({
      id: 'RJA-T04', judul: 'Detail jadwal (API) tidak masuk akal: titik naik/turun, jam tiba, atau kuota kelas',
      langkah: [LANGKAH_LOGIN, `GET ${S}/{id} untuk ${jadwal.length} jadwal ${RUTE_ASLI}`],
      ekspektasi: 'Titik pertama = asal (naik), terakhir = tujuan (turun), tiba = berangkat + estimasi tempuh, Σ kuota kelas ≤ kapasitas',
      aktual: salah.slice(0, 10).join(' | ') + (salah.length > 10 ? ` | … (${salah.length})` : ''), lolos: salah.length === 0,
    });
  });
});

/* =========================== B. NEGATIF: TOKEN & ID =========================== */
test.describe('Jadwal & Rute API — negatif', () => {
  test('[Negatif] RJA-05 tanpa token / token palsu → 401 (aksi tulis memakai id yang tidak ada)', async ({ request }) => {
    const h = await authHdr(request);
    const asli = await ruteAsli(request, h);
    const salah: string[] = [];
    for (const [nama, hdr] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.qa.token' }]] as [string, Hdr][]) {
      const cek: [string, { s: number }][] = [
        ['GET rute', await panggil(request, 'GET', R, { headers: hdr, params: { page: 1, limit: 5 } })],
        ['GET detail rute', await panggil(request, 'GET', `${R}/${asli.id}`, { headers: hdr })],
        ['GET jadwal', await panggil(request, 'GET', S, { headers: hdr, params: { 'route_ids[]': asli.id } })],
        ['POST rute', await panggil(request, 'POST', R, { headers: hdr, data: { code: '' } })],
        ['POST jadwal', await panggil(request, 'POST', S, { headers: hdr, data: { route_id: TIDAK_ADA } })],
        ['POST aksi rute', await panggil(request, 'POST', `${R}/action`, { headers: hdr, data: { action: 'delete', ids: [TIDAK_ADA] } })],
        ['POST aksi jadwal', await panggil(request, 'POST', `${S}/action`, { headers: hdr, data: { action: 'delete', ids: [TIDAK_ADA] } })],
      ];
      for (const [aksi, j] of cek) if (j.s !== 401) salah.push(`${nama} ${aksi} → ${j.s}`);
    }
    catatTemuan({
      id: 'RJA-T05', judul: 'Rute / jadwal bisa diakses tanpa login / dengan token palsu',
      langkah: ['Tanpa header Authorization / Bearer palsu', `GET ${R}, ${R}/{id}, ${S}; POST ${R}, ${S}, aksi (id tidak ada)`],
      ekspektasi: '401 untuk semua', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 2\d\d$/.test(x)), 'tidak ada yang lolos 2xx tanpa login').toEqual([]);
  });

  test('[Negatif] RJA-06 id rute / jadwal tidak ada, huruf, minus → 404/422, bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const dasar of [R, S]) for (const id of [String(TIDAK_ADA), 'abc', '-1', '0']) {
      const j = await panggil(request, 'GET', `${dasar}/${id}`, { headers: h });
      if (j.s < 400 || j.s >= 500) salah.push(`GET ${dasar}/${id} → ${j.s}`);
    }
    for (const dasar of [R, S]) {
      const j = await panggil(request, 'POST', `${dasar}/action`, { headers: h, data: { action: 'delete', ids: [TIDAK_ADA] } });
      console.log(`[INFO] RJA-06 hapus id tidak ada (${dasar}) → ${j.s} ${pendek(j.b)}`);
      if (j.s >= 500) salah.push(`POST ${dasar}/action id tidak ada → ${j.s}`);
    }
    catatTemuan({
      id: 'RJA-T06', judul: 'Rute / jadwal dengan id tidak valid tidak ditolak rapi',
      langkah: [LANGKAH_LOGIN, `GET ${R}/{id} & ${S}/{id} dengan ${TIDAK_ADA}, abc, -1, 0`, `POST …/action delete id ${TIDAK_ADA}`],
      ekspektasi: '404 / 422 dengan pesan, bukan 200 atau 500', aktual: [...new Set(salah)].join(' | '), lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 5\d\d$/.test(x)), 'tidak ada 500').toEqual([]);
  });
});

/* =========================== C. UBAH DATA UJI =========================== */
test.describe('Jadwal & Rute API — tambah, validasi server, dampak, aksi', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] RJA-10 tambah rute uji A → B → muncul Aktif, Online, 0 jadwal; detail sama dengan isian', async ({ request }) => {
    const h = await authHdr(request);
    idA = await buatPelabuhan(request, h, PEL_A);
    idB = await buatPelabuhan(request, h, PEL_B);
    const r = await panggil(request, 'POST', R, { headers: h, data: badanRute() });
    expect(r.s, `simpan rute: ${pendek(r.b)}`).toBe(200);
    const baris = (await daftarRute(request, h, { search: KODE_RUTE })).rows.find((x) => x.code === KODE_RUTE);
    expect(baris, 'rute uji muncul di daftar').toBeTruthy();
    routeId = Number(baris.id);
    expect(baris.status_active).toBe('Active');
    expect(baris.status).toBe('Online');
    expect(Number(baris.schedules_active)).toBe(0);
    const d = (await detailRute(request, h, routeId)).b?.result;
    expect(d.pickup_outlet_id).toBe(idA);
    expect(d.dropoff_outlet_id).toBe(idB);
    expect(Number(d.online_booking_cutoff_time ?? NaN), 'batas online 60').toBe(60);
    expect(Number(d.goshow_cutoff_minutes), 'go-show 30').toBe(30);
    console.log(`[INFO] RJA-10 rute uji ${KODE_RUTE} id ${routeId} (pelabuhan ${idA} → ${idB})`);
  });

  test('[Negatif] RJA-11 simpan rute ditolak server: asal = tujuan, pelabuhan tidak ada, kode dipakai, kapasitas 0/150/minus/desimal, batas minus', async ({ request }) => {
    test.skip(!routeId, 'rute uji belum dibuat (RJA-10)');
    const h = await authHdr(request);
    const kasus: [string, Record<string, unknown>][] = [
      ['asal = tujuan', { code: `${KODE_RUTE}-S`, dropoff_outlet_id: idA }],
      ['pelabuhan tujuan tidak ada', { code: `${KODE_RUTE}-X`, dropoff_outlet_id: TIDAK_ADA }],
      [`kode rute asli ${RUTE_ASLI}`, { code: RUTE_ASLI }],
      ['kode rute uji yang sudah ada (tanpa id)', {}],
      ['kapasitas 0%', { code: `${KODE_RUTE}-0`, operational_capacity_pct: 0 }],
      ['kapasitas 150%', { code: `${KODE_RUTE}-1`, operational_capacity_pct: 150 }],
      ['kapasitas -10%', { code: `${KODE_RUTE}-2`, operational_capacity_pct: -10 }],
      ['kapasitas 50,5%', { code: `${KODE_RUTE}-3`, operational_capacity_pct: 50.5 }],
      ['batas online -5', { code: `${KODE_RUTE}-4`, online_booking_cutoff_time: -5 }],
      ['go-show -5', { code: `${KODE_RUTE}-5`, goshow_cutoff_minutes: -5 }],
      ['kode berisi <script>', { code: `<script>${UNIK}</script>` }],
    ];
    const lolos: string[] = [];
    const ditolak: string[] = [];
    for (const [nama, ubah] of kasus) {
      const sebelum = new Set((await daftarRute(request, h)).rows.map((x) => x.id));
      const j = await panggil(request, 'POST', R, { headers: h, data: badanRute(ubah) });
      const baru = (await daftarRute(request, h)).rows.filter((x) => !sebelum.has(x.id));
      if (baru.length) await panggil(request, 'POST', `${R}/action`, { headers: h, data: { action: 'delete', ids: baru.map((x) => x.id) }, diam: true });
      const ket = `${nama} → ${j.s} ${pendek(j.b)}${baru.length ? ` (TERSIMPAN ${baru.map((x) => x.code).join(',')}, dihapus lagi)` : ''}`;
      if (j.s >= 400 && j.s < 500 && !baru.length) ditolak.push(nama); else lolos.push(ket);
    }
    // kode asli tidak boleh tertimpa
    const asli = await ruteAsli(request, h);
    const dAsli = (await detailRute(request, h, asli.id)).b?.result;
    if (dAsli.pickup_outlet_id === idA) lolos.push(`RUTE ASLI ${RUTE_ASLI} TERTIMPA pelabuhan uji!`);
    console.log(`[INFO] RJA-11 ditolak rapi: ${ditolak.join(', ')}`);
    catatTemuan({
      id: 'RJA-T11', judul: 'Server menerima isian rute yang tidak valid (layar mencegah, API tidak)',
      langkah: [LANGKAH_LOGIN, `POST ${R} dengan isian tidak valid (pelabuhan uji ${PEL_A.nama} → ${PEL_B.nama})`],
      ekspektasi: 'Semua ditolak 4xx dengan pesan, tidak ada rute tersimpan, rute asli tidak berubah',
      aktual: lolos.join(' | '), lolos: lolos.length === 0,
    });
    expect(lolos.filter((x) => /TERTIMPA| → 5\d\d/.test(x)), 'tidak ada 500 / rute asli tertimpa').toEqual([]);
  });

  test('[Positif] RJA-20 tambah jadwal 10:00 → kode, titik transit & kapal benar; rute "1 jadwal aktif"', async ({ request }) => {
    test.skip(!routeId, 'rute uji belum dibuat (RJA-10)');
    test.skip(!contoh, `tidak ada jadwal aktif ${RUTE_ASLI} sebagai contoh kapal/denah`);
    const h = await authHdr(request);
    const r = await simpanJadwal(request, h, badanJadwal(['10:00']));
    expect(r.s, `simpan jadwal: ${pendek(r.b)}`).toBe(200);
    expect(r.baru.length, 'satu jadwal baru').toBe(1);
    jadwalId = Number(r.baru[0].id);
    const x = (await detailJadwal(request, h, jadwalId)).b?.result;
    expect(x.code).toBe(`${KODE_RUTE}-1000`);
    expect(x.departure_time).toBe('10:00');
    expect(x.vessel_code).toBe(contoh.vessel_code);
    expect(x.transit?.[0]?.outlet_id).toBe(idA);
    expect(x.transit?.at(-1)?.outlet_id).toBe(idB);
    const baris = (await daftarRute(request, h, { search: KODE_RUTE })).rows.find((y) => y.id === routeId);
    expect(Number(baris?.schedules_active), 'jadwal aktif rute = 1').toBe(1);
    console.log(`[INFO] RJA-20 jadwal ${x.code} id ${jadwalId}, kapal ${x.vessel_name}`);
  });

  test('[Negatif] RJA-21 simpan jadwal ditolak server: tiba < berangkat, jam kembar, kode dobel, jam/hari/tanggal/kapasitas/denah salah, Reserve > kuota', async ({ request }) => {
    test.skip(!jadwalId, 'jadwal uji belum dibuat (RJA-20)');
    const h = await authHdr(request);
    const golongan = contoh?.vehicle_allocations?.[0]?.class_code ?? 'IVA';
    const kasus: [string, string, unknown][] = [
      ['RJ-T06', 'tiba 09:00 lebih awal dari berangkat 12:00 (hari sama)', badanJadwal(['12:00'], {}, '09:00')],
      ['RJ-T05', 'dua jam 13:00 dalam satu kiriman', badanJadwal(['13:00', '13:00'])],
      ['RJ-T14', 'kode jadwal yang sudah dipakai (…-1000)', { ...badanJadwal(['14:00']), schedules: [{ code: `${KODE_RUTE}-1000`, departure_time: '14:00' }] }],
      ['', 'jam 25:00', badanJadwal(['25:00'])],
      ['', 'hari operasional kosong', badanJadwal(['15:00'], { active_days: [] })],
      ['', 'hari ke-8', badanJadwal(['15:10'], { active_days: [8] })],
      ['', 'tanggal akhir sebelum tanggal mulai', badanJadwal(['15:20'], { date_start: TGL2, date_stop: TGL1 })],
      ['', 'kapasitas jadwal 150%', badanJadwal(['15:30'], { operational_capacity_pct: 150 })],
      ['', 'kapasitas jadwal 0%', badanJadwal(['15:40'], { operational_capacity_pct: 0 })],
      ['', 'denah kursi tidak ada', badanJadwal(['15:50'], { layout_id: TIDAK_ADA })],
      ['', 'rute tidak ada', badanJadwal(['16:00'], { route_id: TIDAK_ADA })],
      ['RJ-T11', `Reserve golongan ${golongan} 99.999 unit (melebihi kuota kendaraan)`, badanJadwal(['16:10'], { vehicle_allocations: [{ class_code: golongan, type: 'reserve', basis: 'unit', value: 99999 }] })],
      ['', 'kuota kelas melebihi kapasitas kapal', badanJadwal(['16:20'], { class_quotas: (contoh?.class_quotas ?? []).map((c: any) => ({ service_id: c.service_id, quota: 99999 })) })],
    ];
    const lolos: string[] = [];
    const ditolak: string[] = [];
    for (const [ui, nama, isi] of kasus) {
      const r = await simpanJadwal(request, h, isi);
      await hapusJadwal(request, h, r.baru.map((x) => x.id));
      const ket = `${ui ? `[${ui}] ` : ''}${nama} → ${r.s} ${pendek(r.b)}${r.baru.length ? ` (TERSIMPAN ${r.baru.map((x) => x.code).join(', ')}, dihapus lagi)` : ''}`;
      console.log(`[INFO] RJA-21 ${ket}`);
      if (r.s >= 400 && r.s < 500 && !r.baru.length) ditolak.push(nama); else lolos.push(ket);
    }
    catatTemuan({
      id: 'RJA-T21', judul: 'Server menerima jadwal yang tidak valid (termasuk temuan layar RJ-T05/T06/T11/T14 → data salah tersimpan)',
      langkah: [LANGKAH_LOGIN, `POST ${S} untuk rute uji ${KODE_RUTE} dengan isian tidak valid`],
      ekspektasi: 'Semua ditolak 4xx dengan pesan, tidak ada jadwal tersimpan',
      aktual: lolos.join(' | '), lolos: lolos.length === 0,
    });
    // pastikan jadwal uji tetap satu
    expect((await daftarJadwal(request, h, routeId)).rows.map((x) => x.id), 'hanya jadwal 10:00 tersisa').toEqual([jadwalId]);
    expect(lolos.filter((x) => / → 5\d\d /.test(x)), 'tidak ada 500').toEqual([]);
  });

  test('[Dampak] RJA-22 jadwal uji → keberangkatan muncul (kapal sama); jadwal dinonaktifkan → keberangkatan hilang; diaktifkan lagi → kembali', async ({ request }) => {
    test.skip(!jadwalId, 'jadwal uji belum dibuat (RJA-20)');
    const h = await authHdr(request);
    const keberangkatan = async () => {
      const j = await panggil(request, 'GET', 'cms/capacity/departures', { headers: h, params: { route_id: routeId, date_from: TGL1, date_to: TGL2, per_page: 50 }, diam: true });
      return ((j.b?.result?.rows ?? []) as any[]).filter((x) => x.schedule?.id === jadwalId);
    };
    await expect.poll(async () => (await keberangkatan()).length, { timeout: 60_000, message: `keberangkatan ${TGL1} & ${TGL2}` }).toBe(2);
    const k = await keberangkatan();
    for (const x of k) expect(x.vessel?.code, `kapal keberangkatan ${x.date}`).toBe(contoh.vessel_code);
    console.log(`[INFO] RJA-22 keberangkatan: ${k.map((x) => `${x.date} ${x.vessel?.name} kuota ${x.quota?.total}`).join(' · ')}`);
    const aksi = async (a: string) => panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: a, ids: [jadwalId] } });
    const non = await aksi('activation');
    expect(non.s, `nonaktifkan jadwal: ${pendek(non.b)}`).toBe(200);
    expect((await detailJadwal(request, h, jadwalId)).b?.result?.is_active, 'jadwal nonaktif').toBeFalsy();
    await expect.poll(async () => (await keberangkatan()).filter((x) => x.is_active !== false).length, { timeout: 60_000, message: 'keberangkatan hilang / nonaktif' }).toBe(0);
    const akt = await aksi('activation');
    expect(akt.s).toBe(200);
    expect((await detailJadwal(request, h, jadwalId)).b?.result?.is_active, 'jadwal aktif lagi').toBeTruthy();
    await expect.poll(async () => (await keberangkatan()).filter((x) => x.is_active !== false).length, { timeout: 60_000, message: 'keberangkatan kembali' }).toBe(2);
  });

  test('[Positif] RJA-23 aksi rute: nonaktif/aktif, sembunyikan (filter Tersembunyi), tampilkan lagi', async ({ request }) => {
    test.skip(!routeId, 'rute uji belum dibuat (RJA-10)');
    const h = await authHdr(request);
    const aksi = async (a: string) => panggil(request, 'POST', `${R}/action`, { headers: h, data: { action: a, ids: [routeId] } });
    const baris = async (p: Record<string, string> = {}) => (await daftarRute(request, h, { search: KODE_RUTE, ...p })).rows.find((x) => x.id === routeId);
    expect((await aksi('activation')).s).toBe(200);
    expect((await baris())?.status_active, 'rute Nonaktif').toBe('Inactive');
    expect(await baris({ 'status_active[]': 'inactive' }), 'muncul di filter Nonaktif').toBeTruthy();
    expect((await aksi('activation')).s).toBe(200);
    expect((await baris())?.status_active, 'rute Aktif lagi').toBe('Active');
    const sembunyi = await aksi('visibility');
    expect(sembunyi.s, `sembunyikan: ${pendek(sembunyi.b)}`).toBe(200);
    const tersembunyi = await baris({ 'status_active[]': 'hidden' });
    console.log(`[INFO] RJA-23 setelah sembunyikan: filter hidden ${tersembunyi ? 'memuat' : 'TIDAK memuat'} rute uji; is_hide=${tersembunyi?.is_hide}`);
    expect(tersembunyi, 'muncul di filter Tersembunyi').toBeTruthy();
    expect((await aksi('visibility')).s).toBe(200);
    expect(await baris({ 'status_active[]': 'hidden' }), 'keluar dari filter Tersembunyi').toBeFalsy();
  });

  test('[Negatif] RJA-24 hapus rute yang masih punya jadwal → ditolak; pesan bukan nama tabel database', async ({ request }) => {
    test.skip(!jadwalId, 'jadwal uji belum dibuat (RJA-20)');
    const h = await authHdr(request);
    const j = await panggil(request, 'POST', `${R}/action`, { headers: h, data: { action: 'delete', ids: [routeId] } });
    const masih = (await daftarRute(request, h, { search: KODE_RUTE })).rows.some((x) => x.id === routeId);
    expect(masih, 'rute tetap ada').toBe(true);
    const pesan = `${j.b?.message ?? ''} ${JSON.stringify(j.b?.errors ?? '')}`;
    catatTemuan({
      id: 'RJA-T24', judul: 'Hapus rute yang masih punya jadwal: tidak ditolak dengan status 4xx atau pesannya berisi nama tabel database',
      langkah: [LANGKAH_LOGIN, `POST ${R}/action { action: delete, ids: [${routeId}] } (rute uji punya 1 jadwal)`],
      ekspektasi: '4xx, rute tetap ada, pesan bahasa pengguna (mis. "Rute masih punya jadwal")',
      aktual: `${j.s} ${pesan.slice(0, 200)}`,
      lolos: j.s >= 400 && j.s < 500 && !/schedules|pickupRoutes|dropoffRoutes|SQLSTATE|foreign key/i.test(pesan),
    });
  });

  test('[Negatif] RJA-25 hapus pelabuhan yang masih dipakai rute → ditolak, pelabuhan tetap ada', async ({ request }) => {
    test.skip(!routeId, 'rute uji belum dibuat (RJA-10)');
    const h = await authHdr(request);
    const j = await panggil(request, 'POST', 'cms/outlets/action', { headers: h, data: { action: 'delete', ids: String(idA) } });
    const masih = rows((await panggil(request, 'GET', 'cms/outlets', { headers: h, params: { search: PEL_A.nama, limit: 20 }, diam: true }).then((x) => x.b))).some((o: any) => Number(o.id) === idA);
    catatTemuan({
      id: 'RJA-T25', judul: 'Pelabuhan yang masih dipakai rute bisa dihapus lewat API',
      langkah: [LANGKAH_LOGIN, `POST cms/outlets/action { action: delete, ids: "${idA}" } (pelabuhan asal rute uji ${KODE_RUTE})`],
      ekspektasi: '4xx, pelabuhan tetap ada', aktual: `${j.s} ${pendek(j.b)}; pelabuhan ${masih ? 'masih ada' : 'TERHAPUS'}`,
      lolos: j.s >= 400 && j.s < 500 && masih,
    });
    expect(j.s).toBeLessThan(500);
  });
});
