import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KUOTA › KUOTA SKPT (FCAP)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/capacity-skpt):
 *   daftar  GET  cms/capacity/skpt-rules?page&limit&mode&status[]&route_id&schedule_id&date_from&date_to   (result.content[0].rows)
 *   detail  GET  cms/capacity/skpt-rules/{id}
 *   simpan  POST cms/capacity/skpt-rules  (tanpa id = tambah, dengan id = ubah)
 *           { routes[], schedules[], ship_types[], date_from, date_to, time_from, time_to, mode: auto|manual, priority,
 *             pax: { scope: global|specific, items: [{ ref, basis: percent, value }] } | null, vehicle: {…} | null, is_active }
 *   aksi    POST cms/capacity/skpt-rules/action
 *   dampak  GET  cms/capacity/departures/{tgl}/{jadwal} → skpt { rule, source, pax, vehicle, … }
 * Rute yang boleh dipilih hanya 4 (cms/option/route): LMB-PGA, PGA-LMB, SLR-WWR, WWR-KLB.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1) — keputusan user 2 Des 2026:
 *  - Aturan uji di rute LMB-PGA, jadwal QA LMB-PGA-1015 (id 1117, kapal QAFERRY01), 2–3 Mei 2027 (tanpa penjualan),
 *    prioritas terendah, penumpang 10%. Tanggal 4 Mei dipakai sebagai pembanding di luar periode.
 *  - Yang dihapus HANYA aturan yang muncul selama test (dibanding snapshot awal). Aturan asli hanya DIBACA.
 * ID: SKA-01..25, temuan SKA-T…
 */

const S = 'cms/capacity/skpt-rules';
const RUTE = 82, JADWAL = 1117;
const DALAM = `cms/capacity/departures/2027-05-02/${JADWAL}`;
const LUAR = `cms/capacity/departures/2027-05-04/${JADWAL}`;
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';

const aturan = (ubah: Record<string, unknown> = {}) => ({
  routes: [RUTE], schedules: [JADWAL], ship_types: [], date_from: '2027-05-02', date_to: '2027-05-03', time_from: null, time_to: null,
  mode: 'auto', priority: 0, pax: { scope: 'global', items: [{ ref: null, basis: 'percent', value: 10 }] }, vehicle: null, is_active: 1, ...ubah,
});
const paxGlobal = (value: unknown) => ({ pax: { scope: 'global', items: [{ ref: null, basis: 'percent', value }] } });

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', S, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0] ?? {};
  return { ...j, rows: (tb.rows ?? []) as any[], kolom: (tb.columns ?? []).map((c: any) => c.key) };
}
const detail = async (request: APIRequestContext, h: Hdr, id: number) => { const j = await panggil(request, 'GET', `${S}/${id}`, { headers: h, diam: true }); return j.s === 200 ? j.b?.result ?? null : null; };
const skptKb = async (request: APIRequestContext, h: Hdr, d: string) => (await panggil(request, 'GET', d, { headers: h, diam: true })).b?.result?.skpt;

let awalIds = new Set<number>();
let awalKb: any = null;
let aman = false, alasan = 'keadaan awal belum dicek';
let rId = 0;

async function bersihkan(request: APIRequestContext, h: Hdr) {
  const baru = (await daftar(request, h)).rows.filter((x) => !awalIds.has(x.id)).map((x) => x.id);
  if (baru.length) await panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: 'delete', ids: baru }, diam: true });
  return (await daftar(request, h)).rows.filter((x) => !awalIds.has(x.id)).length;
}
/** Simpan; kembalikan jawaban + id aturan baru (dan hapus lagi bila `hapus`). */
async function coba(request: APIRequestContext, h: Hdr, isi: unknown, hapus = true) {
  const sebelum = new Set((await daftar(request, h)).rows.map((x) => x.id));
  const r = await panggil(request, 'POST', S, { headers: h, data: isi });
  const baru = (await daftar(request, h)).rows.filter((x) => !sebelum.has(x.id));
  if (hapus && baru.length) await panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: 'delete', ids: baru.map((x) => x.id) }, diam: true });
  return { ...r, id: baru[0]?.id as number | undefined };
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  awalIds = new Set((await daftar(request, h)).rows.map((x) => x.id));
  const kb = (await panggil(request, 'GET', DALAM, { headers: h, diam: true })).b?.result;
  awalKb = kb?.skpt ?? null;
  const masalah: string[] = [];
  if (!kb) masalah.push('keberangkatan uji tidak ada');
  else if ((kb.summary?.pax?.sold ?? 0) > 0 || (kb.summary?.pax?.held ?? 0) > 0) masalah.push('sudah ada penjualan');
  if (kb?.skpt?.rule) masalah.push(`sudah ada aturan SKPT lain (#${kb.skpt.rule?.id ?? '?'})`);
  aman = masalah.length === 0;
  alasan = masalah.join('; ');
  console.log(`[INFO] aturan SKPT awal ${awalIds.size}; keberangkatan uji ${DALAM}: ${JSON.stringify(awalKb)} → ${aman ? 'aman dipakai' : 'TIDAK AMAN: ' + alasan}`);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} aturan SKPT uji setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kuota SKPT API — baca', () => {
  test('[Positif] SKA-01 daftar: 10 kolom; filter mode, status & rute', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(d.kolom).toEqual(['priority', 'routes', 'schedules', 'ship_types', 'period', 'hours', 'mode', 'pax', 'vehicle', 'status']);
    console.log(`[INFO] SKA-01 ${d.rows.length} aturan: ${d.rows.map((r) => `#${r.id} ${r.routes?.map((x: any) => x.code).join(',')} ${r.date_from}–${r.date_to} ${r.mode} ${r.status?.label}`).join(' | ')}`);
    const salah: string[] = [];
    for (const m of ['auto', 'manual']) { const f = (await daftar(request, h, { mode: m })).rows; if (f.some((x) => x.mode !== m) || f.length !== d.rows.filter((x) => x.mode === m).length) salah.push(`mode ${m}: ${f.length}`); }
    for (const [st, v] of [['active', 1], ['inactive', 0]] as const) { const f = (await daftar(request, h, { 'status[]': st })).rows; if (f.some((x) => Number(x.is_active) !== v) || f.length !== d.rows.filter((x) => Number(x.is_active) === v).length) salah.push(`status ${st}: ${f.length}`); }
    const r1 = d.rows[0]?.routes?.[0]?.id;
    if (r1) { const f = await daftar(request, h, { route_id: r1 }); if (f.s !== 200 || f.rows.some((x) => !x.routes.some((y: any) => y.id === r1))) salah.push(`filter rute ${r1}`); }
    expect(salah).toEqual([]);
  });

  test('[Positif] SKA-02 data wajar: tanggal mulai ≤ akhir; % 0–100; status = is_active; nama rute tidak kosong', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      if (r.date_to < r.date_from) salah.push(`#${r.id}: tanggal ${r.date_from} > ${r.date_to}`);
      for (const it of [...(r.pax?.items ?? []), ...(r.vehicle?.items ?? [])]) if (it.basis === 'percent' && !(it.value > 0 && it.value <= 100)) salah.push(`#${r.id}: ${it.name} ${it.value}%`);
      if ((r.status?.value ?? r.is_active) !== r.is_active) salah.push(`#${r.id}: status ${r.status?.value} ≠ is_active ${r.is_active}`);
      for (const ru of r.routes ?? []) if (!String(ru.name ?? '').trim()) salah.push(`#${r.id}: rute ${ru.code} (id ${ru.id}) tanpa nama`);
    }
    catatTemuan({
      id: 'SKA-T02', judul: 'Data aturan Kuota SKPT tidak wajar (tanggal / persen / status / rute tanpa nama)', langkah: [LOGIN, `GET ${S}`],
      ekspektasi: 'Tanggal mulai ≤ akhir; 0 < % ≤ 100; status = is_active; setiap rute bernama', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] SKA-03 detail = daftar', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.id);
      if (!d) { salah.push(`#${r.id}: detail tidak terbuka`); continue; }
      for (const k of ['date_from', 'date_to', 'mode', 'is_active']) if (String(d[k]) !== String(r[k])) salah.push(`#${r.id}.${k}: ${r[k]} ≠ ${d[k]}`);
      if (JSON.stringify(d.pax) !== JSON.stringify(r.pax) || JSON.stringify(d.vehicle) !== JSON.stringify(r.vehicle)) salah.push(`#${r.id}: kuota daftar ≠ detail`);
    }
    expect(salah).toEqual([]);
  });

  test('[Negatif] SKA-04 tanpa token / token palsu: daftar, detail, simpan, aksi → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const n = (await daftar(request, h)).rows.length;
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', S, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${S}/1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', S, { headers: hh, data: aturan() })).s);
      hasil.push((await panggil(request, 'POST', `${S}/action`, { headers: hh, data: { action: 'delete', ids: [1] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
    expect((await daftar(request, h)).rows.length, 'tidak ada aturan baru').toBe(n);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Kuota SKPT API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  /** Seharusnya ditolak; kalau tersimpan → temuan (aturan langsung dihapus lagi). */
  async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: unknown, ekspektasi = 'Ditolak 422; tidak tersimpan') {
    const r = await coba(request, h, isi);
    catatTemuan({
      id, judul, langkah: [LOGIN, `POST ${S} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
      aktual: r.id ? `Diterima (${r.s}) dan tersimpan sebagai aturan #${r.id} (sudah dihapus lagi)` : `${r.s} ${r.b?.message ?? ''}`,
      lolos: r.s >= 400 && r.s < 500 && !r.id,
    });
    expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
    if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 55)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
  }

  test('[Negatif] SKA-10 simpan kosong → 422 dengan kolom wajib', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    expect(await bersihkan(request, h)).toBe(0);
    const r = await panggil(request, 'POST', S, { headers: h, data: {} });
    expect(r.s).toBe(422);
    for (const k of ['routes', 'date_from', 'date_to', 'mode', 'priority', 'is_active', 'pax']) expect(Object.keys(r.b?.errors ?? {}), `${k} wajib`).toContain(k);
  });

  test('[Negatif/Edge] SKA-11 penumpang 0% / 101% / 150% / -1% → ditolak; 1% & 100% → diterima', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    for (const v of [0, 101, 150, -1]) await harusDitolak(request, h, 'SKA-T11', `Server menerima kuota SKPT penumpang ${v}% (SK-11/12/19)`, aturan(paxGlobal(v)));
    for (const v of [1, 100]) {
      const r = await coba(request, h, aturan(paxGlobal(v)));
      console.log(`[INFO] SKA-11 penumpang ${v}% → ${r.s}${r.id ? ' (tersimpan, dihapus lagi)' : ` ${r.b?.message ?? ''}`}`);
      expect(r.s, `${v}% (batas sah) diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    }
  });

  test('[Negatif] SKA-12 tanggal akhir < mulai; rute / jadwal tidak ada; jadwal bukan milik rute; rute di luar 4 rute; mode / prioritas ngawur → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima aturan SKPT dengan tanggal akhir SEBELUM tanggal mulai (SK-16)', aturan({ date_from: '2027-05-03', date_to: '2027-05-02' }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima aturan SKPT untuk rute yang tidak ada', aturan({ routes: [999999], schedules: [] }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima aturan SKPT untuk rute di luar daftar rute SKPT (AMR-KPN)', aturan({ routes: [1], schedules: [] }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima jadwal yang tidak ada', aturan({ schedules: [999999999] }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima jadwal yang BUKAN milik rute yang dipilih (AMR-KPN-0800 di rute LMB-PGA)', aturan({ schedules: [1] }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima mode yang tidak dikenal', aturan({ mode: 'abc' }));
    await harusDitolak(request, h, 'SKA-T12', 'Server menerima prioritas di luar pilihan (99)', aturan({ priority: 99 }));
  });

  test('[Negatif] SKA-13 cakupan spesifik tanpa isian; kategori penumpang tidak ada; golongan tidak ada → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    await harusDitolak(request, h, 'SKA-T13', 'Server menerima cakupan penumpang Spesifik tanpa isian kategori (SK-13)', aturan({ pax: { scope: 'specific', items: [] } }));
    await harusDitolak(request, h, 'SKA-T13', 'Server menerima kategori penumpang yang tidak ada (QAXX) di cakupan Spesifik (SK-14)', aturan({ pax: { scope: 'specific', items: [{ ref: 'QAXX', basis: 'percent', value: 10 }] } }));
    await harusDitolak(request, h, 'SKA-T13', 'Server menerima golongan kendaraan yang tidak ada (ZZZ)', aturan({ pax: null, vehicle: { scope: 'specific', items: [{ ref: 'ZZZ', basis: 'percent', value: 10 }] } }));
  });
});

/* =========================== C. SIKLUS & DAMPAK =========================== */
test.describe('Kuota SKPT API — siklus & dampak ke keberangkatan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif/Dampak] SKA-20/21 tambah aturan uji (LMB-PGA-1015, 2–3 Mei 2027, penumpang 10%) → ada di daftar; keberangkatan 2 Mei memakai aturan ini, 4 Mei tidak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await coba(request, h, aturan(), false);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.id, 'aturan uji muncul di daftar').toBeTruthy();
    rId = r.id!;
    const d = await detail(request, h, rId);
    expect([d.routes.map((x: any) => x.id), d.schedules.map((x: any) => x.id), d.date_from, d.date_to, d.pax?.scope, d.pax?.items?.[0]?.value, d.is_active])
      .toEqual([[RUTE], [JADWAL], '2027-05-02', '2027-05-03', 'global', 10, 1]);
    const dalam = await skptKb(request, h, DALAM);
    const luar = await skptKb(request, h, LUAR);
    console.log(`[INFO] SKA-21 keberangkatan 2 Mei: ${JSON.stringify(dalam)} | 4 Mei: ${JSON.stringify(luar)}`);
    catatTemuan({
      id: 'SKA-T21', judul: 'Aturan Kuota SKPT aktif tidak dipakai keberangkatan di dalam periodenya (atau dipakai di luar periode)',
      langkah: [LOGIN, `POST ${S} aturan #${rId} LMB-PGA-1015 2–3 Mei 2027 penumpang 10%`, `GET ${DALAM}`, `GET ${LUAR}`],
      ekspektasi: '2 Mei: skpt.rule = aturan uji, ada kuota penumpang; 4 Mei: tanpa aturan', aktual: `2 Mei rule ${JSON.stringify(dalam?.rule)?.slice(0, 80)} pax ${JSON.stringify(dalam?.pax)?.slice(0, 80)}; 4 Mei rule ${JSON.stringify(luar?.rule)}`,
      lolos: JSON.stringify(dalam?.rule ?? null).includes(String(rId)) && !!dalam?.pax && !luar?.rule,
    });
  });

  test('[Negatif] SKA-22 aturan kedua yang PERSIS sama (rute, jadwal, periode, prioritas) → ditolak / diberi peringatan', async ({ request }) => {
    test.skip(!aman || !rId, 'SKA-20 gagal');
    const h = await authHdr(request);
    const r = await coba(request, h, aturan());
    console.log(`[INFO] SKA-22 aturan kembar → ${r.s} ${r.b?.message ?? ''}${r.id ? ' (tersimpan, dihapus lagi)' : ''}`);
    catatTemuan({
      id: 'SKA-T22', judul: 'Aturan Kuota SKPT kembar (rute, jadwal, periode, prioritas sama) bisa disimpan (sama dengan SK-32)',
      langkah: [LOGIN, `Aturan uji #${rId}`, `POST ${S} aturan yang persis sama`], ekspektasi: 'Ditolak 422 / ada peringatan "aturan serupa sudah ada"',
      aktual: `${r.s} ${r.b?.message ?? ''}${r.id ? ' — tersimpan' : ''}`, lolos: r.s >= 400 && r.s < 500 && !r.id,
    });
  });

  test('[Positif/Dampak] SKA-23 ubah penumpang 10% → 20% → tersimpan; keberangkatan uji ikut berubah', async ({ request }) => {
    test.skip(!aman || !rId, 'SKA-20 gagal');
    const h = await authHdr(request);
    const sebelum = await skptKb(request, h, DALAM);
    const u = await panggil(request, 'POST', S, { headers: h, data: { id: rId, ...aturan(paxGlobal(20)) } });
    expect(u.s, `ubah diterima: ${u.b?.message} ${JSON.stringify(u.b?.errors ?? {})}`).toBeLessThan(300);
    expect((await detail(request, h, rId))?.pax?.items?.[0]?.value).toBe(20);
    expect((await daftar(request, h)).rows.filter((x) => !awalIds.has(x.id)).length, 'ubah tidak membuat aturan baru').toBe(1);
    const sesudah = await skptKb(request, h, DALAM);
    console.log(`[INFO] SKA-23 keberangkatan 2 Mei: sebelum ${JSON.stringify(sebelum?.pax)} → sesudah ${JSON.stringify(sesudah?.pax)}`);
    catatTemuan({
      id: 'SKA-T23', judul: 'Perubahan persentase aturan Kuota SKPT tidak tercermin di keberangkatan', langkah: [LOGIN, `POST ${S} { id: ${rId}, penumpang 20% }`, `GET ${DALAM}`],
      ekspektasi: 'Kuota SKPT penumpang keberangkatan uji berubah (10% → 20%)', aktual: `${JSON.stringify(sebelum?.pax)} → ${JSON.stringify(sesudah?.pax)}`,
      lolos: JSON.stringify(sebelum?.pax) !== JSON.stringify(sesudah?.pax),
    });
  });

  test('[Dampak] SKA-24 nonaktifkan → keberangkatan uji tidak lagi memakai aturan ini', async ({ request }) => {
    test.skip(!aman || !rId, 'SKA-20 gagal');
    const h = await authHdr(request);
    // nonaktifkan = simpan ulang aturan dengan is_active 0 (sama dengan menu "Nonaktifkan")
    const a = await panggil(request, 'POST', S, { headers: h, data: { id: rId, ...aturan({ ...paxGlobal(20), is_active: 0 }) } });
    expect(a.s, `nonaktifkan: ${a.b?.message} ${JSON.stringify(a.b?.errors ?? {})}`).toBeLessThan(300);
    expect((await detail(request, h, rId))?.is_active, 'aturan nonaktif').toBe(0);
    const kb = await skptKb(request, h, DALAM);
    console.log(`[INFO] SKA-24 keberangkatan 2 Mei setelah nonaktif: ${JSON.stringify(kb)}`);
    catatTemuan({
      id: 'SKA-T24', judul: 'Aturan Kuota SKPT yang dinonaktifkan masih dipakai keberangkatan', langkah: [LOGIN, `POST ${S} { id: ${rId}, is_active: 0 }`, `GET ${DALAM}`],
      ekspektasi: 'skpt.rule kosong (tidak ada aturan lain)', aktual: `rule ${JSON.stringify(kb?.rule)}`, lolos: !JSON.stringify(kb?.rule ?? null).includes(String(rId)),
    });
  });

  test('[Positif] SKA-25 hapus → hilang; keberangkatan uji kembali seperti awal; tidak ada sisa', async ({ request }) => {
    test.skip(!aman || !rId, 'SKA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: 'delete', ids: [rId] } });
    expect(r.s, `hapus: ${r.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, rId), 'aturan terhapus').toBeNull();
    expect(await bersihkan(request, h), 'tidak ada sisa').toBe(0);
    expect(await skptKb(request, h, DALAM), 'keberangkatan uji kembali').toEqual(awalKb);
  });
});
