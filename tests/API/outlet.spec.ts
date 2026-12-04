import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KATALOG › OUTLET / PELABUHAN  (dibuat 4 Des 2026, disetujui user)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/outlets):
 *   daftar   GET  cms/outlets?is_port=1&page&limit&search&sort&status_active=active|inactive&cities&types
 *   detail   GET  cms/outlets/{id}
 *   export   GET  cms/outlets/export?is_port=1           → result = tautan .xlsx
 *   cek kode GET  cms/outlets/code-exists?code&id         → { exists }
 *   simpan   POST cms/outlets  { id?, code, name, is_active, is_port: 1, city_code, address, latitude, longitude,
 *                               capacity_mode: per_vessel|port_24h, daily_passenger_capacity, daily_vehicle_sup,
 *                               free_passenger_quota, docks: [{ id, code_suffix, name, vessel_type_ids, is_active }] }
 *   aksi     POST cms/outlets/action  { action: delete|activation, ids: "1,2" }   (ids dipisah koma)
 *   pilihan pelabuhan (form Kapal/Rute dll.): GET cms/option/port
 * Aturan di LAYAR: kode wajib maks 50; nama wajib maks 100; kota wajib; alamat maks 150; lintang ±90, bujur ±180;
 *   kapasitas harian & kuota gratis = angka bulat ≥ 0; mode 24 jam wajib kapasitas harian (PL-T01).
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya pelabuhan uji berkode QAPLA… ("QA AUTO PELABUHAN API …") — dibersihkan di awal & akhir.
 *  - Pelabuhan asli hanya DIBACA.
 * ID: OLA-01..25, temuan OLA-T…
 */

const O = 'cms/outlets';
const AW = 'QAPLA';
const KOTA = '3672'; // kota contoh (sama dengan test API Jadwal & Rute)
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const KODE = AW + acak(3);
const NAMA = `QA AUTO PELABUHAN API ${KODE}`;

const dermaga = (ubah: Record<string, unknown> = {}) => ({ id: null, code_suffix: 'D1', name: 'QA DERMAGA 1', vessel_type_ids: [1], is_active: 1, ...ubah });
const isi = (ubah: Record<string, unknown> = {}) => ({
  code: AW + acak(3), name: `QA AUTO PELABUHAN API ${acak(3)}`, is_active: 1, is_port: 1, city_code: KOTA, address: 'Jl. QA Automation API',
  latitude: -6.1, longitude: 106.8, capacity_mode: 'per_vessel', daily_passenger_capacity: null, daily_vehicle_sup: null, free_passenger_quota: 0, docks: [], ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', O, { headers: h, params: { is_port: 1, page: 1, limit: 200, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0];
  return { ...j, rows: (tb?.rows ?? []) as any[], total: Number(tb?.pagination?.total ?? NaN) };
}
const detail = async (request: APIRequestContext, h: Hdr, id: number | string) => {
  const j = await panggil(request, 'GET', `${O}/${id}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const simpan = (request: APIRequestContext, h: Hdr, data: Record<string, unknown>) => panggil(request, 'POST', O, { headers: h, data });
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: (number | string)[]) => panggil(request, 'POST', `${O}/action`, { headers: h, data: { action, ids: ids.join(',') } });
const opsiPelabuhan = async (request: APIRequestContext, h: Hdr) =>
  (((await panggil(request, 'GET', 'cms/option/port', { headers: h, diam: true })).b?.result ?? []) as any[]).map((o) => String(o.value));
/** Pelabuhan uji (aktif + nonaktif) berdasarkan kode / nama. */
async function cariUji(request: APIRequestContext, h: Hdr, kode = AW) {
  const r: any[] = [];
  for (const st of ['active', 'inactive']) r.push(...(await daftar(request, h, { status_active: st, search: kode })).rows);
  return r.filter((x) => String(x.code).toUpperCase().startsWith(kode.toUpperCase()) || String(x.name).toUpperCase().startsWith('QA AUTO PELABUHAN API'));
}
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const r = await cariUji(request, h);
  if (r.length) await panggil(request, 'POST', `${O}/action`, { headers: h, data: { action: 'delete', ids: r.map((x) => x.id).join(',') }, diam: true });
  return (await cariUji(request, h)).length;
}
/** id pelabuhan (uji) yang tersimpan dengan kode `kode` (atau huruf besarnya), 0 bila tidak ada. */
const idDariKode = async (request: APIRequestContext, h: Hdr, kode: string) => {
  if (!kode.trim()) return 0;
  const r = (await cariUji(request, h, kode.trim().slice(0, 8))).find((x) => [kode, kode.trim().toUpperCase()].includes(String(x.code)));
  return r ? Number(r.id) : 0;
};

/** Kirim data yang SEHARUSNYA ditolak; bila ternyata tersimpan → catat temuan & langsung hapus. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, data: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await simpan(request, h, data);
  const idBaru = Number(r.b?.result?.id ?? 0) || (await idDariKode(request, h, String(data.code ?? '')));
  const d = idBaru ? await detail(request, h, idBaru) : null;
  if (d) await aksi(request, h, 'delete', [idBaru]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${O} ${JSON.stringify(data).slice(0, 300)}`], ekspektasi,
    aktual: d ? `Diterima (${r.s}) dan tersimpan (id ${idBaru}, kode "${d.code}") — sudah dihapus lagi` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !d,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

// file TIDAK serial; hanya bagian C (siklus data uji) yang serial.
test.beforeAll(async ({ request }) => { if (BOLEH_UBAH) await bersihkan(request, await authHdr(request)); });
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} pelabuhan uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Outlet API — baca', () => {
  test('[Negatif] OLA-01 tanpa token / token palsu: daftar, detail, simpan, aksi → 401; tidak tersimpan', async ({ request }) => {
    const h = await authHdr(request);
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.palsu.palsu' };
    const data = isi();
    const salah: string[] = [];
    for (const [nama, hh] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', palsu]] as const) {
      for (const [lbl, j] of [
        ['GET daftar', await panggil(request, 'GET', O, { headers: hh, params: { is_port: 1 } })],
        ['GET detail', await panggil(request, 'GET', `${O}/1`, { headers: hh })],
        ['POST simpan', await panggil(request, 'POST', O, { headers: hh, data })],
        ['POST aksi', await panggil(request, 'POST', `${O}/action`, { headers: hh, data: { action: 'activation', ids: '1' } })],
      ] as const) if (j.s !== 401) salah.push(`${nama} ${lbl} → ${j.s}`);
    }
    const bocor = await idDariKode(request, h, String(data.code));
    if (bocor) await aksi(request, h, 'delete', [bocor]);
    expect(bocor, 'pelabuhan tanpa token tidak boleh tersimpan').toBe(0);
    expect((await detail(request, h, 1))?.is_active, 'status ADONARA (id 1) tidak berubah').toBe(1);
    expect(salah).toEqual([]);
  });

  test('[Positif] OLA-02 daftar: kolom lengkap; total = Aktif + Nonaktif; filter status hanya berisi status itu', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows, total } = await daftar(request, h);
    expect(s).toBe(200);
    expect(rows.length, 'semua baris terbaca dalam 1 halaman (limit 200)').toBe(total);
    const kunci = ['id', 'code', 'name', 'city', 'timezone', 'port_capacity_mode', 'dock_count', 'status_active', 'is_active'];
    expect(rows.filter((r) => kunci.some((k) => !(k in r))).map((r) => r.code), 'baris yang kolomnya hilang').toEqual([]);
    let jumlah = 0;
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { status_active: st })).rows;
      jumlah += f.length;
      expect(f.filter((x) => !!x.is_active !== (st === 'active')).map((x) => x.code), `filter ${st}`).toEqual([]);
    }
    expect(jumlah, 'aktif + nonaktif = semua').toBe(rows.length);
  });

  test('[Positif/Edge] OLA-03 cari kode & nama (huruf kecil) → hasil sesuai; kata acak → 0; karakter khusus bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const kode = (await daftar(request, h, { search: 'lmb' })).rows;
    expect(kode.map((r) => r.code), 'cari "lmb"').toContain('LMB');
    const nama = (await daftar(request, h, { search: 'padang' })).rows;
    expect(nama.map((r) => r.name), 'cari "padang"').toContain('PADANG BAI');
    expect(nama.every((r) => `${r.code} ${r.name} ${r.city}`.toLowerCase().includes('padang')), 'semua hasil memuat kata kunci').toBe(true);
    expect((await daftar(request, h, { search: 'ZZQAXYZTIDAKADA' })).rows.length).toBe(0);
    for (const k of [`'`, '%', '"; DROP', '<b>', '\\']) expect((await daftar(request, h, { search: k })).s, `cari ${k}`).toBeLessThan(500);
  });

  test('[Positif] OLA-04 urut kode & halaman: sort=code urut A→Z; halaman 2 (limit 10) melanjutkan halaman 1', async ({ request }) => {
    const h = await authHdr(request);
    const urut = (await daftar(request, h, { sort: 'code' })).rows.map((r) => String(r.code));
    expect(urut, 'sort=code').toEqual([...urut].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    const semua = (await daftar(request, h)).rows.map((r) => r.id);
    const p1 = (await daftar(request, h, { limit: 10, page: 1 })).rows.map((r) => r.id);
    const p2 = (await daftar(request, h, { limit: 10, page: 2 })).rows.map((r) => r.id);
    expect(p1.filter((k) => p2.includes(k)), 'tidak tumpang tindih').toEqual([]);
    expect([...p1, ...p2]).toEqual(semua.slice(0, p1.length + p2.length));
  });

  test('[Positif/Negatif] OLA-05 detail = isi daftar (sampel 20); id tidak ada → 404; id bukan angka → 404 (bukan 500)', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows.slice(0, 20);
    const beda: string[] = [];
    for (const r of rows) {
      const d = await detail(request, h, r.id);
      if (!d) { beda.push(`${r.code}: detail tidak terbaca`); continue; }
      if (d.code !== r.code || d.name !== r.name || !!d.is_active !== !!r.is_active || (d.docks ?? []).length !== Number(r.dock_count) || d.capacity_mode !== r.port_capacity_mode)
        beda.push(`${r.code}: detail ${JSON.stringify([d.name, d.is_active, (d.docks ?? []).length, d.capacity_mode])} ≠ daftar ${JSON.stringify([r.name, r.is_active, r.dock_count, r.port_capacity_mode])}`);
    }
    expect(beda).toEqual([]);
    expect((await panggil(request, 'GET', `${O}/99999999`, { headers: h })).s, 'id tidak ada').toBe(404);
    const aneh: string[] = [];
    for (const k of ['abc', '1abc', '-1']) { const j = await panggil(request, 'GET', `${O}/${k}`, { headers: h }); if (j.s >= 500) aneh.push(`GET ${O}/${k} → ${j.s} ${String(j.b?.message ?? '').slice(0, 120)}`); }
    catatTemuan({
      id: 'OLA-T05', judul: 'Detail pelabuhan dengan id bukan angka menghasilkan error server 500 (seharusnya 404)',
      langkah: [LOGIN, `GET ${O}/abc`], ekspektasi: '404 "Data not found"', aktual: aneh.join('; '), lolos: aneh.length === 0,
    });
  });

  test('[Positif] OLA-06 export → tautan .xlsx yang bisa diunduh', async ({ request }) => {
    const h = await authHdr(request);
    const j = await panggil(request, 'GET', `${O}/export`, { headers: h, params: { is_port: 1 } });
    expect(j.s).toBe(200);
    const url = String(j.b?.result ?? '');
    expect(url).toMatch(/^https?:\/\/.+\.xlsx$/);
    const f = await request.get(url);
    expect(f.status()).toBe(200);
    expect((await f.body()).subarray(0, 2).toString(), 'isi file = Excel (zip "PK")').toBe('PK');
  });

  test('[Positif] OLA-07 cek kode: kode yang ada → exists; kode sendiri saat ubah (id) → tidak; kode baru → tidak; huruf kecil?', async ({ request }) => {
    const h = await authHdr(request);
    const cek = async (p: Record<string, string | number>) => (await panggil(request, 'GET', `${O}/code-exists`, { headers: h, params: p })).b?.result?.exists;
    expect(await cek({ code: 'ADN' }), 'ADN sudah ada').toBe(true);
    expect(await cek({ code: 'ADN', id: 1 }), 'ADN milik id 1 sendiri').toBe(false);
    expect(await cek({ code: 'ZZQAXYZ' }), 'kode baru').toBe(false);
    const kecil = await cek({ code: 'adn' });
    catatTemuan({
      id: 'OLA-T07', judul: 'Cek kode pelabuhan membedakan huruf besar/kecil ("adn" dianggap belum ada padahal "ADN" sudah ada)',
      langkah: [LOGIN, `GET ${O}/code-exists?code=adn`], ekspektasi: 'exists = true (kode disimpan huruf besar)', aktual: `exists = ${kecil}`, lolos: kecil === true,
    });
  });

  test('[Positif] OLA-08 data wajar: zona waktu terisi; koordinat dalam batas; kode dermaga = kode pelabuhan-akhiran', async ({ request }) => {
    test.setTimeout(240_000);
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const tanpaZona = rows.filter((r) => !r.timezone?.label).map((r) => r.code);
    const aneh: string[] = [];
    for (const r of rows) {
      const d = await detail(request, h, r.id);
      if (!d) continue;
      if (d.latitude !== null && (Math.abs(Number(d.latitude)) > 90 || Number.isNaN(Number(d.latitude)))) aneh.push(`${r.code}: lintang ${d.latitude}`);
      if (d.longitude !== null && (Math.abs(Number(d.longitude)) > 180 || Number.isNaN(Number(d.longitude)))) aneh.push(`${r.code}: bujur ${d.longitude}`);
      for (const k of d.docks ?? []) if (k.code !== `${d.code}-${k.code_suffix}`) aneh.push(`${r.code}: dermaga "${k.code}" ≠ "${d.code}-${k.code_suffix}"`);
      if (d.capacity_mode === 'port_24h' && !(Number(d.daily_passenger_capacity) > 0)) aneh.push(`${r.code}: mode 24 jam tanpa kapasitas harian penumpang`);
    }
    catatTemuan({
      id: 'OLA-T08a', judul: 'Pelabuhan tanpa zona waktu', langkah: [LOGIN, `GET ${O}?is_port=1&limit=200 → timezone`],
      ekspektasi: 'Semua pelabuhan punya zona waktu (WIB/WITA/WIT)', aktual: tanpaZona.join(', '), lolos: tanpaZona.length === 0,
    });
    catatTemuan({
      id: 'OLA-T08b', judul: 'Data pelabuhan tidak wajar (koordinat di luar batas / kode dermaga / mode 24 jam tanpa kapasitas)',
      langkah: [LOGIN, `GET ${O}/{id} untuk semua pelabuhan`], ekspektasi: 'Lintang ±90, bujur ±180, kode dermaga = KODE-AKHIRAN, mode 24 jam punya kapasitas harian',
      aktual: aneh.slice(0, 15).join('; ') + (aneh.length > 15 ? ` … (+${aneh.length - 15})` : ''), lolos: aneh.length === 0,
    });
  });

  test('[Dampak] OLA-09 pilihan pelabuhan (cms/option/port) = pelabuhan Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const aktif = (await daftar(request, h, { status_active: 'active' })).rows.map((r) => String(r.id)).sort();
    const opsi = (await opsiPelabuhan(request, h)).sort();
    const lebih = opsi.filter((x) => !aktif.includes(x));
    const kurang = aktif.filter((x) => !opsi.includes(x));
    expect({ lebih, kurang }, 'pilihan berisi pelabuhan Aktif saja, semuanya').toEqual({ lebih: [], kurang: [] });
  });
});

/* =========================== B. VALIDASI SIMPAN =========================== */
test.describe('Outlet API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 (data yang lolos langsung dihapus lagi)');

  test('[Negatif] OLA-11 kosong: kode, nama, kota, semua → 422', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T11a', 'Pelabuhan tanpa kode diterima', isi({ code: '' }));
    await harusDitolak(request, h, 'OLA-T11b', 'Pelabuhan tanpa nama diterima', isi({ name: '   ' }));
    await harusDitolak(request, h, 'OLA-T11c', 'Pelabuhan tanpa kota diterima', isi({ city_code: '' }));
    await harusDitolak(request, h, 'OLA-T11d', 'Pelabuhan dengan kota yang tidak ada diterima', isi({ city_code: '999999' }));
    await harusDitolak(request, h, 'OLA-T11e', 'Simpan tanpa isi apa pun diterima', {});
  });

  test('[Negatif/Edge] OLA-12 kode bersimbol/berspasi, kode > 50, nama > 100, alamat > 150 → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T12a', 'Kode pelabuhan berspasi diterima', isi({ code: `${AW} ${acak(2)}` }));
    await harusDitolak(request, h, 'OLA-T12b', 'Kode pelabuhan bersimbol diterima', isi({ code: `${AW}#${acak(2)}` }));
    await harusDitolak(request, h, 'OLA-T12c', 'Kode pelabuhan lebih dari 50 karakter diterima', isi({ code: AW + 'K'.repeat(46) }));
    await harusDitolak(request, h, 'OLA-T12d', 'Nama pelabuhan lebih dari 100 karakter diterima', isi({ name: 'QA AUTO PELABUHAN API ' + 'N'.repeat(80) }));
    await harusDitolak(request, h, 'OLA-T12e', 'Alamat pelabuhan lebih dari 150 karakter diterima', isi({ address: 'A'.repeat(151) }));
  });

  test('[Negatif] OLA-13 koordinat di luar batas / bukan angka → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T13a', 'Lintang 91 diterima', isi({ latitude: 91 }));
    await harusDitolak(request, h, 'OLA-T13b', 'Bujur -181 diterima', isi({ longitude: -181 }));
    await harusDitolak(request, h, 'OLA-T13c', 'Lintang berisi huruf diterima', isi({ latitude: 'abc' }));
  });

  test('[Negatif] OLA-14 kuota gratis / kapasitas harian negatif atau desimal → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T14a', 'Kuota penumpang gratis negatif diterima (= PL-18 di layar)', isi({ free_passenger_quota: -1 }));
    await harusDitolak(request, h, 'OLA-T14b', 'Kuota penumpang gratis desimal diterima', isi({ free_passenger_quota: 1.5 }));
    await harusDitolak(request, h, 'OLA-T14c', 'Kapasitas harian penumpang negatif diterima', isi({ capacity_mode: 'port_24h', daily_passenger_capacity: -10, daily_vehicle_sup: 10 }));
    await harusDitolak(request, h, 'OLA-T14d', 'Kapasitas harian penumpang desimal diterima', isi({ capacity_mode: 'port_24h', daily_passenger_capacity: 10.5, daily_vehicle_sup: 10 }));
  });

  test('[Negatif] OLA-15 mode "Pelabuhan 24 jam" tanpa kapasitas harian; mode tidak dikenal → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T15a', 'Mode Pelabuhan 24 jam tanpa kapasitas harian diterima server (= PL-T01)', isi({ capacity_mode: 'port_24h' }));
    await harusDitolak(request, h, 'OLA-T15b', 'Mode kapasitas tidak dikenal diterima', isi({ capacity_mode: 'sembarang' }));
  });

  test('[Negatif] OLA-16 dermaga: nama kosong, akhiran kembar, jenis kapal tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'OLA-T16a', 'Dermaga tanpa nama diterima', isi({ docks: [dermaga({ name: '' })] }));
    await harusDitolak(request, h, 'OLA-T16b', 'Dua dermaga dengan akhiran kode sama diterima', isi({ docks: [dermaga(), dermaga({ name: 'QA DERMAGA 2' })] }));
    await harusDitolak(request, h, 'OLA-T16c', 'Dermaga dengan jenis kapal yang tidak ada diterima', isi({ docks: [dermaga({ vessel_type_ids: [99999] })] }));
  });
});

/* =========================== C. SIKLUS DATA UJI & DAMPAK =========================== */
test.describe('Outlet API — tambah, ubah, aktivasi, hapus', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  let id = 0;

  test('[Positif] OLA-20 tambah pelabuhan uji + 1 dermaga → detail sama; zona waktu otomatis; kode dermaga = KODE-D1; ada di pilihan pelabuhan', async ({ request }) => {
    const h = await authHdr(request);
    const r = await simpan(request, h, isi({ code: KODE, name: NAMA, docks: [dermaga()] }));
    expect(r.s).toBeLessThan(300);
    id = Number(r.b?.result?.id ?? 0) || (await idDariKode(request, h, KODE));
    expect(id, 'tersimpan').toBeGreaterThan(0);
    const d = await detail(request, h, id);
    expect([d.code, d.name, d.city_code, d.is_active, d.capacity_mode, d.free_passenger_quota]).toEqual([KODE, NAMA, KOTA, 1, 'per_vessel', 0]);
    expect(d.timezone?.label, 'zona waktu otomatis dari kota').toMatch(/^(WIB|WITA|WIT)$/);
    expect((d.docks ?? []).map((k: any) => k.code)).toEqual([`${KODE}-D1`]);
    expect(await opsiPelabuhan(request, h)).toContain(String(id));
  });

  test('[Negatif] OLA-21 kode kembar (tambah lagi kode yang sama, juga huruf kecil) → ditolak; data lama tidak tertimpa', async ({ request }) => {
    test.skip(!id, 'OLA-20 gagal');
    const h = await authHdr(request);
    for (const [i, kode] of [KODE, KODE.toLowerCase()].entries()) {
      const r = await simpan(request, h, isi({ code: kode, name: 'QA AUTO PELABUHAN API TIMPA' }));
      const kembar = (await cariUji(request, h, KODE)).filter((x) => String(x.code).toUpperCase() === KODE);
      for (const x of kembar.filter((x) => Number(x.id) !== id)) await aksi(request, h, 'delete', [x.id]);
      catatTemuan({
        id: `OLA-T21${'ab'[i]}`, judul: `Tambah pelabuhan dengan kode yang sudah ada${i ? ' (huruf kecil)' : ''} diterima`,
        langkah: [LOGIN, `POST ${O} { code: "${kode}" (sudah ada ${KODE}) } tanpa id`],
        ekspektasi: 'Ditolak 422 "kode sudah ada"; tidak ada data ganda', aktual: `${r.s} ${r.b?.message ?? ''}; baris berkode ${KODE}: ${kembar.length}`,
        lolos: r.s >= 400 && r.s < 500 && kembar.length === 1,
      });
      expect(r.s).toBeLessThan(500);
    }
    expect((await detail(request, h, id))?.name, 'data lama tidak tertimpa').toBe(NAMA);
  });

  test('[Positif] OLA-22 ubah nama, alamat & tambah dermaga D2 → tersimpan; kode tidak berubah', async ({ request }) => {
    test.skip(!id, 'OLA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, id);
    const nama = `${NAMA} EDIT`;
    const r = await simpan(request, h, isi({ id, code: KODE, name: nama, address: 'Jl. QA Ubah', docks: [...d0.docks.map((k: any) => ({ ...k, vessel_type_ids: k.vessel_type_ids })), dermaga({ code_suffix: 'D2', name: 'QA DERMAGA 2' })] }));
    expect(r.s).toBeLessThan(300);
    const d = await detail(request, h, id);
    expect([d.code, d.name, d.address]).toEqual([KODE, nama, 'Jl. QA Ubah']);
    expect((d.docks ?? []).map((k: any) => k.code).sort()).toEqual([`${KODE}-D1`, `${KODE}-D2`]);
    expect((await cariUji(request, h, KODE)).filter((x) => String(x.code) === KODE).length, 'tidak membuat data baru').toBe(1);
  });

  test('[Dampak] OLA-23 nonaktifkan (activation) → Nonaktif, hilang dari pilihan pelabuhan; aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!id, 'OLA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [id])).s).toBeLessThan(300);
    expect((await detail(request, h, id))?.is_active).toBe(0);
    expect((await daftar(request, h, { status_active: 'inactive', search: KODE })).rows.map((x) => x.id)).toContain(id);
    expect(await opsiPelabuhan(request, h), 'Nonaktif tidak boleh jadi pilihan').not.toContain(String(id));
    expect((await aksi(request, h, 'activation', [id])).s).toBeLessThan(300);
    expect((await detail(request, h, id))?.is_active).toBe(1);
    expect(await opsiPelabuhan(request, h)).toContain(String(id));
  });

  test('[Positif] OLA-24 hapus → hilang dari daftar, detail 404, pilihan pelabuhan; hapus id yang tidak ada → tidak 500', async ({ request }) => {
    test.skip(!id, 'OLA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'delete', [id])).s).toBeLessThan(300);
    expect(await detail(request, h, id)).toBeNull();
    expect((await cariUji(request, h, KODE)).map((x) => x.id)).not.toContain(id);
    expect(await opsiPelabuhan(request, h)).not.toContain(String(id));
    expect((await aksi(request, h, 'delete', [99999999])).s, 'hapus id tidak ada').toBeLessThan(500);
  });

  test('[Positif] OLA-25 hapus massal 2 pelabuhan uji (ids "a,b") → keduanya hilang', async ({ request }) => {
    const h = await authHdr(request);
    const ids: number[] = [];
    for (let i = 0; i < 2; i++) {
      const r = await simpan(request, h, isi());
      expect(r.s).toBeLessThan(300);
      ids.push(Number(r.b?.result?.id));
    }
    expect((await aksi(request, h, 'delete', ids)).s).toBeLessThan(300);
    for (const x of ids) expect(await detail(request, h, x), `id ${x} terhapus`).toBeNull();
  });
});
