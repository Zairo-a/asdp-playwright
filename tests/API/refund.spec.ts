import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — REFUND › Refund · Force Majeure · Konfigurasi Refund  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS:
 *   Refund (/refunds)            cms/refund-requests  (daftar+summary, {id}, lookup?keyword, departures, POST ajukan, {id}/complete, {id}/rms)
 *   Force Majeure (/force-majeure) cms/force-majeure  (daftar, {id}, departures, departures/{tgl}/{jadwal}/tickets, POST tandai)
 *   Konfigurasi Refund (/refund-configs) cms/refund-configs (daftar, {id}, POST simpan, action)
 *     simpan: { rule_ticket: { jenis_refund: normal|force_majeure, status_tiket_diizinkan: [paid|checkin|boarding],
 *               batas_waktu_minimal, satuan_batas_waktu: hours }, cakupan_penjualan: { lini_bisnis[], touchpoint_penjualan[], merchant[] },
 *               potongan: { presentase_potongan, potongan_minimal, potongan_maksimal, cakupan: ticket|booking }, status: active|inactive }
 *
 * PENGAMAN DATA:
 *  - Refund & Force Majeure: TIDAK ADA pengajuan / penandaan yang dibuat (butuh booking LUNAS → uang sungguhan).
 *    Semua kiriman memakai data yang pasti ditolak (kosong / booking / keberangkatan / tiket yang tidak ada).
 *  - Konfigurasi Refund (butuh ALLOW_WRITE=1): hanya aturan uji NONAKTIF (lini Mitra Reduksi · touchpoint Kiosk · batas 77–79 jam);
 *    diaktifkan hanya sekejap di RCA-11 (dev belum punya pengajuan refund). Yang dihapus HANYA id aturan yang muncul
 *    selama test berjalan (dibanding snapshot awal) — aturan asli tidak mungkin ikut terhapus.
 *   aksi konfigurasi: activate | deactivate | delete
 * ID: RFA-0x (Refund), FMA-0x (Force Majeure), RCA-xx (Konfigurasi), temuan …-T
 */

const RF = 'cms/refund-requests';
const FM = 'cms/force-majeure';
const RC = 'cms/refund-configs';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };

const tabel = (b: any) => ((b?.result?.content ?? []).find((c: any) => c.type === 'table') ?? b?.result?.content?.[0]) ?? {};
async function daftar(request: APIRequestContext, h: Hdr, url: string, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', url, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (tabel(j.b).rows ?? []) as any[], filters: (j.b?.result?.filters ?? []) as any[] };
}

/* =========================== REFUND =========================== */
test.describe('Refund API', () => {
  test('[Positif] RFA-01 daftar & kartu ringkasan: angka kartu = jumlah per status; filter status/jenis/media sah; cari acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h, RF);
    expect(d.s).toBe(200);
    const sum = d.b?.result?.summary ?? {};
    console.log(`[INFO] RFA-01 ${d.rows.length} pengajuan; ringkasan ${JSON.stringify(sum)}; filter ${d.filters.map((f) => f.key).join(', ')}`);
    expect(Object.keys(sum).sort()).toEqual(['in_rms', 'incomplete', 'payment_failed', 'refunded', 'ticket_value']);
    const status = d.filters.find((f) => f.key === 'status')?.options ?? [];
    const hitung = (v: string) => status.find((o: any) => o.value === v)?.count ?? 0;
    const salah: string[] = [];
    if (sum.incomplete !== hitung('incomplete')) salah.push(`kartu "Belum lengkap" ${sum.incomplete} ≠ filter ${hitung('incomplete')}`);
    if (sum.payment_failed !== hitung('payment_failed')) salah.push(`kartu "Pembayaran gagal" ${sum.payment_failed} ≠ filter ${hitung('payment_failed')}`);
    if (status.reduce((s: number, o: any) => s + (o.count ?? 0), 0) !== d.rows.length) salah.push(`Σ hitungan status ≠ jumlah baris ${d.rows.length}`);
    for (const f of ['status', 'jenis_refund', 'media']) {
      const o = d.filters.find((x) => x.key === f)?.options?.[0];
      if (o) { const r = await daftar(request, h, RF, { [`${f}[]`]: o.value }); if (r.s !== 200) salah.push(`filter ${f}=${o.value} → ${r.s}`); }
    }
    const acakRf = await daftar(request, h, RF, { search: `RF-${acak(8)}` });
    if (acakRf.s !== 200 || acakRf.rows.length) salah.push(`cari acak → ${acakRf.s} / ${acakRf.rows.length} baris`);
    expect(salah).toEqual([]);
  });

  test('[Negatif] RFA-02 ajukan kosong → 422 dengan kolom wajib (booking, tiket, alasan, persetujuan potongan, media, dokumen pendukung)', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', RF, { headers: h, data: {} });
    expect(r.s).toBe(422);
    for (const k of ['booking_code', 'ticket_numbers', 'alasan', 'persetujuan', 'media', 'dokumen_ktp']) expect(Object.keys(r.b?.errors ?? {}), `${k} wajib`).toContain(k);
    expect((await daftar(request, h, RF)).rows.length, 'tidak ada pengajuan baru').toBe(0);
  });

  test('[Negatif] RFA-03 ajukan dengan booking / tiket yang tidak ada → ditolak; cari booking tanpa kata kunci → 422; kode acak → kosong', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h, RF)).rows.length;
    const r = await panggil(request, 'POST', RF, { headers: h, data: {
      booking_code: `QA${acak(6)}`, ticket_numbers: [`QATKT${acak(6)}`], alasan: 'QA automation - booking tidak ada', persetujuan: true, media: 'transfer',
    } });
    const tanpa = await panggil(request, 'GET', `${RF}/lookup`, { headers: h });
    const acakLk = await panggil(request, 'GET', `${RF}/lookup`, { headers: h, params: { keyword: `QA${acak(6)}` } });
    console.log(`[INFO] RFA-03 ajukan booking tidak ada → ${r.s} ${r.b?.message ?? ''}; lookup tanpa kata kunci → ${tanpa.s}; lookup acak → ${acakLk.s} ${JSON.stringify(acakLk.b?.result ?? acakLk.b?.message).slice(0, 120)}`);
    expect(r.s, 'ajukan booking tidak ada ditolak').toBeGreaterThanOrEqual(400);
    expect(r.s).toBeLessThan(500);
    expect(tanpa.s).toBe(422);
    expect(acakLk.s, 'lookup acak bukan error server').toBeLessThan(500);
    expect((await daftar(request, h, RF)).rows.length, 'tidak ada pengajuan baru').toBe(sebelum);
  });

  test('[Negatif] RFA-04 detail / selesaikan / kirim ke RMS untuk pengajuan yang tidak ada → 404 rapi', async ({ request }) => {
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const [m, u, data] of [['GET', `${RF}/999999999`, undefined], ['POST', `${RF}/999999999/complete`, {}], ['POST', `${RF}/999999999/rms`, {}]] as const) {
      const r = await panggil(request, m, u, { headers: h, data });
      hasil.push(`${m} ${u.split('/').slice(-2).join('/')} → ${r.s} "${r.b?.message ?? ''}"`);
    }
    console.log(`[INFO] RFA-04 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → (2|5)\d\d /.test(x)), 'tidak diterima / tidak error server').toEqual([]);
    catatTemuan({
      id: 'RFA-T04', judul: 'Aksi pada pengajuan refund yang tidak ada tidak dijawab 404 / pesan berupa kunci terjemahan', langkah: [LOGIN, `GET ${RF}/999999999`, `POST ${RF}/999999999/complete`, `POST ${RF}/999999999/rms`],
      ekspektasi: 'Detail → 404; selesaikan / RMS dengan isi kosong → ditolak 4xx (422 lebih dulu wajar); tanpa kunci terjemahan mentah',
      aktual: hasil.join(' | '), lolos: / → 404 /.test(hasil[0]) && hasil.every((x) => / → 4\d\d /.test(x) && !/messages\.\w+/.test(x)),
    });
  });

  test('[Negatif] RFA-05 tanpa token / token palsu: daftar, ajukan, cari booking, selesaikan, RMS → 401', async ({ request }) => {
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', RF, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', RF, { headers: hh, data: {} })).s);
      hasil.push((await panggil(request, 'GET', `${RF}/lookup`, { headers: hh, params: { keyword: 'X' } })).s);
      hasil.push((await panggil(request, 'POST', `${RF}/1/complete`, { headers: hh, data: {} })).s);
      hasil.push((await panggil(request, 'POST', `${RF}/1/rms`, { headers: hh, data: {} })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
  });
});

/* =========================== FORCE MAJEURE =========================== */
test.describe('Force Majeure API', () => {
  test('[Positif] FMA-01 riwayat: filter alasan & notifikasi; daftar keberangkatan; tiket keberangkatan uji (kosong)', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h, FM);
    expect(d.s).toBe(200);
    const alasan = (d.filters.find((f) => f.key === 'alasan')?.options ?? []).map((o: any) => o.value).sort();
    console.log(`[INFO] FMA-01 ${d.rows.length} penandaan; alasan: ${alasan.join(', ')}; filter: ${d.filters.map((f) => f.key).join(', ')}`);
    expect(alasan).toEqual(['cuaca', 'kerusakan_kapal', 'lainnya', 'penutupan_pelabuhan']);
    for (const a of alasan) expect((await daftar(request, h, FM, { 'alasan[]': a })).s, `filter alasan ${a}`).toBe(200);
    const dep = await panggil(request, 'GET', `${FM}/departures`, { headers: h, params: { route_id: 1, date: '2027-05-02' }, diam: true });
    expect(dep.s, `daftar keberangkatan: ${dep.b?.message}`).toBeLessThan(500);
    const tik = await panggil(request, 'GET', `${FM}/departures/2027-05-02/1/tickets`, { headers: h, diam: true });
    console.log(`[INFO] FMA-01 keberangkatan → ${dep.s}; tiket keberangkatan uji → ${tik.s} ${JSON.stringify(tik.b?.result ?? tik.b?.message).slice(0, 160)}`);
    expect(tik.s, 'tiket keberangkatan uji').toBe(200);
  });

  test('[Negatif] FMA-02 tandai kosong → 422 (tanggal, jadwal, tiket, alasan, keterangan)', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', FM, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['alasan', 'date', 'keterangan', 'schedule_id', 'ticket_numbers']);
  });

  test('[Negatif] FMA-03 tandai keberangkatan tidak ada / tiket tidak ada / alasan ngawur → ditolak; riwayat tidak bertambah', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h, FM)).rows.length;
    const dasar = { date: '2027-05-02', schedule_id: 999999999, ticket_numbers: [`QATKT${acak(6)}`], alasan: 'cuaca', keterangan: 'QA automation - pasti ditolak' };
    const hasil: string[] = [];
    for (const [nama, isi] of [
      ['keberangkatan tidak ada', dasar],
      ['tiket tidak ada (keberangkatan uji tanpa tiket)', { ...dasar, schedule_id: 1 }],
      ['alasan ngawur', { ...dasar, schedule_id: 1, alasan: 'abc' }],
      ['tanggal salah', { ...dasar, date: 'bukan-tanggal' }],
    ] as const) {
      const r = await panggil(request, 'POST', FM, { headers: h, data: isi });
      hasil.push(`${nama} → ${r.s} ${r.b?.message ?? ''}`);
    }
    console.log(`[INFO] FMA-03 ${hasil.join(' | ')}`);
    const sesudah = (await daftar(request, h, FM)).rows.length;
    catatTemuan({
      id: 'FMA-T03', judul: 'Penandaan force majeure dengan keberangkatan / tiket / alasan yang tidak sah diterima', langkah: [LOGIN, `POST ${FM} (keberangkatan tidak ada, tiket tidak ada, alasan "abc", tanggal salah)`],
      ekspektasi: 'Semua ditolak 4xx; riwayat tidak bertambah', aktual: `${hasil.join(' | ')}; riwayat ${sebelum} → ${sesudah}`,
      lolos: hasil.every((x) => / → 4\d\d/.test(x)) && sesudah === sebelum,
    });
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
  });

  test('[Negatif] FMA-04 tanpa token / token palsu: riwayat, keberangkatan, tiket, tandai → 401', async ({ request }) => {
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', FM, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${FM}/departures`, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${FM}/departures/2027-05-02/1/tickets`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', FM, { headers: hh, data: {} })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
  });
});

/* =========================== KONFIGURASI REFUND =========================== */
test.describe('Konfigurasi Refund API', () => {
  test.describe.configure({ mode: 'serial' });

  const aturan = (ubah: { rule?: Record<string, unknown>; cakupan?: Record<string, unknown>; potongan?: Record<string, unknown>; status?: string } = {}) => ({
    rule_ticket: { jenis_refund: 'normal', status_tiket_diizinkan: ['paid'], batas_waktu_minimal: 77, satuan_batas_waktu: 'hours', ...ubah.rule },
    cakupan_penjualan: { lini_bisnis: ['REDUKSI'], touchpoint_penjualan: ['kiosk'], merchant: [], ...ubah.cakupan },
    potongan: { presentase_potongan: 25, potongan_minimal: null, potongan_maksimal: null, cakupan: 'ticket', ...ubah.potongan },
    status: ubah.status ?? 'inactive',
  });
  let awalIds = new Set<number>();
  let rId = 0;
  const semua = async (request: APIRequestContext, h: Hdr) => (await daftar(request, h, RC)).rows;
  const detail = async (request: APIRequestContext, h: Hdr, id: number) => { const j = await panggil(request, 'GET', `${RC}/${id}`, { headers: h, diam: true }); return j.s === 200 ? j.b?.result ?? null : null; };
  /** Hapus HANYA aturan yang muncul selama test (bukan bagian snapshot awal). */
  async function bersihkan(request: APIRequestContext, h: Hdr) {
    const baru = (await semua(request, h)).filter((x) => !awalIds.has(x.id)).map((x) => x.id);
    if (baru.length) await panggil(request, 'POST', `${RC}/action`, { headers: h, data: { action: 'delete', ids: baru }, diam: true });
    return (await semua(request, h)).filter((x) => !awalIds.has(x.id)).length;
  }
  /** Simpan; kalau tersimpan, kembalikan id baru (dan hapus lagi bila `hapus`). */
  async function coba(request: APIRequestContext, h: Hdr, isi: unknown, hapus = true) {
    const sebelum = new Set((await semua(request, h)).map((x) => x.id));
    const r = await panggil(request, 'POST', RC, { headers: h, data: isi });
    const baru = (await semua(request, h)).filter((x) => !sebelum.has(x.id));
    const d = baru[0] ? await detail(request, h, baru[0].id) : null;
    if (hapus && baru.length) await panggil(request, 'POST', `${RC}/action`, { headers: h, data: { action: 'delete', ids: baru.map((x) => x.id) }, diam: true });
    return { ...r, id: baru[0]?.id as number | undefined, d };
  }

  test.beforeAll(async ({ request }) => {
    awalIds = new Set((await semua(request, await authHdr(request))).map((x) => x.id));
    console.log(`[INFO] aturan refund awal: ${awalIds.size}`);
  });
  test.afterAll(async ({ request }) => {
    if (!BOLEH_UBAH) return;
    const sisa = await bersihkan(request, await authHdr(request));
    if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} aturan refund uji setelah pembersihan`);
  });

  test('[Positif] RCA-01 daftar: kolom & semua filter (status, jenis, status tiket, lini bisnis, touchpoint, merchant, cakupan) diterima', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h, RC);
    expect(d.s).toBe(200);
    expect((tabel(d.b).columns ?? []).map((c: any) => c.key)).toEqual(['jenis_refund', 'status_tiket', 'batas_waktu', 'lini_bisnis', 'touchpoint', 'merchant', 'persentase_potongan', 'cakupan', 'status']);
    const salah: string[] = [];
    for (const f of d.filters.filter((x) => x.key !== 'search')) {
      const o = (f.options ?? [])[0];
      if (o) { const r = await daftar(request, h, RC, { [`${f.key}[]`]: o.value }); if (r.s !== 200) salah.push(`${f.key}=${o.value} → ${r.s}`); }
    }
    expect(salah).toEqual([]);
  });

  test('[Negatif] RCA-13 tanpa token / token palsu: daftar, simpan, aksi → 401', async ({ request }) => {
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', RC, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', RC, { headers: hh, data: aturan() })).s);
      hasil.push((await panggil(request, 'POST', `${RC}/action`, { headers: hh, data: { action: 'activate', ids: [1] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(6).fill(401));
  });

  test('[Negatif] RCA-02 simpan kosong → 422 dengan semua kolom wajib', async ({ request }) => {
    test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
    const h = await authHdr(request);
    expect(await bersihkan(request, h)).toBe(0);
    const r = await panggil(request, 'POST', RC, { headers: h, data: {} });
    expect(r.s).toBe(422);
    for (const k of ['rule_ticket.jenis_refund', 'rule_ticket.status_tiket_diizinkan', 'rule_ticket.batas_waktu_minimal', 'cakupan_penjualan.lini_bisnis', 'cakupan_penjualan.touchpoint_penjualan', 'potongan.presentase_potongan', 'potongan.cakupan', 'status'])
      expect(Object.keys(r.b?.errors ?? {}), `${k} wajib`).toContain(k);
  });

  test('[Negatif/Edge] RCA-03 potongan -1 / 101 ditolak, 0 & 100 diterima; batas waktu -1 ditolak, 0 diterima; lini / touchpoint kosong ditolak', async ({ request }) => {
    test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
    const h = await authHdr(request);
    const kasus: [string, any, boolean][] = [
      ['potongan -1%', aturan({ potongan: { presentase_potongan: -1 } }), false],
      ['potongan 101%', aturan({ potongan: { presentase_potongan: 101 } }), false],
      ['potongan 0% (batas bawah)', aturan({ rule: { batas_waktu_minimal: 78 }, potongan: { presentase_potongan: 0 } }), true],
      ['potongan 100% (batas atas)', aturan({ rule: { batas_waktu_minimal: 79 }, potongan: { presentase_potongan: 100 } }), true],
      ['batas waktu -1 jam', aturan({ rule: { batas_waktu_minimal: -1 } }), false],
      ['batas waktu 0 jam (batas bawah)', aturan({ rule: { batas_waktu_minimal: 0 } }), true],
      ['lini bisnis kosong', aturan({ cakupan: { lini_bisnis: [] } }), false],
      ['touchpoint kosong', aturan({ cakupan: { touchpoint_penjualan: [] } }), false],
      ['potongan maksimal < minimal', aturan({ potongan: { potongan_minimal: 50000, potongan_maksimal: 10000 } }), false],
    ];
    const salah: string[] = [];
    for (const [nama, isi, boleh] of kasus) {
      const r = await coba(request, h, isi);
      const ok = r.s < 300 && !!r.id;
      console.log(`[INFO] RCA-03 ${nama} → ${r.s} ${r.b?.message ?? ''}${ok ? ` (tersimpan ${r.d?.potongan?.presentase_potongan ?? ''}, dihapus lagi)` : ''}`);
      if (ok !== boleh) salah.push(`${nama}: ${boleh ? 'seharusnya DITERIMA' : 'seharusnya DITOLAK'} → ${r.s} ${r.b?.message ?? ''}`);
      expect(r.s, `${nama}: bukan error server`).toBeLessThan(500);
    }
    catatTemuan({
      id: 'RCA-T03', judul: 'Batas nilai Konfigurasi Refund tidak sesuai aturan (potongan 0–100%, batas waktu ≥ 0, lini & touchpoint wajib, maks ≥ min) — FREF-01-03',
      langkah: [LOGIN, `POST ${RC} dengan nilai batas & di luar batas (aturan uji NONAKTIF)`], ekspektasi: 'Potongan -1/101 & batas -1 & lini/touchpoint kosong & maks < min ditolak; 0/100 & 0 jam diterima',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Negatif] RCA-04 jenis "Normal" + status tiket Check-in / Boarding → ditolak; "Force Majeure" + Check-in → diterima', async ({ request }) => {
    test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
    const h = await authHdr(request);
    const normal = await coba(request, h, aturan({ rule: { status_tiket_diizinkan: ['paid', 'checkin', 'boarding'] } }));
    const fm = await coba(request, h, aturan({ rule: { jenis_refund: 'force_majeure', status_tiket_diizinkan: ['paid', 'checkin'] } }));
    console.log(`[INFO] RCA-04 Normal + check-in/boarding → ${normal.s}${normal.id ? ' (tersimpan)' : ''}; Force Majeure + check-in → ${fm.s}${fm.id ? ' (tersimpan)' : ''}`);
    catatTemuan({
      id: 'RCA-T04', judul: 'Aturan refund jenis "Normal" dengan status tiket Check-in / Boarding diterima server (layar: Normal hanya Paid — RC-02)',
      langkah: [LOGIN, `POST ${RC} { jenis_refund: normal, status_tiket_diizinkan: [paid, checkin, boarding] }`], ekspektasi: 'Ditolak 422',
      aktual: `${normal.s} ${normal.b?.message ?? ''}${normal.id ? ' — tersimpan' : ''}`, lolos: normal.s >= 400 && normal.s < 500 && !normal.id,
    });
    expect(fm.s, `Force Majeure + check-in diterima: ${fm.b?.message} ${JSON.stringify(fm.b?.errors ?? {})}`).toBeLessThan(300);
  });

  test('[Positif] RCA-10 tambah aturan uji (Normal, 77 jam, Mitra Reduksi, Kiosk, 25%, Nonaktif) → detail benar; ubah 25 → 30%', async ({ request }) => {
    test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
    const h = await authHdr(request);
    const r = await coba(request, h, aturan(), false);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.id, 'aturan uji muncul di daftar').toBeTruthy();
    rId = r.id!;
    const d = await detail(request, h, rId);
    console.log(`[INFO] RCA-10 detail ${JSON.stringify(d).slice(0, 400)}`);
    const teks = JSON.stringify(d);
    for (const x of ['normal', 'paid', '77', 'REDUKSI', 'kiosk', '25', 'ticket', 'inactive']) expect(teks, `detail memuat ${x}`).toContain(x);
    const u = await panggil(request, 'POST', RC, { headers: h, data: { id: rId, ...aturan({ potongan: { presentase_potongan: 30 } }) } });
    expect(u.s, `ubah diterima: ${u.b?.message}`).toBeLessThan(300);
    expect(JSON.stringify((await detail(request, h, rId))?.potongan ?? await detail(request, h, rId)), 'potongan jadi 30').toContain('30');
    expect((await semua(request, h)).filter((x) => !awalIds.has(x.id)).length, 'ubah tidak membuat aturan baru').toBe(1);
  });

  test('[Edge] RCA-05 aturan dengan cakupan PERSIS sama dengan aturan uji → ditolak / jelas mana yang dipakai [perlu konfirmasi]', async ({ request }) => {
    test.skip(!BOLEH_UBAH || !rId, 'RCA-10 gagal');
    const h = await authHdr(request);
    const r = await coba(request, h, aturan({ potongan: { presentase_potongan: 10 } }));
    console.log(`[INFO] RCA-05 aturan kembar → ${r.s} ${r.b?.message ?? ''}${r.id ? ' (tersimpan, dihapus lagi)' : ''}`);
    catatTemuan({
      id: 'RCA-T05', judul: 'Dua aturan refund dengan cakupan persis sama (jenis, status tiket, batas waktu, lini, touchpoint) bisa disimpan — potongan mana yang dipakai tidak jelas [perlu konfirmasi]',
      langkah: [LOGIN, `Aturan uji ${rId}: Normal · 77 jam · Mitra Reduksi · Kiosk · 30%`, `POST ${RC} aturan yang sama dengan potongan 10%`],
      ekspektasi: 'Ditolak 422 "aturan dengan cakupan yang sama sudah ada" (atau ada prioritas yang jelas)', aktual: `${r.s} ${r.b?.message ?? ''}${r.id ? ' — tersimpan' : ''}`,
      lolos: r.s >= 400 && r.s < 500 && !r.id,
    });
  });

  test('[Positif] RCA-11 aktifkan sekejap → Aktif → langsung Nonaktifkan → Nonaktif', async ({ request }) => {
    test.skip(!BOLEH_UBAH || !rId, 'RCA-10 gagal');
    const h = await authHdr(request);
    const pengajuan = (await daftar(request, h, RF)).rows.length;
    test.skip(pengajuan > 0, `sudah ada ${pengajuan} pengajuan refund — aturan uji tidak diaktifkan`);
    const a = await panggil(request, 'POST', `${RC}/action`, { headers: h, data: { action: 'activate', ids: [rId] } });
    try {
      expect(a.s, `aktifkan: ${a.b?.message}`).toBeLessThan(300);
      expect(JSON.stringify((await semua(request, h)).find((x) => x.id === rId)), 'jadi Aktif').toMatch(/"(Active|Aktif|active)"/);
    } finally {
      await panggil(request, 'POST', `${RC}/action`, { headers: h, data: { action: 'deactivate', ids: [rId] } });
    }
    expect(JSON.stringify((await semua(request, h)).find((x) => x.id === rId)), 'Nonaktif lagi').toMatch(/"(Inactive|Nonaktif|inactive)"/);
  });

  test('[Positif] RCA-12 hapus aturan uji → hilang; tidak ada sisa aturan uji', async ({ request }) => {
    test.skip(!BOLEH_UBAH || !rId, 'RCA-10 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', `${RC}/action`, { headers: h, data: { action: 'delete', ids: [rId] } });
    expect(r.s, `hapus: ${r.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, rId), 'aturan uji terhapus').toBeNull();
    expect(await bersihkan(request, h), 'tidak ada sisa').toBe(0);
  });
});
