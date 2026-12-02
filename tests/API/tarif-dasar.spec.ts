import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › TARIF DASAR  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS:
 *   lihat     GET  cms/tariff/rates?route_id&subject_type&pickup_outlet_ids[]&dropoff_outlet_ids[]
 *   kelengkap GET  cms/tariff/rates/segments?route_id
 *   simpan    POST cms/tariff/rates  { route_id, subject_type, rates:[{ pickup_outlet_id, dropoff_outlet_id,
 *                                      subject_code, service_id, ship_type_id, rate_group_id, value }] }
 *   riwayat   GET  cms/tariff/rates/versions(/{id})
 *   rollback  POST cms/tariff/rates/versions/{id}/rollback
 *
 * Di layar, nilai tarif DIBULATKAN oleh tampilan sebelum dikirim. Test API memastikan SERVER yang menjaga.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya SEL UJI yang awalnya KOSONG: LMB-PGA (49 → 67) · Lansia (LNS) · EKONOMI (27) · Water Taxi (5) · ONLINE (2).
 *  - Sebelum mulai sel dicek kosong; kalau tidak kosong → semua test ubah DILEWATI (tarif asli tidak tertimpa).
 *  - Setiap simpan yang lolos langsung di-ROLLBACK lewat API di test yang sama (versi terbaru dulu),
 *    dan afterAll membersihkan versi uji yang mungkin tertinggal.
 * ID: TRA-01..41, temuan TRA-T01..
 */

const RUTE = 82;
const SEL = { pickup_outlet_id: 49, dropoff_outlet_id: 67, subject_code: 'LNS', service_id: 27, ship_type_id: 5, rate_group_id: 2 };
const NAMA_SEL = 'LMB-PGA · Lansia · EKONOMI · Water Taxi · ONLINE';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const P = 'cms/tariff/rates';
const V = 'cms/tariff/rates/versions';
const LANGKAH_LOGIN = 'Login API CMS (auth/login) → token Bearer';

const item = (value: unknown, ubah: Record<string, unknown> = {}) => ({ ...SEL, value, ...ubah });
const badan = (rates: unknown[], ubah: Record<string, unknown> = {}) => ({ route_id: RUTE, subject_type: 'pedestrian', rates, ...ubah });
const samaSel = (x: any, s: Record<string, unknown> = SEL) => Object.entries(s).every(([k, v]) => String(x?.[k]) === String(v));

async function semuaTarif(request: APIRequestContext, h: Hdr) {
  const j = await panggil(request, 'GET', P, { headers: h, params: { route_id: RUTE, subject_type: 'pedestrian', 'pickup_outlet_ids[]': 49, 'dropoff_outlet_ids[]': 67 }, diam: true });
  return { ...j, rows: (Array.isArray(j.b?.result) ? j.b.result : []) as any[] };
}
async function nilaiSel(request: APIRequestContext, h: Hdr, s: Record<string, unknown> = SEL): Promise<number | null> {
  const r = (await semuaTarif(request, h)).rows.find((x) => samaSel(x, s));
  return r ? Number(r.value) : null;
}
async function daftarVersi(request: APIRequestContext, h: Hdr) {
  const j = await panggil(request, 'GET', V, { headers: h, params: { page: 1, limit: 20 }, diam: true });
  return (j.b?.result?.items ?? []) as any[];
}
const maxVersi = async (request: APIRequestContext, h: Hdr) => Math.max(0, ...(await daftarVersi(request, h)).map((x) => Number(x.id)));
async function missingCount(request: APIRequestContext, h: Hdr) {
  const j = await panggil(request, 'GET', `${P}/segments`, { headers: h, params: { route_id: RUTE }, diam: true });
  const seg = ((j.b?.result ?? []) as any[]).find((s) => s.pickup?.id === 49 && s.dropoff?.id === 67);
  return { jumlah: Number(seg?.subjects?.pedestrian?.missing_count ?? NaN), daftar: (seg?.subjects?.pedestrian?.missing ?? []) as any[] };
}

/** Kirim simpan; kembalikan jawaban + versi BARU milik rute ini yang muncul sesudahnya (untuk dibersihkan). */
async function cobaSimpan(request: APIRequestContext, h: Hdr, isi: unknown) {
  const sebelum = await maxVersi(request, h);
  const j = await panggil(request, 'POST', P, { headers: h, data: isi });
  const baru = (await daftarVersi(request, h)).filter((x) => Number(x.id) > sebelum && x.route_id === RUTE).sort((a, b) => b.id - a.id);
  return { ...j, baru };
}
/** Rollback versi (terbaru dulu). Kembalikan status tiap rollback. */
async function rollback(request: APIRequestContext, h: Hdr, versi: any[]) {
  const hasil: number[] = [];
  for (const v of [...versi].sort((a, b) => b.id - a.id)) {
    if (v.status !== 'applied') continue;
    hasil.push((await panggil(request, 'POST', `${V}/${v.id}/rollback`, { headers: h })).s);
  }
  return hasil;
}

const itemSelUji = (it: any) => it.subject?.code === 'LNS' && it.service?.id === 27 && it.ship_type?.id === 5 && it.rate_group?.id === 2;
/**
 * PENGAMAN: selama sel uji masih berisi → rollback versi TERBARU (rute ini, sesudah test mulai, masih applied,
 * isinya hanya sel uji). Berhenti begitu sel kosong — jadi simpan "null" yang sudah mengosongkan sel tidak di-rollback balik.
 */
async function bersihkan(request: APIRequestContext, h: Hdr, label: string) {
  for (let i = 0; i < 6 && (await nilaiSel(request, h)) !== null; i++) {
    let target: any = null;
    for (const v of (await daftarVersi(request, h)).filter((x) => Number(x.id) > versiAwal && x.route_id === RUTE && x.status === 'applied').sort((a, b) => b.id - a.id)) {
      const items: any[] = (await panggil(request, 'GET', `${V}/${v.id}`, { headers: h, diam: true })).b?.result?.items ?? [];
      if (items.length && items.every(itemSelUji)) { target = v; break; }
    }
    if (!target) break;
    const s = (await panggil(request, 'POST', `${V}/${target.id}/rollback`, { headers: h })).s;
    console.log(`[PENGAMAN] ${label}: rollback #${target.id} → ${s}`);
    if (s >= 300) break;
  }
  const akhir = await nilaiSel(request, h);
  if (akhir !== null) console.log(`[PERINGATAN] ${label}: sel uji ${NAMA_SEL} masih berisi Rp ${akhir}`);
  return akhir;
}

let aman = false; // sel uji kosong sebelum test → boleh mengubah
let alasan = 'sel uji belum dicek';
let versiAwal = 0;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  versiAwal = await maxVersi(request, h);
  const v = await nilaiSel(request, h);
  aman = v === null;
  alasan = aman ? '' : `sel uji ${NAMA_SEL} tidak kosong (Rp ${v}) — test ubah dilewati supaya tarif tidak tertimpa`;
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH || !aman) return;
  await bersihkan(request, await authHdr(request), 'afterAll');
});

/* =========================== A. BACA & BENTUK BALASAN =========================== */
test.describe('Tarif Dasar API — baca', () => {
  test('[Positif] TRA-01 daftar tarif rute: 200; tiap baris lengkap; nilai bulat ≥ 0', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await semuaTarif(request, h);
    expect(s).toBe(200);
    expect(rows.length, 'rute LMB-PGA punya tarif').toBeGreaterThan(0);
    const kunci = ['pickup_outlet_id', 'dropoff_outlet_id', 'subject_code', 'ship_type_id', 'service_id', 'rate_group_id', 'value'];
    const salah = rows.filter((r) => kunci.some((k) => !(k in r)) || !Number.isInteger(Number(r.value)) || Number(r.value) < 0);
    console.log(`[INFO] TRA-01 ${rows.length} tarif; contoh: ${JSON.stringify(rows[0])}`);
    catatTemuan({
      id: 'TRA-T01',
      judul: 'Data tarif dasar berisi nilai tidak wajar (desimal / negatif / kolom hilang)',
      langkah: [LANGKAH_LOGIN, `GET ${P}?route_id=${RUTE}&subject_type=pedestrian`],
      ekspektasi: 'Semua tarif bilangan bulat ≥ 0 dengan kolom lengkap',
      aktual: salah.slice(0, 5).map((r) => JSON.stringify(r)).join(' | '),
      lolos: salah.length === 0,
    });
  });

  test('[Positif] TRA-02 kelengkapan: jumlah "belum diisi" = jumlah sel di daftar kekurangan', async ({ request }) => {
    const h = await authHdr(request);
    const m = await missingCount(request, h);
    // tiap baris missing[] = satu kombinasi kategori·kapal·kelas, berisi beberapa grup harga (OFFLINE/ONLINE) → hitung per grup
    const sel = m.daftar.reduce((n, x) => n + (Array.isArray(x.rate_group_names) ? x.rate_group_names.length : 1), 0);
    console.log(`[INFO] TRA-02 missing_count ${m.jumlah}, daftar ${m.daftar.length} baris = ${sel} sel`);
    expect(Number.isFinite(m.jumlah), 'missing_count berupa angka').toBe(true);
    catatTemuan({
      id: 'TRA-T02',
      judul: 'Jumlah "sel belum diisi" tidak sama dengan daftar sel yang belum diisi',
      langkah: [LANGKAH_LOGIN, `GET ${P}/segments?route_id=${RUTE}`, 'Bandingkan subjects.pedestrian.missing_count dengan jumlah sel di missing[] (baris × grup harga)'],
      ekspektasi: 'Sama persis',
      aktual: `missing_count ${m.jumlah}, missing[] berisi ${sel} sel (${m.daftar.length} baris)`,
      lolos: m.jumlah === sel,
    });
  });

  test('[Negatif] TRA-03 parameter wajib kosong / salah / rute tidak ada → 4xx rapi, bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const kasus: [string, Record<string, string | number>][] = [
      ['tanpa route_id & subject_type', {}],
      ['subject_type ngawur', { route_id: RUTE, subject_type: 'abc' }],
      ['route_id tidak ada', { route_id: 999999, subject_type: 'pedestrian' }],
      ['route_id huruf', { route_id: 'abc', subject_type: 'pedestrian' }],
    ];
    const hasil: string[] = [];
    for (const [nama, params] of kasus) {
      const j = await panggil(request, 'GET', P, { headers: h, params });
      hasil.push(`${nama} → ${j.s}`);
    }
    console.log(`[INFO] TRA-03 ${hasil.join('; ')}`);
    expect(hasil.filter((x) => / → 5\d\d$/.test(x)), 'tidak ada error server').toEqual([]);
    expect(hasil[0]).toMatch(/ → 422$/);
  });
});

/* =========================== B. KEAMANAN =========================== */
test.describe('Tarif Dasar API — keamanan', () => {
  test('[Negatif] TRA-04 tanpa token / token palsu: lihat, simpan, rollback → 401; tidak ada yang tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const sebelum = await maxVersi(request, h);
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', P, { headers: hh, params: { route_id: RUTE, subject_type: 'pedestrian' } })).s);
      hasil.push((await panggil(request, 'POST', P, { headers: hh, data: badan([item(12345)]) })).s);
      hasil.push((await panggil(request, 'POST', `${V}/${sebelum}/rollback`, { headers: hh })).s);
    }
    expect(hasil, 'semua permintaan tanpa token sah ditolak 401').toEqual([401, 401, 401, 401, 401, 401]);
    expect(await maxVersi(request, h), 'tidak ada versi tarif baru').toBe(sebelum);
    expect(await nilaiSel(request, h), 'sel uji tidak berubah').toBe(aman ? null : await nilaiSel(request, h));
  });
});

/* =========================== C. VALIDASI SERVER SAAT SIMPAN =========================== */
test.describe('Tarif Dasar API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  /** Kirim isi yang SEHARUSNYA ditolak. Kalau diterima → catat temuan + rollback versi yang tercipta. */
  async function harusDitolak(request: APIRequestContext, id: string, judul: string, isi: unknown, ekspektasi = 'Ditolak 422, tidak ada versi tarif baru') {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await cobaSimpan(request, h, isi);
    const nilai = await nilaiSel(request, h);
    if (r.baru.length) console.log(`[PENGAMAN] ${id}: rollback ${r.baru.map((x) => '#' + x.id).join(', ')} → ${await rollback(request, h, r.baru)}`);
    await bersihkan(request, h, id);
    catatTemuan({
      id,
      judul,
      langkah: [LANGKAH_LOGIN, `POST ${P} ${JSON.stringify(isi).slice(0, 260)}`],
      ekspektasi,
      aktual: r.s < 400 ? `Diterima (${r.s}); versi baru ${r.baru.map((x) => '#' + x.id).join(', ') || '-'}; sel jadi ${nilai}` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
      lolos: r.s >= 400 && r.s < 500 && r.baru.length === 0,
    });
    expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
    expect(await nilaiSel(request, h), 'sel uji kosong lagi').toBeNull();
    return r;
  }

  test('[Negatif] TRA-10 tarif desimal (12,5) → ditolak', async ({ request }) => {
    await harusDitolak(request, 'TRA-T10', 'Server menerima tarif desimal (Rp 12,5) lewat API — di layar dibulatkan, Import menolak', badan([item(12.5)]));
  });

  test('[Negatif] TRA-11 tarif minus (-1) → ditolak', async ({ request }) => {
    await harusDitolak(request, 'TRA-T11', 'Server menerima tarif minus (Rp -1)', badan([item(-1)]));
  });

  test('[Negatif] TRA-12 tarif sangat besar (10^16) → ditolak', async ({ request }) => {
    await harusDitolak(request, 'TRA-T12', 'Server menerima tarif melebihi batas (Rp 10.000.000.000.000.000)', badan([item(10_000_000_000_000_000)]));
  });

  test('[Negatif] TRA-13 tarif berupa huruf → ditolak', async ({ request }) => {
    await harusDitolak(request, 'TRA-T13', 'Server menerima tarif berupa huruf', badan([item('abc')]));
  });

  test('[Negatif] TRA-14 kelas nonaktif (VVIP) / kategori / jenis kapal tidak ada → ditolak', async ({ request }) => {
    // kelas nonaktif: hanya dicoba bila sel kelas itu KOSONG (supaya tarif asli tidak tertimpa walau sementara)
    const h = await authHdr(request);
    const jb = (await panggil(request, 'GET', 'cms/services', { headers: h, params: { limit: 100, 'status_active[]': 'inactive' }, diam: true })).b;
    const tabel = (jb?.result?.content ?? []).find((c: any) => c.type === 'table');
    const nonaktif: any[] = (tabel?.rows ?? []).filter((x: any) => Number(x.is_active) === 0);
    const kosong: number[] = [];
    for (const k of nonaktif) if ((await nilaiSel(request, h, { ...SEL, service_id: k.id })) === null) kosong.push(k.id);
    console.log(`[INFO] TRA-14 kelas nonaktif: ${nonaktif.map((x) => `${x.id}:${x.name}`).join(', ') || '-'}; sel kosong (LMB-PGA·Lansia·Water Taxi·ONLINE): ${kosong.join(', ') || '-'}`);
    if (kosong.length) await harusDitolak(request, 'TRA-T14', `Server menerima tarif untuk kelas NONAKTIF (id ${kosong[0]})`, badan([item(12345, { service_id: kosong[0] })]));
    else console.log('[INFO] TRA-14 kasus kelas nonaktif dilewati: tidak ada kelas nonaktif dengan sel kosong (tarif asli tidak boleh tertimpa)');
    await harusDitolak(request, 'TRA-T14', 'Server menerima tarif untuk kategori penumpang yang tidak ada (QAXX)', badan([item(12345, { subject_code: 'QAXX' })]));
    await harusDitolak(request, 'TRA-T14', 'Server menerima tarif untuk jenis kapal yang tidak ada (id 999)', badan([item(12345, { ship_type_id: 999 })]));
  });

  test('[Negatif] TRA-15 daftar tarif kosong → ditolak', async ({ request }) => {
    await harusDitolak(request, 'TRA-T15', 'Server menerima simpan tarif dengan daftar kosong', badan([]));
  });
});

/* =========================== D. POSITIF: SIMPAN → RIWAYAT → ROLLBACK (+ dampak) =========================== */
test.describe('Tarif Dasar API — simpan & rollback', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] TRA-20/40/41/22/23 simpan Rp 12.345 → versi tercatat & sel belum diisi −1 → rollback → kosong & +1; rollback ulang ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const missAwal = (await missingCount(request, h)).jumlah;
    const r = await cobaSimpan(request, h, badan([item(12345)]));
    try {
      // TRA-20
      expect(r.s, `simpan diterima: ${r.b?.message}`).toBeLessThan(300);
      expect(await nilaiSel(request, h), 'nilai sel tersimpan').toBe(12345);
      expect(r.baru.length, 'tepat satu versi baru').toBe(1);
      const v = r.baru[0];
      // TRA-40 dampak: riwayat
      const d = await panggil(request, 'GET', `${V}/${v.id}`, { headers: h });
      const it = (d.b?.result?.items ?? [])[0];
      expect(v.source).toBe('tarif_subjek');
      expect(v.status).toBe('applied');
      expect(it?.old_value ?? null, 'nilai lama kosong').toBeNull();
      expect(Number(it?.new_value), 'nilai baru 12.345').toBe(12345);
      expect(it?.direction).toBe('added');
      // TRA-41 dampak: kelengkapan berkurang 1
      const missSimpan = (await missingCount(request, h)).jumlah;
      catatTemuan({
        id: 'TRA-T41',
        judul: '"Sel belum diisi" tidak berkurang setelah satu sel tarif disimpan',
        langkah: [LANGKAH_LOGIN, `GET ${P}/segments (missing_count)`, `POST ${P} isi sel ${NAMA_SEL} = 12.345`, `GET ${P}/segments lagi`],
        ekspektasi: `missing_count turun 1 (${missAwal} → ${missAwal - 1})`,
        aktual: `${missAwal} → ${missSimpan}`,
        lolos: missSimpan === missAwal - 1,
      });
      // TRA-22 rollback
      const rb = await panggil(request, 'POST', `${V}/${v.id}/rollback`, { headers: h });
      expect(rb.s, `rollback diterima: ${rb.b?.message}`).toBeLessThan(300);
      expect(await nilaiSel(request, h), 'sel kosong lagi setelah rollback').toBeNull();
      const dv = await panggil(request, 'GET', `${V}/${v.id}`, { headers: h, diam: true });
      expect(dv.b?.result?.status, 'versi berstatus di-rollback').toBe('rolled_back');
      expect((await missingCount(request, h)).jumlah, '"sel belum diisi" kembali').toBe(missAwal);
      // TRA-23 rollback ulang
      const rb2 = await panggil(request, 'POST', `${V}/${v.id}/rollback`, { headers: h });
      catatTemuan({
        id: 'TRA-T23',
        judul: 'Versi tarif yang sudah di-rollback bisa di-rollback lagi',
        langkah: [LANGKAH_LOGIN, `POST ${V}/${v.id}/rollback (kedua kali)`],
        ekspektasi: 'Ditolak 4xx (versi sudah di-rollback)',
        aktual: `${rb2.s} ${rb2.b?.message ?? ''}`,
        lolos: rb2.s >= 400 && rb2.s < 500,
      });
      expect(rb2.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'TRA-20'), 'sel kosong lagi').toBeNull();
    }
  });

  test('[Edge] TRA-21 simpan nilai yang sama persis dua kali → tidak membuat versi kosong kedua', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r1 = await cobaSimpan(request, h, badan([item(12345)]));
    let r2: Awaited<ReturnType<typeof cobaSimpan>> | null = null;
    try {
      expect(r1.s).toBeLessThan(300);
      r2 = await cobaSimpan(request, h, badan([item(12345)]));
      catatTemuan({
        id: 'TRA-T21',
        judul: 'Simpan tarif dengan nilai yang sama persis tetap membuat versi riwayat baru',
        langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 12.345`, 'Kirim lagi nilai yang sama'],
        ekspektasi: 'Tidak ada versi baru (tidak ada perubahan), atau ditolak "tidak ada perubahan"',
        aktual: `${r2.s} ${r2.b?.message ?? ''}; versi baru: ${r2.baru.map((x) => '#' + x.id).join(', ') || '-'}`,
        lolos: r2.baru.length === 0,
      });
      expect(r2.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'TRA-21/16'), 'sel kosong lagi').toBeNull();
    }
  });

  test('[Negatif] TRA-16 sel yang sudah terisi dikosongkan (null) → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r1 = await cobaSimpan(request, h, badan([item(12345)]));
    let r2: Awaited<ReturnType<typeof cobaSimpan>> | null = null;
    try {
      expect(r1.s).toBeLessThan(300);
      r2 = await cobaSimpan(request, h, badan([item(null)]));
      const nilai = await nilaiSel(request, h);
      catatTemuan({
        id: 'TRA-T16',
        judul: 'Lewat API, sel tarif yang sudah terisi bisa dikosongkan (di layar ditolak "Isi lagi dengan tarif")',
        langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 12.345`, `POST ${P} sel yang sama value null`],
        ekspektasi: 'Ditolak 422; sel tetap Rp 12.345',
        aktual: `${r2.s} ${r2.b?.message ?? ''}; sel sekarang ${nilai}`,
        lolos: r2.s >= 400 && r2.s < 500 && nilai === 12345,
      });
      expect(r2.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'TRA-21/16'), 'sel kosong lagi').toBeNull();
    }
  });
});

/* =========================== E. EDGE =========================== */
test.describe('Tarif Dasar API — edge', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Edge] TRA-30 tarif Rp 0 → diterima atau ditolak? [perlu konfirmasi]', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await cobaSimpan(request, h, badan([item(0)]));
    try {
      console.log(`[INFO] TRA-30 Rp 0 → ${r.s} ${r.b?.message ?? ''}`);
      catatTemuan({
        id: 'TRA-T30',
        judul: 'Tarif Rp 0 diterima tanpa peringatan [perlu konfirmasi]',
        langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 0`],
        ekspektasi: 'Perlu konfirmasi PM: tarif gratis boleh? Bila tidak, ditolak 422',
        aktual: `${r.s} ${r.b?.message ?? ''}`,
        lolos: r.s >= 400 && r.s < 500,
      });
      expect(r.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'TRA-30/32'), 'sel kosong lagi').toBeNull();
    }
  });

  test('[Edge] TRA-31 tepat di batas 9.999.999.999.999 → diterima; batas + 1 → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await cobaSimpan(request, h, badan([item(9_999_999_999_999)]));
    try {
      catatTemuan({
        id: 'TRA-T31',
        judul: 'Tarif tepat di batas maksimum (9.999.999.999.999) ditolak padahal batas yang tertulis di Import',
        langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 9999999999999`],
        ekspektasi: 'Diterima (batas maksimum yang sah)',
        aktual: `${r.s} ${r.b?.message ?? ''}`,
        lolos: r.s < 300,
      });
      expect(r.s).toBeLessThan(500);
    } finally {
      await bersihkan(request, h, 'TRA-31');
    }
    const lebih = await cobaSimpan(request, h, badan([item(10_000_000_000_000)]));
    await bersihkan(request, h, 'TRA-31+1');
    catatTemuan({
      id: 'TRA-T31',
      judul: 'Tarif melebihi batas maksimum (10.000.000.000.000) diterima server',
      langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 10000000000000`],
      ekspektasi: 'Ditolak 422 "maksimal 9.999.999.999.999"',
      aktual: `${lebih.s} ${lebih.b?.message ?? ''}`,
      lolos: lebih.s >= 400 && lebih.s < 500,
    });
    expect(await nilaiSel(request, h), 'sel kosong lagi').toBeNull();
  });

  test('[Edge] TRA-32 dua isian untuk sel yang sama dalam satu kiriman → ditolak, bukan "yang terakhir menang"', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await cobaSimpan(request, h, badan([item(11111), item(22222)]));
    const nilai = await nilaiSel(request, h);
    try {
      catatTemuan({
        id: 'TRA-T32',
        judul: 'Dua isian untuk sel tarif yang sama dalam satu kiriman diterima (salah satu menimpa diam-diam)',
        langkah: [LANGKAH_LOGIN, `POST ${P} rates: [sel ${NAMA_SEL} = 11.111, sel yang sama = 22.222]`],
        ekspektasi: 'Ditolak 422 "baris duplikat" (bug serupa di Import Tarif)',
        aktual: `${r.s} ${r.b?.message ?? ''}; sel jadi ${nilai}`,
        lolos: r.s >= 400 && r.s < 500,
      });
      expect(r.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'TRA-30/32'), 'sel kosong lagi').toBeNull();
    }
  });
});
