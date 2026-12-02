import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, cariKunci, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › GOLONGAN KENDARAAN  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/vehicle-classes):
 *   daftar  GET  cms/vehicle-classes?page&limit&search&categories[]&status[]   (result.content[0].rows; id = kode)
 *   detail  GET  cms/vehicle-classes/{kode}
 *   simpan  POST cms/vehicle-classes  (tanpa id = tambah, dengan id = ubah)
 *           { code, name, description, category: two_wheeler|passenger|goods, max_length, max_passengers, sup_value, order, is_active }
 *   aksi    POST cms/vehicle-classes/action  { action: delete|activation, ids: [kode] }
 *   pilihan golongan form Kapal: GET cms/option/vehicle-class   ·   kapal: cms/vessels/{kode}.vehicle_classes[{ code, qty }]
 *   web Ferizy: POST https://dev.asdpv2.garudakreasi.com/api/asmat/form_options → tiketux.result.golongan[{ kode, jenis, max_penumpang }]
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya golongan uji QAG… dan kapal uji NONAKTIF QAGPK… (hanya untuk GKA-23) — keduanya dihapus lagi.
 *  - Golongan uji yang Aktif muncul sebentar di pilihan web Ferizy (dev), sama seperti test layar GK-51a.
 *  - Golongan & kapal asli hanya DIBACA.
 * ID: GKA-01..24, temuan GKA-T…
 */

const G = 'cms/vehicle-classes';
const AW = 'QAG';
const AW_KAPAL = 'QAGPK';
const KAPAL_CONTOH = 'FETW354';
const UJI = 'cms/capacity/departures/2027-05-02/1';
const WEB_BERANDA = 'https://dev.asdpv2.garudakreasi.com/';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const kodeBaru = () => `${AW}${acak(4)}`;
const golBaru = (ubah: Record<string, unknown> = {}) => ({
  code: kodeBaru(), name: `QA GOL ${acak(5)}`, description: 'QA automation API', category: 'passenger',
  max_length: 5, max_passengers: 4, sup_value: 1.25, order: 900 + Math.floor(Math.random() * 90), is_active: 1, ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', G, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, kode: string) => (await daftar(request, h, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, kode: string) => {
  const j = await panggil(request, 'GET', `${G}/${encodeURIComponent(kode)}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: string[]) => panggil(request, 'POST', `${G}/action`, { headers: h, data: { action, ids } });
const opsi = async (request: APIRequestContext, h: Hdr) => ((await panggil(request, 'GET', 'cms/option/vehicle-class', { headers: h, diam: true })).b?.result ?? []) as any[];
const diOpsi = async (request: APIRequestContext, h: Hdr, kode: string) => (await opsi(request, h)).find((x) => x.value === kode) ?? null;

/** Pilihan golongan di web Ferizy (web meminta token CSRF: cookie wl_csrf dari beranda → header x-wl-csrf). */
async function golonganWeb(request: APIRequestContext): Promise<any[]> {
  for (let i = 0; i < 3; i++) {
    try {
      await request.get(WEB_BERANDA);
      const csrf = (await request.storageState()).cookies.find((c) => c.name === 'wl_csrf')?.value ?? '';
      const r = await request.post(WEB_BERANDA + 'api/asmat/form_options', { multipart: { ispp: '0' }, headers: { Accept: 'application/json', 'x-wl-csrf': csrf } });
      const k = cariKunci(await r.json().catch(() => undefined), 'golongan');
      if (Array.isArray(k)) return k;
    } catch { /* ulang */ }
    await new Promise((s) => setTimeout(s, 1500));
  }
  throw new Error('Gagal membaca golongan dari web Ferizy (api/asmat/form_options)');
}
const diWeb = async (request: APIRequestContext, kode: string) => (await golonganWeb(request)).find((x) => x.kode === kode) ?? null;

async function bersihkan(request: APIRequestContext, h: Hdr) {
  for (const st of ['active', 'inactive']) {
    const kapal = ((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st, search: AW_KAPAL }, diam: true })).b?.result?.content?.[0]?.rows ?? [])
      .filter((x: any) => String(x.vehicle_code).startsWith(AW_KAPAL)).map((x: any) => x.vehicle_code);
    if (kapal.length) await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: kapal }, diam: true });
  }
  const ids = (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).startsWith(AW)).map((x) => x.code);
  if (ids.length) await panggil(request, 'POST', `${G}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  return (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).startsWith(AW)).length;
}
async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', G, { headers: h, data: isi });
  const kode = String(isi.code ?? '');
  return { ...j, baris: (await cariKode(request, h, kode)) ?? (await cariKode(request, h, kode.toUpperCase())) };
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  const tersimpan = r.baris ?? (r.s < 300 ? (await daftar(request, h, { search: String(isi.name).slice(0, 40) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, 'delete', [tersimpan.code]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${G} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: ${tersimpan.code} SUP ${tersimpan.sup_value}, urutan ${tersimpan.order}, maks penumpang ${tersimpan.max_passengers}` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 60)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

test.describe.configure({ mode: 'serial' });

let KODE = '', NAMA = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} golongan uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Golongan Kendaraan API — baca', () => {
  test('[Positif] GKA-01 daftar: kolom lengkap; filter kategori & status; cari kode/nama (huruf kecil); karakter khusus bukan 500; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    console.log(`[INFO] GKA-01 ${rows.length} golongan: ${rows.map((r) => `${r.order}.${r.code}=${r.name} SUP ${r.sup_value}${r.is_active ? '' : '(nonaktif)'}`).join(' | ')}`);
    const salah: string[] = [];
    const kunci = ['order', 'code', 'name', 'category', 'description', 'max_length', 'max_passengers', 'sup_value', 'status', 'is_active'];
    for (const r of rows) if (kunci.some((k) => !(k in r))) salah.push(`${r.code}: kolom hilang`);
    const label: Record<string, string> = { two_wheeler: 'Two/Three Wheeler', passenger: 'Passenger Vehicle', goods: 'Goods Vehicle' };
    for (const [kat, lbl] of Object.entries(label)) {
      const f = (await daftar(request, h, { 'categories[]': kat })).rows;
      const harap = rows.filter((x) => x.category === lbl).length;
      if (f.length !== harap || f.some((x) => x.category !== lbl)) salah.push(`kategori ${kat}: ${f.length} (harusnya ${harap})`);
    }
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      const harap = rows.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (f.length !== harap) salah.push(`status ${st}: ${f.length} (harusnya ${harap})`);
    }
    if ((await daftar(request, h, { search: 'IVA' })).rows.every((x) => x.code !== 'IVA')) salah.push('cari kode IVA tidak ketemu');
    const kecil = (await daftar(request, h, { search: 'truk' })).rows;
    if (!kecil.length || kecil.some((x) => !/truk/i.test(`${x.code} ${x.name} ${x.description}`))) salah.push(`cari "truk": ${kecil.map((x) => x.code).join(',')}`);
    for (const k of ['%', '\\', "'", '<script>']) if ((await daftar(request, h, { search: k })).s >= 500) salah.push(`cari ${k} → 5xx`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] GKA-01 ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] GKA-02 data wajar: nomor urutan unik; SUP > 0 & ≤ 999,99 (2 desimal); maks penumpang ≥ 1; nama unik', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const urut = rows.map((r) => r.order);
    const kembar = [...new Set(urut.filter((x, i) => urut.indexOf(x) !== i))].map((o) => `urutan ${o}: ${rows.filter((r) => r.order === o).map((r) => r.code).join(' & ')}`);
    catatTemuan({
      id: 'GKA-T01', judul: 'Nomor urutan golongan kendaraan kembar di master (sama dengan GK-T07)',
      langkah: [LOGIN, `GET ${G}?limit=100`], ekspektasi: 'Nomor urutan unik (urutan tampil di web & form tidak ambigu)', aktual: kembar.join(' | '), lolos: kembar.length === 0,
    });
    const aneh: string[] = [];
    for (const r of rows) {
      if (!(r.sup_value > 0 && r.sup_value <= 999.99) || Math.round(r.sup_value * 100) !== r.sup_value * 100) aneh.push(`${r.code}: SUP ${r.sup_value}`);
      if (!(Number.isInteger(r.max_passengers) && r.max_passengers >= 1)) aneh.push(`${r.code}: maks penumpang ${r.max_passengers}`);
    }
    const sup = rows.filter((r) => r.code !== 'TES3').map((r) => r.sup_value);
    const pencilan = rows.filter((r) => r.sup_value > Math.max(...sup, 0) * 2).map((r) => `${r.code} (${r.name}): SUP ${r.sup_value} vs maks golongan lain ${Math.max(...sup)}`);
    catatTemuan({
      id: 'GKA-T02', judul: 'Data golongan kendaraan tidak wajar (SUP di luar 0–999,99, maks penumpang kosong / < 1)',
      langkah: [LOGIN, `GET ${G}?limit=100`], ekspektasi: 'SUP > 0 dan ≤ 999,99 (2 desimal); maks penumpang bilangan bulat ≥ 1', aktual: aneh.join(' | '), lolos: aneh.length === 0,
    });
    if (pencilan.length) console.log(`[INFO] GKA-02 SUP jauh di atas golongan lain (cek wajar?): ${pencilan.join(' | ')}`);
    const nama = rows.map((r) => String(r.name).trim().toUpperCase());
    const namaKembar = [...new Set(nama.filter((x, i) => nama.indexOf(x) !== i))];
    expect(namaKembar, 'nama golongan unik').toEqual([]);
  });

  test('[Positif] GKA-03 detail = daftar (kategori, SUP, urutan, panjang & maks penumpang, status)', async ({ request }) => {
    const h = await authHdr(request);
    const label: Record<string, string> = { two_wheeler: 'Two/Three Wheeler', passenger: 'Passenger Vehicle', goods: 'Goods Vehicle' };
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.code);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      for (const k of ['name', 'description', 'max_length', 'max_passengers', 'sup_value', 'order', 'is_active']) if (String(d[k] ?? '') !== String(r[k] ?? '')) salah.push(`${r.code}.${k}: ${r[k]} ≠ ${d[k]}`);
      if (label[d.category] !== r.category) salah.push(`${r.code}.category: ${r.category} ≠ ${d.category}`);
    }
    catatTemuan({
      id: 'GKA-T03', judul: 'Detail golongan kendaraan berbeda dengan daftar', langkah: [LOGIN, `GET ${G}`, `GET ${G}/{kode} tiap golongan`],
      ekspektasi: 'Sama persis', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] GKA-04 semua golongan yang dipakai kapal masih ada di master', async ({ request }) => {
    const h = await authHdr(request);
    const master = new Map((await daftar(request, h)).rows.map((r) => [r.code, r]));
    const kapal: any[] = [];
    for (const st of ['active', 'inactive']) kapal.push(...((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st }, diam: true })).b?.result?.content?.[0]?.rows ?? []));
    const yatim: string[] = [];
    const nonaktif: string[] = [];
    for (const v of kapal) {
      const d = (await panggil(request, 'GET', `cms/vessels/${encodeURIComponent(v.vehicle_code)}`, { headers: h, diam: true })).b?.result;
      for (const g of d?.vehicle_classes ?? []) {
        const m = master.get(g.code);
        if (!m) yatim.push(`${v.vehicle_code}: golongan ${g.code} (qty ${g.qty})`);
        else if (!m.is_active && v.is_active) nonaktif.push(`${v.vehicle_code}: ${g.code} (nonaktif) qty ${g.qty}`);
      }
    }
    console.log(`[INFO] GKA-04 diperiksa ${kapal.length} kapal; golongan yatim ${yatim.length}; golongan nonaktif di kapal aktif ${nonaktif.length}`);
    catatTemuan({
      id: 'GKA-T04', judul: 'Kapal masih menyimpan kapasitas untuk golongan kendaraan yang sudah DIHAPUS dari master (data yatim)',
      langkah: [LOGIN, 'GET cms/vessels (aktif & nonaktif)', 'GET cms/vessels/{kode} → vehicle_classes', `Bandingkan kode dengan GET ${G}`],
      ekspektasi: 'Setiap golongan di kapal ada di master', aktual: yatim.slice(0, 6).join(' | '), lolos: yatim.length === 0,
    });
  });

  test('[Dampak] GKA-05 pilihan golongan form Kapal = golongan Aktif (SUP sama); SUP / unit di keberangkatan uji = SUP master', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const o = await opsi(request, h);
    expect(o.map((x) => x.value).sort(), 'pilihan = golongan aktif').toEqual(rows.filter((r) => r.is_active).map((r) => r.code).sort());
    const beda: string[] = [];
    for (const x of o) { const r = rows.find((y) => y.code === x.value); if (r && Number(x.data?.sup_value) !== Number(r.sup_value)) beda.push(`${x.value}: pilihan ${x.data?.sup_value} ≠ master ${r.sup_value}`); }
    const al = (await panggil(request, 'GET', `${UJI}/allocations`, { headers: h, params: { resource: 'vehicle' }, diam: true })).b?.result;
    for (const g of al?.golongan ?? []) { const r = rows.find((y) => y.code === g.code); if (r && Number(g.sup_per_unit) !== Number(r.sup_value)) beda.push(`keberangkatan uji ${g.code}: SUP/unit ${g.sup_per_unit} ≠ master ${r.sup_value}`); }
    catatTemuan({
      id: 'GKA-T05', judul: 'Nilai SUP di pilihan form Kapal / alokasi keberangkatan berbeda dengan master Golongan',
      langkah: [LOGIN, 'GET cms/option/vehicle-class', `GET ${UJI}/allocations?resource=vehicle`, `Bandingkan dengan GET ${G}`],
      ekspektasi: 'SUP sama dengan master', aktual: beda.join(' | '), lolos: beda.length === 0,
    });
  });

  test('[Dampak] GKA-06 pilihan golongan di web Ferizy = golongan Aktif (kode, nama jenis, maks penumpang)', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const web = await golonganWeb(request);
    const beda: string[] = [];
    for (const r of rows.filter((x) => x.is_active)) {
      const w = web.find((x) => x.kode === r.code);
      if (!w) beda.push(`${r.code} (Aktif) tidak ada di web`);
      else {
        if (w.jenis !== r.name) beda.push(`${r.code}: jenis web "${w.jenis}" ≠ CMS "${r.name}"`);
        if (r.max_passengers !== null && w.max_penumpang !== r.max_passengers) beda.push(`${r.code}: maks penumpang web ${w.max_penumpang} ≠ CMS ${r.max_passengers}`);
      }
    }
    for (const w of web) { const r = rows.find((x) => x.code === w.kode); if (!r) beda.push(`${w.kode} ada di web tapi tidak ada di CMS`); else if (!r.is_active) beda.push(`${w.kode} Nonaktif di CMS tapi ada di web`); }
    console.log(`[INFO] GKA-06 web ${web.length} golongan; beda: ${beda.length}`);
    catatTemuan({
      id: 'GKA-T06', judul: 'Pilihan golongan kendaraan di web Ferizy tidak sama dengan master Golongan Kendaraan CMS (sama dengan GK-T20)',
      langkah: [LOGIN, `GET ${G}`, 'POST web api/asmat/form_options → golongan'], ekspektasi: 'Semua golongan Aktif ada di web dengan nama & maks penumpang sama; Nonaktif tidak ada',
      aktual: beda.join(' | '), lolos: beda.length === 0,
    });
  });

  test('[Negatif] GKA-07 tanpa token / token palsu: daftar, detail, tambah, aksi, pilihan → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = golBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', G, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${G}/IVA`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', G, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${G}/action`, { headers: hh, data: { action: 'activation', ids: ['IVA'] } })).s);
      hasil.push((await panggil(request, 'GET', 'cms/option/vehicle-class', { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await cariKode(request, h, String(isi.code)), 'golongan uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, 'IVA'))?.is_active, 'IVA tetap aktif').toBe(1);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Golongan Kendaraan API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] GKA-10 simpan kosong → 422 dengan 5 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', G, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['category', 'code', 'is_active', 'name', 'sup_value']);
  });

  test('[Negatif] GKA-11 kode bersimbol / 11 karakter; nama 51 karakter; kategori ngawur; SUP -1 / 0 / 1000 / 1,234; panjang -3; maks penumpang -2 / 0; status 5 → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    // huruf kecil: boleh ditolak ATAU dinormalkan jadi HURUF BESAR — salah hanya bila tersimpan huruf kecil
    const kecil = `qag${acak(3).toLowerCase()}`;
    const rk = await tambah(request, h, golBaru({ code: kecil }));
    const tersimpanKecil = (await daftar(request, h, { search: kecil })).rows.find((x) => x.code === kecil);
    for (const x of [rk.baris, tersimpanKecil]) if (x) await aksi(request, h, 'delete', [x.code]);
    catatTemuan({
      id: 'GKA-T11', judul: 'Kode golongan huruf kecil tersimpan apa adanya (tidak dinormalkan ke huruf besar)',
      langkah: [LOGIN, `POST ${G} { code: "${kecil}", … }`], ekspektasi: 'Ditolak 422, ATAU tersimpan sebagai huruf besar',
      aktual: `${rk.s}; tersimpan ${tersimpanKecil ? `"${tersimpanKecil.code}"` : rk.baris ? `"${rk.baris.code}"` : '-'}`, lolos: !tersimpanKecil,
    });
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima kode golongan bersimbol / berspasi', golBaru({ code: `QA G#${acak(2)}` }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima kode golongan 11 karakter (layar maks 10)', golBaru({ code: `${AW}${'X'.repeat(8)}` }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima nama golongan 51 karakter (layar maks 50)', golBaru({ name: `QA ${'N'.repeat(48)}` }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima kategori golongan yang tidak dikenal', golBaru({ category: 'abc' }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima Nilai SUP minus (-1)', golBaru({ sup_value: -1 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima Nilai SUP 0 untuk golongan kendaraan (keterangan form: "Wajib > 0") — sama dengan GK-T03', golBaru({ sup_value: 0 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima Nilai SUP 1000 (maks 999,99)', golBaru({ sup_value: 1000 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima Nilai SUP 3 desimal (1,234)', golBaru({ sup_value: 1.234 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima panjang maksimal minus (-3)', golBaru({ max_length: -3 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima maks penumpang minus (-2)', golBaru({ max_passengers: -2 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima maks penumpang 0 (layar: bilangan bulat minimal 1)', golBaru({ max_passengers: 0 }));
    await harusDitolak(request, h, 'GKA-T11', 'Server menerima status aktif yang tidak sah (is_active 5)', golBaru({ is_active: 5 }));
  });

  test('[Positif] GKA-20 tambah golongan uji Aktif → ada di daftar, pilihan Kapal & web Ferizy', async ({ request }) => {
    const h = await authHdr(request);
    const isi = golBaru();
    const r = await tambah(request, h, isi);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.baris, 'muncul di daftar').not.toBeNull();
    KODE = String(isi.code); NAMA = String(isi.name); siap = true;
    const d = await detail(request, h, KODE);
    expect([d.name, d.category, Number(d.sup_value), d.max_passengers, d.is_active]).toEqual([NAMA, 'passenger', 1.25, 4, 1]);
    expect(Number((await diOpsi(request, h, KODE))?.data?.sup_value), 'ada di pilihan Kapal dengan SUP 1,25').toBe(1.25);
    const w = await diWeb(request, KODE);
    catatTemuan({
      id: 'GKA-T20', judul: 'Golongan kendaraan baru (Aktif) tidak muncul di pilihan golongan web Ferizy',
      langkah: [LOGIN, `POST ${G} golongan ${KODE} Aktif`, 'POST web api/asmat/form_options → golongan'], ekspektasi: `${KODE} ada di web, jenis "${NAMA}", maks penumpang 4`,
      aktual: w ? JSON.stringify(w).slice(0, 200) : 'Tidak ada di web', lolos: !!w && w.jenis === NAMA && w.max_penumpang === 4,
    });
  });

  test('[Negatif] GKA-12 kode golongan dobel → ditolak, tidak ada data ganda', async ({ request }) => {
    test.skip(!siap, 'GKA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', G, { headers: h, data: golBaru({ code: KODE, name: 'QA GOL GANDA' }) });
    const d = await detail(request, h, KODE);
    const sama = (await daftar(request, h, { search: KODE })).rows.filter((x) => x.code === KODE);
    catatTemuan({
      id: 'GKA-T12', judul: 'Kode golongan ganda diterima / menimpa golongan yang sudah ada', langkah: [LOGIN, `POST ${G} (tanpa id) dengan kode ${KODE} yang sudah ada`],
      ekspektasi: 'Ditolak 422; data lama tidak berubah', aktual: `${r.s} ${r.b?.message ?? ''}; baris ${sama.length}; nama sekarang "${d?.name}"`,
      lolos: r.s === 422 && sama.length === 1 && d?.name === NAMA,
    });
  });

  test('[Edge] GKA-13 nama sama / nomor urutan sama dengan golongan lain → ditolak', async ({ request }) => {
    test.skip(!siap, 'GKA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'GKA-T13', 'Nama golongan yang sudah dipakai diterima (sama dengan GK-T06)', golBaru({ name: NAMA }), 'Ditolak 422 "nama golongan sudah dipakai"');
    const urutanIVA = (await detail(request, h, 'IVA'))?.order;
    await harusDitolak(request, h, 'GKA-T13', `Nomor urutan yang sudah dipakai golongan IVA (${urutanIVA}) diterima (sama dengan GK-T07)`, golBaru({ order: urutanIVA }), 'Ditolak 422 "nomor urutan sudah dipakai"');
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Golongan Kendaraan API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  const isiUbah = (d: any, ubah: Record<string, unknown> = {}) => ({
    id: d.code, code: d.code, name: d.name, description: d.description, category: d.category, max_length: d.max_length,
    max_passengers: d.max_passengers, sup_value: d.sup_value, order: d.order, is_active: d.is_active, ...ubah,
  });

  test('[Positif/Negatif] GKA-21 ubah nama & SUP 2,25 → pilihan Kapal & web ikut; SUP dikosongkan → ditolak; ubah kode → berubah atau ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'GKA-20 gagal');
    const h = await authHdr(request);
    const namaBaru = `${NAMA} EDIT`;
    const r = await panggil(request, 'POST', G, { headers: h, data: isiUbah(await detail(request, h, KODE), { name: namaBaru, sup_value: 2.25 }) });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([d.name, Number(d.sup_value)]).toEqual([namaBaru, 2.25]);
    NAMA = namaBaru;
    const o = await diOpsi(request, h, KODE);
    expect([o?.label, Number(o?.data?.sup_value)], 'pilihan Kapal ikut').toEqual([namaBaru, 2.25]);
    expect((await diWeb(request, KODE))?.jenis, 'web ikut').toBe(namaBaru);
    expect((await daftar(request, h, { search: AW })).rows.filter((x) => x.code === KODE).length, 'tidak jadi data ganda').toBe(1);
    // SUP dikosongkan
    const n = await panggil(request, 'POST', G, { headers: h, data: isiUbah(d, { sup_value: null }) });
    const d2 = await detail(request, h, KODE);
    catatTemuan({
      id: 'GKA-T21', judul: 'Nilai SUP golongan bisa dikosongkan lewat API (di layar "Nilai SUP wajib diisi")',
      langkah: [LOGIN, `POST ${G} { id: ${KODE}, sup_value: null, … }`], ekspektasi: 'Ditolak 422; SUP tetap 2,25', aktual: `${n.s} ${n.b?.message ?? ''}; SUP sekarang ${d2?.sup_value}`,
      lolos: n.s >= 400 && n.s < 500 && Number(d2?.sup_value) === 2.25,
    });
    // ubah kode
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', G, { headers: h, data: isiUbah(await detail(request, h, KODE), { code: kodeLain }) });
    const lama = await detail(request, h, KODE);
    const baru = await detail(request, h, kodeLain);
    console.log(`[INFO] GKA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; kode lama ${lama ? 'masih ada' : 'hilang'}, kode baru ${baru ? 'ada' : 'tidak ada'}`);
    if (!lama && baru) KODE = kodeLain;
    catatTemuan({
      id: 'GKA-T22', judul: 'Ubah kode golongan dijawab "berhasil" tetapi hasilnya tidak jelas (diabaikan diam-diam / jadi data ganda)',
      langkah: [LOGIN, `POST ${G} { id: ${KODE}, code: ${kodeLain}, … }`], ekspektasi: 'Kode berubah (kode lama hilang), ATAU ditolak 4xx "kode tidak bisa diubah"',
      aktual: `${k.s} ${k.b?.message ?? ''}; kode lama ${lama ? 'masih ada' : 'hilang'}; kode baru ${baru ? 'ada' : 'tidak ada'}`,
      lolos: k.s >= 400 ? !!lama && !baru : !lama && !!baru,
    });
    if (lama && baru) await aksi(request, h, 'delete', [kodeLain]);
  });

  test('[Dampak] GKA-22 nonaktifkan → hilang dari pilihan Kapal & web; aktifkan → muncul lagi, nama & SUP tetap', async ({ request }) => {
    test.skip(!siap, 'GKA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    expect((await detail(request, h, KODE)).is_active, 'jadi nonaktif').toBe(0);
    expect(await diOpsi(request, h, KODE), 'hilang dari pilihan Kapal').toBeNull();
    expect(await diWeb(request, KODE), 'hilang dari web').toBeNull();
    expect((await aksi(request, h, 'activation', [KODE])).s).toBeLessThan(300);
    const d = await detail(request, h, KODE);
    expect([d.is_active, d.name, Number(d.sup_value)]).toEqual([1, NAMA, 2.25]);
    expect(await diOpsi(request, h, KODE), 'muncul lagi di pilihan Kapal').not.toBeNull();
    expect(await diWeb(request, KODE), 'muncul lagi di web').not.toBeNull();
  });

  test('[Negatif] GKA-23 hapus golongan yang DIPAKAI kapal uji → ditolak, golongan tetap ada', async ({ request }) => {
    test.skip(!siap, 'GKA-20 gagal');
    const h = await authHdr(request);
    const v = (await panggil(request, 'GET', `cms/vessels/${KAPAL_CONTOH}`, { headers: h, diam: true })).b?.result;
    test.skip(!v, `kapal contoh ${KAPAL_CONTOH} tidak ada`);
    const kodeKapal = `${AW_KAPAL}${acak(3)}`;
    const k = await panggil(request, 'POST', 'cms/vessels', { headers: h, data: {
      vehicle_code: kodeKapal, vessel_name: `QA AUTO KAPAL ${kodeKapal}`, vessel_type_id: v.vessel_type_id, company_code: v.company_code,
      imo_number: null, grt: 100, manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50,
      skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
      seat_layout_id: null, class_quotas: (v.class_quotas ?? []).filter((c: any) => c.service_name).slice(0, 1).map((c: any) => ({ service_id: c.service_id, quota: 5 })),
      vehicle_classes: [{ code: KODE, qty: 2 }], is_active: 0,
    } });
    expect(k.s, `kapal uji (nonaktif) tersimpan: ${k.b?.message} ${JSON.stringify(k.b?.errors ?? {})}`).toBeLessThan(300);
    try {
      const hp = await aksi(request, h, 'delete', [KODE]);
      const masih = await detail(request, h, KODE);
      catatTemuan({
        id: 'GKA-T23', judul: 'Golongan kendaraan yang masih dipakai kapal bisa dihapus',
        langkah: [LOGIN, `Kapal uji ${kodeKapal} memakai golongan ${KODE} (qty 2)`, `POST ${G}/action { action: delete, ids: [${KODE}] }`],
        ekspektasi: 'Ditolak 4xx "golongan masih dipakai kapal"; golongan tetap ada', aktual: `${hp.s} ${hp.b?.message ?? ''}; golongan ${masih ? 'masih ada' : 'TERHAPUS'}`,
        lolos: hp.s >= 400 && hp.s < 500 && !!masih,
      });
      expect(hp.s).toBeLessThan(500);
      if (!masih) siap = false;
    } finally {
      await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: [kodeKapal] } });
    }
  });

  test('[Positif] GKA-24 hapus massal 2 golongan uji → hilang dari daftar, pilihan Kapal & web; tidak ada sisa', async ({ request }) => {
    const h = await authHdr(request);
    const b = await tambah(request, h, golBaru());
    expect(b.s).toBeLessThan(300);
    const kode = [String(b.baris.code), ...(siap ? [KODE] : [])];
    const hp = await aksi(request, h, 'delete', kode);
    expect(hp.s, `hapus massal: ${hp.b?.message}`).toBeLessThan(300);
    for (const x of kode) {
      expect(await detail(request, h, x), `${x} terhapus`).toBeNull();
      expect(await diOpsi(request, h, x), `${x} hilang dari pilihan Kapal`).toBeNull();
      expect(await diWeb(request, x), `${x} hilang dari web`).toBeNull();
    }
    expect(await bersihkan(request, h), 'tidak ada sisa QAG / QAGPK').toBe(0);
  });
});
