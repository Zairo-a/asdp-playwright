import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KATALOG › PERUSAHAAN  (dibuat 4 Des 2026, disetujui user)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/companies):
 *   daftar  GET  cms/companies?page&limit&search&sort&status[]=active|inactive   (result.content[0].rows; id = kode)
 *   detail  GET  cms/companies/{kode}         { code, name, phone, email, address, is_active }
 *   export  GET  cms/companies/export         → result = tautan .xlsx
 *   simpan  POST cms/companies                { id?, code, name, phone, email, address, is_active }  (dengan id = ubah)
 *   aksi    POST cms/companies/action         { action: delete|activation, ids: [kode] }
 *   pilihan "Perusahaan" di form Kapal: GET cms/option/company
 * Aturan di LAYAR: kode wajib, maks 10, hanya A-Z 0-9 _ -; nama wajib maks 100; telepon maks 30;
 *   email maks 100 & format sah; alamat maks 255. Test ini memastikan SERVER juga menjaganya.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya perusahaan uji berkode QAPR… dan kapal uji QAKPPR… — dibersihkan di awal & akhir.
 *  - Perusahaan & kapal asli hanya DIBACA. Kode kembar diuji memakai perusahaan uji sendiri (bukan data asli).
 * ID: PRA-01..27, temuan PRA-T…
 */

const C = 'cms/companies';
const V = 'cms/vessels';
const AW = 'QAPR';
const AW_KAPAL = 'QAKPPR';
const KAPAL_CONTOH = 'FETW354';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const KODE = AW + acak(4);
const KODE_NON = AW + acak(4);
const NAMA = `PT QA AUTO ${KODE}`;

const isi = (ubah: Record<string, unknown> = {}) => ({ code: AW + acak(4), name: `PT QA AUTO ${acak(4)}`, phone: '021123456', email: `qa.${acak(5).toLowerCase()}@contoh.co.id`, address: 'Jl. QA Automation 1', is_active: 1, ...ubah });
// catatan 4 Des 2026: server mewajibkan email perusahaan UNIK ("The Email has already been taken.") → email uji selalu acak

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', C, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0];
  return { ...j, rows: (tb?.rows ?? []) as any[], total: Number(tb?.pagination?.total ?? NaN) };
}
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${C}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const simpan = (request: APIRequestContext, h: Hdr, data: Record<string, unknown>) => panggil(request, 'POST', C, { headers: h, data });
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: string[]) => panggil(request, 'POST', `${C}/action`, { headers: h, data: { action, ids } });
const opsiPerusahaan = async (request: APIRequestContext, h: Hdr) =>
  (((await panggil(request, 'GET', 'cms/option/company', { headers: h, diam: true })).b?.result ?? []) as any[]).map((o) => String(o.value));
const kapalDetail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${V}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};

/** Kode perusahaan uji yang ada (aktif + nonaktif), huruf besar/kecil. */
async function kodeUji(request: APIRequestContext, h: Hdr) {
  const k: string[] = [];
  for (const st of ['active', 'inactive']) k.push(...(await daftar(request, h, { 'status[]': st, search: AW })).rows.map((x) => String(x.code)).filter((c) => c.toUpperCase().startsWith(AW)));
  return [...new Set(k)];
}
async function kapalUji(request: APIRequestContext, h: Hdr) {
  const k: string[] = [];
  for (const st of ['active', 'inactive']) {
    const j = await panggil(request, 'GET', V, { headers: h, params: { limit: 100, 'status[]': st, search: AW_KAPAL }, diam: true });
    k.push(...((j.b?.result?.content?.[0]?.rows ?? []) as any[]).map((x) => String(x.vehicle_code)).filter((c) => c.toUpperCase().startsWith(AW_KAPAL)));
  }
  return k;
}
/** Bersihkan: kapal uji dulu (masih memakai perusahaan uji), lalu perusahaan uji. Kembalikan sisa. */
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kp = await kapalUji(request, h);
  if (kp.length) await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: kp }, diam: true });
  const pr = await kodeUji(request, h);
  if (pr.length) await panggil(request, 'POST', `${C}/action`, { headers: h, data: { action: 'delete', ids: pr }, diam: true });
  return (await kapalUji(request, h)).length + (await kodeUji(request, h)).length;
}

/** Kirim data yang SEHARUSNYA ditolak; bila ternyata tersimpan → catat temuan & langsung hapus. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, data: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan', bolehHurufBesar = false) {
  const r = await simpan(request, h, data);
  const kode = String(data.code ?? '');
  const d0 = kode.trim() ? (await detail(request, h, kode)) ?? (await detail(request, h, kode.toUpperCase())) ?? (await detail(request, h, kode.trim().toUpperCase())) : null;
  const d = d0?.code ? d0 : null;
  // bolehHurufBesar: server boleh MENORMALKAN ke huruf besar (bukan menyimpan format yang tidak sah)
  const dinormalkan = bolehHurufBesar && !!d && d.code === kode.trim().toUpperCase() && /^[A-Z0-9_-]+$/.test(d.code);
  if (d) await aksi(request, h, 'delete', [String(d.code)]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${C} ${JSON.stringify(data).slice(0, 300)}`], ekspektasi,
    aktual: d ? `Diterima (${r.s}) dan tersimpan sebagai kode "${d.code}" (sudah dihapus lagi)` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: (r.s >= 400 && r.s < 500 && !d) || dinormalkan,
  });
  if (dinormalkan) console.log(`[INFO] ${id} kode "${kode}" disimpan sebagai "${d.code}" (dinormalkan ke huruf besar — sah)`);
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

// file TIDAK serial (satu test gagal tidak melewatkan yang lain); hanya bagian C (siklus data uji) yang serial.
let kapalContoh: any = null;
let kelasAktif = 0;
test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  kapalContoh = await kapalDetail(request, h, KAPAL_CONTOH);
  const kelas = ((await panggil(request, 'GET', 'cms/services', { headers: h, params: { limit: 100 }, diam: true })).b?.result?.content ?? []).find((c: any) => c.type === 'table')?.rows ?? [];
  kelasAktif = kelas.find((k: any) => k.is_active && /^[A-Z]+$/.test(k.code) && k.code !== 'QAVIP')?.id ?? 0;
  if (BOLEH_UBAH) await bersihkan(request, h);
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} data uji ${AW}/${AW_KAPAL}… setelah pembersihan`);
});

const kapalBaru = (perusahaan: string) => ({
  vehicle_code: AW_KAPAL + acak(3), vessel_name: `QA AUTO KAPAL ${acak(4)}`, vessel_type_id: kapalContoh?.vessel_type_id, company_code: perusahaan,
  imo_number: null, grt: 100, manufacture_year: '2020', outlet_id: kapalContoh?.outlet_id, crew_count: 2, lifejacket_count: 50,
  skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
  seat_layout_id: null, class_quotas: [{ service_id: kelasAktif, quota: 20 }], vehicle_classes: [{ code: 'IVA', qty: 2 }], is_active: 1,
});

/* =========================== A. BACA =========================== */
test.describe('Perusahaan API — baca', () => {
  test('[Negatif] PRA-01 tanpa token / token palsu: daftar, detail, simpan, aksi → 401; tidak tersimpan', async ({ request }) => {
    const h = await authHdr(request);
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.palsu.palsu' };
    const kode = AW + acak(4);
    const salah: string[] = [];
    for (const [nama, hh] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', palsu]] as const) {
      for (const [lbl, j] of [
        ['GET daftar', await panggil(request, 'GET', C, { headers: hh })],
        ['GET detail', await panggil(request, 'GET', `${C}/DLU`, { headers: hh })],
        ['POST simpan', await panggil(request, 'POST', C, { headers: hh, data: isi({ code: kode }) })],
        ['POST aksi', await panggil(request, 'POST', `${C}/action`, { headers: hh, data: { action: 'activation', ids: ['DLU'] } })],
      ] as const) if (j.s !== 401) salah.push(`${nama} ${lbl} → ${j.s}`);
    }
    const bocor = await detail(request, h, kode);
    if (bocor) await aksi(request, h, 'delete', [kode]);
    expect(bocor, 'perusahaan tanpa token tidak boleh tersimpan').toBeNull();
    expect((await detail(request, h, 'DLU'))?.is_active, 'status DLU tidak berubah').toBe(1);
    expect(salah).toEqual([]);
  });

  test('[Positif] PRA-02 daftar: 6 kolom, total = aktif + nonaktif; filter status hanya berisi status itu', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows, total } = await daftar(request, h);
    expect(s).toBe(200);
    expect(rows.length).toBeGreaterThan(0);
    expect(total).toBe(rows.length);
    const kunci = ['code', 'name', 'email', 'branch_count', 'vessel_count', 'status', 'is_active'];
    expect(rows.filter((r) => kunci.some((k) => !(k in r))).map((r) => r.code), 'baris yang kolomnya hilang').toEqual([]);
    let jumlah = 0;
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      jumlah += f.length;
      expect(f.filter((x) => !!x.is_active !== (st === 'active')).map((x) => x.code), `filter ${st} hanya berisi status itu`).toEqual([]);
    }
    expect(jumlah, 'aktif + nonaktif = semua').toBe(rows.length);
  });

  test('[Positif/Edge] PRA-03 cari kode & nama (huruf kecil) → hasil sesuai; kata acak → 0; karakter khusus bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    const contoh = semua.find((r) => r.code === 'DLU') ?? semua[0];
    const kode = (await daftar(request, h, { search: String(contoh.code).toLowerCase() })).rows;
    expect(kode.map((r) => r.code), 'cari kode huruf kecil').toContain(contoh.code);
    const kata = String(contoh.name).split(/\s+/).find((w) => w.length >= 5) ?? String(contoh.name);
    const nama = (await daftar(request, h, { search: kata.toLowerCase() })).rows;
    expect(nama.map((r) => r.code), `cari nama "${kata.toLowerCase()}"`).toContain(contoh.code);
    expect(nama.every((r) => `${r.code} ${r.name} ${r.email}`.toLowerCase().includes(kata.toLowerCase())), 'semua hasil memuat kata kunci').toBe(true);
    expect((await daftar(request, h, { search: 'ZZQAXYZTIDAKADA' })).rows.length).toBe(0);
    for (const k of [`'`, '%', '"; DROP', '<b>', '\\']) expect((await daftar(request, h, { search: k })).s, `cari ${k}`).toBeLessThan(500);
  });

  test('[Positif] PRA-04 urut nama & halaman: sort=name urut A→Z; halaman 2 (limit 5) melanjutkan halaman 1 tanpa tumpang tindih', async ({ request }) => {
    const h = await authHdr(request);
    const urut = (await daftar(request, h, { sort: 'name' })).rows.map((r) => String(r.name));
    expect(urut, 'sort=name').toEqual([...urut].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    const semua = (await daftar(request, h)).rows.map((r) => r.code);
    const p1 = (await daftar(request, h, { limit: 5, page: 1 })).rows.map((r) => r.code);
    const p2 = (await daftar(request, h, { limit: 5, page: 2 })).rows.map((r) => r.code);
    expect(p1.length).toBe(Math.min(5, semua.length));
    expect(p1.filter((k) => p2.includes(k)), 'tidak tumpang tindih').toEqual([]);
    expect([...p1, ...p2]).toEqual(semua.slice(0, p1.length + p2.length));
  });

  test('[Positif/Negatif] PRA-05 detail = isi daftar; kode tidak ada / aneh → 404 (bukan 500)', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const beda: string[] = [];
    for (const r of rows) {
      const d = await detail(request, h, r.code);
      if (!d) { beda.push(`${r.code}: detail tidak terbaca`); continue; }
      if (d.code !== r.code || d.name !== r.name || (d.email ?? '') !== (r.email ?? '') || !!d.is_active !== !!r.is_active) beda.push(`${r.code}: detail ${JSON.stringify([d.name, d.email, d.is_active])} ≠ daftar ${JSON.stringify([r.name, r.email, r.is_active])}`);
    }
    expect(beda).toEqual([]);
    for (const k of ['ZZTIDAKADA', '99999999', '%20', 'a%2Fb']) {
      const j = await panggil(request, 'GET', `${C}/${k}`, { headers: h });
      expect(j.s, `detail "${k}"`).toBe(404);
    }
  });

  test('[Positif] PRA-06 export → tautan .xlsx yang bisa diunduh', async ({ request }) => {
    const h = await authHdr(request);
    const j = await panggil(request, 'GET', `${C}/export`, { headers: h });
    expect(j.s).toBe(200);
    const url = String(j.b?.result ?? '');
    expect(url).toMatch(/^https?:\/\/.+\.xlsx$/);
    const f = await request.get(url);
    expect(f.status(), 'file export bisa diunduh').toBe(200);
    expect((await f.body()).subarray(0, 2).toString(), 'isi file = Excel (zip "PK")').toBe('PK');
  });

  test('[Dampak] PRA-07 vessel_count = jumlah kapal di master Kapal; branch_count = jumlah cabang di menu Cabang', async ({ request }) => {
    test.setTimeout(180_000);
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const kapal: Record<string, number> = {};
    for (const st of ['active', 'inactive']) {
      const j = await panggil(request, 'GET', V, { headers: h, params: { limit: 200, 'status[]': st }, diam: true });
      for (const v of (j.b?.result?.content?.[0]?.rows ?? []) as any[]) {
        const c = (await kapalDetail(request, h, v.vehicle_code))?.company_code;
        if (c) kapal[c] = (kapal[c] ?? 0) + 1;
      }
    }
    const cabang: Record<string, number> = {};
    const b = await panggil(request, 'GET', 'cms/branches', { headers: h, params: { page: 1, limit: 200 }, diam: true });
    for (const x of (b.b?.result?.content?.[0]?.rows ?? []) as any[]) if (x.company_code) cabang[x.company_code] = (cabang[x.company_code] ?? 0) + 1;
    const bedaKapal = rows.filter((r) => Number(r.vessel_count) !== (kapal[r.code] ?? 0)).map((r) => `${r.code}: daftar ${r.vessel_count}, master Kapal ${kapal[r.code] ?? 0}`);
    const bedaCabang = rows.filter((r) => Number(r.branch_count) !== (cabang[r.code] ?? 0)).map((r) => `${r.code}: daftar ${r.branch_count}, menu Cabang ${cabang[r.code] ?? 0}`);
    catatTemuan({
      id: 'PRA-T07a', judul: '"Jumlah Kapal" perusahaan tidak sama dengan jumlah kapal di master Kapal (= PR-T05)',
      langkah: [LOGIN, `GET ${C} → vessel_count`, `GET ${V} (aktif + nonaktif) → detail tiap kapal → company_code`],
      ekspektasi: 'vessel_count = jumlah kapal yang company_code-nya perusahaan itu', aktual: bedaKapal.join('; '), lolos: bedaKapal.length === 0,
    });
    catatTemuan({
      id: 'PRA-T07b', judul: '"Jumlah Cabang" perusahaan tidak sama dengan jumlah cabang di menu Cabang (= PR-T06)',
      langkah: [LOGIN, `GET ${C} → branch_count`, 'GET cms/branches → company_code'],
      ekspektasi: 'branch_count = jumlah cabang perusahaan itu', aktual: bedaCabang.join('; '), lolos: bedaCabang.length === 0,
    });
  });

  test('[Dampak] PRA-08 pilihan "Perusahaan" di form Kapal (cms/option/company) = semua perusahaan Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const aktif = (await daftar(request, h, { 'status[]': 'active' })).rows.map((r) => String(r.code)).sort();
    const opsi = (await opsiPerusahaan(request, h)).sort();
    expect(opsi).toEqual(aktif);
  });
});

/* =========================== B. VALIDASI SIMPAN =========================== */
test.describe('Perusahaan API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 (data yang lolos langsung dihapus lagi)');

  test('[Negatif] PRA-11 kode / nama kosong (atau hanya spasi) → 422', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PRA-T11a', 'Perusahaan tanpa kode diterima', isi({ code: '' }));
    await harusDitolak(request, h, 'PRA-T11b', 'Perusahaan dengan kode spasi saja diterima', isi({ code: '   ' }));
    await harusDitolak(request, h, 'PRA-T11c', 'Perusahaan tanpa nama diterima', isi({ name: '' }));
    await harusDitolak(request, h, 'PRA-T11d', 'Perusahaan dengan nama spasi saja diterima', isi({ name: '   ' }));
    await harusDitolak(request, h, 'PRA-T11e', 'Simpan tanpa isi apa pun diterima', {});
  });

  test('[Negatif] PRA-12 kode huruf kecil / berspasi / bersimbol → ditolak (layar: hanya A-Z 0-9 _ -)', async ({ request }) => {
    const h = await authHdr(request);
    const t = 'Kode perusahaan dengan format tidak sah diterima server (layar membatasi A-Z 0-9 _ -) (= PR-T03)';
    await harusDitolak(request, h, 'PRA-T12a', `${t} — huruf kecil`, isi({ code: `qapr${acak(3).toLowerCase()}` }), 'Ditolak 422 atau disimpan dalam huruf besar', true);
    await harusDitolak(request, h, 'PRA-T12b', `${t} — spasi`, isi({ code: `${AW} ${acak(2)}` }));
    await harusDitolak(request, h, 'PRA-T12c', `${t} — simbol #`, isi({ code: `${AW}#${acak(2)}` }));
    await harusDitolak(request, h, 'PRA-T12d', `${t} — garis miring`, isi({ code: `${AW}/${acak(2)}` }));
  });

  test('[Edge] PRA-13 panjang melebihi batas: kode 11+, nama 101, telepon 31, email 101, alamat 256 → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PRA-T13a', 'Kode perusahaan lebih dari 10 karakter diterima', isi({ code: AW + acak(8) }));
    await harusDitolak(request, h, 'PRA-T13b', 'Nama perusahaan lebih dari 100 karakter diterima', isi({ name: 'PT QA ' + 'N'.repeat(95) }));
    await harusDitolak(request, h, 'PRA-T13c', 'Telepon lebih dari 30 karakter diterima', isi({ phone: '0'.repeat(31) }));
    await harusDitolak(request, h, 'PRA-T13d', 'Email lebih dari 100 karakter diterima', isi({ email: 'q'.repeat(89) + '@contoh.co.id' }));
    await harusDitolak(request, h, 'PRA-T13e', 'Alamat lebih dari 255 karakter diterima', isi({ address: 'A'.repeat(256) }));
  });

  test('[Negatif] PRA-14 telepon berisi huruf & email tidak sah → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PRA-T14a', 'Telepon perusahaan berisi huruf diterima server (= PR-T02)', isi({ phone: '08abc' }));
    for (const [i, e] of ['abc@', 'abc.com', 'a b@c.id', '@contoh.co.id'].entries())
      await harusDitolak(request, h, `PRA-T14${'bcde'[i]}`, `Email tidak sah "${e}" diterima server (= PR-T09)`, isi({ email: e }));
  });

  test('[Negatif] PRA-15 is_active bukan 0/1, ubah (id) perusahaan yang tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PRA-T15a', 'is_active bernilai 5 diterima', isi({ is_active: 5 }));
    const kode = AW + acak(4);
    await harusDitolak(request, h, 'PRA-T15b', 'Ubah perusahaan yang tidak ada (id palsu) malah membuat data baru', isi({ id: 'ZZTIDAKADA', code: kode }), 'Ditolak 404/422, tidak ada data baru');
  });
});

/* =========================== C. SIKLUS DATA UJI & DAMPAK =========================== */
test.describe('Perusahaan API — tambah, ubah, aktivasi, dampak ke Kapal, hapus', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');
  let dibuat = false;
  let kapal = '';

  test('[Positif] PRA-20 tambah perusahaan uji → detail sama; Aktif; Jumlah Cabang 0 & Kapal 0; muncul di pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const data = isi({ code: KODE, name: NAMA, phone: '(021) 555-0101', email: 'qa.auto@contoh.co.id', address: 'Jl. QA No. 1, Jakarta' });
    const r = await simpan(request, h, data);
    expect(r.s).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    dibuat = !!d;
    expect(d, 'tersimpan').not.toBeNull();
    expect({ code: d.code, name: d.name, phone: d.phone, email: d.email, address: d.address, is_active: d.is_active }).toEqual({ code: KODE, name: NAMA, phone: data.phone, email: data.email, address: data.address, is_active: 1 });
    const baris = (await daftar(request, h, { search: KODE })).rows.find((x) => x.code === KODE);
    expect([baris?.status, Number(baris?.branch_count), Number(baris?.vessel_count)]).toEqual(['Active', 0, 0]);
    expect(await opsiPerusahaan(request, h)).toContain(KODE);
  });

  test('[Negatif] PRA-17 kode kembar (tambah lagi kode yang sama) → ditolak; data lama tidak tertimpa', async ({ request }) => {
    test.skip(!dibuat, 'PRA-20 gagal');
    const h = await authHdr(request);
    const r = await simpan(request, h, isi({ code: KODE, name: 'PT QA TIMPA' }));
    const d = await detail(request, h, KODE);
    const jumlah = (await daftar(request, h, { search: KODE })).rows.filter((x) => x.code === KODE).length;
    catatTemuan({
      id: 'PRA-T17', judul: 'Tambah perusahaan dengan kode yang sudah ada diterima / menimpa data lama',
      langkah: [LOGIN, `POST ${C} { code: "${KODE}" (sudah ada), name: "PT QA TIMPA" } tanpa id`],
      ekspektasi: 'Ditolak 422 "kode sudah dipakai"; nama lama tetap', aktual: `${r.s} ${r.b?.message ?? ''}; nama sekarang "${d?.name}", jumlah baris ${jumlah}`,
      lolos: r.s >= 400 && r.s < 500 && d?.name === NAMA && jumlah === 1,
    });
    if (d && d.name !== NAMA) await simpan(request, h, isi({ id: KODE, code: KODE, name: NAMA, phone: d.phone, email: d.email, address: d.address }));
    expect(r.s).toBeLessThan(500);
  });

  test('[Positif/Edge] PRA-21 ubah nama (karakter khusus), telepon, email & alamat kosong → tersimpan; daftar & pilihan form Kapal ikut berubah', async ({ request }) => {
    test.skip(!dibuat, 'PRA-20 gagal');
    const h = await authHdr(request);
    const nama = `PT QA "O'Neil" & Rekan ${KODE}`;
    const r = await simpan(request, h, { id: KODE, code: KODE, name: nama, phone: '0812-0000-0000', email: 'ubah@contoh.co.id', address: '', is_active: 1 });
    expect(r.s).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([d.name, d.phone, d.email, d.address ?? '']).toEqual([nama, '0812-0000-0000', 'ubah@contoh.co.id', '']);
    expect((await daftar(request, h, { search: KODE })).rows.find((x) => x.code === KODE)?.name).toBe(nama);
    const opsi = (((await panggil(request, 'GET', 'cms/option/company', { headers: h, diam: true })).b?.result ?? []) as any[]).find((o) => o.value === KODE);
    expect(opsi?.label, 'nama baru di pilihan form Kapal').toBe(nama);
    await simpan(request, h, { id: KODE, code: KODE, name: NAMA, phone: '021123456', email: 'qa@contoh.co.id', address: 'Jl. QA No. 1', is_active: 1 });
  });

  test('[Dampak] PRA-22 nonaktifkan (activation) → Nonaktif, hilang dari pilihan form Kapal; aktifkan lagi → muncul lagi', async ({ request }) => {
    test.skip(!dibuat, 'PRA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    expect((await detail(request, h, KODE))?.is_active).toBe(0);
    expect((await daftar(request, h, { 'status[]': 'inactive', search: KODE })).rows.map((x) => x.code)).toContain(KODE);
    expect(await opsiPerusahaan(request, h), 'Nonaktif tidak boleh jadi pilihan').not.toContain(KODE);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    expect((await detail(request, h, KODE))?.is_active).toBe(1);
    expect(await opsiPerusahaan(request, h)).toContain(KODE);
  });

  test('[Dampak] PRA-23 kapal uji memakai perusahaan uji → vessel_count = 1', async ({ request }) => {
    test.skip(!dibuat || !kapalContoh || !kelasAktif, 'PRA-20 gagal / kapal contoh atau kelas aktif tidak terbaca');
    const h = await authHdr(request);
    const data = kapalBaru(KODE);
    const r = await panggil(request, 'POST', V, { headers: h, data });
    expect(r.s, 'kapal uji tersimpan').toBeLessThan(300);
    kapal = data.vehicle_code;
    expect((await kapalDetail(request, h, kapal))?.company_code).toBe(KODE);
    expect(Number((await daftar(request, h, { search: KODE })).rows.find((x) => x.code === KODE)?.vessel_count)).toBe(1);
  });

  test('[Negatif] PRA-24 ganti KODE perusahaan yang dipakai kapal → seharusnya ditolak (layar: kode terkunci)', async ({ request }) => {
    test.skip(!kapal, 'PRA-23 gagal');
    const h = await authHdr(request);
    const baru = AW + acak(4);
    const r = await simpan(request, h, { id: KODE, code: baru, name: NAMA, phone: '021123456', email: 'qa@contoh.co.id', address: 'Jl. QA No. 1', is_active: 1 });
    const lama = await detail(request, h, KODE);
    const pindah = await detail(request, h, baru);
    const kp = await kapalDetail(request, h, kapal);
    catatTemuan({
      id: 'PRA-T24', judul: 'Kode perusahaan yang sudah dipakai kapal masih bisa diubah lewat API (= PR-T04/T07)',
      langkah: [LOGIN, `Kapal uji ${kapal} memakai perusahaan ${KODE}`, `POST ${C} { id: "${KODE}", code: "${baru}", … }`],
      ekspektasi: 'Ditolak (kode terkunci); perusahaan tetap berkode lama',
      aktual: `${r.s} ${r.b?.message ?? ''}; kode lama ${lama ? 'masih ada' : 'HILANG'}, kode baru ${pindah ? 'ADA' : 'tidak ada'}, company_code kapal = "${kp?.company_code}"`,
      lolos: !!lama && !pindah,
    });
    // kembalikan bila berhasil diganti
    if (pindah && !lama) await simpan(request, h, { id: baru, code: KODE, name: NAMA, phone: '021123456', email: 'qa@contoh.co.id', address: 'Jl. QA No. 1', is_active: 1 });
    expect(r.s).toBeLessThan(500);
    expect(await detail(request, h, KODE), 'perusahaan uji kembali ke kode lama').not.toBeNull();
  });

  test('[Negatif] PRA-25 hapus perusahaan yang masih dipakai kapal → seharusnya ditolak', async ({ request }) => {
    test.skip(!kapal, 'PRA-23 gagal');
    const h = await authHdr(request);
    const r = await aksi(request, h, 'delete', [KODE]);
    const masih = await detail(request, h, KODE);
    const kp = await kapalDetail(request, h, kapal);
    catatTemuan({
      id: 'PRA-T25', judul: 'Perusahaan yang masih dipakai kapal bisa dihapus lewat API (= PR-T08)',
      langkah: [LOGIN, `Kapal uji ${kapal} memakai perusahaan ${KODE}`, `POST ${C}/action { action: "delete", ids: ["${KODE}"] }`],
      ekspektasi: 'Ditolak dengan pesan jelas (masih dipakai kapal); perusahaan tetap ada',
      aktual: `${r.s} ${r.b?.message ?? ''}; perusahaan ${masih ? 'masih ada' : 'TERHAPUS'}; kapal ${kapal} company_code = "${kp?.company_code}"`,
      lolos: !!masih,
    });
    if (r.s >= 400) expect(String(r.b?.message ?? ''), 'pesan penolakan tidak membocorkan nama tabel/SQL').not.toMatch(/SQLSTATE|foreign key|constraint|`\w+`\./i);
    if (!masih) { // pulihkan agar test berikutnya tetap jalan
      await simpan(request, h, isi({ code: KODE, name: NAMA }));
      dibuat = !!(await detail(request, h, KODE));
    }
    expect(r.s).toBeLessThan(500);
  });

  test('[Negatif] PRA-26 kapal baru memakai perusahaan NONAKTIF → seharusnya ditolak', async ({ request }) => {
    test.skip(!kapalContoh || !kelasAktif, 'kapal contoh / kelas aktif tidak terbaca');
    const h = await authHdr(request);
    expect((await simpan(request, h, isi({ code: KODE_NON, name: `PT QA AUTO ${KODE_NON}`, is_active: 0 }))).s).toBeLessThan(300);
    expect((await detail(request, h, KODE_NON))?.is_active, 'perusahaan uji tersimpan Nonaktif sejak awal').toBe(0);
    const data = kapalBaru(KODE_NON);
    const r = await panggil(request, 'POST', V, { headers: h, data });
    const kp = await kapalDetail(request, h, data.vehicle_code);
    if (kp) await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: [data.vehicle_code] }, diam: true });
    catatTemuan({
      id: 'PRA-T26', judul: 'Kapal baru bisa memakai perusahaan yang Nonaktif',
      langkah: [LOGIN, `POST ${C} { code: "${KODE_NON}", is_active: 0 }`, `POST ${V} { vehicle_code: "${data.vehicle_code}", company_code: "${KODE_NON}", … }`],
      ekspektasi: 'Ditolak 422 (perusahaan tidak aktif — di layar tidak bisa dipilih)', aktual: kp ? `Diterima (${r.s}) dan tersimpan (sudah dihapus lagi)` : `${r.s} ${r.b?.message ?? ''}`,
      lolos: !kp,
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Positif] PRA-27 hapus kapal uji lalu perusahaan uji (hapus massal 2 kode) → hilang dari daftar & pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    if (kapal) await panggil(request, 'POST', `${V}/action`, { headers: h, data: { action: 'delete', ids: [kapal] } });
    const ada = [KODE, KODE_NON];
    for (const k of ada) expect(await detail(request, h, k), `${k} ada sebelum dihapus`).not.toBeNull();
    expect((await aksi(request, h, 'delete', ada)).s).toBeLessThan(300);
    for (const k of ada) expect(await detail(request, h, k), `${k} terhapus`).toBeNull();
    expect((await kodeUji(request, h)).filter((k) => ada.includes(k))).toEqual([]);
    const opsi = await opsiPerusahaan(request, h);
    expect(ada.filter((k) => opsi.includes(k))).toEqual([]);
  });
});
