import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, cariKunci, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KATEGORI PENUMPANG  (dibuat 1 Des 2026)
 * Langsung ke server (tanpa layar): cms/passenger-categories
 *   daftar  GET  cms/passenger-categories?page&limit&search&status[]
 *   detail  GET  cms/passenger-categories/{kode}
 *   simpan  POST cms/passenger-categories          (tanpa "id" = tambah, dengan "id" = ubah; status lewat is_active)
 *   aksi    POST cms/passenger-categories/action   (hanya "delete")
 * Dampak: pilihan penumpang web Ferizy = POST web /api/asmat/form_options → kategori_penumpang
 *
 * Bagian baca & keamanan selalu jalan. Bagian yang mengubah data butuh ALLOW_WRITE=1.
 * Data uji: kode diawali "QK" + acak, selalu NONAKTIF, dibersihkan di awal & akhir.
 * Kategori asli (DWS/LNS/ANK/BYI) HANYA dibaca. Test duplikat mengirim DWS dengan nilai PERSIS sama
 * dengan aslinya, jadi kalaupun server menimpa, isinya tidak berubah.
 * ID: KGA-01..41, temuan KGA-T01..
 */

const P = 'cms/passenger-categories';
const WEB_BERANDA = 'https://dev.asdpv2.garudakreasi.com/';
const WEB = WEB_BERANDA + 'api/asmat/form_options';
const AWALAN = 'QK';
const ASLI = ['DWS', 'LNS', 'ANK', 'BYI'];
const KOLOM = ['code', 'name', 'description', 'min_age', 'max_age', 'uses_seat', 'require_identity', 'order', 'is_active'] as const;
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const KODE = AWALAN + acak(4);
const LANGKAH_LOGIN = 'Login API CMS (auth/login) → token Bearer';

const dataQA = (kode: string, ubah: Record<string, any> = {}) => ({
  code: kode,
  name: `QA Kategori API ${kode}`,
  description: 'Usia 71–80 tahun (data uji API)',
  min_age: 71,
  max_age: 80,
  uses_seat: 0,
  require_identity: 0,
  order: 99,
  is_active: 0,
  ...ubah,
});
const ringkas = (x: any) => (x ? KOLOM.map((k) => `${k}=${JSON.stringify(x[k])}`).join(', ') : '(tidak ada)');

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}, diam = true) {
  const j = await panggil(request, 'GET', P, { headers: h, params: { page: 1, limit: 100, ...params }, diam });
  const blok = j.b?.result?.content?.[0];
  return { ...j, blok, rows: (blok?.rows ?? []) as any[] };
}
async function detail(request: APIRequestContext, h: Hdr, kode: string, diam = false) {
  const j = await panggil(request, 'GET', `${P}/${encodeURIComponent(kode)}`, { headers: h, diam });
  return { ...j, d: j.b?.result };
}
const simpan = (request: APIRequestContext, h: Hdr, data: any, diam = false) => panggil(request, 'POST', P, { headers: h, data, diam });
const hapus = (request: APIRequestContext, h: Hdr, ids: string[], diam = false) =>
  panggil(request, 'POST', `${P}/action`, { headers: h, data: { action: 'delete', ids }, diam });

/** Kode milik data uji QA (juga yang tersimpan dengan spasi / huruf kecil). */
const milikQA = (kode: any) => String(kode ?? '').trim().toUpperCase().startsWith(AWALAN);

async function bersihkan(request: APIRequestContext) {
  const h = await authHdr(request);
  const sisa = (await daftar(request, h, { search: AWALAN })).rows.filter((x) => milikQA(x.code)).map((x) => String(x.id));
  if (sisa.length) await hapus(request, h, sisa, true);
  return (await daftar(request, h, { search: AWALAN })).rows.filter((x) => milikQA(x.code)).length;
}

/** Pilihan penumpang yang dipakai web Ferizy (web meminta token CSRF: cookie wl_csrf dari beranda → header x-wl-csrf). */
async function kategoriWeb(request: APIRequestContext): Promise<any[]> {
  for (let i = 0; i < 3; i++) {
    try {
      await request.get(WEB_BERANDA);
      const csrf = (await request.storageState()).cookies.find((c) => c.name === 'wl_csrf')?.value ?? '';
      const r = await request.post(WEB, { multipart: { ispp: '0' }, headers: { Accept: 'application/json', 'x-wl-csrf': csrf } });
      const k = cariKunci(await r.json().catch(() => undefined), 'kategori_penumpang');
      if (Array.isArray(k)) return k;
    } catch { /* ulang */ }
    await new Promise((s) => setTimeout(s, 1500));
  }
  throw new Error('Gagal membaca kategori_penumpang dari web Ferizy (api/asmat/form_options)');
}
/** Tunggu (maks ±90 dtk) sampai kode `kode` ada/tidak ada di web sesuai `harap`. */
async function tungguDiWeb(request: APIRequestContext, kode: string, harap: boolean) {
  let ada = !harap;
  for (let i = 0; i < 18; i++) {
    ada = (await kategoriWeb(request)).some((k) => k.kode === kode);
    if (ada === harap) break;
    await new Promise((s) => setTimeout(s, 5000));
  }
  return ada;
}

/** Kirim data yang SEHARUSNYA ditolak. Bila diterima → catat temuan + hapus datanya. */
async function harusDitolak(
  request: APIRequestContext,
  h: Hdr,
  t: { id: string; judul: string; data: any; ekspektasi?: string; kolom?: string },
) {
  const j = await simpan(request, h, t.data);
  const diterima = j.s < 400;
  if (diterima && milikQA(t.data.code)) await hapus(request, h, [String(j.b?.result?.id ?? t.data.code)], true);
  const kolomOk = !t.kolom || (j.s === 422 && !!j.b?.errors?.[t.kolom]);
  catatTemuan({
    id: t.id,
    judul: t.judul,
    langkah: [LANGKAH_LOGIN, `POST ${P} dengan ${JSON.stringify(t.data)}`],
    ekspektasi: t.ekspektasi ?? `Ditolak (422)${t.kolom ? ` dengan pesan di kolom "${t.kolom}"` : ''}, data tidak tersimpan`,
    aktual: diterima ? `Diterima (${j.s}) — data tersimpan` : `${j.s} ${j.b?.message ?? ''} ${JSON.stringify(j.b?.errors ?? {})}`,
    lolos: !diterima && j.s < 500 && kolomOk,
  });
  return j;
}

let SNAP: Record<string, any> = {};
test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  for (const k of ASLI) SNAP[k] = (await detail(request, h, k, true)).d;
  if (BOLEH_UBAH) await bersihkan(request);
});
test.afterAll(async ({ request }) => {
  if (BOLEH_UBAH) await bersihkan(request);
});

/* =========================== A. BACA & BENTUK BALASAN =========================== */
test.describe('Kategori Penumpang API — baca', () => {
  test('[Positif] KGA-01 daftar: 200, rows + pagination, kunci baris lengkap, 4 kategori asli ada', async ({ request }) => {
    const h = await authHdr(request);
    const { s, blok, rows } = await daftar(request, h, {}, false);
    expect(s).toBe(200);
    expect(Array.isArray(rows), 'result.content[0].rows berupa daftar').toBe(true);
    expect(blok?.pagination?.total, 'pagination.total = jumlah baris (limit 100)').toBe(rows.length);
    for (const r of rows) for (const k of ['id', ...KOLOM, 'status']) expect(r, `baris ${r.code} punya kunci "${k}"`).toHaveProperty(k);
    for (const k of ASLI) expect(rows.map((r) => r.code), `kategori asli ${k} ada`).toContain(k);
  });

  test('[Positif] KGA-02 detail setiap kategori = baris di daftar', async ({ request }) => {
    const h = await authHdr(request);
    const { rows } = await daftar(request, h);
    for (const r of rows) {
      const { s, d } = await detail(request, h, String(r.id));
      expect(s, `detail ${r.code}`).toBe(200);
      for (const k of KOLOM) expect(d?.[k], `${r.code}.${k} detail = daftar`).toEqual(r[k]);
    }
  });

  test('[Positif] KGA-03 cari huruf kecil, filter status, dan halaman 2 benar', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    for (const q of ['dws', 'dewasa']) {
      const { s, rows } = await daftar(request, h, { search: q }, false);
      expect(s).toBe(200);
      expect(rows.map((r) => r.code), `cari "${q}" menemukan DWS`).toContain('DWS');
      expect(rows.length, `cari "${q}" tidak mengembalikan semua data`).toBeLessThan(semua.length);
    }
    for (const st of ['active', 'inactive']) {
      const { s, rows } = await daftar(request, h, { 'status[]': st }, false);
      expect(s).toBe(200);
      for (const r of rows) expect(r.is_active, `filter ${st}: ${r.code}`).toBe(st === 'active' ? 1 : 0);
      expect(rows.length).toBe(semua.filter((r) => r.is_active === (st === 'active' ? 1 : 0)).length);
    }
    const h1 = await daftar(request, h, { page: 1, limit: 1 }, false);
    const h2 = await daftar(request, h, { page: 2, limit: 1 }, false);
    expect(h2.s).toBe(200);
    expect(h2.rows.length).toBe(1);
    expect(h2.blok?.pagination?.current_page).toBe(2);
    expect(h2.blok?.pagination?.total).toBe(semua.length);
    expect(h2.rows[0]?.code, 'halaman 2 berbeda dari halaman 1').not.toBe(h1.rows[0]?.code);
  });

  test('[Negatif] KGA-04 detail kode yang tidak ada → 404 rapi, bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const { s, b } = await detail(request, h, 'QKTIDAKADA99');
    expect(s).toBe(404);
    expect(String(b?.message ?? '')).not.toBe('');
  });

  test('[Edge] KGA-05 cari dengan karakter aneh → 200 kosong, bukan error server', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const q of ["' OR 1=1 --", '<script>alert(1)</script>', '😀🚢', '%_%', 'x'.repeat(300)]) {
      const { s, rows } = await daftar(request, h, { search: q }, false);
      // 403 = diblokir firewall server (WAF) sebelum sampai ke aplikasi → perlindungan, bukan bug
      if (s === 403) { console.log(`"${q.slice(0, 20)}" diblokir firewall (403)`); continue; }
      if (s !== 200 || rows.length !== 0) salah.push(`"${q.slice(0, 20)}" → ${s}, ${rows.length} baris`);
    }
    catatTemuan({
      id: 'KGA-T01',
      judul: 'Pencarian Kategori Penumpang dengan karakter khusus tidak dibalas 200 kosong',
      langkah: [LANGKAH_LOGIN, `GET ${P}?search=<karakter khusus>`],
      ekspektasi: '200 dengan 0 baris (atau diblokir firewall 403) untuk setiap kata cari',
      aktual: salah.join('; '),
      lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server (5xx)').toEqual([]);
  });
});

/* =========================== B. KEAMANAN =========================== */
test.describe('Kategori Penumpang API — keamanan', () => {
  test('[Negatif] KGA-06 tanpa token: daftar, detail, tambah, hapus → 401 dan tidak ada data tersimpan', async ({ request }) => {
    const kode = AWALAN + acak(4);
    const hasil = [
      (await panggil(request, 'GET', P, { headers: HDR_TANPA_TOKEN })).s,
      (await panggil(request, 'GET', `${P}/DWS`, { headers: HDR_TANPA_TOKEN })).s,
      (await panggil(request, 'POST', P, { headers: HDR_TANPA_TOKEN, data: dataQA(kode) })).s,
      (await panggil(request, 'POST', `${P}/action`, { headers: HDR_TANPA_TOKEN, data: { action: 'delete', ids: [kode] } })).s,
    ];
    expect(hasil, 'semua permintaan tanpa token ditolak 401').toEqual([401, 401, 401, 401]);
    const h = await authHdr(request);
    expect((await detail(request, h, kode)).s, 'data dari permintaan tanpa token tidak tersimpan').toBe(404);
  });

  test('[Negatif] KGA-07 token palsu → 401', async ({ request }) => {
    const h = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    expect((await panggil(request, 'GET', P, { headers: h })).s).toBe(401);
    expect((await panggil(request, 'POST', P, { headers: h, data: dataQA(AWALAN + acak(4)) })).s).toBe(401);
  });
});

/* =========================== C. SIKLUS DATA UJI (tambah → ubah → status → hapus) =========================== */
test.describe('Kategori Penumpang API — siklus data uji', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  /** Pastikan kategori uji KODE ada (dibuat ulang bila test dijalankan ulang di worker baru). */
  async function pastikanAda(request: APIRequestContext, h: Hdr) {
    if ((await detail(request, h, KODE, true)).s !== 200) expect((await simpan(request, h, dataQA(KODE))).s).toBe(200);
  }

  test('[Positif] KGA-10 tambah kategori uji (Nonaktif) → tersimpan persis sama, muncul di daftar', async ({ request }) => {
    const h = await authHdr(request);
    const kirim = dataQA(KODE);
    const j = await simpan(request, h, kirim);
    expect(j.s).toBe(200);
    const { s, d } = await detail(request, h, KODE);
    expect(s).toBe(200);
    for (const k of KOLOM) expect(d?.[k], `${k} tersimpan sama`).toEqual(kirim[k]);
    expect((await daftar(request, h, { search: KODE })).rows.map((r) => r.code)).toContain(KODE);
  });

  test('[Positif] KGA-11 ubah nama, usia maks, keterangan → detail berubah, tidak ada data ganda', async ({ request }) => {
    const h = await authHdr(request);
    await pastikanAda(request, h);
    const baru = dataQA(KODE, { id: KODE, name: `QA Kategori API ${KODE} Edit`, max_age: 79, description: 'Usia 71–79 tahun (diubah API)' });
    expect((await simpan(request, h, baru)).s).toBe(200);
    const { d } = await detail(request, h, KODE);
    expect(d?.name).toBe(baru.name);
    expect(d?.max_age).toBe(79);
    expect(d?.description).toBe(baru.description);
    expect((await daftar(request, h, { search: KODE })).rows.filter((r) => r.code === KODE).length, 'tetap 1 data').toBe(1);
  });

  test('[Positif] KGA-12 status: Aktifkan kategori yang rentang usianya bentrok → ditolak (seperti layar); Nonaktif tetap bisa', async ({ request }) => {
    const h = await authHdr(request);
    await pastikanAda(request, h);
    const aktif = await simpan(request, h, dataQA(KODE, { id: KODE, is_active: 1 }));
    const statusSetelah = (await detail(request, h, KODE)).d?.is_active;
    let diWeb = false;
    if (statusSetelah === 1) diWeb = await tungguDiWeb(request, KODE, true); // dampak bila ternyata diterima
    catatTemuan({
      id: 'KGA-T02',
      judul: 'API menerima Aktifkan kategori penumpang yang rentang usianya bentrok dengan kategori Aktif (layar menolak)',
      langkah: [LANGKAH_LOGIN, `POST ${P} {id:"${KODE}", min_age:71, max_age:80, is_active:1} — usia 71–80 sudah dipakai Lansia (60 ke atas)`],
      ekspektasi: 'Ditolak (4xx), status tetap Nonaktif — sama seperti tombol Aktifkan di layar CMS',
      aktual: statusSetelah === 1 ? `Diterima (${aktif.s}), status jadi Aktif${diWeb ? ' dan tampil di pilihan penumpang web Ferizy' : ''}` : `Ditolak (${aktif.s})`,
      lolos: statusSetelah !== 1,
    });
    // kembalikan / pastikan Nonaktif
    expect((await simpan(request, h, dataQA(KODE, { id: KODE, is_active: 0 }))).s).toBe(200);
    expect((await detail(request, h, KODE)).d?.is_active).toBe(0);
    if (statusSetelah === 1) expect(await tungguDiWeb(request, KODE, false), 'setelah dinonaktifkan hilang lagi dari web').toBe(false);
  });

  test('[Dampak] KGA-40 web Ferizy: kategori Nonaktif tidak ditawarkan; kategori Aktif sama dengan CMS', async ({ request }) => {
    const h = await authHdr(request);
    await pastikanAda(request, h);
    const web = await kategoriWeb(request);
    console.log('web kategori_penumpang:', web.map((k) => `${k.kode}(${k.usia_min}-${k.usia_max})`).join(', '));
    expect(web.map((k) => k.kode), `kategori uji Nonaktif ${KODE} tidak tampil di web`).not.toContain(KODE);
    const aktifCMS = (await daftar(request, h, { 'status[]': 'active' })).rows;
    expect(web.map((k) => k.kode).sort(), 'web menawarkan tepat kategori Aktif di CMS').toEqual(aktifCMS.map((r) => r.code).sort());
    for (const r of aktifCMS) {
      const w = web.find((k) => k.kode === r.code);
      expect(w?.nama, `${r.code} nama`).toBe(r.name);
      expect(w?.keterangan, `${r.code} keterangan`).toBe(r.description);
      expect(w?.usia_min, `${r.code} usia min`).toBe(r.min_age);
      expect(w?.usia_max ?? null, `${r.code} usia maks`).toBe(r.max_age ?? null);
      expect(w?.dihitung_kapasitas, `${r.code} pakai kursi ↔ dihitung kapasitas`).toBe(r.uses_seat === 1);
    }
  });

  test('[Positif] KGA-13 hapus kategori uji → hilang dari daftar, detail 404', async ({ request }) => {
    const h = await authHdr(request);
    await pastikanAda(request, h);
    expect((await hapus(request, h, [KODE])).s).toBe(200);
    expect((await detail(request, h, KODE)).s).toBe(404);
    expect((await daftar(request, h, { search: KODE })).rows.map((r) => r.code)).not.toContain(KODE);
  });
});

/* =========================== D. NEGATIF — VALIDASI SERVER =========================== */
test.describe('Kategori Penumpang API — validasi server', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KGA-20 kolom wajib kosong (kode / nama / usia min) → 422 per kolom', async ({ request }) => {
    const h = await authHdr(request);
    const kosong = await simpan(request, h, {});
    expect(kosong.s, 'body kosong ditolak').toBe(422);
    for (const k of ['code', 'name']) {
      const d: any = dataQA(AWALAN + acak(4));
      delete d[k];
      await harusDitolak(request, h, { id: 'KGA-T03', judul: `Kategori penumpang tanpa "${k}" diterima server`, data: d, kolom: k });
    }
    // Usia Min kosong: dicoba dengan Usia Maks terisi DAN Usia Maks kosong (tanpa batas)
    for (const maks of [80, null]) {
      const d: any = dataQA(AWALAN + acak(4), { max_age: maks });
      delete d.min_age;
      const j = await harusDitolak(request, h, {
        id: 'KGA-T03',
        judul: `Server menerima kategori penumpang tanpa Usia Min (Usia Maks ${maks ?? 'kosong'}) — di layar wajib diisi`,
        data: d,
      });
      catatTemuan({
        id: 'KGA-T04',
        judul: 'Pesan penolakan tanpa Usia Min tidak menyebut Usia Min (menyesatkan) [perlu konfirmasi]',
        langkah: [LANGKAH_LOGIN, `POST ${P} tanpa min_age, max_age ${maks ?? 'kosong'}`],
        ekspektasi: 'Pesan error di kolom "min_age" (mis. "Min Age wajib diisi"), sama dengan layar',
        aktual: `${j.s} ${j.b?.message ?? ''} ${JSON.stringify(j.b?.errors ?? {})}`,
        lolos: j.s < 400 || !!j.b?.errors?.min_age, // bila diterima, sudah dicatat sebagai KGA-T03
      });
    }
  });

  test('[Negatif] KGA-21 kode yang sudah dipakai (DWS) → ditolak; DWS tetap satu dan tidak berubah', async ({ request }) => {
    const h = await authHdr(request);
    const asli = SNAP.DWS;
    expect(asli, 'data DWS terbaca').toBeTruthy();
    const kirim: any = {}; // nilai PERSIS sama dengan aslinya → aman walau server menimpa
    for (const k of KOLOM) kirim[k] = asli[k];
    const j = await simpan(request, h, kirim);
    catatTemuan({
      id: 'KGA-T05',
      judul: 'Tambah kategori dengan kode yang sudah dipakai (DWS) diterima server',
      langkah: [LANGKAH_LOGIN, `POST ${P} (tanpa id) dengan kode "DWS"`],
      ekspektasi: 'Ditolak 422 "kode sudah dipakai"',
      aktual: `${j.s} ${j.b?.message ?? ''}`,
      lolos: j.s === 422,
    });
    expect((await daftar(request, h, { search: 'DWS' })).rows.filter((r) => String(r.code).toUpperCase() === 'DWS').length).toBe(1);
    expect(ringkas((await detail(request, h, 'DWS')).d), 'DWS tidak berubah').toBe(ringkas(asli));
  });

  test('[Negatif] KGA-22 usia min > maks, dan tambah Aktif dengan rentang bentrok → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, { id: 'KGA-T06', judul: 'Server menerima Usia Min lebih besar dari Usia Maks', data: dataQA(AWALAN + acak(4), { min_age: 80, max_age: 71 }) });
    await harusDitolak(request, h, {
      id: 'KGA-T02',
      judul: 'API menerima kategori penumpang Aktif yang rentang usianya bentrok dengan kategori Aktif (layar menolak)',
      data: dataQA(AWALAN + acak(4), { is_active: 1 }),
      ekspektasi: 'Ditolak (4xx) karena usia 71–80 sudah dipakai Lansia (60 ke atas)',
    });
  });

  test('[Negatif] KGA-23 usia negatif, huruf, desimal → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    for (const [k, v] of [['min_age', -1], ['max_age', -5], ['min_age', 'abc'], ['min_age', 1.5]] as const) {
      await harusDitolak(request, h, { id: 'KGA-T07', judul: `Server menerima ${k} = ${JSON.stringify(v)}`, data: dataQA(AWALAN + acak(4), { [k]: v }), kolom: k });
    }
  });

  test('[Negatif] KGA-24 tipe salah (uses_seat "abc", is_active 5) → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    for (const [k, v] of [['uses_seat', 'abc'], ['require_identity', 7], ['is_active', 5]] as const) {
      await harusDitolak(request, h, { id: 'KGA-T08', judul: `Server menerima ${k} = ${JSON.stringify(v)}`, data: dataQA(AWALAN + acak(4), { [k]: v }), kolom: k });
    }
  });

  test('[Negatif] KGA-25 ubah / hapus kode yang tidak ada → bukan 500, tidak membuat data baru', async ({ request }) => {
    const h = await authHdr(request);
    const hantu = AWALAN + 'TIDAKADA' + acak(2);
    const ubah = await simpan(request, h, dataQA(hantu, { id: hantu }));
    const terbuat = (await detail(request, h, hantu)).s === 200;
    if (terbuat) await hapus(request, h, [hantu], true);
    catatTemuan({
      id: 'KGA-T09',
      judul: 'Ubah kategori penumpang dengan id yang tidak ada malah membuat data baru [perlu konfirmasi]',
      langkah: [LANGKAH_LOGIN, `POST ${P} {id:"${hantu}", ...}`],
      ekspektasi: '404 / 422 "data tidak ditemukan", tidak ada data baru',
      aktual: `${ubah.s} ${ubah.b?.message ?? ''}${terbuat ? ' — data baru terbentuk' : ''}`,
      lolos: !terbuat && ubah.s < 500,
    });
    const del = await hapus(request, h, [hantu]);
    expect(del.s, 'hapus kode yang tidak ada tidak boleh error server').toBeLessThan(500);
    expect(ubah.s, 'ubah kode yang tidak ada tidak boleh error server').toBeLessThan(500);
  });
});

/* =========================== E. EDGE =========================== */
test.describe('Kategori Penumpang API — edge', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Edge] KGA-30 panjang nama: tepat di batas diterima, batas + 1 ditolak', async ({ request }) => {
    const h = await authHdr(request);
    let batas = 255;
    const coba = async (n: number) => {
      const kode = AWALAN + acak(4);
      const j = await simpan(request, h, dataQA(kode, { name: 'Q'.repeat(n) }));
      if (j.s < 400) await hapus(request, h, [kode], true);
      return j;
    };
    let j = await coba(batas);
    const m = String(JSON.stringify(j.b?.errors?.name ?? '')).match(/(\d+) characters/);
    if (j.s >= 400 && m) { batas = Number(m[1]); j = await coba(batas); }
    const lebih = await coba(batas + 1);
    console.log(`batas panjang nama yang dipakai: ${batas}`);
    catatTemuan({
      id: 'KGA-T10',
      judul: `Batas panjang nama kategori penumpang tidak konsisten (batas ${batas}) [perlu konfirmasi]`,
      langkah: [LANGKAH_LOGIN, `POST ${P} nama ${batas} karakter`, `POST ${P} nama ${batas + 1} karakter`],
      ekspektasi: `${batas} karakter diterima, ${batas + 1} ditolak 422`,
      aktual: `${batas} → ${j.s}; ${batas + 1} → ${lebih.s}`,
      lolos: j.s === 200 && lebih.s === 422,
    });
    expect([j.s, lebih.s].every((s) => s < 500), 'tidak ada error server').toBe(true);
  });

  test('[Edge] KGA-31 kode dengan spasi & beda huruf besar/kecil → tidak jadi data kembar', async ({ request }) => {
    const h = await authHdr(request);
    // spasi depan/belakang
    const inti = AWALAN + acak(4);
    const sp = await simpan(request, h, dataQA(` ${inti} `));
    const tersimpan = (await daftar(request, h, { search: inti })).rows.map((r) => String(r.code));
    catatTemuan({
      id: 'KGA-T11',
      judul: 'Kode kategori penumpang tersimpan dengan spasi di depan/belakang',
      langkah: [LANGKAH_LOGIN, `POST ${P} kode " ${inti} "`],
      ekspektasi: `Spasi dipangkas (tersimpan "${inti}") atau ditolak`,
      aktual: sp.s < 400 ? `Tersimpan sebagai ${tersimpan.map((x) => JSON.stringify(x)).join(', ')}` : `Ditolak ${sp.s}`,
      lolos: sp.s >= 400 || tersimpan.every((x) => x === inti),
    });
    // huruf kecil dari kode yang sudah ada
    const besar = AWALAN + acak(4);
    expect((await simpan(request, h, dataQA(besar))).s).toBe(200);
    const kecil = await simpan(request, h, dataQA(besar.toLowerCase()));
    const kembar = (await daftar(request, h, { search: besar })).rows.filter((r) => String(r.code).toUpperCase() === besar).length;
    catatTemuan({
      id: 'KGA-T12',
      judul: 'Kode kategori penumpang yang sama beda huruf besar/kecil diterima sebagai data baru',
      langkah: [LANGKAH_LOGIN, `POST ${P} kode "${besar}"`, `POST ${P} kode "${besar.toLowerCase()}"`],
      ekspektasi: 'Kode kedua ditolak 422 "kode sudah dipakai"',
      aktual: `${kecil.s} ${kecil.b?.message ?? ''}; jumlah data dengan kode itu: ${kembar}`,
      lolos: kecil.s === 422 && kembar === 1,
    });
    expect(await bersihkan(request), 'data uji terhapus').toBe(0);
  });

  test('[Edge] KGA-32 usia 0, usia 150, dan usia maks kosong (tanpa batas) → diterima & tersimpan apa adanya', async ({ request }) => {
    const h = await authHdr(request);
    for (const [min, maks] of [[0, 1], [150, 150], [71, null]] as const) {
      const kode = AWALAN + acak(4);
      const j = await simpan(request, h, dataQA(kode, { min_age: min, max_age: maks }));
      expect(j.s, `usia ${min}–${maks} diterima`).toBe(200);
      const d = (await detail(request, h, kode)).d;
      expect(d?.min_age).toBe(min);
      expect(d?.max_age ?? null, 'usia maks kosong tetap kosong (bukan 0)').toBe(maks);
      await hapus(request, h, [kode], true);
    }
  });

  test('[Edge] KGA-33 HTML / <script> di nama & keterangan → diblokir firewall, atau tersimpan sebagai teks tanpa berubah', async ({ request }) => {
    const h = await authHdr(request);
    // 1) <script>: firewall server (WAF) boleh langsung memblokir (403, bukan JSON) — itu perlindungan, bukan bug
    const kodeSkrip = AWALAN + acak(4);
    const skrip = await simpan(request, h, dataQA(kodeSkrip, { name: `QA <script>alert(1)</script> ${kodeSkrip}` }));
    const skripTersimpan = (await detail(request, h, kodeSkrip, true)).d;
    if (skripTersimpan) await hapus(request, h, [kodeSkrip], true);
    console.log(skrip.s === 403 ? '<script> diblokir firewall (403) — data tidak tersimpan' : `<script> → ${skrip.s}, tersimpan: ${JSON.stringify(skripTersimpan?.name)}`);
    expect(skrip.s, 'tidak boleh error server').toBeLessThan(500);
    if (skripTersimpan) expect(skripTersimpan.name, '<script> tersimpan sebagai teks persis sama').toBe(`QA <script>alert(1)</script> ${kodeSkrip}`);
    // 2) HTML ringan & tanda kutip: harus tersimpan persis sama
    const kode = AWALAN + acak(4);
    const nama = `QA <b>tebal</b> ${kode}`;
    const ket = '<i>miring</i> & "kutip" \'satu\'';
    const j = await simpan(request, h, dataQA(kode, { name: nama, description: ket }));
    if (j.s === 403) {
      console.log('HTML ringan juga diblokir firewall (403) — tidak ada data tersimpan');
      expect((await detail(request, h, kode, true)).s).toBe(404);
      return;
    }
    expect(j.s).toBe(200);
    const d = (await detail(request, h, kode)).d;
    catatTemuan({
      id: 'KGA-T13',
      judul: 'Teks HTML di nama/keterangan kategori penumpang berubah saat disimpan [perlu konfirmasi]',
      langkah: [LANGKAH_LOGIN, `POST ${P} nama ${JSON.stringify(nama)}, keterangan ${JSON.stringify(ket)}`, `GET ${P}/${kode}`],
      ekspektasi: 'Tersimpan persis sama (sebagai teks biasa); web yang menampilkannya wajib meng-escape',
      aktual: `nama ${JSON.stringify(d?.name)}, keterangan ${JSON.stringify(d?.description)}`,
      lolos: d?.name === nama && d?.description === ket,
    });
    await hapus(request, h, [kode], true);
  });

  test('[Edge] KGA-34 kolom liar (created_by, status, row_color) → diabaikan', async ({ request }) => {
    const h = await authHdr(request);
    const kode = AWALAN + acak(4);
    const j = await simpan(request, h, { ...dataQA(kode), created_by: 'peretas', status: 'Active', row_color: 'red', actions: ['delete'] });
    expect(j.s, 'tetap diterima (kolom liar diabaikan) atau ditolak rapi').toBeLessThan(500);
    if (j.s === 200) {
      const d = (await detail(request, h, kode)).d;
      expect(d?.is_active, 'kolom "status" liar tidak mengaktifkan kategori').toBe(0);
      expect(d).not.toHaveProperty('created_by', 'peretas');
      const baris = (await daftar(request, h, { search: kode })).rows.find((r) => r.code === kode);
      expect(baris?.status, 'status di daftar tetap Nonaktif').not.toBe('Active');
      await hapus(request, h, [kode], true);
    }
  });

  test('[Edge] KGA-35 hapus massal campuran (1 data uji + 1 kode tidak ada) → bukan 500, data uji terhapus', async ({ request }) => {
    const h = await authHdr(request);
    const kode = AWALAN + acak(4);
    expect((await simpan(request, h, dataQA(kode))).s).toBe(200);
    const j = await hapus(request, h, [kode, AWALAN + 'TIDAKADA' + acak(2)]);
    expect(j.s).toBeLessThan(500);
    const masih = (await detail(request, h, kode)).s === 200;
    catatTemuan({
      id: 'KGA-T14',
      judul: 'Hapus massal kategori penumpang gagal total bila salah satu kode tidak ada [perlu konfirmasi]',
      langkah: [LANGKAH_LOGIN, `POST ${P}/action {action:"delete", ids:["${kode}", "<kode tidak ada>"]}`],
      ekspektasi: 'Data uji yang ada tetap terhapus (atau ditolak dengan pesan jelas)',
      aktual: `${j.s} ${j.b?.message ?? ''}; data uji ${masih ? 'MASIH ada' : 'terhapus'}`,
      lolos: !masih || j.s === 422,
    });
    if (masih) await hapus(request, h, [kode], true);
  });
});

/* =========================== F. PENUTUP =========================== */
test.describe('Kategori Penumpang API — penutup', () => {
  test('[Dampak] KGA-41 setelah semua test: 4 kategori asli tidak berubah, tidak ada sisa data uji (CMS & web)', async ({ request }) => {
    const h = await authHdr(request);
    if (BOLEH_UBAH) expect(await bersihkan(request), 'sisa data uji QK').toBe(0);
    for (const k of ASLI) expect(ringkas((await detail(request, h, k)).d), `${k} tidak berubah`).toBe(ringkas(SNAP[k]));
    const web = await kategoriWeb(request);
    expect(web.filter((x) => milikQA(x.kode)).map((x) => x.kode), 'tidak ada kategori uji di web').toEqual([]);
  });
});
