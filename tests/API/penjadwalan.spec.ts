import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KATALOG › PENJADWALAN  (dibuat 4 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/scheduling):
 *   daftar  GET  cms/scheduling?view_mode=daily|weekly&date&outlet_ids[]&route_ids[]&status[]&vehicle_set
 *           → result.content.stats{ open, closed, hold, vehicle_set, vehicle_not_set, total }, content.rows[]
 *             { id "<tgl>|<schedule_id>", code, is_active, is_online, is_hold, is_delay, delay_data, transaction, ... }
 *   export  GET  cms/scheduling/export (parameter sama)
 *   aksi    POST cms/scheduling { action, ids: ["<tgl>|<schedule_id>"], data }
 *           action: activate | deactive | online | offline | hold{description} | release | delay{estimate_delay, description}
 *                   | undelay | set_vehicle | extra | reset   (layar memakai array → "key[]")
 *   log     GET  cms/logs/history?id_record=<tgl>|<schedule_id>
 *   dampak  GET  cms/capacity/departures?route_id&date_from&date_to
 *
 * PENGAMAN DATA (bagian aksi butuh ALLOW_WRITE=1):
 *  - Hanya SATU baris: LMB-PGA-2100 · 16 Mei 2027 (test layar memakai 2 & 9 Mei). Harus tanpa transaksi & dalam
 *    keadaan normal (aktif, online, tidak hold, tidak delay); kalau tidak → aksi DILEWATI.
 *  - Setiap aksi langsung dikembalikan (Hold → Release, Delay → Batalkan Delay, Offline → Online, Nonaktif → Aktif);
 *    afterAll memulihkan sekali lagi. TIDAK diuji: Jadwal Extra, Reset Data, Atur Kendaraan & Kru (permanen).
 * ID: JDA-01..26, temuan JDA-T..
 */

const SC = 'cms/scheduling';
const LOG = 'cms/logs/history';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LANGKAH_LOGIN = 'Login API CMS (auth/login) → token Bearer';
const TGL = process.env.JDA_TGL ?? '2027-05-16'; // Minggu
const KODE = process.env.JDA_KODE ?? 'LMB-PGA-2100';
const RUTE = 82; // LMB-PGA
const OUTLET = 49; // LEMBAR
const TIDAK_ADA = 99999999;

const isi = (b: any) => ({ stats: b?.result?.content?.stats ?? {}, rows: (b?.result?.content?.rows ?? []) as any[], dates: (b?.result?.content?.data?.dates ?? []) as any[] });
const pendek = (b: any) => `${b?.message ?? ''}`.slice(0, 160);

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}, mode: 'daily' | 'weekly' = 'daily', tgl = TGL) {
  const j = await panggil(request, 'GET', SC, { headers: h, params: { view_mode: mode, date: tgl, ...params }, diam: true });
  return { s: j.s, b: j.b, ...isi(j.b) };
}
let ID = ''; // "<tgl>|<schedule_id>" baris uji
async function baris(request: APIRequestContext, h: Hdr) {
  const d = await daftar(request, h, { 'outlet_ids[]': OUTLET });
  return { r: d.rows.find((x) => x.code === KODE && x.date === TGL), stats: d.stats };
}
async function aksi(request: APIRequestContext, h: Hdr, action: string, data?: Record<string, unknown>, ids = [ID]) {
  return panggil(request, 'POST', SC, { headers: h, data: { action, ids, ...(data ? { data } : {}) } });
}
async function log(request: APIRequestContext, h: Hdr, id = ID, bentukLayar = false) {
  const params: Record<string, string | number> = bentukLayar ? { 'id_record[]': id, limit: 100 } : { id_record: id, limit: 100 };
  const j = await panggil(request, 'GET', LOG, { headers: h, params, diam: true });
  return { s: j.s, rows: (j.b?.result?.rows ?? []) as any[], total: Number(j.b?.result?.pagination?.total ?? (j.b?.result?.rows ?? []).length) };
}
async function keberangkatan(request: APIRequestContext, h: Hdr) {
  const j = await panggil(request, 'GET', 'cms/capacity/departures', { headers: h, params: { route_id: RUTE, date_from: TGL, date_to: TGL, per_page: 100 }, diam: true });
  return ((j.b?.result?.rows ?? []) as any[]).find((x) => x.key === ID || (x.date === TGL && x.schedule?.code === KODE));
}
const keadaan = (r: any) => r && { is_active: r.is_active, is_online: r.is_online, is_hold: r.is_hold, is_delay: r.is_delay, kendaraan: r.vehicle_data?.code ?? null, kru: (r.crews ?? []).length };

// file TIDAK serial: test baca yang gagal (bug) tidak boleh melewati test aksi. Bagian aksi serial sendiri.
let awal: any = null; // keadaan baris uji sebelum diuji
let aman = false;
let alasan = 'baris uji belum dicek';

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  const { r } = await baris(request, h);
  if (!r) { alasan = `${KODE} tanggal ${TGL} tidak ada di Penjadwalan`; return; }
  ID = r.id;
  awal = keadaan(r);
  const trx = Number(r.transaction?.total ?? 0);
  aman = trx === 0 && r.is_active === 1 && r.is_online === 1 && !r.is_hold && !r.is_delay;
  alasan = aman ? '' : `${KODE} ${TGL} tidak dalam keadaan normal / punya transaksi (${JSON.stringify({ ...awal, transaksi: trx })}) — aksi dilewati`;
});

/** Pemulihan: kembalikan baris uji ke keadaan normal (dipakai di finally & afterAll). */
async function pulihkan(request: APIRequestContext, h: Hdr, label: string) {
  const { r } = await baris(request, h);
  if (!r) return;
  const langkah: [boolean, string][] = [[!!r.is_hold, 'release'], [!!r.is_delay, 'undelay'], [r.is_online !== 1, 'online'], [r.is_active !== 1, 'activate']];
  for (const [perlu, a] of langkah) if (perlu) console.log(`[PENGAMAN] ${label}: ${a} → ${(await aksi(request, h, a)).s}`);
}
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH || !aman) return;
  await pulihkan(request, await authHdr(request), 'afterAll');
});

/* =========================== A. BACA =========================== */
test.describe('Penjadwalan API — baca', () => {
  test('[Positif] JDA-01 daftar harian: kolom lengkap; kartu Dibuka/Ditutup/Hold/Total = hitungan baris', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(d.rows.length, 'ada jadwal').toBeGreaterThan(0);
    const salah: string[] = [];
    const kunci = ['id', 'code', 'date', 'hour', 'schedule_id', 'composite_id', 'vehicle_data', 'crews', 'layout_data', 'transaction', 'is_active', 'is_online', 'is_hold', 'is_delay', 'status'];
    const hilang = [...new Set(d.rows.flatMap((r) => kunci.filter((k) => !(k in r))))];
    if (hilang.length) salah.push(`kolom hilang: ${hilang.join(', ')}`);
    const lainTgl = d.rows.filter((r) => r.date !== TGL);
    if (lainTgl.length) salah.push(`${lainTgl.length} baris bukan tanggal ${TGL}`);
    const hitung = {
      total: d.rows.length,
      open: d.rows.filter((r) => r.is_active === 1).length,
      closed: d.rows.filter((r) => r.is_active !== 1).length,
      hold: d.rows.filter((r) => r.is_hold === 1).length,
      vehicle_set: d.rows.filter((r) => r.vehicle_data?.code).length,
      // "Belum Diatur" = jadwal yang DIBUKA (aktif) tanpa kendaraan
      vehicle_not_set: d.rows.filter((r) => r.is_active === 1 && !r.vehicle_data?.code).length,
    };
    for (const [k, v] of Object.entries(hitung)) if (Number(d.stats[k]) !== v) salah.push(`kartu ${k} ${d.stats[k]} ≠ hitungan baris ${v}`);
    console.log(`[INFO] JDA-01 ${TGL}: ${JSON.stringify(d.stats)}`);
    catatTemuan({
      id: 'JDA-T01', judul: 'Kartu ringkasan Penjadwalan tidak sama dengan isi tabel',
      langkah: [LANGKAH_LOGIN, `GET ${SC}?view_mode=daily&date=${TGL}`, 'Hitung baris aktif / nonaktif / hold / berkendaraan'],
      ekspektasi: 'stats.open/closed/hold/total/vehicle_set = hitungan baris', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] JDA-02 filter harian: outlet, status (Aktif/Nonaktif/Hold/Offline/Delay), rute', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    const salah: string[] = [];
    // tanpaJumlah: outlet menyaring per RUTE UTAMA (opsi outlet-main-route), jadi jumlahnya tidak dihitung ulang — cukup "tidak ada baris asing"
    const cek = (nama: string, f: any[], cocok: (r: any) => boolean, tanpaJumlah = false) => {
      const harap = semua.filter(cocok).length;
      const lain = f.filter((r) => !cocok(r));
      console.log(`[INFO] JDA-02 ${nama}: ${f.length} baris (harap ${tanpaJumlah ? '>0' : harap})`);
      if (lain.length || (tanpaJumlah ? !f.length : f.length !== harap)) salah.push(`${nama}: ${f.length} baris, ${lain.length} tidak cocok (harap ${tanpaJumlah ? '>0' : harap}; mis. ${lain[0]?.code ?? '-'})`);
    };
    cek(`outlet ${OUTLET} (LEMBAR)`, (await daftar(request, h, { 'outlet_ids[]': OUTLET })).rows, (r) => String(r.composite_id).split('|').includes(String(OUTLET)), true);
    cek(`rute ${RUTE} (LMB-PGA)`, (await daftar(request, h, { 'route_ids[]': RUTE })).rows, (r) => String(r.code).startsWith('LMB-PGA-'));
    const st: [string, (r: any) => boolean][] = [
      ['active', (r) => r.is_active === 1], ['inactive', (r) => r.is_active !== 1], ['hold', (r) => r.is_hold === 1],
      ['offline', (r) => r.is_online !== 1], ['delay', (r) => r.is_delay === 1],
    ];
    for (const [v, cocok] of st) cek(`status ${v}`, (await daftar(request, h, { 'status[]': v })).rows, cocok);
    catatTemuan({
      id: 'JDA-T02', judul: 'Filter Penjadwalan (harian) tidak menyaring sesuai pilihan',
      langkah: [LANGKAH_LOGIN, `GET ${SC}?view_mode=daily&date=${TGL} dengan outlet_ids[] / route_ids[] / status[]`, 'Bandingkan dengan daftar tanpa filter'],
      ekspektasi: 'Hanya baris yang cocok, jumlah = hitungan dari daftar lengkap', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] JDA-03 mingguan: 7 tanggal Senin–Minggu sesuai tanggal diminta; filter rute, outlet, status', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    const w = await daftar(request, h, { 'route_ids[]': RUTE }, 'weekly');
    expect(w.s).toBe(200);
    const tgl = w.dates.map((d) => d.value);
    const t = new Date(TGL + 'T00:00:00Z');
    const senin = new Date(t.getTime() - (((t.getUTCDay() + 6) % 7) * 86_400_000));
    const harap = Array.from({ length: 7 }, (_, i) => new Date(senin.getTime() + i * 86_400_000).toISOString().slice(0, 10));
    if (JSON.stringify(tgl) !== JSON.stringify(harap)) salah.push(`tanggal minggu ${tgl[0] ?? '-'} … ${tgl[6] ?? '-'}, seharusnya ${harap[0]} … ${harap[6]}`);
    const luar = w.rows.filter((r) => !harap.includes(r.date));
    if (luar.length) salah.push(`${luar.length} baris di luar minggu itu`);
    const harian = (await daftar(request, h, { 'route_ids[]': RUTE })).rows.filter((r) => String(r.code).startsWith('LMB-PGA-')).length;
    const cek = (nama: string, f: any[], cocok: (r: any) => boolean) => {
      const lain = f.filter((r) => !cocok(r));
      console.log(`[INFO] JDA-03 mingguan ${nama}: ${f.length} baris`);
      if (lain.length) salah.push(`mingguan ${nama}: ${lain.length} dari ${f.length} baris tidak cocok (mis. ${lain[0].code})`);
    };
    cek(`rute ${RUTE}`, w.rows, (r) => String(r.code).startsWith('LMB-PGA-'));
    if (w.rows.length && Math.abs(w.rows.length - harian * 7) > harian) salah.push(`mingguan rute ${RUTE}: ${w.rows.length} baris, harian ${harian} × 7 = ${harian * 7}`);
    cek(`outlet ${OUTLET}`, (await daftar(request, h, { 'outlet_ids[]': OUTLET }, 'weekly')).rows, (r) => String(r.composite_id).split('|').includes(String(OUTLET)));
    cek('status inactive', (await daftar(request, h, { 'status[]': 'inactive' }, 'weekly')).rows, (r) => r.is_active !== 1);
    catatTemuan({
      id: 'JDA-T03', judul: 'Penjadwalan mode mingguan: tanggal atau filter tidak sesuai',
      langkah: [LANGKAH_LOGIN, `GET ${SC}?view_mode=weekly&date=${TGL} dengan route_ids[] / outlet_ids[] / status[]`],
      ekspektasi: `7 tanggal ${harap[0]} … ${harap[6]}; hanya baris yang cocok dengan filter`, aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Dampak] JDA-04 jadwal LMB-PGA di Penjadwalan = jadwal aktif LMB-PGA di Jadwal & Rute', async ({ request }) => {
    const h = await authHdr(request);
    const jr = ((await panggil(request, 'GET', 'cms/route/schedule', { headers: h, params: { page: 1, limit: 100, 'route_ids[]': RUTE }, diam: true })).b?.result?.content?.[0]?.rows ?? []) as any[];
    const aktif = jr.filter((x) => x.status_active === 'Active');
    const pj = (await daftar(request, h, { 'outlet_ids[]': OUTLET })).rows.filter((r) => String(r.code).startsWith('LMB-PGA-'));
    const kodePj = new Set(pj.map((r) => r.code));
    const kodeJr = new Set(jr.map((x) => x.code));
    const salah: string[] = [];
    const hilang = aktif.filter((x) => !kodePj.has(x.code)).map((x) => x.code);
    const asing = pj.filter((r) => !kodeJr.has(r.code)).map((r) => r.code);
    if (hilang.length) salah.push(`jadwal aktif tidak muncul di Penjadwalan ${TGL}: ${hilang.join(', ')} [cek hari operasional/periode]`);
    if (asing.length) salah.push(`baris Penjadwalan tanpa jadwal di Jadwal & Rute: ${asing.join(', ')}`);
    for (const r of pj) {
      const x = jr.find((y) => y.code === r.code);
      if (x && x.departure_time !== r.hour) salah.push(`${r.code}: jam ${r.hour} ≠ Jadwal & Rute ${x.departure_time}`);
    }
    console.log(`[INFO] JDA-04 Jadwal & Rute: ${aktif.length} aktif / ${jr.length}; Penjadwalan ${TGL}: ${pj.length}`);
    catatTemuan({
      id: 'JDA-T04', judul: 'Penjadwalan tidak sama dengan jadwal di Jadwal & Rute',
      langkah: [LANGKAH_LOGIN, `GET cms/route/schedule?route_ids[]=${RUTE}`, `GET ${SC}?date=${TGL}&outlet_ids[]=${OUTLET}`],
      ekspektasi: 'Setiap jadwal aktif tampil di Penjadwalan dengan jam yang sama, tidak ada baris asing', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] JDA-05 log aktivitas: format id dari layar (id_record[]) memberi hasil sama dengan format tunggal', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!ID, alasan);
    // baris yang PASTI punya log: jadwal yang sama tanggal 9 Mei 2027 (dipakai test layar JD-3x)
    const idLama = ID.replace(TGL, '2027-05-09');
    const tunggal = await log(request, h, idLama);
    const layar = await log(request, h, idLama, true);
    expect(tunggal.s).toBe(200);
    console.log(`[INFO] JDA-05 ${idLama}: id_record → ${tunggal.total} log; id_record[] (format layar) → ${layar.s} ${layar.total} log`);
    catatTemuan({
      id: 'JDA-T05', judul: 'Log Activity kosong bila id dikirim dalam format yang dipakai layar CMS (id_record[])',
      langkah: [LANGKAH_LOGIN, `GET ${LOG}?id_record=${idLama}`, `GET ${LOG}?id_record[]=${idLama} (kode halaman CMS mengirim array → "id_record[]")`],
      ekspektasi: 'Jumlah log sama', aktual: `id_record: ${tunggal.total} log · id_record[]: ${layar.total} log`, lolos: tunggal.total === layar.total,
    });
  });

  test('[Positif] JDA-06 Export Excel: berhasil, berupa file', async ({ request }) => {
    const h = await authHdr(request);
    const r = await request.fetch(`${SC}/export`, { headers: h, params: { view_mode: 'daily', date: TGL, 'outlet_ids[]': OUTLET } });
    const tipe = r.headers()['content-type'] ?? '';
    const isiByte = (await r.body()).length;
    console.log(`[INFO] JDA-06 export → ${r.status()} ${tipe} ${isiByte} byte${/json/.test(tipe) ? ': ' + (await r.text()).slice(0, 300) : ''}`);
    expect(r.status(), 'export berhasil').toBe(200);
    expect(isiByte, 'file tidak kosong').toBeGreaterThan(100);
  });
});

/* =========================== B. NEGATIF =========================== */
test.describe('Penjadwalan API — negatif', () => {
  test('[Negatif] JDA-10 tanpa token / token palsu → 401 (aksi memakai id yang tidak ada)', async ({ request }) => {
    const salah: string[] = [];
    for (const [nama, hdr] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.qa.token' }]] as [string, Hdr][]) {
      const cek: [string, { s: number }][] = [
        ['GET daftar', await panggil(request, 'GET', SC, { headers: hdr, params: { view_mode: 'daily', date: TGL, 'outlet_ids[]': OUTLET } })],
        ['GET log', await panggil(request, 'GET', LOG, { headers: hdr, params: { id_record: `${TGL}|1011` } })],
        ['GET export', { s: (await request.fetch(`${SC}/export`, { headers: hdr, params: { view_mode: 'daily', date: TGL } })).status() }],
        ['POST aksi', await panggil(request, 'POST', SC, { headers: hdr, data: { action: 'hold', ids: [`${TGL}|${TIDAK_ADA}`], data: { description: 'QA' } } })],
      ];
      for (const [a, j] of cek) if (j.s !== 401) salah.push(`${nama} ${a} → ${j.s}`);
    }
    catatTemuan({
      id: 'JDA-T10', judul: 'Penjadwalan bisa diakses tanpa login / dengan token palsu',
      langkah: ['Tanpa header Authorization / Bearer palsu', `GET ${SC}, ${SC}/export, ${LOG}; POST ${SC} (id tidak ada)`],
      ekspektasi: '401 untuk semua', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 2\d\d$/.test(x)), 'tidak ada yang lolos 2xx tanpa login').toEqual([]);
  });

  test('[Negatif] JDA-11 aksi tidak lengkap / id rusak / tanggal tidak ada → 422, bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const kasus: [string, unknown][] = [
      ['badan kosong', {}],
      ['ids kosong', { action: 'hold', ids: [], data: { description: 'QA' } }],
      ['id bukan tanggal|jadwal ("abc")', { action: 'hold', ids: ['abc'], data: { description: 'QA' } }],
      ['jadwal tidak ada', { action: 'hold', ids: [`${TGL}|${TIDAK_ADA}`], data: { description: 'QA' } }],
      ['tanggal tidak ada (2027-13-40)', { action: 'hold', ids: ['2027-13-40|1011'], data: { description: 'QA' } }],
      ['ids bukan array', { action: 'hold', ids: `${TGL}|${TIDAK_ADA}`, data: { description: 'QA' } }],
    ];
    const salah: string[] = [];
    for (const [nama, badan] of kasus) {
      const j = await panggil(request, 'POST', SC, { headers: h, data: badan });
      console.log(`[INFO] JDA-11 ${nama} → ${j.s} ${pendek(j.b)}`);
      if (j.s < 400 || j.s >= 500) salah.push(`${nama} → ${j.s} ${pendek(j.b)}`);
    }
    for (const view of ['harian', 'bulanan']) {
      const j = await panggil(request, 'GET', SC, { headers: h, params: { view_mode: view, date: TGL } });
      if (j.s >= 500) salah.push(`GET view_mode=${view} → ${j.s}`);
    }
    for (const tgl of ['2027-13-40', 'besok']) {
      const j = await panggil(request, 'GET', SC, { headers: h, params: { view_mode: 'daily', date: tgl } });
      if (j.s >= 500) salah.push(`GET date=${tgl} → ${j.s}`);
    }
    catatTemuan({
      id: 'JDA-T11', judul: 'Aksi / parameter Penjadwalan yang tidak valid tidak ditolak rapi',
      langkah: [LANGKAH_LOGIN, `POST ${SC} dengan badan tidak lengkap / id rusak; GET ${SC} dengan view_mode & tanggal tidak valid`],
      ekspektasi: '422 dengan pesan, bukan 200 atau 500', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 5\d\d/.test(x)), 'tidak ada 500').toEqual([]);
  });
});

/* =========================== C. AKSI PADA BARIS UJI (selalu dikembalikan) =========================== */
test.describe('Penjadwalan API — aksi', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  let logAwal = 0;
  let aksiOk: string[] = [];

  test('[Positif] JDA-20 Hold + alasan → kartu Di-hold +1 & muncul di filter Hold; Release → kembali', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    logAwal = (await log(request, h)).total;
    try {
      const a = await baris(request, h);
      const hold = await aksi(request, h, 'hold', { description: 'QA automation API - hold uji' });
      expect(hold.s, `hold: ${pendek(hold.b)}`).toBe(200);
      aksiOk.push('hold');
      const b = await baris(request, h);
      expect(b.r?.is_hold, 'baris ter-hold').toBe(1);
      expect(Number(b.stats.hold), 'kartu Di-hold +1').toBe(Number(a.stats.hold) + 1);
      const f = (await daftar(request, h, { 'status[]': 'hold', 'outlet_ids[]': OUTLET })).rows;
      expect(f.some((x) => x.id === ID), 'muncul di filter Hold').toBe(true);
      const rel = await aksi(request, h, 'release');
      expect(rel.s, `release: ${pendek(rel.b)}`).toBe(200);
      aksiOk.push('release');
      const c = await baris(request, h);
      expect(c.r?.is_hold, 'hold dilepas').toBe(0);
      expect(Number(c.stats.hold), 'kartu Di-hold kembali').toBe(Number(a.stats.hold));
    } finally { await pulihkan(request, h, 'JDA-20'); }
  });

  test('[Negatif] JDA-21 Hold tanpa alasan (kosong / spasi / tanpa data) → ditolak server', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const lolos: string[] = [];
    try {
      for (const [nama, data] of [['alasan kosong', { description: '' }], ['alasan spasi', { description: '   ' }], ['tanpa data', undefined]] as [string, any][]) {
        const j = await aksi(request, h, 'hold', data);
        const r = (await baris(request, h)).r;
        console.log(`[INFO] JDA-21 ${nama} → ${j.s} ${pendek(j.b)}; is_hold=${r?.is_hold}`);
        if (j.s < 400 || r?.is_hold) { lolos.push(`${nama} → ${j.s}, is_hold=${r?.is_hold}`); await aksi(request, h, 'release'); }
      }
    } finally { await pulihkan(request, h, 'JDA-21'); }
    catatTemuan({
      id: 'JDA-T21', judul: 'Jadwal bisa di-Hold lewat API tanpa alasan (layar mewajibkan alasan — JD-10)',
      langkah: [LANGKAH_LOGIN, `POST ${SC} { action: hold, ids: ["${ID}"], data: { description: "" } } (juga spasi / tanpa data)`],
      ekspektasi: 'Ditolak 422 "alasan wajib diisi"; jadwal tidak ter-hold', aktual: lolos.join(' | '), lolos: lolos.length === 0,
    });
  });

  test('[Positif] JDA-22 Delay 15 menit + keterangan → tercatat; Batalkan Delay → hilang; [Negatif] 0 / minus / huruf / tanpa keterangan → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const lolos: string[] = [];
    try {
      const d = await aksi(request, h, 'delay', { estimate_delay: 15, description: 'QA automation API - delay uji' });
      expect(d.s, `delay: ${pendek(d.b)}`).toBe(200);
      aksiOk.push('delay');
      const r = (await baris(request, h)).r;
      expect(r?.is_delay, 'baris delay').toBe(1);
      expect(Number(r?.delay_data?.estimate), 'estimasi 15').toBe(15);
      expect((await daftar(request, h, { 'status[]': 'delay', 'outlet_ids[]': OUTLET })).rows.some((x) => x.id === ID), 'muncul di filter Terlambat').toBe(true);
      const u = await aksi(request, h, 'undelay');
      expect(u.s, `undelay: ${pendek(u.b)}`).toBe(200);
      aksiOk.push('undelay');
      expect((await baris(request, h)).r?.is_delay, 'delay dibatalkan').toBe(0);
      for (const [nama, data] of [
        ['estimasi 0', { estimate_delay: 0, description: 'QA' }], ['estimasi -5', { estimate_delay: -5, description: 'QA' }],
        ['estimasi huruf', { estimate_delay: 'abc', description: 'QA' }], ['tanpa keterangan', { estimate_delay: 15, description: '' }],
        ['estimasi 1,5', { estimate_delay: 1.5, description: 'QA' }],
      ] as [string, any][]) {
        const j = await aksi(request, h, 'delay', data);
        const x = (await baris(request, h)).r;
        console.log(`[INFO] JDA-22 ${nama} → ${j.s} ${pendek(j.b)}; is_delay=${x?.is_delay} estimasi=${x?.delay_data?.estimate}`);
        if (j.s < 400 || x?.is_delay) { lolos.push(`${nama} → ${j.s}, is_delay=${x?.is_delay}, estimasi ${x?.delay_data?.estimate}`); await aksi(request, h, 'undelay'); }
      }
    } finally { await pulihkan(request, h, 'JDA-22'); }
    catatTemuan({
      id: 'JDA-T22', judul: 'Delay tidak valid diterima server (layar menolak — JD-11)',
      langkah: [LANGKAH_LOGIN, `POST ${SC} { action: delay, ids: ["${ID}"], data: { estimate_delay, description } }`],
      ekspektasi: 'Estimasi ≤ 0 / huruf / desimal / tanpa keterangan → 422, jadwal tidak delay', aktual: lolos.join(' | '), lolos: lolos.length === 0,
    });
  });

  test('[Dampak] JDA-23 Offline & Nonaktif → status, kartu & Keberangkatan ikut; dikembalikan', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const k0 = await keberangkatan(request, h);
    console.log(`[INFO] JDA-23 keberangkatan awal: ${JSON.stringify({ aktif: k0?.is_active, jual: k0?.sales?.mode, status: k0?.status })}`);
    const salah: string[] = [];
    try {
      const a = await baris(request, h);
      // OFFLINE
      expect((await aksi(request, h, 'offline')).s, 'offline').toBe(200);
      aksiOk.push('offline');
      const off = await baris(request, h);
      expect(off.r?.is_online, 'baris offline').toBe(0);
      expect((await daftar(request, h, { 'status[]': 'offline', 'outlet_ids[]': OUTLET })).rows.some((x) => x.id === ID), 'muncul di filter Offline').toBe(true);
      const k1 = await keberangkatan(request, h);
      console.log(`[INFO] JDA-23 keberangkatan saat offline: ${JSON.stringify({ aktif: k1?.is_active, jual: k1?.sales?.mode, alasan: k1?.sales?.reason })}`);
      if (k1?.sales?.mode === 'online') salah.push(`Penjadwalan Offline, tapi Keberangkatan masih dijual "online"`);
      expect((await aksi(request, h, 'online')).s, 'online').toBe(200);
      aksiOk.push('online');
      expect((await baris(request, h)).r?.is_online, 'online lagi').toBe(1);
      // NONAKTIF
      expect((await aksi(request, h, 'deactive')).s, 'nonaktif').toBe(200);
      aksiOk.push('deactive');
      const non = await baris(request, h);
      expect(non.r?.is_active, 'baris nonaktif').toBe(0);
      expect(Number(non.stats.closed), 'kartu Ditutup +1').toBe(Number(a.stats.closed) + 1);
      expect(Number(non.stats.open), 'kartu Dibuka −1').toBe(Number(a.stats.open) - 1);
      const k2 = await keberangkatan(request, h);
      console.log(`[INFO] JDA-23 keberangkatan saat nonaktif: ${JSON.stringify({ aktif: k2?.is_active, jual: k2?.sales?.mode, status: k2?.status })}`);
      if (k2 && k2.is_active !== false) salah.push(`Penjadwalan Nonaktif, tapi Keberangkatan masih aktif (${JSON.stringify({ aktif: k2.is_active, status: k2.status })})`);
      expect((await aksi(request, h, 'activate')).s, 'aktif').toBe(200);
      aksiOk.push('activate');
      const akhir = await baris(request, h);
      expect(akhir.r?.is_active, 'aktif lagi').toBe(1);
      expect(Number(akhir.stats.closed), 'kartu Ditutup kembali').toBe(Number(a.stats.closed));
      const k3 = await keberangkatan(request, h);
      if (k0 && (k3?.is_active !== k0.is_active || k3?.sales?.mode !== k0.sales?.mode)) salah.push(`Keberangkatan tidak kembali seperti awal: ${JSON.stringify({ aktif: k3?.is_active, jual: k3?.sales?.mode })}`);
    } finally { await pulihkan(request, h, 'JDA-23'); }
    catatTemuan({
      id: 'JDA-T23', judul: 'Status Penjadwalan (Offline / Nonaktif) tidak ikut ke Keberangkatan',
      langkah: [LANGKAH_LOGIN, `POST ${SC} offline → online, deactive → activate untuk ${KODE} ${TGL}`, `GET cms/capacity/departures?route_id=${RUTE}&date_from=${TGL}&date_to=${TGL}`],
      ekspektasi: 'Offline → keberangkatan tidak dijual online; Nonaktif → keberangkatan nonaktif; kembali normal setelah dipulihkan',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Edge] JDA-24 Hold dua kali, Release / Batalkan Delay saat tidak perlu, aksi tak dikenal → aman, status tidak rusak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const catat: string[] = [];
    const salah: string[] = [];
    try {
      const h1 = await aksi(request, h, 'hold', { description: 'QA hold 1' });
      const h2 = await aksi(request, h, 'hold', { description: 'QA hold 2' });
      catat.push(`hold ×2 → ${h1.s}, ${h2.s}`);
      if (h1.s === 200) aksiOk.push('hold');
      const r1 = await aksi(request, h, 'release');
      catat.push(`release sekali → ${r1.s}; is_hold=${(await baris(request, h)).r?.is_hold}`);
      if (r1.s === 200) aksiOk.push('release');
      if ((await baris(request, h)).r?.is_hold) salah.push('setelah hold dua kali, satu kali Release tidak melepas hold');
      for (const a of ['release', 'undelay']) {
        const j = await aksi(request, h, a);
        catat.push(`${a} saat tidak perlu → ${j.s} ${pendek(j.b)}`);
        if (j.s >= 500) salah.push(`${a} saat tidak perlu → ${j.s}`);
      }
      const asing = await aksi(request, h, 'terbang', { description: 'QA' });
      catat.push(`aksi "terbang" → ${asing.s} ${pendek(asing.b)}`);
      if (asing.s < 400 || asing.s >= 500) salah.push(`aksi tidak dikenal → ${asing.s} (harap 422)`);
      const r = (await baris(request, h)).r;
      if (JSON.stringify(keadaan(r)) !== JSON.stringify(awal)) salah.push(`keadaan berubah: ${JSON.stringify(keadaan(r))}`);
    } finally { await pulihkan(request, h, 'JDA-24'); }
    console.log(`[INFO] JDA-24 ${catat.join(' · ')}`);
    catatTemuan({
      id: 'JDA-T24', judul: 'Aksi Penjadwalan berulang / tidak perlu / tidak dikenal merusak status atau tidak ditolak rapi',
      langkah: [LANGKAH_LOGIN, `POST ${SC} hold dua kali → release sekali; release & undelay saat tidak perlu; action "terbang"`],
      ekspektasi: 'Status tetap konsisten; aksi tidak dikenal → 422; tidak ada 500', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Dampak] JDA-25 Log Activity mencatat setiap aksi beserta perubahannya', async ({ request }) => {
    test.skip(!aman || !aksiOk.length, alasan || 'belum ada aksi yang berhasil');
    const h = await authHdr(request);
    const l = await log(request, h);
    const baru = l.rows.slice(0, Math.max(0, l.total - logAwal));
    const kosong = baru.filter((x) => !(x.changes ?? []).length);
    console.log(`[INFO] JDA-25 ${aksiOk.length} aksi berhasil (${aksiOk.join(', ')}); log baru ${baru.length}: ${baru.map((x) => `${x.operation} ${JSON.stringify((x.changes ?? []).map((c: any) => `${c.label} ${c.old_value}→${c.new_value}`))}`).join(' · ')}`);
    catatTemuan({
      id: 'JDA-T25', judul: 'Log Activity Penjadwalan tidak mencatat aksi / mencatat "Edit" tanpa isi perubahan',
      langkah: [LANGKAH_LOGIN, `Lakukan ${aksiOk.length} aksi pada ${KODE} ${TGL} (${aksiOk.join(', ')})`, `GET ${LOG}?id_record=${ID}`],
      ekspektasi: `${aksiOk.length} catatan baru, masing-masing menyebut perubahannya (mis. "On Hold 0 → 1", "Delay", alasan)`,
      aktual: `${baru.length} catatan baru; ${kosong.length} tanpa isi perubahan`,
      lolos: baru.length >= aksiOk.length && kosong.length === 0,
    });
  });

  test('[Positif] JDA-26 sesudah semua aksi: baris jadwal kembali persis seperti sebelum diuji', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    await pulihkan(request, h, 'JDA-26');
    expect(keadaan((await baris(request, h)).r), `${KODE} ${TGL} kembali normal`).toEqual(awal);
  });
});
