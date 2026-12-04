import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KATALOG › KRU  (dibuat 4 Des 2026, disetujui user)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/crews):
 *   daftar   GET  cms/crews?page&limit&search&sort&status=active|inactive|hidden|trash&employee_status&driver_license_expired=<1|<2|>2
 *   detail   GET  cms/crews/{id}
 *   export   GET  cms/crews/export                       → result = tautan .xlsx
 *   simpan   POST cms/crews   (FormData!) id?, nrp, name, username, password, role_id, is_active, phone_number, email,
 *                             identity_number, address, …, driver_license_expired, employee_status_id, salary, outlet_id, route_id
 *   aksi     POST cms/crews/action  { action: delete|activation|visibility, ids: "1,2" }
 *   status kepegawaian: GET / POST {name} / DELETE ?id= cms/crews/employee-status
 *   pilihan role kru: GET cms/option/role-crew (CODRIVER / DRIVER / PRAMUGARI)
 * Setiap kru = AKUN LOGIN aplikasi kru (TERPISAH dari pengguna CMS / menu Pengguna). Aturan password di LAYAR: ≥ 8 karakter,
 *   huruf besar & kecil, angka, simbol. Konfirmasi password hanya dicek layar (tidak dikirim ke server).
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1) — pola disetujui user 25 Nov ("Boleh, lalu hapus"):
 *  - Hanya kru uji NRP "QAKRA…" + akun "qakra…" (role DRIVER, outlet ADONARA), password acak dibuat saat test
 *    dan TIDAK dicetak di log/laporan. Status kepegawaian uji "QA STATUS API …".
 *  - Dibersihkan di awal & akhir: kru uji dihapus (juga dari Sampah bila bisa) + akun pengguna uji dihapus.
 *  - Kru & akun asli hanya DIBACA.
 * ID: KRA-01..26, temuan KRA-T…
 */

const K = 'cms/crews';
const AW = 'QAKRA';
const AW_USER = 'qakra';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const STATUS_UJI = `QA STATUS API ${acak(3)}`;
const SEMUA_STATUS = ['active', 'inactive', 'hidden', 'trash'];
/** Password kuat acak (memenuhi aturan layar). Tidak pernah dicetak. */
const passwordKuat = () => `Qa${acak(4).toLowerCase()}${acak(2)}#${Math.floor(Math.random() * 90 + 10)}`;
const tglNanti = (hari: number) => { const d = new Date(); d.setDate(d.getDate() + hari); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

let roleDriver = '';
let outletAdonara = '1';

const isi = (ubah: Record<string, string> = {}) => {
  const k = acak(4);
  return {
    nrp: AW + k, name: `QA KRU API ${k}`, username: AW_USER + k.toLowerCase(), password: passwordKuat(), role_id: roleDriver, is_active: '1',
    phone_number: '081200000077', email: `qa.kru.${k.toLowerCase()}@contoh.co.id`, identity_number: '3200000000007777', address: 'Jl. QA Automation API',
    outlet_id: outletAdonara, ...ubah,
  } as Record<string, string>;
};

/** Simpan kru (FormData). Log TANPA password. */
async function simpan(request: APIRequestContext, h: Hdr, data: Record<string, string>, diam = false) {
  const hh = { Authorization: h.Authorization, Accept: 'application/json' };
  const multipart: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) multipart[k] = String(v);
  let r: Awaited<ReturnType<APIRequestContext['fetch']>> | undefined;
  for (let i = 0; i < 3 && !r; i++) {
    try { r = await request.fetch(K, { method: 'POST', headers: hh, multipart }); } catch (e) { if (i === 2) throw e; await new Promise((x) => setTimeout(x, 1500)); } // ECONNRESET sesekali
  }
  if (!r) throw new Error('simpan kru gagal');
  let b: any;
  try { b = await r.json(); } catch { b = undefined; }
  if (!diam) {
    const tampil = { ...multipart };
    if ('password' in tampil) tampil.password = '***';
    console.log(`→ POST ${K} (FormData) ${JSON.stringify(tampil).slice(0, 300)}\n← ${r.status()} ${JSON.stringify({ message: b?.message, errors: b?.errors, result: b?.result }).slice(0, 300)}`);
  }
  return { s: r.status(), b };
}
async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', K, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0];
  return { ...j, rows: (tb?.rows ?? []) as any[], total: Number(tb?.pagination?.total ?? NaN) };
}
const detail = async (request: APIRequestContext, h: Hdr, id: number | string) => {
  const j = await panggil(request, 'GET', `${K}/${id}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
// id dibuat UNIK: kru tersembunyi muncul di 2 filter (KRA-T24) dan server menolak SELURUH perintah bila ada id ganda ("The selected ids is invalid.")
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: (number | string)[], diam = false) => panggil(request, 'POST', `${K}/action`, { headers: h, data: { action, ids: [...new Set(ids.map(String))].join(',') }, diam });
/** Kru uji di status tertentu (default: semua status). */
async function kruUji(request: APIRequestContext, h: Hdr, cari = AW, status = SEMUA_STATUS) {
  const r: any[] = [];
  for (const st of status) r.push(...(await daftar(request, h, { status: st, search: cari })).rows.map((x) => ({ ...x, _status: st })));
  return r.filter((x) => String(x.nrp).toUpperCase().startsWith(cari.toUpperCase()));
}
async function akunUji(request: APIRequestContext, h: Hdr, cari = AW_USER) {
  const j = await panggil(request, 'GET', 'cms/users', { headers: h, params: { page: 1, limit: 100, search: cari }, diam: true });
  return ((j.b?.result?.content?.[0]?.rows ?? []) as any[]).filter((x) => String(x.username ?? '').toLowerCase().startsWith(cari.toLowerCase()));
}
/** Hapus kru uji (aktif/nonaktif/tersembunyi → Sampah; yang di Sampah dicoba hapus lagi) + akun uji. Kembalikan sisa di luar Sampah + akun. */
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const luar = await kruUji(request, h, AW, ['active', 'inactive', 'hidden']);
  if (luar.length) await aksi(request, h, 'delete', luar.map((x) => x.id), true);
  const sampah = await kruUji(request, h, AW, ['trash']);
  if (sampah.length) await aksi(request, h, 'delete', sampah.map((x) => x.id), true);
  const akun = await akunUji(request, h);
  if (akun.length) await panggil(request, 'POST', 'cms/users/action', { headers: h, data: { action: 'delete', ids: akun.map((x) => x.id) }, diam: true });
  const st = ((await panggil(request, 'GET', `${K}/employee-status`, { headers: h, diam: true })).b?.result ?? []) as any[];
  for (const s of st.filter((x) => String(x.name).startsWith('QA STATUS API'))) await panggil(request, 'DELETE', `${K}/employee-status`, { headers: h, params: { id: s.id }, diam: true });
  return (await kruUji(request, h, AW, ['active', 'inactive', 'hidden'])).length + (await akunUji(request, h)).length;
}

/** Kirim data yang SEHARUSNYA ditolak; bila ternyata tersimpan → catat temuan & langsung hapus (kru + akun). */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, data: Record<string, string>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await simpan(request, h, data);
  const nrp = String(data.nrp ?? '').trim();
  const kru = nrp ? (await kruUji(request, h, nrp.toUpperCase().slice(0, 9), ['active', 'inactive', 'hidden'])).filter((x) => String(x.nrp).toUpperCase() === nrp.toUpperCase()) : [];
  const akun = data.username ? (await akunUji(request, h, String(data.username).trim())).filter((x) => String(x.username).toLowerCase() === String(data.username).trim().toLowerCase()) : [];
  if (kru.length) await aksi(request, h, 'delete', kru.map((x) => x.id), true);
  if (akun.length) await panggil(request, 'POST', 'cms/users/action', { headers: h, data: { action: 'delete', ids: akun.map((x) => x.id) }, diam: true });
  const tampil = { ...data, password: data.password ? `(${data.password.length} karakter)` : '' };
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${K} (FormData) ${JSON.stringify(tampil).slice(0, 300)}`], ekspektasi,
    aktual: kru.length || akun.length ? `Diterima (${r.s}) dan tersimpan (${kru.length} kru) — sudah dihapus lagi` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !kru.length && !akun.length,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

// file TIDAK serial; hanya bagian D (siklus kru uji) yang serial.
test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  const role = ((await panggil(request, 'GET', 'cms/option/role-crew', { headers: h, diam: true })).b?.result ?? []) as any[];
  roleDriver = String(role.find((r) => r.label === 'DRIVER')?.value ?? '');
  const pel = ((await panggil(request, 'GET', 'cms/option/port', { headers: h, diam: true })).b?.result ?? []) as any[];
  outletAdonara = String(pel.find((p) => p.label === 'ADONARA')?.value ?? '1');
  if (BOLEH_UBAH) await bersihkan(request, h);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} kru/akun uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kru API — baca', () => {
  test('[Negatif] KRA-01 tanpa token / token palsu: daftar, detail, simpan, aksi, status kepegawaian → 401; tidak tersimpan', async ({ request }) => {
    const h = await authHdr(request);
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.palsu.palsu' };
    const id = (await daftar(request, h, { status: 'active' })).rows[0]?.id ?? 1;
    const data = isi();
    const salah: string[] = [];
    for (const [nama, hh] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', palsu]] as const) {
      let simpanTanpa: Awaited<ReturnType<APIRequestContext['fetch']>> | undefined;
      for (let i = 0; i < 3 && !simpanTanpa; i++) {
        try { simpanTanpa = await request.fetch(K, { method: 'POST', headers: { Accept: 'application/json', ...(hh.Authorization ? { Authorization: hh.Authorization } : {}) }, multipart: data }); } catch (e) { if (i === 2) throw e; await new Promise((x) => setTimeout(x, 1500)); }
      }
      for (const [lbl, s] of [
        ['GET daftar', (await panggil(request, 'GET', K, { headers: hh })).s],
        ['GET detail', (await panggil(request, 'GET', `${K}/${id}`, { headers: hh })).s],
        ['POST simpan', simpanTanpa!.status()],
        ['POST aksi', (await panggil(request, 'POST', `${K}/action`, { headers: hh, data: { action: 'visibility', ids: String(id) } })).s],
        ['GET status kepegawaian', (await panggil(request, 'GET', `${K}/employee-status`, { headers: hh })).s],
        ['POST status kepegawaian', (await panggil(request, 'POST', `${K}/employee-status`, { headers: hh, data: { name: STATUS_UJI } })).s],
      ] as const) if (s !== 401) salah.push(`${nama} ${lbl} → ${s}`);
    }
    const bocor = await kruUji(request, h, data.nrp, ['active', 'inactive', 'hidden']);
    if (bocor.length) await aksi(request, h, 'delete', bocor.map((x) => x.id));
    expect(bocor.length, 'kru tanpa token tidak boleh tersimpan').toBe(0);
    expect((await detail(request, h, id))?.is_active, 'kru contoh tidak berubah').toBe(1);
    expect(salah).toEqual([]);
  });

  test('[Positif] KRA-02 daftar: kolom lengkap; filter status (Aktif, Nonaktif, Tersembunyi, Sampah) hanya berisi status itu', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    const kunci = ['id', 'nrp', 'name', 'employee_status', 'phone_number', 'driver_license_expired', 'status', 'is_active'];
    expect(rows.filter((r) => kunci.some((k) => !(k in r))).map((r) => r.nrp), 'baris yang kolomnya hilang').toEqual([]);
    const ringkas: string[] = [];
    const aneh: string[] = [];
    for (const st of SEMUA_STATUS) {
      const f = (await daftar(request, h, { status: st })).rows;
      ringkas.push(`${st}: ${f.length}`);
      if (st === 'active' && f.some((x) => !x.is_active)) aneh.push('filter Aktif berisi kru nonaktif');
      if (st === 'inactive' && f.some((x) => x.is_active)) aneh.push('filter Nonaktif berisi kru aktif');
    }
    const sampah = (await daftar(request, h, { status: 'trash' })).rows;
    const labelAktif = sampah.filter((x) => x.status === 'Active').map((x) => x.nrp);
    test.info().annotations.push({ type: 'info', description: `Jumlah kru per filter: ${ringkas.join(', ')}` });
    catatTemuan({
      id: 'KRA-T02', judul: 'Kru di Sampah tetap berlabel status "Active"', langkah: [LOGIN, `GET ${K}?status=trash`],
      ekspektasi: 'Status kru yang sudah dihapus = "Trash"/"Terhapus" (bukan Active)', aktual: `${labelAktif.length} kru di Sampah berlabel Active (mis. ${labelAktif.slice(0, 5).join(', ')})`,
      lolos: labelAktif.length === 0,
    });
    expect(aneh).toEqual([]);
  });

  test('[Positif/Edge] KRA-03 cari NRP & nama (huruf kecil) → hasil sesuai; kata acak → 0; karakter khusus bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const contoh = (await daftar(request, h, { status: 'active' })).rows[0];
    test.skip(!contoh, 'tidak ada kru aktif');
    expect((await daftar(request, h, { search: String(contoh.nrp).toLowerCase() })).rows.map((r) => r.id), 'cari NRP huruf kecil').toContain(contoh.id);
    expect((await daftar(request, h, { search: String(contoh.name).toLowerCase() })).rows.map((r) => r.id), 'cari nama huruf kecil').toContain(contoh.id);
    expect((await daftar(request, h, { search: 'ZZQAXYZTIDAKADA' })).rows.length).toBe(0);
    for (const k of [`'`, '%', '"; DROP', '<b>', '\\']) expect((await daftar(request, h, { search: k })).s, `cari ${k}`).toBeLessThan(500);
  });

  test('[Positif/Negatif] KRA-05 detail = isi daftar; id tidak ada → 404; id bukan angka → 404 (bukan 500)', async ({ request }) => {
    const h = await authHdr(request);
    const beda: string[] = [];
    for (const r of (await daftar(request, h, { status: 'active' })).rows) {
      const d = await detail(request, h, r.id);
      if (!d) { beda.push(`${r.nrp}: detail tidak terbaca`); continue; }
      if (d.nrp !== r.nrp || d.name !== r.name || (d.phone_number ?? '') !== (r.phone_number ?? '') || !!d.is_active !== !!r.is_active) beda.push(`${r.nrp}: detail ≠ daftar`);
    }
    expect(beda).toEqual([]);
    expect((await panggil(request, 'GET', `${K}/99999999`, { headers: h })).s, 'id tidak ada').toBe(404);
    const aneh: string[] = [];
    for (const k of ['abc', '1abc']) { const j = await panggil(request, 'GET', `${K}/${k}`, { headers: h }); if (j.s >= 500) aneh.push(`GET ${K}/${k} → ${j.s} ${String(j.b?.message ?? '').slice(0, 120)}`); }
    catatTemuan({
      id: 'KRA-T05', judul: 'Detail kru dengan id bukan angka menghasilkan error server 500 (seharusnya 404)',
      langkah: [LOGIN, `GET ${K}/abc`], ekspektasi: '404 "Data not found"', aktual: aneh.join('; '), lolos: aneh.length === 0,
    });
  });

  test('[Positif] KRA-06 export → tautan .xlsx yang bisa diunduh', async ({ request }) => {
    const h = await authHdr(request);
    const j = await panggil(request, 'GET', `${K}/export`, { headers: h });
    expect(j.s).toBe(200);
    const url = String(j.b?.result ?? '');
    expect(url).toMatch(/^https?:\/\/.+\.xlsx$/);
    const f = await request.get(url);
    expect(f.status()).toBe(200);
    expect((await f.body()).subarray(0, 2).toString(), 'isi file = Excel (zip "PK")').toBe('PK');
  });
});

/* =========================== B. STATUS KEPEGAWAIAN =========================== */
test.describe('Kru API — status kepegawaian', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  const daftarStatus = async (request: APIRequestContext, h: Hdr) => ((await panggil(request, 'GET', `${K}/employee-status`, { headers: h, diam: true })).b?.result ?? []) as any[];

  test('[Positif] KRA-10 tambah status kepegawaian uji → ada di daftar status', async ({ request }) => {
    const h = await authHdr(request);
    const awal = (await daftarStatus(request, h)).length;
    const r = await panggil(request, 'POST', `${K}/employee-status`, { headers: h, data: { name: STATUS_UJI } });
    expect(r.s).toBeLessThan(300);
    const akhir = await daftarStatus(request, h);
    expect(akhir.map((x) => x.name)).toContain(STATUS_UJI);
    expect(akhir.length).toBe(awal + 1);
  });

  test('[Negatif] KRA-11 nama status kosong / spasi / kembar → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    for (const [i, nama] of ['', '   ', STATUS_UJI].entries()) {
      const awal = await daftarStatus(request, h);
      const r = await panggil(request, 'POST', `${K}/employee-status`, { headers: h, data: { name: nama } });
      const akhir = await daftarStatus(request, h);
      const baru = akhir.filter((x) => !awal.some((a) => a.id === x.id));
      for (const b of baru) await panggil(request, 'DELETE', `${K}/employee-status`, { headers: h, params: { id: b.id }, diam: true });
      catatTemuan({
        id: `KRA-T11${'abc'[i]}`, judul: `Status kepegawaian ${['kosong', 'berisi spasi saja', 'kembar (nama sudah ada)'][i]} diterima`,
        langkah: [LOGIN, `POST ${K}/employee-status { name: "${nama}" }`], ekspektasi: 'Ditolak 422, tidak ada status baru',
        aktual: baru.length ? `Diterima (${r.s}), status baru: ${baru.map((x) => `"${x.name}"`).join(', ')} (sudah dihapus)` : `${r.s} ${r.b?.message ?? ''}`,
        lolos: baru.length === 0,
      });
      expect(r.s).toBeLessThan(500);
    }
  });

  test('[Positif] KRA-12 hapus status uji → hilang; hapus id yang tidak ada → tidak 500', async ({ request }) => {
    const h = await authHdr(request);
    const st = (await daftarStatus(request, h)).find((x) => x.name === STATUS_UJI);
    test.skip(!st, 'KRA-10 gagal');
    expect((await panggil(request, 'DELETE', `${K}/employee-status`, { headers: h, params: { id: st.id } })).s).toBeLessThan(300);
    expect((await daftarStatus(request, h)).map((x) => x.name)).not.toContain(STATUS_UJI);
    expect((await panggil(request, 'DELETE', `${K}/employee-status`, { headers: h, params: { id: 99999999 } })).s).toBeLessThan(500);
  });
});

/* =========================== C. VALIDASI SIMPAN =========================== */
test.describe('Kru API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 (data yang lolos langsung dihapus lagi, termasuk akunnya)');

  test('[Negatif] KRA-13 kosong: NRP, nama, username, role, password (kru baru) → 422', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!roleDriver, 'role DRIVER tidak ditemukan');
    await harusDitolak(request, h, 'KRA-T13a', 'Kru tanpa NRP diterima', isi({ nrp: '' }));
    await harusDitolak(request, h, 'KRA-T13b', 'Kru tanpa nama diterima', isi({ name: '   ' }));
    await harusDitolak(request, h, 'KRA-T13c', 'Kru tanpa username diterima', isi({ username: '' }));
    await harusDitolak(request, h, 'KRA-T13d', 'Kru tanpa role diterima', isi({ role_id: '' }));
    await harusDitolak(request, h, 'KRA-T13e', 'Kru baru tanpa password diterima', isi({ password: '' }));
  });

  test('[Negatif] KRA-14 password lemah (pendek, tanpa huruf besar, tanpa angka, tanpa simbol) → ditolak seperti di layar', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!roleDriver, 'role DRIVER tidak ditemukan');
    const contoh: [string, string][] = [['pendek (5 karakter)', 'Qa#1x'], ['tanpa huruf besar', 'qaauto#123'], ['tanpa angka', 'QaAuto#xyz'], ['tanpa simbol', 'QaAuto1234']];
    for (const [i, [nama, pw]] of contoh.entries())
      await harusDitolak(request, h, `KRA-T14${'abcd'[i]}`, `Password lemah (${nama}) diterima server (layar mewajibkan ≥ 8, huruf besar-kecil, angka, simbol)`, isi({ password: pw }));
  });

  test('[Negatif] KRA-15 email tidak sah, KTP bukan 16 digit, telepon berisi huruf, gaji negatif → ditolak (= KR-12 di layar)', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!roleDriver, 'role DRIVER tidak ditemukan');
    await harusDitolak(request, h, 'KRA-T15a', 'Email kru tidak sah diterima', isi({ email: 'abc@' }));
    await harusDitolak(request, h, 'KRA-T15b', 'Nomor KTP kru bukan 16 digit diterima', isi({ identity_number: '12345' }));
    await harusDitolak(request, h, 'KRA-T15c', 'Telepon kru berisi huruf diterima', isi({ phone_number: '08abc' }));
    await harusDitolak(request, h, 'KRA-T15d', 'Gaji kru negatif diterima', isi({ salary: '-1000' }));
    await harusDitolak(request, h, 'KRA-T15e', 'Tanggal SIM tidak sah diterima', isi({ driver_license_expired: '2026-13-40' }));
  });

  test('[Negatif] KRA-16 rujukan salah: role / outlet / status kepegawaian / rute tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    test.skip(!roleDriver, 'role DRIVER tidak ditemukan');
    await harusDitolak(request, h, 'KRA-T16a', 'Kru dengan role yang tidak ada diterima', isi({ role_id: '99999' }));
    await harusDitolak(request, h, 'KRA-T16b', 'Kru dengan outlet yang tidak ada diterima', isi({ outlet_id: '99999999' }));
    await harusDitolak(request, h, 'KRA-T16c', 'Kru dengan status kepegawaian yang tidak ada diterima', isi({ employee_status_id: '99999' }));
    await harusDitolak(request, h, 'KRA-T16d', 'Kru dengan rute yang tidak ada diterima', isi({ route_id: '99999999' }));
  });
});

/* =========================== D. SIKLUS KRU UJI & DAMPAK =========================== */
test.describe('Kru API — tambah, ubah, sembunyikan, aktivasi, hapus', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  // dibuat di KRA-20 (setelah beforeAll membaca role DRIVER)
  let data: Record<string, string> = {};
  let id = 0;

  test('[Positif] KRA-20 tambah kru uji → detail sama (NRP, nama, username, role DRIVER, outlet, kontak, SIM)', async ({ request }) => {
    test.skip(!roleDriver, 'role DRIVER tidak ditemukan');
    const h = await authHdr(request);
    data = isi({ driver_license_number: '000000000077', driver_license_type: 'B1', driver_license_expired: tglNanti(10) });
    const r = await simpan(request, h, data);
    expect(r.s).toBeLessThan(300);
    id = Number((await kruUji(request, h, data.nrp, ['active'])).find((x) => x.nrp === data.nrp)?.id ?? 0);
    expect(id, 'kru tersimpan & Aktif').toBeGreaterThan(0);
    const d = await detail(request, h, id);
    expect([d.nrp, d.name, d.username, String(d.role_id), String(d.outlet_id), d.phone_number, d.email, d.identity_number, String(d.driver_license_expired).slice(0, 10)])
      .toEqual([data.nrp, data.name, data.username, roleDriver, outletAdonara, data.phone_number, data.email, data.identity_number, data.driver_license_expired]);
    const akun = (await akunUji(request, h, data.username)).find((x) => String(x.username).toLowerCase() === data.username);
    // akun aplikasi kru TERPISAH dari pengguna CMS (sama dengan catatan test layar KR-31) → hanya info
    test.info().annotations.push({ type: 'info', description: `Akun login kru ${akun ? 'TAMPIL' : 'tidak tampil'} di menu Pengguna CMS (akun aplikasi kru terpisah dari pengguna CMS)` });
  });

  test('[Positif] KRA-21 filter masa SIM: SIM habis 10 hari lagi → masuk "<1 bulan" & "<2 bulan", tidak di ">2 bulan"', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    const ada = async (f: string) => (await daftar(request, h, { driver_license_expired: f, search: data.nrp })).rows.some((x) => x.id === id);
    expect({ kurang1: await ada('<1'), kurang2: await ada('<2'), lebih2: await ada('>2') }).toEqual({ kurang1: true, kurang2: true, lebih2: false });
  });

  test('[Negatif] KRA-22 NRP kembar & username kembar → ditolak; data lama tidak tertimpa', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    // NRP kembar: hanya kru TIRUAN (id ≠ kru uji) yang dihapus
    const tiru = isi({ nrp: data.nrp, name: 'QA KRU TIMPA' });
    const t = await simpan(request, h, tiru);
    const kembar = (await kruUji(request, h, data.nrp, ['active', 'inactive', 'hidden'])).filter((x) => x.nrp === data.nrp && x.id !== id);
    if (kembar.length) await aksi(request, h, 'delete', kembar.map((x) => x.id));
    catatTemuan({
      id: 'KRA-T22a', judul: 'Kru baru dengan NRP yang sudah dipakai diterima (NRP ganda)', langkah: [LOGIN, `Kru uji ${data.nrp} sudah ada`, `POST ${K} { nrp: "${data.nrp}", name: "QA KRU TIMPA", username baru }`],
      ekspektasi: 'Ditolak 422 "NRP sudah dipakai" (layar KR-32 menolak)', aktual: kembar.length ? `Diterima (${t.s}) — ada ${kembar.length + 1} kru ber-NRP ${data.nrp} (tiruan sudah dihapus)` : `${t.s} ${t.b?.message ?? ''}`,
      lolos: kembar.length === 0 && t.s >= 400,
    });
    expect(t.s).toBeLessThan(500);
    // username kembar: NRP baru, username sama
    const lain = isi({ username: data.username });
    const r = await simpan(request, h, lain);
    const kru = (await kruUji(request, h, lain.nrp, ['active', 'inactive', 'hidden'])).filter((x) => x.nrp === lain.nrp);
    if (kru.length) await aksi(request, h, 'delete', kru.map((x) => x.id));
    catatTemuan({
      id: 'KRA-T22b', judul: 'Kru baru dengan username akun yang sudah dipakai diterima', langkah: [LOGIN, `POST ${K} { nrp: "${lain.nrp}", username: "${data.username}" (sudah dipakai) }`],
      ekspektasi: 'Ditolak 422 "username sudah dipakai"', aktual: kru.length ? `Diterima (${r.s}) — kru ${lain.nrp} tersimpan (sudah dihapus)` : `${r.s} ${r.b?.message ?? ''}`, lolos: kru.length === 0 && r.s >= 400,
    });
    const d = await detail(request, h, id);
    expect([d.nrp, d.name, d.username], 'data lama tidak tertimpa').toEqual([data.nrp, data.name, data.username]);
  });

  test('[Positif] KRA-23 ubah telepon & nama (tanpa password) → tersimpan; akun tetap sama', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    const { password: _pw, ...tanpaPw } = data;
    const r = await simpan(request, h, { ...tanpaPw, id: String(id), name: `${data.name} EDIT`, phone_number: '081299990000' });
    expect(r.s).toBeLessThan(300);
    const d = await detail(request, h, id);
    expect([d.name, d.phone_number, d.username]).toEqual([`${data.name} EDIT`, '081299990000', data.username]);
    expect((await kruUji(request, h, data.nrp, ['active', 'inactive', 'hidden'])).filter((x) => x.nrp === data.nrp).length, 'tidak membuat kru baru (di luar Sampah)').toBe(1);
  });

  test('[Positif] KRA-24 sembunyikan (visibility) → ada di filter Tersembunyi (dan seharusnya tidak di Aktif); tampilkan → kembali Aktif', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    const dimana = async () => (await kruUji(request, h, data.nrp)).filter((x) => x.id === id).map((x) => x._status);
    expect((await aksi(request, h, 'visibility', [id])).s).toBeLessThan(300);
    const sembunyi = await dimana();
    expect(sembunyi, 'setelah disembunyikan → ada di filter Tersembunyi').toContain('hidden');
    catatTemuan({
      id: 'KRA-T24', judul: 'Kru yang disembunyikan tetap muncul di filter "Aktif"', langkah: [LOGIN, `POST ${K}/action { action: "visibility", ids: "${id}" }`, `GET ${K}?status=active&search=${data.nrp}`],
      ekspektasi: 'Kru tersembunyi hanya muncul di filter Tersembunyi (filter status saling lepas: Aktif / Nonaktif / Tersembunyi / Sampah)',
      aktual: `Kru muncul di filter: ${sembunyi.join(', ')}`, lolos: !sembunyi.includes('active'),
    });
    expect((await aksi(request, h, 'visibility', [id])).s).toBeLessThan(300);
    expect(await dimana(), 'setelah ditampilkan').toEqual(['active']);
  });

  test('[Positif] KRA-25 nonaktifkan (activation) → Nonaktif; aktifkan → Aktif', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [id])).s).toBeLessThan(300);
    expect((await detail(request, h, id))?.is_active).toBe(0);
    expect((await kruUji(request, h, data.nrp)).filter((x) => x.id === id).map((x) => x._status)).toEqual(['inactive']);
    expect((await aksi(request, h, 'activation', [id])).s).toBeLessThan(300);
    expect((await detail(request, h, id))?.is_active).toBe(1);
  });

  test('[Positif] KRA-26 hapus → pindah ke Sampah; hapus lagi dari Sampah & NRP lama dipakai lagi → dicatat (info)', async ({ request }) => {
    test.skip(!id, 'KRA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'delete', [id])).s).toBeLessThan(300);
    expect((await kruUji(request, h, data.nrp)).filter((x) => x.id === id).map((x) => x._status), 'kru pindah ke Sampah').toEqual(['trash']);
    const akun = (await akunUji(request, h, data.username)).filter((x) => String(x.username).toLowerCase() === data.username);
    if (akun.length) test.info().annotations.push({ type: 'info', description: `Setelah kru dihapus, ${akun.length} akun "${data.username}" masih ada di menu Pengguna CMS` });
    const r = await aksi(request, h, 'delete', [id]);
    const masih = (await kruUji(request, h, data.nrp)).filter((x) => x.id === id).map((x) => x._status);
    test.info().annotations.push({ type: 'info', description: `Hapus kedua (dari Sampah): ${r.s} ${r.b?.message ?? ''}; kru sekarang di: ${masih.join(', ') || '(hilang permanen)'}` });
    expect(r.s).toBeLessThan(500);
    // NRP di Sampah dipakai lagi untuk kru baru?
    const ulang = isi({ nrp: data.nrp });
    const u = await simpan(request, h, ulang);
    const baru = (await kruUji(request, h, data.nrp, ['active', 'inactive', 'hidden'])).filter((x) => x.nrp === data.nrp);
    test.info().annotations.push({ type: 'info', description: `NRP yang sudah dihapus dipakai lagi: ${u.s} ${u.b?.message ?? ''} → ${baru.length ? 'boleh (kru baru tersimpan, sudah dihapus)' : 'ditolak'}` });
    if (baru.length) await aksi(request, h, 'delete', baru.map((x) => x.id));
    expect(u.s).toBeLessThan(500);
  });
});
