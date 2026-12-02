import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KEBERANGKATAN & ALOKASI  (TAMBAHAN, dibuat 2 Des 2026)
 * Melengkapi test API lama tests/capacity-*.spec.ts (daftar, detail, rumus, alokasi pax/kendaraan, cek kuota, transaksi).
 * File ini hanya berisi yang BELUM dicakup — dari kode halaman CMS (/capacity-departures):
 *   daftar   GET  cms/capacity/departures?route_id&date_from&date_to&schedule_id&mode&sales_mode&status[]&per_page
 *   detail   GET  cms/capacity/departures/{tanggal}/{jadwal}
 *   ubah     PUT  cms/capacity/departures/{tanggal}/{jadwal}  { operational_pct, vessel_code }   (null = kembali ke default)
 *   aksi     POST cms/capacity/departures/actions  { action: online|offline|activate|deactive, reason, items: [{ date, schedule_id }] }
 *   alokasi  PUT  …/allocations { resource: pax, cells: [{ channel_group, class_id, quota }] } | { resource: goods, targets: [{ category_id, target }] }
 *            POST …/allocations/reset { resource }
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Semua perubahan HANYA di keberangkatan uji khusus AMR-KPN 2 Mei 2027 jadwal 1 (sama dengan test lama),
 *    dan hanya bila belum ada penjualan/override. Keadaan awal dicatat, lalu di akhir DIKEMBALIKAN & dicek (KAA-99).
 *  - Keberangkatan lain hanya DIBACA.
 * ID: KAA-01..99, temuan KAA-T…
 */

const TGL = '2027-05-02';
const JADWAL = 1;
const RUTE = 1;
const D = `cms/capacity/departures/${TGL}/${JADWAL}`;
const L = 'cms/capacity/departures';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const ITEM = { date: TGL, schedule_id: JADWAL };

const detail = async (request: APIRequestContext, h: Hdr) => (await panggil(request, 'GET', D, { headers: h, diam: true })).b?.result;
const alokasi = async (request: APIRequestContext, h: Hdr, resource: string) =>
  (await panggil(request, 'GET', `${D}/allocations`, { headers: h, params: { resource }, diam: true })).b?.result;
const ubah = (request: APIRequestContext, h: Hdr, data: Record<string, unknown>) => panggil(request, 'PUT', D, { headers: h, data });
const aksi = (request: APIRequestContext, h: Hdr, action: string, reason?: string | null, items: unknown[] = [ITEM]) =>
  panggil(request, 'POST', `${L}/actions`, { headers: h, data: { action, ...(reason !== undefined ? { reason } : {}), items } });
const simpanAlokasi = (request: APIRequestContext, h: Hdr, data: Record<string, unknown>) => panggil(request, 'PUT', `${D}/allocations`, { headers: h, data });
const reset = (request: APIRequestContext, h: Hdr, resource: string) => panggil(request, 'POST', `${D}/allocations/reset`, { headers: h, data: { resource }, diam: true });
async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', L, { headers: h, params: { route_id: RUTE, date_from: TGL, date_to: '2027-05-31', per_page: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.rows ?? []) as any[] };
}
const ringkas = (d: any) => ({
  status: d?.status, aktif: d?.is_active, jual: d?.sales?.mode, alasan: d?.sales?.reason ?? null, kapal: `${d?.vessel?.code}/${d?.vessel?.source}`,
  pct: `${d?.capacity?.pct}/${d?.capacity?.pct_source}`, fisik: d?.capacity?.physical_pax, kuota: d?.capacity?.pax_quota, override: d?.has_overrides,
});
const kuotaKelas = (al: any, id: number) => (al?.classes ?? []).find((c: any) => c.id === id)?.quota;
const sel = (al: any, grup: string, id: number) => (al?.rows ?? []).find((r: any) => r.channel_group === grup)?.cells?.find((c: any) => c.class_id === id);

let awal: any = null;
let aman = false;
let alasanTidakAman = 'keadaan awal belum dicek';

test.describe.configure({ mode: 'serial' });

/** Kembalikan keberangkatan uji ke keadaan default (alokasi di-reset, % & kapal default, aktif + online). */
async function pulihkan(request: APIRequestContext, h: Hdr) {
  for (const r of ['pax', 'vehicle', 'goods']) await reset(request, h, r);
  await panggil(request, 'PUT', D, { headers: h, data: { operational_pct: null, vessel_code: null }, diam: true });
  const d = await detail(request, h);
  if (!d?.is_active) await panggil(request, 'POST', `${L}/actions`, { headers: h, data: { action: 'activate', items: [ITEM] }, diam: true });
  if ((await detail(request, h))?.sales?.mode !== 'online') await panggil(request, 'POST', `${L}/actions`, { headers: h, data: { action: 'online', items: [ITEM] }, diam: true });
}

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  const d = await detail(request, h);
  awal = ringkas(d);
  const masalah: string[] = [];
  if (d?.key !== `${TGL}|${JADWAL}`) masalah.push(`keberangkatan uji tidak ditemukan (${d?.key})`);
  if ((d?.summary?.pax?.sold ?? 0) > 0 || (d?.summary?.pax?.held ?? 0) > 0 || (d?.summary?.vehicle?.sold_sup ?? 0) > 0) masalah.push('sudah ada penjualan');
  if (d?.has_overrides) masalah.push('masih ada override (sisa test lain?)');
  if (d?.pending_approval) masalah.push('ada pengajuan menunggu');
  if (!d?.is_active || d?.sales?.mode !== 'online') masalah.push(`status awal ${d?.is_active ? 'aktif' : 'nonaktif'}/${d?.sales?.mode}`);
  aman = masalah.length === 0;
  alasanTidakAman = masalah.join(', ');
  console.log(`[INFO] keberangkatan uji ${TGL}|${JADWAL}: ${JSON.stringify(awal)} → ${aman ? 'aman dipakai' : 'TIDAK AMAN: ' + alasanTidakAman}`);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH || !aman) return;
  const h = await authHdr(request);
  await pulihkan(request, h);
  const akhir = ringkas(await detail(request, h));
  if (JSON.stringify(akhir) !== JSON.stringify(awal)) console.log(`[PERINGATAN] keberangkatan uji belum kembali: awal ${JSON.stringify(awal)} → akhir ${JSON.stringify(akhir)}`);
});

/* =========================== A. BACA =========================== */
test.describe('Keberangkatan API — baca', () => {
  test('[Positif] KAA-01 filter jadwal / mode / penjualan / status → hanya baris yang sesuai', async ({ request }) => {
    const h = await authHdr(request);
    const SEMINGGU = { date_to: '2027-05-04' }; // ±15 keberangkatan per hari → 3 hari muat dalam 1 halaman
    const j = await daftar(request, h, SEMINGGU);
    const semua = j.rows;
    expect(semua.length, 'rute AMR-KPN 2–4 Mei 2027 punya keberangkatan').toBeGreaterThan(0);
    expect(j.b?.result?.pagination?.total, 'semua data muat dalam satu halaman (pembanding tidak terpotong)').toBe(semua.length);
    const salah: string[] = [];
    const cek = async (nama: string, params: Record<string, string | number>, cocok: (r: any) => boolean) => {
      const r = (await daftar(request, h, { ...SEMINGGU, ...params })).rows;
      const harap = semua.filter(cocok).length;
      if (r.some((x) => !cocok(x)) || r.length !== harap) salah.push(`${nama}: ${r.length} baris (harusnya ${harap})`);
    };
    await cek(`jadwal ${JADWAL}`, { schedule_id: JADWAL }, (x) => x.schedule.id === JADWAL);
    for (const m of [...new Set(semua.map((x) => x.vessel?.mode))]) await cek(`mode ${m}`, { mode: m }, (x) => x.vessel?.mode === m);
    for (const s of ['online', 'offline']) await cek(`penjualan ${s}`, { sales_mode: s }, (x) => x.sales?.mode === s);
    for (const st of [...new Set(semua.map((x) => x.status))]) await cek(`status ${st}`, { 'status[]': st }, (x) => x.status === st);
    console.log(`[INFO] KAA-01 ${semua.length} keberangkatan; ${salah.join('; ') || 'semua filter benar'}`);
    catatTemuan({
      id: 'KAA-T01', judul: 'Filter daftar Keberangkatan tidak menyaring dengan benar',
      langkah: [LOGIN, `GET ${L}?route_id=${RUTE}&date_from=${TGL}&date_to=2027-05-04 + schedule_id / mode / sales_mode / status[]`],
      ekspektasi: 'Hanya baris yang sesuai filter; jumlah cocok', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Negatif] KAA-02 rute tidak ada / rute huruf / tanggal terbalik → 4xx rapi atau ditukar, bukan error server', async ({ request }) => {
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const [nama, params] of [
      ['rute tidak ada', { route_id: 999999 }],
      ['rute huruf', { route_id: 'abc' }],
      ['tanggal terbalik', { date_from: '2027-05-31', date_to: TGL }],
    ] as const) {
      const r = await daftar(request, h, params as any);
      hasil.push(`${nama} → ${r.s}${r.s === 200 ? ` (${r.rows.length} baris)` : ` ${r.b?.message ?? ''}`}`);
    }
    console.log(`[INFO] KAA-02 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
    const terbalik = await daftar(request, h, { date_from: '2027-05-31', date_to: TGL });
    const normal = await daftar(request, h);
    catatTemuan({
      id: 'KAA-T02', judul: 'Rentang tanggal terbalik di API daftar Keberangkatan diam-diam menghasilkan 0 data (sama dengan KA-T03)',
      langkah: [LOGIN, `GET ${L}?route_id=${RUTE}&date_from=2027-05-31&date_to=${TGL}`],
      ekspektasi: 'Ditolak 422 "tanggal akhir harus setelah tanggal awal", ATAU ditukar otomatis (hasil = rentang normal)',
      aktual: `${terbalik.s}; ${terbalik.rows.length} baris (rentang normal ${normal.rows.length} baris)`,
      lolos: terbalik.s === 422 || (terbalik.s === 200 && terbalik.rows.length === normal.rows.length),
    });
  });

  test('[Positif] KAA-03 kapasitas fisik = min(SKKP − ABK, pelampung); kuota = bulat(fisik × %)', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    let n = 0;
    for (const r of (await daftar(request, h, { per_page: 30 })).rows.slice(0, 30)) {
      const d = (await panggil(request, 'GET', `${L}/${r.date}/${r.schedule.id}`, { headers: h, diam: true })).b?.result;
      const c = d?.capacity, f = c?.safety_formula;
      if (!f) continue;
      n++;
      const harap = Math.max(0, Math.min(f.skkp - f.crew, f.lifejacket));
      if (c.physical_pax !== harap) salah.push(`${r.key}: fisik ${c.physical_pax} ≠ min(${f.skkp}−${f.crew}, ${f.lifejacket}) = ${harap}`);
      if (c.pax_quota !== Math.round((c.physical_pax * c.pct) / 100)) salah.push(`${r.key}: kuota ${c.pax_quota} ≠ bulat(${c.physical_pax} × ${c.pct}%)`);
    }
    console.log(`[INFO] KAA-03 diperiksa ${n} keberangkatan; salah ${salah.length}`);
    catatTemuan({
      id: 'KAA-T03', judul: 'Kapasitas fisik / kuota keberangkatan tidak sesuai rumus yang ditampilkan di layar',
      langkah: [LOGIN, `GET ${L}/{tanggal}/{jadwal} (rute AMR-KPN Mei 2027)`, 'Bandingkan capacity.physical_pax dengan safety_formula'],
      ekspektasi: 'fisik = min(SKKP − ABK, pelampung); kuota = bulat(fisik × % operasional)', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] KAA-04 nama kelas di tabel alokasi penumpang unik (tidak ada kelas kembar)', async ({ request }) => {
    const h = await authHdr(request);
    const kelas: any[] = (await alokasi(request, h, 'pax'))?.classes ?? [];
    const nama = kelas.map((c) => c.name);
    const kembar = [...new Set(nama.filter((x, i) => nama.indexOf(x) !== i))];
    catatTemuan({
      id: 'KAA-T04', judul: 'Tabel alokasi penumpang berisi nama kelas kembar (sama dengan KA-T05)',
      langkah: [LOGIN, `GET ${D}/allocations?resource=pax`], ekspektasi: 'Nama kelas unik — petugas bisa membedakan kelas',
      aktual: kembar.map((k) => `"${k}": ${kelas.filter((c) => c.name === k).map((c) => c.code).join(' & ')}`).join(' | '), lolos: kembar.length === 0,
    });
  });

  test('[Negatif] KAA-05 keberangkatan tidak ada → 404 dengan pesan manusia (bukan kunci terjemahan)', async ({ request }) => {
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const [m, u, data] of [['GET', `${L}/${TGL}/999999999`, undefined], ['PUT', `${L}/${TGL}/999999999`, { operational_pct: 50 }]] as const) {
      const r = await panggil(request, m, u, { headers: h, data });
      hasil.push(`${m} → ${r.s} "${r.b?.message ?? ''}"`);
    }
    console.log(`[INFO] KAA-05 ${hasil.join(' | ')}`);
    expect(hasil.every((x) => / → 404 /.test(x)), hasil.join(' | ')).toBe(true);
    catatTemuan({
      id: 'KAA-T05', judul: 'Pesan "tidak ditemukan" di API Keberangkatan berupa kunci terjemahan mentah ("messages.not_found")',
      langkah: [LOGIN, `GET / PUT ${L}/${TGL}/999999999`], ekspektasi: 'Pesan yang bisa dibaca manusia, mis. "Keberangkatan tidak ditemukan"',
      aktual: hasil.join(' | '), lolos: !hasil.some((x) => /messages\.\w+/.test(x)),
    });
  });

  test('[Negatif] KAA-06 tanpa token / token palsu: ubah keberangkatan & aksi status → 401; keberangkatan tidak berubah', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const sebelum = ringkas(await detail(request, h));
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'PUT', D, { headers: hh, data: { operational_pct: 50 } })).s);
      hasil.push((await panggil(request, 'POST', `${L}/actions`, { headers: hh, data: { action: 'offline', items: [ITEM] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual([401, 401, 401, 401]);
    expect(ringkas(await detail(request, h)), 'keberangkatan uji tidak berubah').toEqual(sebelum);
  });
});

/* =========================== B. UBAH KAPASITAS & KAPAL =========================== */
test.describe('Keberangkatan API — kapasitas & kapal', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KAA-10 kapasitas 0 / 101 / -1 / "abc" / 3 desimal → ditolak; keberangkatan tidak berubah', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const v of [0, 101, -1, 'abc', 50.555]) {
      const r = await ubah(request, h, { operational_pct: v });
      const d = await detail(request, h);
      hasil.push(`${JSON.stringify(v)} → ${r.s}; % ${d.capacity.pct}/${d.capacity.pct_source}`);
      if (d.capacity.pct_source !== awal.pct.split('/')[1]) await ubah(request, h, { operational_pct: null });
    }
    console.log(`[INFO] KAA-10 ${hasil.join(' | ')}`);
    catatTemuan({
      id: 'KAA-T10', judul: 'Kapasitas operasional di luar 1–100% / bukan angka / 3 desimal diterima server',
      langkah: [LOGIN, `PUT ${D} { operational_pct: 0 | 101 | -1 | "abc" | 50.555 }`],
      ekspektasi: 'Semua ditolak 422; kapasitas tetap', aktual: hasil.join(' | '), lolos: hasil.every((x) => / → 422;/.test(x)),
    });
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
  });

  test('[Edge] KAA-11 kapasitas 1% dan 100% → diterima; kuota = bulat(fisik × %)', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    try {
      for (const v of [1, 100]) {
        const r = await ubah(request, h, { operational_pct: v });
        expect(r.s, `${v}% diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
        const c = (await detail(request, h)).capacity;
        expect([c.pct, c.pct_source]).toEqual([v, 'departure']);
        expect(c.pax_quota, `kuota ${v}%`).toBe(Math.round((c.physical_pax * v) / 100));
      }
    } finally { await ubah(request, h, { operational_pct: null }); }
  });

  test('[Positif] KAA-12 kapasitas 50% → kuota, ringkasan & daftar ikut berubah; dikosongkan → kembali ke % global', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    try {
      const r = await ubah(request, h, { operational_pct: 50 });
      expect(r.s, `diterima: ${r.b?.message}`).toBeLessThan(300);
      const d = await detail(request, h);
      const harap = Math.round(d.capacity.physical_pax * 0.5);
      expect(d.capacity.pax_quota).toBe(harap);
      expect(d.summary.quota.total, 'ringkasan kuota').toBe(harap);
      const al = await alokasi(request, h, 'pax');
      expect((al.classes as any[]).reduce((s, c) => s + c.quota, 0), 'jumlah kuota semua kelas = kuota').toBe(harap);
      const baris = (await daftar(request, h, { schedule_id: JADWAL })).rows.find((x) => x.date === TGL);
      expect(baris?.quota?.total, 'kuota di daftar').toBe(harap);
    } finally {
      const n = await ubah(request, h, { operational_pct: null });
      const c = (await detail(request, h)).capacity;
      catatTemuan({
        id: 'KAA-T12', judul: 'Kapasitas % keberangkatan tidak bisa dikembalikan ke nilai global (operational_pct null)',
        langkah: [LOGIN, `PUT ${D} { operational_pct: 50 }`, `PUT ${D} { operational_pct: null }`],
        ekspektasi: `Kembali ke ${awal.pct}`, aktual: `${n.s} ${n.b?.message ?? ''}; sekarang ${c.pct}/${c.pct_source}`,
        lolos: `${c.pct}/${c.pct_source}` === awal.pct,
      });
    }
  });

  test('[Negatif] KAA-13 kapal tidak ada / kapal NONAKTIF → ditolak; kapal tetap default', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const nonaktif = ((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': 'inactive' }, diam: true })).b?.result?.content?.[0]?.rows ?? [])[0];
    const kasus: [string, string][] = [['kapal tidak ada', 'QA-TIDAK-ADA']];
    if (nonaktif) kasus.push([`kapal nonaktif ${nonaktif.vehicle_code}`, nonaktif.vehicle_code]);
    const hasil: string[] = [];
    for (const [nama, kode] of kasus) {
      const r = await ubah(request, h, { vessel_code: kode });
      const d = await detail(request, h);
      hasil.push(`${nama} → ${r.s}; kapal ${d.vessel.code}/${d.vessel.source}`);
      if (d.vessel.source !== 'default') await ubah(request, h, { vessel_code: null });
    }
    console.log(`[INFO] KAA-13 ${hasil.join(' | ')}`);
    catatTemuan({
      id: 'KAA-T13', judul: 'Kapal yang tidak ada / NONAKTIF bisa dipasang ke keberangkatan lewat API (layar hanya menawarkan kapal aktif)',
      langkah: [LOGIN, `PUT ${D} { vessel_code: "QA-TIDAK-ADA" }`, `PUT ${D} { vessel_code: "<kapal nonaktif>" }`],
      ekspektasi: 'Ditolak 422; kapal tetap default', aktual: hasil.join(' | '), lolos: hasil.every((x) => / → 422;.*\/default$/.test(x)),
    });
  });

  test('[Positif] KAA-14/15 ganti kapal aktif lain → fisik/kuota berubah; kapal default dikirim → tetap "default"; dikosongkan → kembali', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const d0 = await detail(request, h);
    const aktif: any[] = (await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': 'active' }, diam: true })).b?.result?.content?.[0]?.rows ?? [];
    const lain = aktif.find((v) => v.vehicle_code !== d0.vessel.default_code && !v.skkp_expired);
    test.skip(!lain, 'tidak ada kapal aktif lain');
    try {
      const r = await ubah(request, h, { vessel_code: lain.vehicle_code });
      expect(r.s, `ganti kapal diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
      const d = await detail(request, h);
      expect(d.vessel.code).toBe(lain.vehicle_code);
      expect(d.vessel.source, 'sumber kapal bukan default (server memakai "daily")').not.toBe('default');
      const f = d.capacity.safety_formula;
      expect(d.capacity.physical_pax, 'fisik ikut kapal baru').toBe(Math.max(0, Math.min(f.skkp - f.crew, f.lifejacket)));
      expect(f.crew, 'ABK = data master kapal baru').toBe(lain.crew_count);
      expect(f.lifejacket, 'pelampung = data master kapal baru').toBe(lain.lifejacket_count);
      const al = await alokasi(request, h, 'pax');
      catatTemuan({
        id: 'KAA-T14', judul: 'Setelah ganti kapal, jumlah kuota semua kelas di Alokasi ≠ Total kuota (sama dengan KA-K11)',
        langkah: [LOGIN, `PUT ${D} { vessel_code: ${lain.vehicle_code} }`, `GET ${D}/allocations?resource=pax`],
        ekspektasi: `Σ kuota kelas = ${d.capacity.pax_quota}`, aktual: `Σ kuota kelas = ${(al.classes as any[]).reduce((s, c) => s + c.quota, 0)}`,
        lolos: (al.classes as any[]).reduce((s, c) => s + c.quota, 0) === d.capacity.pax_quota,
      });
      // KAA-15: kapal default dikirim sebagai pengganti
      const r2 = await ubah(request, h, { vessel_code: d0.vessel.default_code });
      const d2 = await detail(request, h);
      catatTemuan({
        id: 'KAA-T15', judul: 'Memilih kapal default jadwal sebagai "kapal pengganti" tercatat sebagai override',
        langkah: [LOGIN, `PUT ${D} { vessel_code: ${d0.vessel.default_code} } (= kapal default jadwal)`],
        ekspektasi: 'Kapal kembali berstatus "default" (bukan override) — sama seperti "Pakai kapal default jadwal"',
        aktual: `${r2.s}; kapal ${d2.vessel.code}/${d2.vessel.source}`, lolos: d2.vessel.code === d0.vessel.default_code && d2.vessel.source === 'default',
      });
    } finally {
      await ubah(request, h, { vessel_code: null });
      const d = await detail(request, h);
      expect(`${d.vessel.code}/${d.vessel.source}`, 'kapal kembali default').toBe(awal.kapal);
      expect(d.capacity.physical_pax, 'fisik kembali').toBe(awal.fisik);
    }
  });

  test('[Negatif] KAA-16 ganti ke kapal lebih kecil saat Mitra tersimpan > kuota kapal baru → ditolak', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const al0 = await alokasi(request, h, 'pax');
    const kelas = [...(al0.classes as any[])].sort((a, b) => b.quota - a.quota)[0];
    const aktif: any[] = (await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': 'active' }, diam: true })).b?.result?.content?.[0]?.rows ?? [];
    const d0 = await detail(request, h);
    const kecil = aktif.filter((v) => v.vehicle_code !== d0.vessel.default_code && !v.skkp_expired && Math.min(v.lifejacket_count, (v.passenger_capacity?.total ?? 999)) < d0.capacity.physical_pax / 3)
      .sort((a, b) => a.lifejacket_count - b.lifejacket_count)[0];
    test.skip(!kecil, 'tidak ada kapal aktif yang jauh lebih kecil');
    try {
      const m = await simpanAlokasi(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', class_id: kelas.id, quota: kelas.quota }] });
      expect(m.s, `Mitra ${kelas.quota} di ${kelas.code} tersimpan: ${m.b?.message}`).toBeLessThan(300);
      const r = await ubah(request, h, { vessel_code: kecil.vehicle_code });
      const d = await detail(request, h);
      const al = await alokasi(request, h, 'pax');
      const mitra = sel(al, 'mitra', kelas.id)?.quota;
      const kuota = kuotaKelas(al, kelas.id);
      console.log(`[INFO] KAA-16 ganti ke ${kecil.vehicle_code} → ${r.s} ${r.b?.message ?? ''}; kapal ${d.vessel.code}; Mitra ${kelas.code} ${mitra} vs kuota kelas ${kuota}`);
      catatTemuan({
        id: 'KAA-T16', judul: 'Kapal bisa diganti ke kapal lebih kecil walau alokasi Mitra tersimpan melebihi kuota kapal baru (sama dengan KA-K14)',
        langkah: [LOGIN, `PUT ${D}/allocations Mitra ${kelas.code} = ${kelas.quota} (penuh)`, `PUT ${D} { vessel_code: ${kecil.vehicle_code} } (kapal lebih kecil)`],
        ekspektasi: 'Ditolak 4xx "alokasi melebihi kuota kapal baru", ATAU alokasi Mitra ikut disesuaikan ≤ kuota kelas',
        aktual: `${r.s} ${r.b?.message ?? ''}; kapal ${d.vessel.code}/${d.vessel.source}; Mitra ${mitra} vs kuota kelas ${kuota}`,
        lolos: (r.s >= 400 && r.s < 500 && d.vessel.source === 'default') || (mitra ?? 0) <= (kuota ?? 0),
      });
      expect(r.s).toBeLessThan(500);
    } finally {
      await ubah(request, h, { vessel_code: null });
      await reset(request, h, 'pax');
    }
  });
});

/* =========================== C. AKSI STATUS =========================== */
test.describe('Keberangkatan API — aksi status', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KAA-20 nonaktifkan tanpa alasan / alasan spasi saja → ditolak; tetap aktif', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const [nama, alasan] of [['tanpa alasan', undefined], ['alasan null', null], ['alasan spasi', '   ']] as const) {
      const r = await aksi(request, h, 'deactive', alasan as any);
      const d = await detail(request, h);
      hasil.push(`${nama} → ${r.s}; aktif ${d.is_active}`);
      if (!d.is_active) await aksi(request, h, 'activate');
    }
    console.log(`[INFO] KAA-20 ${hasil.join(' | ')}`);
    catatTemuan({
      id: 'KAA-T20', judul: 'Keberangkatan bisa dinonaktifkan TANPA alasan lewat API (di layar alasan wajib)',
      langkah: [LOGIN, `POST ${L}/actions { action: deactive, items: [${TGL} jadwal ${JADWAL}] } tanpa alasan / alasan "   "`],
      ekspektasi: 'Ditolak 422 "alasan wajib diisi"; tetap aktif', aktual: hasil.join(' | '), lolos: hasil.every((x) => / → 422; aktif true/.test(x)),
    });
    if ((await detail(request, h)).sales.mode !== 'online') await aksi(request, h, 'online');
  });

  test('[Positif] KAA-21 nonaktifkan dengan alasan → nonaktif, otomatis Offline, alasan tersimpan; aktifkan → aktif lagi', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const alasan = 'QA automation API - uji nonaktif';
    try {
      const r = await aksi(request, h, 'deactive', alasan);
      expect(r.s, `nonaktif diterima: ${r.b?.message}`).toBeLessThan(300);
      const d = await detail(request, h);
      expect(d.is_active, 'nonaktif').toBe(false);
      expect(d.sales.mode, 'otomatis Offline').toBe('offline');
      expect(JSON.stringify(d), 'alasan tersimpan').toContain(alasan);
      const baris = (await daftar(request, h, { schedule_id: JADWAL })).rows.find((x) => x.date === TGL);
      expect(baris?.is_active, 'daftar ikut nonaktif').toBe(false);
      const a = await aksi(request, h, 'activate');
      expect(a.s, `aktifkan diterima: ${a.b?.message}`).toBeLessThan(300);
      expect((await detail(request, h)).is_active, 'aktif lagi').toBe(true);
    } finally {
      await pulihkan(request, h);
    }
  });

  test('[Positif] KAA-22 Set Offline tanpa alasan → Offline; Set Online → Online', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    try {
      const r = await aksi(request, h, 'offline');
      expect(r.s, `offline diterima: ${r.b?.message}`).toBeLessThan(300);
      expect((await detail(request, h)).sales.mode).toBe('offline');
      expect((await daftar(request, h, { sales_mode: 'offline', schedule_id: JADWAL })).rows.some((x) => x.date === TGL), 'muncul di filter Offline').toBe(true);
      const o = await aksi(request, h, 'online');
      expect(o.s).toBeLessThan(300);
      expect((await detail(request, h)).sales.mode).toBe('online');
    } finally {
      await pulihkan(request, h);
    }
  });

  test('[Edge] KAA-23 Offline → Nonaktifkan → Aktifkan: penjualan kembali Offline? [perlu konfirmasi]', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    try {
      await aksi(request, h, 'offline');
      await aksi(request, h, 'deactive', 'QA automation API - uji urutan status');
      await aksi(request, h, 'activate');
      const d = await detail(request, h);
      console.log(`[INFO] KAA-23 setelah aktifkan: penjualan ${d.sales.mode}`);
      catatTemuan({
        id: 'KAA-T23', judul: 'Setelah Offline → Nonaktifkan → Aktifkan, penjualan berubah jadi Online [perlu konfirmasi] (sama dengan KA-U04)',
        langkah: [LOGIN, `POST ${L}/actions offline`, 'deactive (dengan alasan)', 'activate'],
        ekspektasi: 'Penjualan kembali ke keadaan sebelum dinonaktifkan (Offline) — perlu konfirmasi PM', aktual: `penjualan ${d.sales.mode}`,
        lolos: d.sales.mode === 'offline',
      });
    } finally {
      await pulihkan(request, h);
    }
  });

  test('[Negatif] KAA-24 aksi ngawur / item kosong / tanggal salah → 4xx; 1 item ada + 1 tidak ada → hasil jelas', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const [nama, data] of [
      ['aksi ngawur', { action: 'hapus', items: [ITEM] }],
      ['item kosong', { action: 'online', items: [] }],
      ['tanggal salah', { action: 'online', items: [{ date: 'bukan-tanggal', schedule_id: JADWAL }] }],
      ['jadwal huruf', { action: 'online', items: [{ date: TGL, schedule_id: 'abc' }] }],
    ] as const) {
      const r = await panggil(request, 'POST', `${L}/actions`, { headers: h, data });
      hasil.push(`${nama} → ${r.s}`);
    }
    const campur = await aksi(request, h, 'online', undefined, [ITEM, { date: TGL, schedule_id: 999999999 }]);
    hasil.push(`1 ada + 1 tidak ada → ${campur.s} "${campur.b?.message ?? ''}" ${JSON.stringify(campur.b?.result ?? campur.b?.errors ?? {}).slice(0, 160)}`);
    console.log(`[INFO] KAA-24 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
    catatTemuan({
      id: 'KAA-T24', judul: 'Aksi status massal dengan isi salah diterima / hasil per keberangkatan tidak jelas',
      langkah: [LOGIN, `POST ${L}/actions dengan aksi ngawur / items kosong / tanggal salah / jadwal huruf / 1 jadwal tidak ada`],
      ekspektasi: 'Empat pertama ditolak 422; campuran → ditolak 4xx atau jawaban menyebut keberangkatan yang gagal',
      aktual: hasil.join(' | '),
      lolos: hasil.slice(0, 4).every((x) => / → 422$/.test(x)) && (campur.s >= 400 || /999999999|skip|fail|gagal/i.test(JSON.stringify(campur.b ?? {}))),
    });
    expect((await detail(request, h)).sales.mode, 'keberangkatan uji tetap online').toBe('online');
  });
});

/* =========================== D. TARGET BARANG & KORPORASI =========================== */
test.describe('Keberangkatan API — target barang & Mitra + Korporasi', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  const target = async (request: APIRequestContext, h: Hdr, id: number) => (((await alokasi(request, h, 'goods'))?.rows ?? []) as any[]).find((r) => r.category_id === id);

  test('[Negatif/Edge] KAA-30 target barang: -5 ditolak; 0 dan 1 tersimpan apa adanya; sangat besar ditolak rapi (bukan 500)', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const kat = (((await alokasi(request, h, 'goods'))?.rows ?? []) as any[]).find((r) => r.code === 'HK') ?? (await alokasi(request, h, 'goods')).rows[0];
    const hasil: string[] = [];
    try {
      for (const v of [-5, 0, 1, 10_000_000_000_000]) {
        const r = await simpanAlokasi(request, h, { resource: 'goods', targets: [{ category_id: kat.category_id, target: v }] });
        const t = await target(request, h, kat.category_id);
        hasil.push(`${v} → ${r.s}; tersimpan ${t?.target}`);
        await reset(request, h, 'goods');
      }
    } finally { await reset(request, h, 'goods'); }
    console.log(`[INFO] KAA-30 ${kat.code}: ${hasil.join(' | ')}`);
    const [neg, nol, satu, besar] = hasil;
    catatTemuan({ id: 'KAA-T30', judul: 'Target barang negatif diterima / tersimpan negatif', langkah: [LOGIN, `PUT ${D}/allocations { resource: goods, targets: [{ ${kat.code}, target: -5 }] }`],
      ekspektasi: 'Ditolak 422; target tetap kosong', aktual: neg, lolos: / → 422; tersimpan null$/.test(neg) });
    catatTemuan({ id: 'KAA-T30', judul: 'Target barang 0 / 1 tidak tersimpan apa adanya (0 dianggap kosong?)', langkah: [LOGIN, `PUT ${D}/allocations target 0, lalu 1`],
      ekspektasi: 'Tersimpan 0 dan 1', aktual: `${nol} | ${satu}`, lolos: /tersimpan 0$/.test(nol) && /tersimpan 1$/.test(satu) });
    catatTemuan({ id: 'KAA-T30', judul: 'Target barang sangat besar membuat server error (sama dengan KBR-T02)', langkah: [LOGIN, `PUT ${D}/allocations target 10.000.000.000.000`],
      ekspektasi: 'Ditolak 422 dengan pesan batas (bukan 500)', aktual: besar, lolos: / → 4\d\d;/.test(besar) });
  });

  test('[Negatif] KAA-31 target untuk kategori CURAH (tidak dibatasi) → ditolak', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const rows: any[] = (await alokasi(request, h, 'goods'))?.rows ?? [];
    const curah = rows.find((r) => r.status === 'bulk_loss') ?? rows.find((r) => /curah/i.test(r.name));
    test.skip(!curah, 'tidak ada kategori curah');
    try {
      const r = await simpanAlokasi(request, h, { resource: 'goods', targets: [{ category_id: curah.category_id, target: 10 }] });
      const t = await target(request, h, curah.category_id);
      catatTemuan({
        id: 'KAA-T31', judul: `Target bisa dipasang untuk kategori curah "${curah.name}" (status ${curah.status}) lewat API`,
        langkah: [LOGIN, `PUT ${D}/allocations { resource: goods, targets: [{ category_id: ${curah.category_id}, target: 10 }] }`],
        ekspektasi: curah.status === 'bulk_loss' ? 'Ditolak 422 — kategori curah tidak dibatasi target' : 'Ditolak 422 — curah seharusnya tidak dibatasi [perlu konfirmasi, lihat KBR-T01]',
        aktual: `${r.s} ${r.b?.message ?? ''}; tersimpan ${t?.target}; status ${t?.status}`, lolos: r.s >= 400 && r.s < 500,
      });
      expect(r.s).toBeLessThan(500);
    } finally { await reset(request, h, 'goods'); }
  });

  test('[Edge] KAA-32 simpan target kategori A, lalu simpan kategori B saja → target A tetap?', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const rows: any[] = ((await alokasi(request, h, 'goods'))?.rows ?? []).filter((r: any) => r.status !== 'bulk_loss');
    test.skip(rows.length < 2, 'butuh 2 kategori');
    const [a, b] = rows;
    try {
      expect((await simpanAlokasi(request, h, { resource: 'goods', targets: [{ category_id: a.category_id, target: 10 }] })).s).toBeLessThan(300);
      expect((await simpanAlokasi(request, h, { resource: 'goods', targets: [{ category_id: b.category_id, target: 5 }] })).s).toBeLessThan(300);
      const ta = (await target(request, h, a.category_id))?.target;
      const tb = (await target(request, h, b.category_id))?.target;
      console.log(`[INFO] KAA-32 ${a.code} ${ta}, ${b.code} ${tb}`);
      catatTemuan({
        id: 'KAA-T32', judul: 'Simpan target barang berikutnya menghapus target yang sudah tersimpan (sama dengan KBR-T03)',
        langkah: [LOGIN, `PUT ${D}/allocations targets [${a.code} = 10]`, `PUT ${D}/allocations targets [${b.code} = 5] (hanya yang diubah, seperti layar)`],
        ekspektasi: `${a.code} tetap 10, ${b.code} = 5 — layar hanya mengirim kategori yang diubah`, aktual: `${a.code} = ${ta}, ${b.code} = ${tb}`,
        lolos: ta === 10 && tb === 5,
      });
    } finally { await reset(request, h, 'goods'); }
  });

  test('[Negatif] KAA-40 Mitra + Korporasi MELEBIHI kuota kelas (tepat +1) dalam sekali kirim → ditolak', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const al = await alokasi(request, h, 'pax');
    const k = [...(al.classes as any[])].sort((a, b) => b.quota - a.quota)[0];
    try {
      const mitra = Math.floor(k.quota / 2);
      const r = await simpanAlokasi(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', class_id: k.id, quota: mitra }, { channel_group: 'korporasi', class_id: k.id, quota: k.quota - mitra + 1 }] });
      const a2 = await alokasi(request, h, 'pax');
      const jumlah = (sel(a2, 'mitra', k.id)?.quota ?? 0) + (sel(a2, 'korporasi', k.id)?.quota ?? 0);
      catatTemuan({
        id: 'KAA-T40', judul: 'Mitra + Korporasi melebihi kuota kelas diterima (sama dengan KK-16)',
        langkah: [LOGIN, `PUT ${D}/allocations pax: Mitra ${k.code} = ${mitra}, Korporasi = ${k.quota - mitra + 1} (kuota kelas ${k.quota})`],
        ekspektasi: 'Ditolak 422; tidak ada yang tersimpan', aktual: `${r.s} ${r.b?.message ?? ''}; Mitra + Korporasi tersimpan ${jumlah}`,
        lolos: r.s >= 400 && r.s < 500 && jumlah === 0,
      });
      expect(r.s).toBeLessThan(500);
    } finally { await reset(request, h, 'pax'); }
  });

  test('[Edge] KAA-41 Mitra + Korporasi TEPAT kuota kelas → diterima; Retail kelas 0', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    const al = await alokasi(request, h, 'pax');
    const k = [...(al.classes as any[])].sort((a, b) => b.quota - a.quota)[0];
    try {
      const mitra = Math.floor(k.quota / 2);
      const r = await simpanAlokasi(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', class_id: k.id, quota: mitra }, { channel_group: 'korporasi', class_id: k.id, quota: k.quota - mitra }] });
      expect(r.s, `diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
      const a2 = await alokasi(request, h, 'pax');
      expect(sel(a2, 'mitra', k.id)?.quota).toBe(mitra);
      expect(sel(a2, 'korporasi', k.id)?.quota).toBe(k.quota - mitra);
      expect(sel(a2, 'retail', k.id)?.quota, 'Retail kelas 0').toBe(0);
    } finally { await reset(request, h, 'pax'); }
  });

  test('[Positif] KAA-99 akhir: keberangkatan uji kembali persis seperti awal', async ({ request }) => {
    test.skip(!aman, alasanTidakAman);
    const h = await authHdr(request);
    await pulihkan(request, h);
    expect(ringkas(await detail(request, h))).toEqual(awal);
  });
});
