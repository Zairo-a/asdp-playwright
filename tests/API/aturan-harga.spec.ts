import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — DISKON & DYNAMIC PRICE › ATURAN HARGA  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/tariff-price-rules):
 *   daftar  GET  cms/tariff/price-rules?page&limit&search&type&status…  → result { data[], counts{all,discount,markup,mixed}, pagination }
 *   detail  GET  cms/tariff/price-rules/{code}       (status, has_pending_change, pending_change, history[])
 *   ajukan  POST cms/tariff/price-rules              (dengan id = kode → ajukan perubahan) → change set "Menunggu"
 *           { code, name, priority, valid_from, valid_to, depart_from, depart_to, basis, is_active, location_mode: port|route,
 *             days, excluded_dates, components[kode], ports[], routes[], schedules[], services[], passenger_categories[],
 *             ship_types[], vehicle_groups[], business_types[], channel_groups[], touchpoints[],
 *             lines: [{ adj_type: discount|markup, value, (threshold | time_from/time_to | days_before | date_from/date_to) }] }
 *           value < 1 = persen (0.01 = 1%), value ≥ 1 = rupiah.
 *   aksi    POST cms/tariff/price-rules/action  { action: approve|reject|activate|deactivate|delete, codes[], note }
 *           layar: Setujui/Tolak hanya untuk yang Menunggu; Hapus hanya untuk yang Ditolak.
 *
 * MAKER-CHECKER (ditemukan 2 Des 2026): server MENOLAK akun pengaju menyetujui / menolak pengajuannya sendiri
 *   (action → 200 tapi skipped "self_approval"). Semua automation memakai akun DEV_ASDP, jadi aturan uji yang
 *   diajukan automation TIDAK BISA ditolak/dihapus lagi → menumpuk "Menunggu".
 *   → Bagian B & C (validasi ajukan, siklus ajukan→tolak→hapus) DILEWATI sampai ada akun PEMERIKSA kedua
 *     (QA_CMS_CHECKER_USER / QA_CMS_CHECKER_PASS di .env) — keputusan user 2 Des 2026: "Baca saja dulu".
 *
 * PENGAMAN DATA (bila nanti bagian B & C dijalankan; butuh ALLOW_WRITE=1 + akun pemeriksa):
 *  - Aksi "approve" TIDAK PERNAH dipakai pada aturan Menunggu. Aturan uji QA_AH_API… diajukan NONAKTIF
 *    (is_active false, diskon 1%, rute LMB-PGA, 2027) → kalaupun server salah menyetujui, tidak ada harga yang berubah.
 *  - Setiap aturan uji selalu DITOLAK lalu DIHAPUS. Aturan asli hanya DIBACA. QA_AH_X1 sengaja dibiarkan (test layar AH-07).
 *  - Sisa uji lama QA_AH_12648 & QA_AH_14620 (masih Menunggu) ditolak & dihapus — atas persetujuan user 2 Des 2026.
 * ID: AHA-01..31, temuan AHA-T…
 */

const P = 'cms/tariff/price-rules';
const AW = 'QA_AH_API';
const SISA_LAMA = ['QA_AH_12648', 'QA_AH_14620'];
const ADA_PEMERIKSA = !!process.env.QA_CMS_CHECKER_USER && !!process.env.QA_CMS_CHECKER_PASS;
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1' && ADA_PEMERIKSA;
const ALASAN_LEWAT = ADA_PEMERIKSA
  ? 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data'
  : 'Butuh akun PEMERIKSA kedua (QA_CMS_CHECKER_USER/PASS): server melarang akun pengaju menolak pengajuannya sendiri, jadi aturan uji tidak bisa dibersihkan';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const CATATAN = 'QA automation API - aturan uji, ditolak otomatis';

const tgl = (hari: number) => { const d = new Date(); d.setDate(d.getDate() + hari); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const aturanBaru = (ubah: Record<string, unknown> = {}) => ({
  code: `${AW}${acak(5)}`, name: `QA aturan API ${acak(4)} (ditolak otomatis)`, priority: 0,
  valid_from: '2027-01-24', valid_to: '2027-01-25', basis: 'none', is_active: false, location_mode: 'route',
  days: [], excluded_dates: [], components: ['TARIF_DASAR'], ports: [], routes: [82], schedules: [], services: [],
  passenger_categories: [], ship_types: [], vehicle_groups: [], business_types: [], channel_groups: [], touchpoints: [],
  lines: [{ adj_type: 'discount', value: 0.01 }], ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', P, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.data ?? []) as any[], counts: j.b?.result?.counts ?? {}, total: j.b?.result?.pagination?.total };
}
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${P}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, codes: string[], note: string | null = CATATAN) =>
  panggil(request, 'POST', `${P}/action`, { headers: h, data: { action, codes, ...(['approve', 'reject'].includes(action) ? { note } : {}) } });

/** Tolak (bila Menunggu) lalu hapus aturan uji. Kembalikan true bila sudah hilang. */
async function buang(request: APIRequestContext, h: Hdr, kode: string) {
  let d = await detail(request, h, kode);
  if (!d) return true;
  if (d.status === 'pending' || d.has_pending_change) { await aksi(request, h, 'reject', [kode]); d = await detail(request, h, kode); }
  if (d?.status === 'rejected') await aksi(request, h, 'delete', [kode]);
  const akhir = await detail(request, h, kode);
  if (akhir) console.log(`[PERINGATAN] aturan uji ${kode} belum terhapus: status ${akhir.status}, aktif ${akhir.is_active}`);
  return !akhir;
}
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kode = (await daftar(request, h, { search: AW })).rows.map((x) => x.code).filter((k) => k.startsWith(AW));
  for (const k of kode) await buang(request, h, k);
  return (await daftar(request, h, { search: AW })).rows.filter((x) => x.code.startsWith(AW)).length;
}

/** Ajukan isi yang SEHARUSNYA ditolak. Kalau diterima → catat temuan + tolak & hapus. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak ada pengajuan') {
  const r = await panggil(request, 'POST', P, { headers: h, data: isi });
  const d = await detail(request, h, String(isi.code));
  if (d) await buang(request, h, String(isi.code));
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${P} ${JSON.stringify(isi).slice(0, 300)}`], ekspektasi,
    aktual: d ? `Diterima (${r.s}) → pengajuan ${d.code} status ${d.status} (sudah ditolak & dihapus lagi)` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 220)}`,
    lolos: r.s >= 400 && r.s < 500 && !d,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  return r;
}

test.describe.configure({ mode: 'serial' });

let KODE = '';
let csId: number | null = null;
let ok = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} aturan uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Aturan Harga API — baca', () => {
  test('[Positif] AHA-01 daftar: angka Semua = Diskon + Markup + Campuran = total; kolom lengkap', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows, counts, total } = await daftar(request, h);
    expect(s).toBe(200);
    console.log(`[INFO] AHA-01 counts ${JSON.stringify(counts)}, total ${total}: ${rows.map((r) => `${r.code} ${r.type} ${r.status}`).join(' | ')}`);
    expect(counts.all, 'Semua = Diskon + Markup + Campuran').toBe(counts.discount + counts.markup + counts.mixed);
    expect(counts.all, 'Semua = total').toBe(total);
    expect(rows.length).toBe(total);
    for (const t of ['discount', 'markup', 'mixed']) expect(rows.filter((r) => r.type === t).length, `jumlah ${t}`).toBe(counts[t]);
    const kunci = ['code', 'name', 'type', 'basis', 'priority', 'valid_from', 'components', 'lines', 'location_mode', 'is_active', 'status', 'has_pending_change'];
    expect(rows.filter((r) => kunci.some((k) => !(k in r))).map((r) => r.code), 'baris dengan kolom hilang').toEqual([]);
  });

  test('[Positif] AHA-02 filter tipe / status / cari menyaring; [Negatif] kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    const salah: string[] = [];
    for (const t of ['discount', 'markup']) {
      const r = (await daftar(request, h, { type: t })).rows;
      if (r.some((x) => x.type !== t) || r.length !== semua.filter((x) => x.type === t).length) salah.push(`tipe ${t}: ${r.length}`);
    }
    for (const st of [...new Set(semua.map((x) => x.status))]) {
      const r = (await daftar(request, h, { 'status[]': st })).rows;
      if (r.some((x) => x.status !== st) || r.length !== semua.filter((x) => x.status === st).length) salah.push(`status ${st}: ${r.length} (harusnya ${semua.filter((x) => x.status === st).length})`);
    }
    const k = semua[0]?.code;
    if (k && !(await daftar(request, h, { search: k })).rows.some((x) => x.code === k)) salah.push(`cari ${k} tidak ketemu`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] AHA-02 ${salah.join('; ') || 'semua filter benar'}`);
    catatTemuan({
      id: 'AHA-T02', judul: 'Filter daftar Aturan Harga tidak menyaring dengan benar',
      langkah: [LOGIN, `GET ${P}?type=… / status[]=… / search=…`], ekspektasi: 'Hanya baris yang sesuai filter; jumlah cocok',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] AHA-03 detail = daftar; has_pending_change cocok dengan isi pengajuan; riwayat urut terbaru dulu', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.code);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      for (const k of ['name', 'type', 'basis', 'priority', 'valid_from', 'valid_to', 'status', 'is_active', 'has_pending_change'])
        if (JSON.stringify(d[k]) !== JSON.stringify(r[k])) salah.push(`${r.code}.${k}: ${JSON.stringify(r[k])} ≠ ${JSON.stringify(d[k])}`);
      if (!!d.has_pending_change !== !!d.pending_change) salah.push(`${r.code}: has_pending_change ${d.has_pending_change} tetapi pending_change ${d.pending_change ? 'ada' : 'kosong'}`);
      const waktu = ((d.history ?? []) as any[]).map((x) => x.requested_at);
      if (waktu.join() !== [...waktu].sort().reverse().join()) salah.push(`${r.code}: riwayat tidak urut`);
      const menunggu = ((d.history ?? []) as any[]).filter((x) => x.status === 'pending').length;
      if (menunggu > 1) salah.push(`${r.code}: ${menunggu} pengajuan menunggu sekaligus`);
    }
    catatTemuan({
      id: 'AHA-T03', judul: 'Detail Aturan Harga tidak konsisten dengan daftar / status pengajuan',
      langkah: [LOGIN, `GET ${P}`, `GET ${P}/{kode} tiap aturan`], ekspektasi: 'Sama; pending_change ada ⇔ has_pending_change; maksimal 1 pengajuan menunggu',
      aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] AHA-04 data wajar: status cocok dengan tanggal; diskon 0–99,99%; prioritas 0–10', async ({ request }) => {
    const h = await authHdr(request);
    const hariIni = tgl(0);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      if (r.valid_to && r.valid_to < r.valid_from) salah.push(`${r.code}: berlaku sampai ${r.valid_to} < dari ${r.valid_from}`);
      if (!(r.priority >= 0 && r.priority <= 10)) salah.push(`${r.code}: prioritas ${r.priority}`);
      for (const l of r.lines ?? []) if (l.adj_type === 'discount' && l.value < 1 && !(l.value > 0 && l.value <= 0.9999)) salah.push(`${r.code}: diskon ${l.value}`);
      if (r.status === 'expired' && !(r.valid_to && r.valid_to < hariIni)) salah.push(`${r.code}: status Berakhir padahal berlaku sampai ${r.valid_to ?? '∞'}`);
      if (r.status === 'scheduled' && !(r.valid_from > hariIni)) salah.push(`${r.code}: status Terjadwal padahal mulai ${r.valid_from}`);
      if (r.status === 'active' && (r.valid_from > hariIni || (r.valid_to && r.valid_to < hariIni))) salah.push(`${r.code}: status Aktif di luar periode ${r.valid_from}–${r.valid_to}`);
    }
    console.log(`[INFO] AHA-04 ${salah.join(' | ') || 'semua wajar'}`);
    catatTemuan({
      id: 'AHA-T04', judul: 'Data Aturan Harga tidak wajar (status tidak cocok dengan tanggal / nilai di luar batas)',
      langkah: [LOGIN, `GET ${P}`, `Bandingkan status dengan tanggal hari ini (${hariIni})`],
      ekspektasi: 'Berakhir ⇔ sudah lewat; Terjadwal ⇔ belum mulai; diskon 0–99,99%; prioritas 0–10',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Negatif] AHA-05 tanpa token / token palsu: daftar, detail, ajukan, aksi → 401; tidak ada pengajuan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = aturanBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', P, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${P}/QA_AH_X1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', P, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${P}/action`, { headers: hh, data: { action: 'reject', codes: ['QA_AH_X1'], note: 'x' } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(8).fill(401));
    expect(await detail(request, h, String(isi.code)), 'tidak ada pengajuan').toBeNull();
    expect((await detail(request, h, 'QA_AH_X1'))?.status, 'QA_AH_X1 tetap Menunggu').toBe('pending');
  });

  test('[Negatif] AHA-06 akun pengaju menolak pengajuannya sendiri (maker-checker) → ditolak 4xx dengan alasan jelas, bukan "berhasil"', async ({ request }) => {
    const h = await authHdr(request);
    // QA_AH_12648 = sisa uji lama milik DEV_ASDP (akun automation). Kalau server malah menerima, sisa uji itu memang ingin ditolak.
    const KODE_LAMA = SISA_LAMA[0];
    const d0 = await detail(request, h, KODE_LAMA);
    test.skip(!d0 || d0.status !== 'pending', `${KODE_LAMA} tidak lagi Menunggu (${d0?.status ?? 'sudah dihapus'})`);
    const pengaju = d0.pending_change?.requested_by?.name ?? d0.history?.[0]?.requested_by?.name;
    const r = await aksi(request, h, 'reject', [KODE_LAMA], 'QA automation API - uji maker-checker');
    const d = await detail(request, h, KODE_LAMA);
    const dilewati = JSON.stringify(r.b?.result?.skipped ?? []);
    console.log(`[INFO] AHA-06 pengaju ${pengaju}; tolak sendiri → ${r.s} ${r.b?.message ?? ''}; done ${JSON.stringify(r.b?.result?.done ?? [])}; skipped ${dilewati}; status ${d?.status}`);
    expect(d?.status, 'maker-checker: pengajuan sendiri tidak boleh berubah').toBe('pending');
    catatTemuan({
      id: 'AHA-T06', judul: 'Aksi yang tidak dikerjakan (ditolak karena maker-checker) dijawab 200 "Data saved successfully"',
      langkah: [LOGIN + ' (akun pengaju)', `POST ${P}/action { action: reject, codes: [${KODE_LAMA}], note } — pengajuan milik akun sendiri`],
      ekspektasi: 'Ditolak 4xx (mis. 403/409) dengan pesan jelas "tidak bisa menyetujui/menolak pengajuan sendiri"; status tetap Menunggu',
      aktual: `${r.s} "${r.b?.message ?? ''}"; done ${JSON.stringify(r.b?.result?.done ?? [])}; skipped ${dilewati}; status ${d?.status}`,
      lolos: r.s >= 400 && r.s < 500,
    });
  });
});

/* =========================== B. VALIDASI SAAT MENGAJUKAN =========================== */
test.describe('Aturan Harga API — validasi ajukan', () => {
  test.skip(!BOLEH_UBAH, ALASAN_LEWAT);
  test.skip(BOLEH_UBAH, 'Akun pemeriksa belum disambungkan ke test (tolak/hapus harus memakai token akun pemeriksa) — sambungkan dulu sebelum dijalankan');

  test('[Positif] AHA-00 bersihkan sisa uji lama QA_AH_12648 & QA_AH_14620 (tolak → hapus) dan sisa QA_AH_API', async ({ request }) => {
    const h = await authHdr(request);
    for (const k of SISA_LAMA) {
      const d = await detail(request, h, k);
      console.log(`[INFO] AHA-00 ${k}: ${d ? `status ${d.status}, aktif ${d.is_active}` : 'sudah tidak ada'}`);
      if (d) expect(await buang(request, h, k), `${k} terhapus`).toBe(true);
    }
    expect(await bersihkan(request, h), 'tidak ada sisa QA_AH_API').toBe(0);
    expect((await detail(request, h, 'QA_AH_X1'))?.status, 'QA_AH_X1 tidak disentuh').toBe('pending');
  });

  test('[Negatif] AHA-10 ajukan kosong → 422 dengan 8 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', P, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['basis', 'code', 'components', 'lines', 'location_mode', 'name', 'priority', 'valid_from']);
  });

  test('[Negatif] AHA-11 kode huruf kecil / berspasi; prioritas 11 / -1; tanggal terbalik; tanggal lampau → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'AHA-T11', 'Kode aturan huruf kecil diterima (layar mengubah ke huruf besar)', aturanBaru({ code: `qa_ah_api${acak(4).toLowerCase()}` }));
    await harusDitolak(request, h, 'AHA-T11', 'Kode aturan berspasi / bertanda baca diterima', aturanBaru({ code: `${AW} ${acak(3)}-X` }));
    await harusDitolak(request, h, 'AHA-T11', 'Prioritas 11 (di luar 0–10) diterima', aturanBaru({ priority: 11 }));
    await harusDitolak(request, h, 'AHA-T11', 'Prioritas -1 diterima', aturanBaru({ priority: -1 }));
    await harusDitolak(request, h, 'AHA-T11', '"Berlaku sampai" sebelum "Berlaku dari" diterima', aturanBaru({ valid_from: '2027-01-25', valid_to: '2027-01-24' }));
    await harusDitolak(request, h, 'AHA-T11', '"Berangkat sampai" sebelum "Berangkat dari" diterima', aturanBaru({ depart_from: '2027-01-25', depart_to: '2027-01-24' }));
    await harusDitolak(request, h, 'AHA-T11', 'Aturan baru yang mulai berlaku KEMARIN diterima', aturanBaru({ valid_from: tgl(-1), valid_to: tgl(5) }));
  });

  test('[Negatif] AHA-12 diskon 0% / minus; markup sangat besar → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'AHA-T12', 'Diskon 0% diterima', aturanBaru({ lines: [{ adj_type: 'discount', value: 0 }] }));
    await harusDitolak(request, h, 'AHA-T12', 'Diskon minus (-5%) diterima', aturanBaru({ lines: [{ adj_type: 'discount', value: -0.05 }] }));
    await harusDitolak(request, h, 'AHA-T12', 'Diskon persen 100% atau lebih (value 0.99999 dibulatkan / 1.5) diterima', aturanBaru({ lines: [{ adj_type: 'discount', value: 0.999999 }] }));
    await harusDitolak(request, h, 'AHA-T12', 'Markup Rp 10.000.000.000.000.000 diterima', aturanBaru({ lines: [{ adj_type: 'markup', value: 1e16 }] }));
    await harusDitolak(request, h, 'AHA-T12', 'Jenis penyesuaian yang tidak dikenal diterima', aturanBaru({ lines: [{ adj_type: 'abc', value: 0.01 }] }));
  });

  test('[Negatif] AHA-13 per rute tanpa rute; per pelabuhan tanpa pelabuhan; tanpa komponen; komponen tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'AHA-T13', '"Per rute" tanpa rute diterima → diskon berlaku ke SEMUA rute (sama dengan AH-T03)', aturanBaru({ routes: [] }));
    await harusDitolak(request, h, 'AHA-T13', '"Per pelabuhan" tanpa pelabuhan diterima', aturanBaru({ location_mode: 'port', routes: [], ports: [] }));
    await harusDitolak(request, h, 'AHA-T13', 'Aturan tanpa komponen diterima', aturanBaru({ components: [] }));
    await harusDitolak(request, h, 'AHA-T13', 'Aturan dengan komponen yang tidak ada diterima', aturanBaru({ components: ['QA_TIDAK_ADA'] }));
    await harusDitolak(request, h, 'AHA-T13', 'Aturan dengan rute yang tidak ada diterima', aturanBaru({ routes: [999999] }));
  });

  test('[Negatif] AHA-14 diskon pada komponen yang TIDAK bisa didiskon (ASURANSI) → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'AHA-T14', 'Diskon dipasang pada komponen yang tidak bisa didiskon (ASURANSI, is_discountable false) diterima', aturanBaru({ components: ['ASURANSI'] }),
      'Ditolak 422 "komponen tidak bisa didiskon"');
  });

  test('[Negatif] AHA-15 acuan okupansi tanpa ambang / musim tanpa tanggal / acuan ngawur → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'AHA-T15', 'Acuan okupansi tanpa ambang (threshold) diterima', aturanBaru({ basis: 'occupancy', lines: [{ adj_type: 'discount', value: 0.01 }] }));
    await harusDitolak(request, h, 'AHA-T15', 'Acuan musim tanpa tanggal musim diterima', aturanBaru({ basis: 'season', lines: [{ adj_type: 'discount', value: 0.01 }] }));
    await harusDitolak(request, h, 'AHA-T15', 'Acuan yang tidak dikenal diterima', aturanBaru({ basis: 'abc' }));
  });

  test('[Edge] AHA-16 diskon desimal 12,5% (value 0.125) → diterima & tersimpan 12,5%', async ({ request }) => {
    const h = await authHdr(request);
    const isi = aturanBaru({ lines: [{ adj_type: 'discount', value: 0.125 }] });
    const r = await panggil(request, 'POST', P, { headers: h, data: isi });
    const d = await detail(request, h, String(isi.code));
    const nilai = d?.pending_change?.proposed?.lines?.[0]?.value ?? d?.lines?.[0]?.value;
    if (d) await buang(request, h, String(isi.code));
    catatTemuan({
      id: 'AHA-T16', judul: 'Diskon desimal 12,5% ditolak / tersimpan berubah lewat API (sama dengan AH-T04)',
      langkah: [LOGIN, `POST ${P} lines: [{ discount, value: 0.125 }]`], ekspektasi: 'Diterima; nilai tersimpan 0.125',
      aktual: `${r.s} ${r.b?.message ?? ''}; nilai ${nilai}`, lolos: r.s < 300 && Number(nilai) === 0.125,
    });
  });
});

/* =========================== C. SIKLUS PENGAJUAN (tanpa Setujui) =========================== */
test.describe('Aturan Harga API — ajukan → tolak → hapus', () => {
  test.skip(!BOLEH_UBAH, ALASAN_LEWAT);
  test.skip(BOLEH_UBAH, 'Akun pemeriksa belum disambungkan ke test (tolak/hapus harus memakai token akun pemeriksa) — sambungkan dulu sebelum dijalankan');

  test('[Positif] AHA-20 ajukan aturan uji (nonaktif) → status Menunggu, riwayat "Baru", angka tab Diskon +1', async ({ request }) => {
    const h = await authHdr(request);
    const awal = (await daftar(request, h)).counts;
    const isi = aturanBaru();
    const r = await panggil(request, 'POST', P, { headers: h, data: isi });
    expect(r.s, `ajukan diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    KODE = String(isi.code);
    csId = r.b?.result?.change_set_id ?? null;
    ok = true;
    const d = await detail(request, h, KODE);
    expect(d, 'aturan uji ada').not.toBeNull();
    expect(d.status).toBe('pending');
    expect(d.has_pending_change).toBe(true);
    expect(d.history?.[0]?.status).toBe('pending');
    expect(d.history?.[0]?.summary ?? '').toMatch(/Baru|New|Create/i);
    const akhir = (await daftar(request, h)).counts;
    expect(akhir.all, 'tab Semua +1').toBe(awal.all + 1);
    expect(akhir.discount, 'tab Diskon +1').toBe(awal.discount + 1);
  });

  test('[Negatif] AHA-21 ajukan perubahan lagi saat masih Menunggu → ditolak "masih punya pengajuan"; nama tidak berubah', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, KODE);
    const r = await panggil(request, 'POST', P, { headers: h, data: aturanBaru({ id: KODE, code: KODE, name: 'QA nama diubah saat menunggu' }) });
    const d = await detail(request, h, KODE);
    const nama = d?.pending_change?.proposed?.name ?? d?.name;
    catatTemuan({
      id: 'AHA-T21', judul: 'Aturan yang masih Menunggu persetujuan bisa diajukan ulang / ditimpa',
      langkah: [LOGIN, `POST ${P} (aturan ${KODE} baru diajukan)`, `POST ${P} { id: ${KODE}, name: "QA nama diubah saat menunggu" }`],
      ekspektasi: 'Ditolak 4xx "masih punya pengajuan"; nama pengajuan tetap', aktual: `${r.s} ${r.b?.message ?? ''}; nama pengajuan: ${nama}`,
      lolos: r.s >= 400 && r.s < 500 && nama === (d0?.pending_change?.proposed?.name ?? d0?.name),
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Negatif] AHA-22 tolak tanpa alasan → ditolak; status tetap Menunggu', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const r = await aksi(request, h, 'reject', [KODE], null);
    const d = await detail(request, h, KODE);
    catatTemuan({
      id: 'AHA-T22', judul: 'Pengajuan aturan harga bisa ditolak TANPA alasan lewat API (di layar alasan wajib)',
      langkah: [LOGIN, `POST ${P}/action { action: reject, codes: [${KODE}], note: null }`],
      ekspektasi: 'Ditolak 422 "alasan wajib diisi"; status tetap Menunggu', aktual: `${r.s} ${r.b?.message ?? ''}; status ${d?.status}`,
      lolos: r.s >= 400 && r.s < 500 && d?.status === 'pending',
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Negatif] AHA-24a hapus aturan yang masih Menunggu → ditolak (hapus hanya untuk yang Ditolak)', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, KODE);
    test.skip(d0?.status !== 'pending', `status sekarang ${d0?.status}`);
    const r = await aksi(request, h, 'delete', [KODE]);
    const d = await detail(request, h, KODE);
    catatTemuan({
      id: 'AHA-T24', judul: 'Aturan harga yang masih Menunggu persetujuan bisa dihapus lewat API',
      langkah: [LOGIN, `POST ${P}/action { action: delete, codes: [${KODE}] }`], ekspektasi: 'Ditolak 4xx; aturan tetap ada & Menunggu',
      aktual: `${r.s} ${r.b?.message ?? ''}; aturan ${d ? `masih ada (${d.status})` : 'TERHAPUS'}`, lolos: r.s >= 400 && r.s < 500 && !!d,
    });
    if (!d) ok = false;
  });

  test('[Positif] AHA-23 tolak dengan alasan → status Ditolak; alasan tercatat di riwayat; tidak pernah Aktif', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    if ((await detail(request, h, KODE))?.status === 'pending') {
      const r = await aksi(request, h, 'reject', [KODE]);
      expect(r.s, `tolak diterima: ${r.b?.message}`).toBeLessThan(300);
    }
    const d = await detail(request, h, KODE);
    expect(d.status).toBe('rejected');
    expect(d.has_pending_change).toBe(false);
    const h0 = (d.history ?? [])[0];
    expect(h0?.status).toBe('rejected');
    expect(h0?.note, 'alasan tercatat').toBe(CATATAN);
    // AHA-31: tidak pernah aktif
    expect(d.is_active, 'aturan uji tidak aktif').toBe(false);
    expect((d.history ?? []).some((x: any) => x.status === 'applied'), 'tidak ada pengajuan yang diterapkan').toBe(false);
  });

  test('[Negatif] AHA-24b aturan Ditolak: nonaktifkan / aktifkan / setujui → ditolak; status tetap Ditolak', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const act of ['deactivate', 'activate', 'approve']) {
      const r = await aksi(request, h, act, [KODE]);
      const d = await detail(request, h, KODE);
      hasil.push(`${act} → ${r.s} ${r.b?.message ?? ''} (status ${d?.status}, aktif ${d?.is_active})`);
      if (d && (d.status !== 'rejected' || d.is_active)) console.log(`[PERINGATAN] AHA-24b ${act} mengubah aturan uji: ${d.status}/${d.is_active}`);
    }
    const d = await detail(request, h, KODE);
    console.log(`[INFO] AHA-24b ${hasil.join(' | ')}`);
    catatTemuan({
      id: 'AHA-T24', judul: 'Aksi yang tidak sesuai keadaan diterima pada aturan Ditolak (nonaktifkan / aktifkan / setujui)',
      langkah: [LOGIN, `Aturan ${KODE} berstatus Ditolak`, `POST ${P}/action deactivate / activate / approve`],
      ekspektasi: 'Semua ditolak 4xx; status tetap Ditolak & tidak aktif', aktual: hasil.join(' | '),
      lolos: hasil.every((x) => / → 4\d\d /.test(x)) && d?.status === 'rejected' && d?.is_active === false,
    });
  });

  test('[Dampak] AHA-30 pengajuan & penolakan aturan tercatat di Riwayat Perubahan Tarif', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const items: any[] = (await panggil(request, 'GET', 'cms/tariff/rates/versions', { headers: h, params: { page: 1, limit: 30 }, diam: true })).b?.result?.items ?? [];
    const terkait = items.filter((x) => JSON.stringify(x).includes(KODE) || (csId !== null && x.id === csId) || /price|rule|aturan/i.test(String(x.source)));
    catatTemuan({
      id: 'AHA-T30', judul: 'Pengajuan / penolakan Aturan Harga tidak tercatat di Riwayat Perubahan Tarif',
      langkah: [LOGIN, `Ajukan aturan ${KODE} (change set ${csId}) lalu tolak`, 'GET cms/tariff/rates/versions (sumber halaman Riwayat Perubahan Tarif)'],
      ekspektasi: 'Ada entri riwayat (status Ditolak) untuk aturan uji — seperti yang diharapkan test layar AH-44',
      aktual: terkait.length ? `Ada ${terkait.length} entri` : `Tidak ada entri; 5 terbaru: ${items.slice(0, 5).map((x) => `#${x.id} ${x.source}`).join(', ')}`,
      lolos: terkait.length > 0,
    });
  });

  test('[Positif] AHA-25 hapus aturan Ditolak → hilang dari daftar; detail tidak ada; angka tab kembali', async ({ request }) => {
    test.skip(!ok, 'AHA-20 gagal');
    const h = await authHdr(request);
    const awal = (await daftar(request, h)).counts;
    const r = await aksi(request, h, 'delete', [KODE]);
    expect(r.s, `hapus diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, KODE), 'detail tidak ada').toBeNull();
    expect((await daftar(request, h, { search: KODE })).rows.some((x) => x.code === KODE), 'hilang dari daftar').toBe(false);
    expect((await daftar(request, h)).counts.all, 'tab Semua −1').toBe(awal.all - 1);
    expect(await bersihkan(request, h), 'tidak ada sisa QA_AH_API').toBe(0);
  });
});
