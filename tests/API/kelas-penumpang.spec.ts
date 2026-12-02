import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KELAS PENUMPANG (Layanan)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/services):
 *   daftar  GET  cms/services?page&limit&search&status_active[]       (result.content[table].rows)
 *   detail  GET  cms/services/{id}                                    { id, code, name, color_code, is_active }
 *   simpan  POST cms/services   (tanpa id = tambah, dengan id = ubah) { code, name, color_code, is_active }
 *   aksi    POST cms/services/action  { action: delete|activation, ids }
 *   pilihan kelas di form Kapal (langkah 3 kuota per kelas): GET cms/option/service
 *   kapal   GET  cms/vessels, cms/vessels/{kode} (class_quotas[{ service_id, quota }])
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya kelas uji berkode QAK… dan kapal uji QAKPK… (hanya untuk KLA-24) — keduanya dihapus lagi.
 *  - Kelas & kapal asli hanya DIBACA (termasuk QAVIP "QA VIP" — bukan milik test ini).
 * ID: KLA-01..25, temuan KLA-T…
 */

const S = 'cms/services';
const AW = 'QAK';
const AW_KAPAL = 'QAKPK';
const KAPAL_CONTOH = 'FETW354';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const kodeBaru = () => `${AW}${acak(4)}`;
/** Server mewajibkan kode warna UNIK → tiap kelas uji diberi warna acak (supaya validasi lain tidak tertutup galat warna). */
const warnaAcak = () => '#' + Array.from({ length: 6 }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('');
const kelasBaru = (ubah: Record<string, unknown> = {}) => ({ code: kodeBaru(), name: `QA KELAS ${acak(5)}`, color_code: warnaAcak(), is_active: 1, ...ubah });

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', S, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = (j.b?.result?.content ?? []).find((c: any) => c.type === 'table');
  return { ...j, rows: (tb?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, kode: string) => (await daftar(request, h, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, id: number) => {
  const j = await panggil(request, 'GET', `${S}/${id}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: number[]) => panggil(request, 'POST', `${S}/action`, { headers: h, data: { action, ids } });
const opsi = async (request: APIRequestContext, h: Hdr) => ((await panggil(request, 'GET', 'cms/option/service', { headers: h, diam: true })).b?.result ?? []) as any[];
const diOpsi = async (request: APIRequestContext, h: Hdr, id: number) => (await opsi(request, h)).find((x) => String(x.value) === String(id)) ?? null;

async function bersihkan(request: APIRequestContext, h: Hdr) {
  const kapal = ((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, search: AW_KAPAL }, diam: true })).b?.result?.content?.[0]?.rows ?? [])
    .filter((x: any) => String(x.vehicle_code).startsWith(AW_KAPAL)).map((x: any) => x.vehicle_code);
  if (kapal.length) await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: kapal }, diam: true });
  const ids = (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).startsWith(AW) && !String(x.code).startsWith('QAVIP')).map((x) => x.id);
  if (ids.length) await panggil(request, 'POST', `${S}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  return (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.code).startsWith(AW) && x.code !== 'QAVIP').length;
}
async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', S, { headers: h, data: isi });
  return { ...j, baris: typeof isi.code === 'string' ? await cariKode(request, h, isi.code) : null };
}
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  const tersimpan = r.baris ?? (r.s < 300 ? (await daftar(request, h, { search: String(isi.name).slice(0, 40) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, 'delete', [tersimpan.id]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${S} ${JSON.stringify(isi).slice(0, 240)}`], ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: "${tersimpan.code}" / "${String(tersimpan.name).slice(0, 40)}"` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

test.describe.configure({ mode: 'serial' });

let kId = 0, KODE = '', NAMA = '', WARNA = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} kelas uji ${AW}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kelas Penumpang API — baca', () => {
  test('[Positif] KLA-01 daftar: kolom lengkap; filter Aktif/Nonaktif; cari kode & nama (huruf kecil); karakter khusus bukan 500; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    console.log(`[INFO] KLA-01 ${rows.length} kelas: ${rows.map((r) => `${r.code}=${r.name}${r.is_active ? '' : '(nonaktif)'}`).join(' | ')}`);
    const salah: string[] = [];
    for (const r of rows) if (['id', 'code', 'name', 'status', 'is_active'].some((k) => !(k in r)) || (r.is_active ? 'Active' : 'Inactive') !== r.status) salah.push(`${r.code}: kolom/status`);
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status_active[]': st })).rows;
      const harap = rows.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (f.length !== harap || f.some((x) => Number(x.is_active) !== (st === 'active' ? 1 : 0))) salah.push(`filter ${st}: ${f.length} (harusnya ${harap})`);
    }
    if (!(await daftar(request, h, { search: 'VIP' })).rows.some((x) => x.code === 'VIP')) salah.push('cari kode VIP tidak ketemu');
    const kecil = (await daftar(request, h, { search: 'bisnis' })).rows;
    if (!kecil.length || kecil.some((x) => !/bisnis/i.test(`${x.code} ${x.name}`))) salah.push(`cari "bisnis": ${kecil.map((x) => x.name).join(',')}`);
    for (const k of ["%", "\\", "'", '"', '<script>']) {
      const r = await daftar(request, h, { search: k });
      if (r.s >= 500) salah.push(`cari ${k} → ${r.s}`);
    }
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] KLA-01 ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] KLA-02 data wajar: kode huruf besar/angka/_ tanpa spasi; nama kelas unik', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const kodeAneh = rows.filter((r) => !/^[A-Z0-9_]+$/.test(r.code)).map((r) => `"${r.code}" (${r.name})`);
    catatTemuan({
      id: 'KLA-T02', judul: 'Ada kode kelas penumpang berspasi / bersimbol tersimpan di master (validasi kode pernah bocor)',
      langkah: [LOGIN, `GET ${S}?limit=100`, 'Periksa format kode tiap kelas'], ekspektasi: 'Semua kode hanya HURUF BESAR, angka, _ (tanpa spasi/simbol)',
      aktual: kodeAneh.join(' | '), lolos: kodeAneh.length === 0,
    });
    const nama = rows.map((r) => String(r.name).trim().toUpperCase());
    const kembar = [...new Set(nama.filter((x, i) => nama.indexOf(x) !== i))];
    catatTemuan({
      id: 'KLA-T01', judul: 'Nama kelas penumpang kembar di master (sama dengan KK-T01) [perlu konfirmasi]',
      langkah: [LOGIN, `GET ${S}?limit=100`], ekspektasi: 'Nama kelas unik — supaya petugas & pelanggan bisa membedakan kelas',
      aktual: kembar.map((k) => `${k}: ${rows.filter((r) => String(r.name).trim().toUpperCase() === k).map((r) => `${r.code}${r.is_active ? '' : '(nonaktif)'}`).join(' & ')}`).join(' | '),
      lolos: kembar.length === 0,
    });
  });

  test('[Positif] KLA-03 detail = daftar; kode warna berformat #RRGGBB', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.id);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      for (const k of ['code', 'name', 'is_active']) if (String(d[k]) !== String(r[k])) salah.push(`${r.code}.${k}: ${r[k]} ≠ ${d[k]}`);
      if (d.color_code !== null && d.color_code !== undefined && !/^#[0-9A-Fa-f]{6}$/.test(d.color_code)) salah.push(`${r.code}: warna "${d.color_code}"`);
    }
    catatTemuan({
      id: 'KLA-T03', judul: 'Detail kelas penumpang berbeda dengan daftar / kode warna tidak sah',
      langkah: [LOGIN, `GET ${S}`, `GET ${S}/{id} tiap kelas`], ekspektasi: 'Sama; warna #RRGGBB', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Positif] KLA-04 semua kuota kelas di semua kapal merujuk ke kelas yang masih ada di master', async ({ request }) => {
    const h = await authHdr(request);
    const master = new Map((await daftar(request, h)).rows.map((r) => [r.id, r]));
    const kapal: any[] = [];
    for (const st of ['active', 'inactive'])
      kapal.push(...((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st }, diam: true })).b?.result?.content?.[0]?.rows ?? []));
    const yatim: string[] = [];
    const nonaktif: string[] = [];
    for (const v of kapal) {
      const d = (await panggil(request, 'GET', `cms/vessels/${encodeURIComponent(v.vehicle_code)}`, { headers: h, diam: true })).b?.result;
      for (const q of d?.class_quotas ?? []) {
        const k = master.get(q.service_id);
        if (!k) yatim.push(`${v.vehicle_code}${v.is_active ? '' : '(kapal nonaktif)'}: kelas id ${q.service_id} (kuota ${q.quota}, nama ${q.service_name ?? 'kosong'})`);
        else if (!k.is_active && q.quota > 0 && v.is_active) nonaktif.push(`${v.vehicle_code}: ${k.code} kuota ${q.quota}`);
      }
    }
    console.log(`[INFO] KLA-04 diperiksa ${kapal.length} kapal; rujukan ke kelas yang tidak ada: ${yatim.length}; kuota di kelas nonaktif: ${nonaktif.length}`);
    catatTemuan({
      id: 'KLA-T04', judul: 'Kapal masih menyimpan kuota untuk kelas penumpang yang sudah DIHAPUS dari master (data yatim)',
      langkah: [LOGIN, 'GET cms/vessels (aktif & nonaktif)', 'GET cms/vessels/{kode} → class_quotas', `Bandingkan service_id dengan GET ${S}`],
      ekspektasi: 'Setiap kuota kelas merujuk ke kelas yang ada (kelas yang masih dipakai kapal tidak bisa dihapus)',
      aktual: yatim.slice(0, 6).join(' | '), lolos: yatim.length === 0,
    });
    catatTemuan({
      id: 'KLA-T05', judul: 'Kapal aktif masih punya kuota di kelas NONAKTIF — tidak terlihat di form Kapal tapi ikut dihitung (sama dengan KK-T03) [perlu konfirmasi]',
      langkah: [LOGIN, 'GET cms/vessels/{kode} → class_quotas', `Cocokkan dengan kelas berstatus nonaktif di ${S}`],
      ekspektasi: 'Kuota kelas nonaktif 0 / tidak dihitung, atau kelas tidak bisa dinonaktifkan selama masih dipakai', aktual: nonaktif.slice(0, 6).join(' | '), lolos: nonaktif.length === 0,
    });
  });

  test('[Dampak] KLA-05 pilihan kelas di form Kapal = tepat semua kelas Aktif', async ({ request }) => {
    const h = await authHdr(request);
    const aktif = (await daftar(request, h, { 'status_active[]': 'active' })).rows.map((r) => String(r.id)).sort();
    const o = (await opsi(request, h)).map((x) => String(x.value)).sort();
    expect(o, 'pilihan = kelas aktif').toEqual(aktif);
  });

  test('[Negatif] KLA-06 tanpa token / token palsu: daftar, detail, tambah, aksi, pilihan → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = kelasBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', S, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${S}/5`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', S, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${S}/action`, { headers: hh, data: { action: 'activation', ids: [5] } })).s);
      hasil.push((await panggil(request, 'GET', 'cms/option/service', { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await cariKode(request, h, String(isi.code)), 'kelas uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, 5))?.is_active, 'VIP tetap aktif').toBe(1);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Kelas Penumpang API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KLA-10 simpan kosong → 422 dengan 3 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', S, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['code', 'is_active', 'name']);
  });

  test('[Negatif] KLA-11 kode huruf kecil / berspasi / bersimbol / 31 karakter; nama 300 karakter; status 5; warna ngawur → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    // huruf kecil: boleh ditolak ATAU dinormalkan jadi HURUF BESAR (seperti layar) — yang salah hanya bila tersimpan huruf kecil
    const kecil = `qak${acak(3).toLowerCase()}`;
    const rk = await tambah(request, h, kelasBaru({ code: kecil }));
    const besar = rk.baris ?? await cariKode(request, h, kecil.toUpperCase());
    const tersimpanKecil = (await daftar(request, h, { search: kecil })).rows.find((x) => x.code === kecil);
    for (const x of [besar, tersimpanKecil]) if (x) await aksi(request, h, 'delete', [x.id]);
    console.log(`[INFO] KLA-11 kode "${kecil}" → ${rk.s}; tersimpan ${tersimpanKecil ? `"${tersimpanKecil.code}"` : besar ? `"${besar.code}" (dinormalkan)` : '-'}`);
    catatTemuan({
      id: 'KLA-T11', judul: 'Kode kelas huruf kecil tersimpan apa adanya (tidak dinormalkan ke huruf besar)',
      langkah: [LOGIN, `POST ${S} { code: "${kecil}", … }`], ekspektasi: 'Ditolak 422, ATAU tersimpan sebagai huruf besar',
      aktual: `${rk.s}; tersimpan ${tersimpanKecil ? `"${tersimpanKecil.code}"` : besar ? `"${besar.code}"` : '-'}`, lolos: !tersimpanKecil,
    });
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima kode kelas berspasi & bersimbol (seperti "QA K#2 !")', kelasBaru({ code: `${AW} ${acak(2)}#!` }));
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima kode kelas 31 karakter', kelasBaru({ code: `${AW}${'X'.repeat(28)}` }));
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima nama kelas 300 karakter', kelasBaru({ name: `QA ${'N'.repeat(297)}` }));
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima status aktif yang tidak sah (is_active 5)', kelasBaru({ is_active: 5 }));
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima kode warna yang tidak sah ("merah")', kelasBaru({ color_code: 'merah' }));
    await harusDitolak(request, h, 'KLA-T11', 'Server menerima kode warna yang sudah dipakai kelas lain (#4CAF50 milik BISNIS)', kelasBaru({ color_code: '#4CAF50' }));
  });

  test('[Positif] KLA-20 tambah kelas uji Aktif → ada di daftar, detail & pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const isi = kelasBaru();
    const r = await tambah(request, h, isi);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.baris, 'muncul di daftar').not.toBeNull();
    kId = r.baris.id; KODE = String(isi.code); NAMA = String(isi.name);
    siap = true;
    const d = await detail(request, h, kId);
    expect([d.code, d.name, d.is_active, String(d.color_code).toUpperCase()]).toEqual([KODE, NAMA, 1, String(isi.color_code)]);
    WARNA = String(isi.color_code);
    expect((await diOpsi(request, h, kId))?.label, 'muncul di pilihan form Kapal').toBe(NAMA);
  });

  test('[Negatif] KLA-12 kode kelas dobel → ditolak, tidak ada data ganda', async ({ request }) => {
    test.skip(!siap, 'KLA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', S, { headers: h, data: kelasBaru({ code: KODE, name: 'QA KELAS GANDA' }) });
    const sama = (await daftar(request, h, { search: KODE })).rows.filter((x) => x.code === KODE);
    catatTemuan({
      id: 'KLA-T12', judul: 'Kode kelas penumpang ganda diterima server', langkah: [LOGIN, `POST ${S} dengan kode ${KODE} yang sudah ada`],
      ekspektasi: 'Ditolak 422; tetap 1 baris', aktual: `${r.s} ${r.b?.message ?? ''}; baris: ${sama.length} (${sama.map((x) => x.name).join(', ')})`,
      lolos: r.s === 422 && sama.length === 1 && sama[0].name !== 'QA KELAS GANDA',
    });
  });

  test('[Edge] KLA-13 nama kelas sama (kode beda) → ditolak', async ({ request }) => {
    test.skip(!siap, 'KLA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KLA-T13', 'Nama kelas yang sudah dipakai diterima (sama dengan KK-T04) [perlu konfirmasi]', kelasBaru({ name: NAMA }), 'Ditolak 422 "nama kelas sudah dipakai"');
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Kelas Penumpang API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif/Edge] KLA-21 ubah nama → label pilihan Kapal ikut berubah; ubah kode → berubah atau ditolak jelas', async ({ request }) => {
    test.skip(!siap, 'KLA-20 gagal');
    const h = await authHdr(request);
    const namaBaru = `${NAMA} EDIT`;
    const r = await panggil(request, 'POST', S, { headers: h, data: { id: kId, code: KODE, name: namaBaru, color_code: WARNA, is_active: 1 } });
    expect(r.s, `ubah nama diterima: ${r.b?.message}`).toBeLessThan(300);
    expect((await detail(request, h, kId)).name).toBe(namaBaru);
    expect((await diOpsi(request, h, kId))?.label, 'label pilihan ikut berubah').toBe(namaBaru);
    expect((await daftar(request, h, { search: AW })).rows.filter((x) => x.id === kId).length, 'tidak jadi data ganda').toBe(1);
    NAMA = namaBaru;
    const kodeLain = kodeBaru();
    const k = await panggil(request, 'POST', S, { headers: h, data: { id: kId, code: kodeLain, name: NAMA, color_code: WARNA, is_active: 1 } });
    const kode = (await detail(request, h, kId)).code;
    if (kode === kodeLain) KODE = kodeLain;
    console.log(`[INFO] KLA-21 ubah kode → ${k.s} ${k.b?.message ?? ''}; kode sekarang ${kode}`);
    catatTemuan({
      id: 'KLA-T21', judul: 'Ubah kode kelas dijawab "berhasil" tetapi kodenya tidak berubah (diabaikan diam-diam)',
      langkah: [LOGIN, `POST ${S} { id: ${kId}, code: ${kodeLain}, … }`], ekspektasi: 'Kode berubah, ATAU ditolak 4xx "kode tidak bisa diubah"',
      aktual: `${k.s} ${k.b?.message ?? ''}; kode sekarang ${kode}`, lolos: !(k.s < 300 && kode !== kodeLain),
    });
  });

  test('[Dampak] KLA-22 nonaktifkan → hilang dari pilihan Kapal; aktifkan → muncul lagi, nama tetap', async ({ request }) => {
    test.skip(!siap, 'KLA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [kId])).s).toBeLessThan(300);
    expect((await detail(request, h, kId)).is_active, 'jadi nonaktif').toBe(0);
    expect(await diOpsi(request, h, kId), 'hilang dari pilihan Kapal').toBeNull();
    expect((await aksi(request, h, 'activation', [kId])).s).toBeLessThan(300);
    const d = await detail(request, h, kId);
    expect([d.is_active, d.name]).toEqual([1, NAMA]);
    expect((await diOpsi(request, h, kId))?.label, 'muncul lagi').toBe(NAMA);
  });

  test('[Edge] KLA-23 tambah kelas Nonaktif sejak awal → tersimpan Nonaktif, tidak ditawarkan di form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const r = await tambah(request, h, kelasBaru({ is_active: 0 }));
    expect(r.s, `diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(r.baris?.is_active).toBe(0);
    expect(await diOpsi(request, h, r.baris.id), 'tidak ditawarkan').toBeNull();
    await aksi(request, h, 'delete', [r.baris.id]);
  });

  test('[Negatif] KLA-24 hapus kelas yang DIPAKAI kapal uji → ditolak, kelas tetap ada', async ({ request }) => {
    test.skip(!siap, 'KLA-20 gagal');
    const h = await authHdr(request);
    const v = (await panggil(request, 'GET', `cms/vessels/${KAPAL_CONTOH}`, { headers: h, diam: true })).b?.result;
    test.skip(!v, `kapal contoh ${KAPAL_CONTOH} tidak ada`);
    const kodeKapal = `${AW_KAPAL}${acak(3)}`;
    const k = await panggil(request, 'POST', 'cms/vessels', { headers: h, data: {
      vehicle_code: kodeKapal, vessel_name: `QA AUTO KAPAL ${kodeKapal}`, vessel_type_id: v.vessel_type_id, company_code: v.company_code,
      imo_number: null, grt: 100, manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50,
      skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
      seat_layout_id: null, class_quotas: [{ service_id: kId, quota: 5 }], vehicle_classes: [{ code: 'IVA', qty: 2 }], is_active: 0,
    } });
    expect(k.s, `kapal uji (nonaktif) tersimpan: ${k.b?.message} ${JSON.stringify(k.b?.errors ?? {})}`).toBeLessThan(300);
    try {
      const hp = await aksi(request, h, 'delete', [kId]);
      const masih = await detail(request, h, kId);
      catatTemuan({
        id: 'KLA-T24', judul: 'Kelas penumpang yang masih dipakai kapal bisa dihapus (menyebabkan data yatim seperti KLA-T04)',
        langkah: [LOGIN, `Kapal uji ${kodeKapal} memakai kelas ${KODE} (kuota 5)`, `POST ${S}/action { action: delete, ids: [${kId}] }`],
        ekspektasi: 'Ditolak 4xx "kelas masih dipakai kapal"; kelas tetap ada', aktual: `${hp.s} ${hp.b?.message ?? ''}; kelas ${masih ? 'masih ada' : 'TERHAPUS'}`,
        lolos: hp.s >= 400 && hp.s < 500 && !!masih,
      });
      expect(hp.s).toBeLessThan(500);
      if (!masih) siap = false;
    } finally {
      await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: [kodeKapal] } });
    }
  });

  test('[Positif] KLA-25 hapus massal 2 kelas uji yang tidak dipakai → hilang dari daftar & pilihan; tidak ada sisa QAK', async ({ request }) => {
    const h = await authHdr(request);
    const b = await tambah(request, h, kelasBaru());
    expect(b.s).toBeLessThan(300);
    const ids = [b.baris.id, ...(siap ? [kId] : [])];
    const hp = await aksi(request, h, 'delete', ids);
    expect(hp.s, `hapus massal: ${hp.b?.message}`).toBeLessThan(300);
    for (const id of ids) {
      expect(await detail(request, h, id), `kelas ${id} terhapus`).toBeNull();
      expect(await diOpsi(request, h, id), `kelas ${id} hilang dari pilihan`).toBeNull();
    }
    expect(await bersihkan(request, h), 'tidak ada sisa QAK / QAKPK').toBe(0);
  });
});
