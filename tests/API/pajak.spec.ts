import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › PAJAK  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/tariff-taxes):
 *   daftar   GET  cms/tariff/taxes?search&countries[]&treatments[]&status[]   (result.content[0].rows)
 *   detail   GET  cms/tariff/taxes/{id}                 (current, versions[], usage.components)
 *   simpan   POST cms/tariff/taxes                      (tanpa id = tambah, dengan id = ubah)
 *            { country_code, code, name, treatment: collected|recorded, exempt_note, is_active, rate, valid_from }
 *   aksi     POST cms/tariff/taxes/action               { action: delete|activation, ids }
 *   versi    POST cms/tariff/taxes/{id}/versions        { (id), rate, valid_from }   (dengan id = ubah versi)
 *   batal    POST cms/tariff/taxes/{id}/versions/{vid}/cancel
 *   pilihan pajak di form Komponen: GET cms/option/tax
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya data uji berkode QAPJA… (negara Antarctica / ATA) dan komponen uji QAKMA… (NONAKTIF).
 *  - Pajak asli (PPN, PPh, …) hanya DIBACA — tidak pernah diubah / dihapus.
 *  - afterAll menghapus semua QAKMA… lalu QAPJA… dan memastikan tidak ada sisa.
 * ID: PJA-01..32, temuan PJA-T…
 */

const P = 'cms/tariff/taxes';
const KM = 'cms/tariff/components';
const AWALAN = 'QAPJA';
const AWALAN_KM = 'QAKMA';
const NEGARA = 'ATA';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';

const tgl = (hari: number) => {
  const d = new Date();
  d.setDate(d.getDate() + hari);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const kodeBaru = () => `${AWALAN}${acak(5)}`;
const pajakBaru = (ubah: Record<string, unknown> = {}) => ({
  country_code: NEGARA, code: kodeBaru(), name: `QA Pajak ${acak(4)}`, treatment: 'recorded', exempt_note: '',
  is_active: 1, rate: 5, valid_from: tgl(0), ...ubah,
});

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', P, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, kode: string) =>
  (await daftar(request, h, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, id: number) =>
  (await panggil(request, 'GET', `${P}/${id}`, { headers: h, diam: true })).b?.result ?? null;
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: number[]) =>
  panggil(request, 'POST', `${P}/action`, { headers: h, data: { action, ids } });
const simpanVersi = (request: APIRequestContext, h: Hdr, id: number, isi: Record<string, unknown>) =>
  panggil(request, 'POST', `${P}/${id}/versions`, { headers: h, data: isi });
const opsiPajak = async (request: APIRequestContext, h: Hdr) =>
  ((await panggil(request, 'GET', 'cms/option/tax', { headers: h, diam: true })).b?.result ?? []) as any[];
const labelVersi = (d: any) => ((d?.versions ?? []) as any[]).map((v) => `v${v.number} ${v.rate}% ${v.valid_from}→${v.valid_until ?? '∞'} ${v.status}`);

/** Hapus semua data uji: komponen QAKMA… dulu, lalu pajak QAPJA…. Kembalikan jumlah sisa. */
async function bersihkan(request: APIRequestContext, h: Hdr) {
  const km = ((await panggil(request, 'GET', KM, { headers: h, params: { page: 1, limit: 100, search: AWALAN_KM }, diam: true })).b?.result?.content?.[0]?.rows ?? [])
    .filter((x: any) => String(x.code).startsWith(AWALAN_KM));
  if (km.length) await panggil(request, 'POST', `${KM}/action`, { headers: h, data: { action: 'delete', ids: km.map((x: any) => x.id) }, diam: true });
  const pj = (await daftar(request, h, { search: AWALAN })).rows.filter((x) => String(x.code).startsWith(AWALAN));
  if (pj.length) await panggil(request, 'POST', `${P}/action`, { headers: h, data: { action: 'delete', ids: pj.map((x) => x.id) }, diam: true });
  return (await daftar(request, h, { search: AWALAN })).rows.filter((x) => String(x.code).startsWith(AWALAN)).length;
}

/** Simpan pajak uji; kembalikan jawaban + baris (kalau tersimpan). */
async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', P, { headers: h, data: isi });
  const baris = typeof isi.code === 'string' ? await cariKode(request, h, isi.code) : null;
  return { ...j, baris };
}

/** Kirim isi yang SEHARUSNYA ditolak. Kalau tersimpan → catat temuan + hapus lagi. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  // kode yang diubah server (mis. huruf kecil → besar) tetap dicari lewat awalan
  const tersimpan = r.baris ?? (r.s < 300 ? (await daftar(request, h, { search: String(isi.name ?? AWALAN) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, 'delete', [tersimpan.id]);
  catatTemuan({
    id, judul,
    langkah: [LOGIN, `POST ${P} ${JSON.stringify(isi).slice(0, 260)}`],
    ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: ${tersimpan.code} ${tersimpan.rate}%` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  return r;
}

test.describe.configure({ mode: 'serial' });

let PJ = '';           // kode pajak uji utama
let pjId = 0;
let pjOk = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} pajak uji ${AWALAN}… setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Pajak API — baca', () => {
  test('[Positif] PJA-01 daftar pajak: 200; kolom lengkap; tarif 0–100; versi & status wajar', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    expect(rows.length, 'ada data pajak (PPN dll.)').toBeGreaterThan(0);
    expect(rows.map((r) => r.code)).toContain('PPN');
    const kunci = ['id', 'code', 'name', 'rate', 'treatment', 'country', 'version', 'status', 'is_active'];
    const salah = rows.filter((r) => kunci.some((k) => !(k in r)) || !(Number(r.rate) >= 0 && Number(r.rate) <= 100)
      || !['collected', 'recorded'].includes(r.treatment) || !(r.version?.number >= 1));
    console.log(`[INFO] PJA-01 ${rows.length} pajak: ${rows.map((r) => `${r.code} ${r.rate}% ${r.country} v${r.version?.number} ${r.status}`).join(' | ')}`);
    catatTemuan({
      id: 'PJA-T01', judul: 'Data daftar pajak berisi nilai tidak wajar (kolom hilang / tarif di luar 0–100 / perlakuan / versi)',
      langkah: [LOGIN, `GET ${P}?page=1&limit=100`],
      ekspektasi: 'Semua baris lengkap; tarif 0–100; perlakuan collected/recorded; versi ≥ 1',
      aktual: salah.slice(0, 4).map((r) => JSON.stringify(r).slice(0, 200)).join(' | '),
      lolos: salah.length === 0,
    });
  });

  test('[Positif] PJA-02 detail tiap pajak: versi berurutan, tanggal tidak tumpang-tindih, tepat satu versi berlaku', async ({ request }) => {
    const h = await authHdr(request);
    const { rows } = await daftar(request, h);
    const masalah: string[] = [];
    for (const r of rows) {
      const d = await detail(request, h, r.id);
      const v: any[] = (d?.versions ?? []).filter((x: any) => x.status !== 'cancelled');
      const urut = [...v].sort((a, b) => a.valid_from.localeCompare(b.valid_from));
      for (let i = 1; i < urut.length; i++) {
        const sebelum = urut[i - 1];
        if (!sebelum.valid_until || sebelum.valid_until >= urut[i].valid_from) masalah.push(`${r.code}: v${sebelum.number} s/d ${sebelum.valid_until ?? '∞'} bertabrakan dengan v${urut[i].number} mulai ${urut[i].valid_from}`);
      }
      const berlaku = v.filter((x) => x.status === 'active');
      if (r.is_active && berlaku.length !== 1) masalah.push(`${r.code}: ${berlaku.length} versi berstatus berlaku`);
      if (d?.current && berlaku[0] && Number(d.current.rate) !== Number(berlaku[0].rate)) masalah.push(`${r.code}: tarif berlaku ${d.current.rate}% ≠ versi aktif ${berlaku[0].rate}%`);
      if (Number(r.rate) !== Number(d?.current?.rate)) masalah.push(`${r.code}: tarif di daftar ${r.rate}% ≠ detail ${d?.current?.rate}%`);
    }
    console.log(`[INFO] PJA-02 diperiksa ${rows.length} pajak; masalah: ${masalah.length}`);
    catatTemuan({
      id: 'PJA-T02', judul: 'Riwayat versi pajak tidak konsisten (tanggal bertabrakan / versi berlaku ganda / tarif daftar ≠ detail)',
      langkah: [LOGIN, `GET ${P}`, `GET ${P}/{id} untuk tiap pajak`, 'Urutkan versi (selain yang dibatalkan) berdasarkan tanggal berlaku'],
      ekspektasi: 'Tiap versi berakhir sebelum versi berikutnya mulai; tepat 1 versi berlaku; tarif di daftar = detail',
      aktual: masalah.slice(0, 5).join(' | '),
      lolos: masalah.length === 0,
    });
  });

  test('[Positif] PJA-03 filter negara / perlakuan / status / cari benar-benar menyaring; [Negatif] kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    const salah: string[] = [];
    const negara = semua[0].country;
    const n = (await daftar(request, h, { 'countries[]': negara })).rows;
    if (n.length !== semua.filter((x) => x.country === negara).length || n.some((x) => x.country !== negara)) salah.push(`negara ${negara}: ${n.length}`);
    for (const t of ['collected', 'recorded']) {
      const r = (await daftar(request, h, { 'treatments[]': t })).rows;
      if (r.length !== semua.filter((x) => x.treatment === t).length || r.some((x) => x.treatment !== t)) salah.push(`perlakuan ${t}: ${r.length}`);
    }
    for (const st of ['active', 'inactive']) {
      const r = (await daftar(request, h, { 'status[]': st })).rows;
      const harap = semua.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (r.length !== harap || r.some((x) => Number(x.is_active) !== (st === 'active' ? 1 : 0))) salah.push(`status ${st}: ${r.length} (harusnya ${harap})`);
    }
    const ppn = (await daftar(request, h, { search: 'PPN' })).rows;
    if (!ppn.some((x) => x.code === 'PPN') || ppn.some((x) => !/ppn/i.test(`${x.code} ${x.name}`))) salah.push(`cari PPN: ${ppn.map((x) => x.code).join(',')}`);
    const kosong = (await daftar(request, h, { search: `ZZ${acak(8)}` })).rows;
    if (kosong.length) salah.push(`kata acak: ${kosong.length} baris`);
    console.log(`[INFO] PJA-03 ${salah.length ? salah.join('; ') : 'semua filter benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Negatif] PJA-04 tanpa token / token palsu: daftar, detail, tambah, aksi, versi, batal → 401; tidak ada yang tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const kode = kodeBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', P, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${P}/1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', P, { headers: hh, data: pajakBaru({ code: kode }) })).s);
      hasil.push((await panggil(request, 'POST', `${P}/action`, { headers: hh, data: { action: 'activation', ids: [1] } })).s);
      hasil.push((await panggil(request, 'POST', `${P}/1/versions`, { headers: hh, data: { rate: 12, valid_from: tgl(30) } })).s);
      hasil.push((await panggil(request, 'POST', `${P}/1/versions/1/cancel`, { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(12).fill(401));
    expect(await cariKode(request, h, kode), 'pajak uji tidak tersimpan').toBeNull();
    const ppn = await detail(request, h, 1);
    expect(ppn?.is_active, 'PPN tetap aktif').toBe(1);
    expect(ppn?.versions?.length, 'versi PPN tidak bertambah').toBe(1);
  });
});

/* =========================== B. VALIDASI SERVER =========================== */
test.describe('Pajak API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] PJA-10 simpan kosong → 422 dengan 7 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', P, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['code', 'country_code', 'is_active', 'name', 'rate', 'treatment', 'valid_from']);
  });

  test('[Negatif] PJA-11 tarif -1 / 101 / "abc" / 5 angka desimal → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PJA-T11', 'Server menerima tarif pajak minus (-1%)', pajakBaru({ rate: -1 }));
    await harusDitolak(request, h, 'PJA-T11', 'Server menerima tarif pajak di atas 100% (101%)', pajakBaru({ rate: 101 }));
    await harusDitolak(request, h, 'PJA-T11', 'Server menerima tarif pajak berupa huruf', pajakBaru({ rate: 'abc' }));
    await harusDitolak(request, h, 'PJA-T11', 'Server menerima tarif pajak dengan 5 angka desimal (layar membatasi 4)', pajakBaru({ rate: 5.12345 }));
  });

  test('[Positif] PJA-20a tambah pajak uji QAPJA (Antarctica, Dicatat saja, 5%, berlaku hari ini) → tersimpan v1 Aktif', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const isi = pajakBaru();
    const r = await tambah(request, h, isi);
    expect(r.s, `tambah diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(r.baris, 'pajak uji muncul di daftar').not.toBeNull();
    PJ = String(isi.code);
    pjId = r.baris.id;
    const d = await detail(request, h, pjId);
    expect(d.code).toBe(PJ);
    expect(d.country_code).toBe(NEGARA);
    expect(d.treatment).toBe('recorded');
    expect(d.is_active).toBe(1);
    expect(Number(d.current?.rate)).toBe(5);
    expect(d.current?.number).toBe(1);
    expect(d.current?.valid_from).toBe(tgl(0));
    pjOk = true;
  });

  test('[Negatif] PJA-12 kode pajak yang sudah dipakai → ditolak, tidak ada data ganda', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', P, { headers: h, data: pajakBaru({ code: PJ, name: 'QA Pajak Ganda' }) });
    const sama = (await daftar(request, h, { search: PJ })).rows.filter((x) => x.code === PJ);
    catatTemuan({
      id: 'PJA-T12', judul: 'Kode pajak ganda diterima server',
      langkah: [LOGIN, `POST ${P} dengan kode ${PJ} yang sudah ada`],
      ekspektasi: 'Ditolak 422 "kode sudah dipakai"; tetap 1 baris',
      aktual: `${r.s} ${r.b?.message ?? ''}; baris berkode ${PJ}: ${sama.length}; nama: ${sama.map((x) => x.name).join(', ')}`,
      lolos: r.s === 422 && sama.length === 1 && sama[0].name !== 'QA Pajak Ganda',
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Negatif] PJA-13 negara tidak ada / perlakuan ngawur / status ngawur → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PJA-T13', 'Server menerima pajak untuk negara yang tidak ada (XXX)', pajakBaru({ country_code: 'XXX' }));
    await harusDitolak(request, h, 'PJA-T13', 'Server menerima perlakuan pajak yang tidak dikenal ("abc")', pajakBaru({ treatment: 'abc' }));
    await harusDitolak(request, h, 'PJA-T13', 'Server menerima status aktif yang tidak sah (is_active 5)', pajakBaru({ is_active: 5 }));
  });

  test('[Negatif] PJA-14 kode huruf kecil / berspasi / sangat panjang, nama sangat panjang → ditolak rapi (bukan 500)', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'PJA-T14', 'Server menerima kode pajak huruf kecil (layar hanya menerima HURUF BESAR, angka, _)', pajakBaru({ code: `qapja${acak(4).toLowerCase()}`, name: `QA Kecil ${acak(4)}` }));
    await harusDitolak(request, h, 'PJA-T14', 'Server menerima kode pajak berspasi / bertanda baca', pajakBaru({ code: `${AWALAN} ${acak(3)}-X`, name: `QA Spasi ${acak(4)}` }));
    await harusDitolak(request, h, 'PJA-T14', 'Server menerima kode pajak 300 karakter', pajakBaru({ code: `${AWALAN}${'X'.repeat(295)}`, name: `QA Panjang ${acak(4)}` }));
    await harusDitolak(request, h, 'PJA-T14', 'Server menerima nama pajak 300 karakter', pajakBaru({ name: `QA ${'N'.repeat(297)}` }));
  });

  test('[Negatif] PJA-22 versi tarif baru bertanggal hari ini / kemarin → ditolak (harus masa depan)', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    for (const [hari, nama] of [[0, 'hari ini'], [-1, 'kemarin']] as const) {
      const r = await simpanVersi(request, h, pjId, { rate: 6, valid_from: tgl(hari) });
      const d = await detail(request, h, pjId);
      catatTemuan({
        id: 'PJA-T22', judul: `Versi tarif pajak baru bertanggal ${nama} diterima server`,
        langkah: [LOGIN, `POST ${P}/${pjId}/versions { rate: 6, valid_from: ${tgl(hari)} }`],
        ekspektasi: 'Ditolak 422 "tanggal berlaku harus setelah hari ini"',
        aktual: `${r.s} ${r.b?.message ?? ''}; versi: ${labelVersi(d).join(' | ')}`,
        lolos: r.s >= 400 && r.s < 500 && d.versions.length === 1,
      });
      expect(r.s).toBeLessThan(500);
    }
  });
});

/* =========================== C. SIKLUS DATA UJI =========================== */
test.describe('Pajak API — ubah, versi, status', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] PJA-20b ubah nama pajak (kirim dengan id) → tersimpan; kode, negara, tarif tetap', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, pjId);
    const nama = `QA Pajak Ubah ${acak(4)}`;
    const r = await panggil(request, 'POST', P, { headers: h, data: { id: pjId, country_code: d0.country_code, code: PJ, name: nama, treatment: d0.treatment, exempt_note: '', is_active: 1, rate: d0.current.rate, valid_from: d0.current.valid_from } });
    expect(r.s, `ubah diterima: ${r.b?.message}`).toBeLessThan(300);
    const d = await detail(request, h, pjId);
    expect(d.name).toBe(nama);
    expect(d.code).toBe(PJ);
    expect(Number(d.current.rate)).toBe(5);
    expect(d.versions.length, 'ubah nama tidak membuat versi baru').toBe(1);
    expect((await daftar(request, h, { search: AWALAN })).rows.filter((x) => x.code === PJ).length, 'tidak jadi data ganda').toBe(1);
  });

  test('[Edge] PJA-15 ubah KODE pajak yang belum dipakai komponen → berubah, atau ditolak jelas (bukan diam-diam diabaikan)', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, pjId);
    const kodeLain = kodeBaru();
    const r = await panggil(request, 'POST', P, { headers: h, data: { id: pjId, country_code: d0.country_code, code: kodeLain, name: d0.name, treatment: d0.treatment, exempt_note: '', is_active: 1, rate: d0.current.rate, valid_from: d0.current.valid_from } });
    const d = await detail(request, h, pjId);
    const berubah = d.code === kodeLain;
    if (berubah) PJ = kodeLain; // ikuti kode baru supaya test berikutnya & pembersihan tetap kena
    const diamDiam = r.s < 300 && !berubah;
    console.log(`[INFO] PJA-15 ${r.s} ${r.b?.message ?? ''}; kode sekarang ${d.code}`);
    catatTemuan({
      id: 'PJA-T15', judul: 'Ubah kode pajak dijawab "berhasil" tetapi kodenya tidak berubah (diabaikan diam-diam)',
      langkah: [LOGIN, `POST ${P} { id: ${pjId}, code: ${kodeLain}, … } (pajak belum dipakai komponen)`],
      ekspektasi: 'Kode berubah (sesuai PJ-T08), ATAU ditolak 4xx dengan pesan "kode tidak bisa diubah"',
      aktual: `${r.s} ${r.b?.message ?? ''}; kode sekarang ${d.code}`,
      lolos: !diamDiam,
    });
    expect(r.s).toBeLessThan(500);
    expect((await daftar(request, h, { search: AWALAN })).rows.filter((x) => x.id === pjId).length, 'tetap satu baris').toBe(1);
  });

  test('[Positif] PJA-21 versi baru 7% H+30 → Terjadwal (bisa ubah/batal); ubah jadi 8%; batalkan → tarif berlaku tetap 5%', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const r = await simpanVersi(request, h, pjId, { rate: 7, valid_from: tgl(30) });
    expect(r.s, `versi diterima: ${r.b?.message}`).toBeLessThan(300);
    let d = await detail(request, h, pjId);
    const v = (d.versions as any[]).find((x) => x.valid_from === tgl(30));
    expect(v, `versi H+30 ada: ${labelVersi(d).join(' | ')}`).toBeTruthy();
    expect(v.status).toBe('scheduled');
    expect(v.can_edit).toBe(true);
    expect(v.can_cancel).toBe(true);
    expect(Number(v.rate)).toBe(7);
    expect(Number(d.current.rate), 'tarif berlaku belum berubah').toBe(5);
    const v1 = (d.versions as any[]).find((x) => x.number === 1);
    expect(v1.valid_until, 'v1 berakhir sehari sebelum versi baru').toBe(tgl(29));
    // ubah
    const u = await simpanVersi(request, h, pjId, { id: v.id, rate: 8, valid_from: tgl(30) });
    expect(u.s, `ubah versi diterima: ${u.b?.message}`).toBeLessThan(300);
    d = await detail(request, h, pjId);
    expect(Number((d.versions as any[]).find((x) => x.id === v.id)?.rate), 'versi jadi 8%').toBe(8);
    expect((d.versions as any[]).length, 'ubah tidak menambah versi').toBe(2);
    // batalkan
    const b = await panggil(request, 'POST', `${P}/${pjId}/versions/${v.id}/cancel`, { headers: h });
    expect(b.s, `batal diterima: ${b.b?.message}`).toBeLessThan(300);
    d = await detail(request, h, pjId);
    const sisa = (d.versions as any[]).find((x) => x.id === v.id);
    expect(!sisa || /cancel/.test(sisa.status), `versi hilang / dibatalkan: ${labelVersi(d).join(' | ')}`).toBe(true);
    expect(Number(d.current.rate)).toBe(5);
    expect((d.versions as any[]).find((x) => x.number === 1)?.valid_until ?? null, 'v1 kembali tanpa batas').toBeNull();
  });

  test('[Negatif] PJA-25 ubah / batalkan versi yang SUDAH BERLAKU (v1) → ditolak', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const v1 = (await detail(request, h, pjId)).versions.find((x: any) => x.number === 1);
    expect(v1.can_edit).toBe(false);
    const u = await simpanVersi(request, h, pjId, { id: v1.id, rate: 50, valid_from: v1.valid_from });
    const b = await panggil(request, 'POST', `${P}/${pjId}/versions/${v1.id}/cancel`, { headers: h });
    const d = await detail(request, h, pjId);
    const v1b = d.versions.find((x: any) => x.id === v1.id);
    catatTemuan({
      id: 'PJA-T25', judul: 'Versi tarif pajak yang sudah berlaku bisa diubah / dibatalkan lewat API (di layar terkunci)',
      langkah: [LOGIN, `POST ${P}/${pjId}/versions { id: ${v1.id} (v1 berlaku), rate: 50 }`, `POST ${P}/${pjId}/versions/${v1.id}/cancel`],
      ekspektasi: 'Keduanya ditolak 4xx; v1 tetap 5% dan berlaku',
      aktual: `ubah ${u.s} ${u.b?.message ?? ''}; batal ${b.s} ${b.b?.message ?? ''}; v1 sekarang ${v1b?.rate}% ${v1b?.status}`,
      lolos: u.s >= 400 && u.s < 500 && b.s >= 400 && b.s < 500 && Number(v1b?.rate) === 5 && v1b?.status === 'active',
    });
    expect(u.s).toBeLessThan(500);
    expect(b.s).toBeLessThan(500);
  });

  test('[Edge] PJA-27 versi baru DI ANTARA dua versi (H+60 ada, tambah H+30) → diterima, atau ditolak dengan pesan jelas', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const jauh = await simpanVersi(request, h, pjId, { rate: 7, valid_from: tgl(60) });
    expect(jauh.s, `versi H+60 diterima: ${jauh.b?.message}`).toBeLessThan(300);
    const antara = await simpanVersi(request, h, pjId, { rate: 6, valid_from: tgl(30) });
    const d = await detail(request, h, pjId);
    const pesan = `${antara.b?.message ?? ''} ${JSON.stringify(antara.b?.errors ?? {})}`;
    console.log(`[INFO] PJA-27 ${antara.s} ${pesan}; versi: ${labelVersi(d).join(' | ')}`);
    catatTemuan({
      id: 'PJA-T27', judul: 'Menyisipkan versi pajak di antara dua versi ditolak dengan pesan yang membingungkan',
      langkah: [LOGIN, `POST ${P}/${pjId}/versions { rate: 7, valid_from: ${tgl(60)} }`, `POST ${P}/${pjId}/versions { rate: 6, valid_from: ${tgl(30)} }`],
      ekspektasi: 'Diterima (tersisip, tanggal tidak bertabrakan), ATAU ditolak dengan pesan jelas mis. "harus setelah versi terakhir"',
      aktual: `${antara.s} ${pesan.slice(0, 220)}; versi: ${labelVersi(d).join(' | ')}`,
      lolos: antara.s < 300 || !/sebelumnya dan sebelum versi berikutnya|before the next/i.test(pesan),
    });
    expect(antara.s).toBeLessThan(500);
  });

  test('[Edge] PJA-26 batalkan versi terjadwal paling awal → nomor versi berikutnya TIDAK berubah', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    let d = await detail(request, h, pjId);
    let terjadwal = (d.versions as any[]).filter((x) => x.status === 'scheduled');
    if (terjadwal.length < 2) {
      await simpanVersi(request, h, pjId, { rate: 9, valid_from: tgl(90) });
      d = await detail(request, h, pjId);
      terjadwal = (d.versions as any[]).filter((x) => x.status === 'scheduled');
    }
    expect(terjadwal.length, `butuh 2 versi terjadwal: ${labelVersi(d).join(' | ')}`).toBeGreaterThanOrEqual(2);
    terjadwal.sort((a, b) => a.valid_from.localeCompare(b.valid_from));
    const pertama = terjadwal[0];
    const terakhir = terjadwal[terjadwal.length - 1];
    const sebelum = labelVersi(d);
    const b = await panggil(request, 'POST', `${P}/${pjId}/versions/${pertama.id}/cancel`, { headers: h });
    expect(b.s, `batal diterima: ${b.b?.message}`).toBeLessThan(300);
    const d2 = await detail(request, h, pjId);
    const nomorBaru = (d2.versions as any[]).find((x) => x.id === terakhir.id)?.number;
    catatTemuan({
      id: 'PJA-T26', judul: 'Membatalkan versi pajak terjadwal menomori ulang versi berikutnya',
      langkah: [LOGIN, `Pajak ${PJ}: v1 berlaku + 2 versi terjadwal`, `POST ${P}/${pjId}/versions/${pertama.id}/cancel (yang paling awal)`],
      ekspektasi: `Versi terakhir tetap v${terakhir.number}`,
      aktual: `Sebelum: ${sebelum.join(' | ')} → sesudah: ${labelVersi(d2).join(' | ')}`,
      lolos: nomorBaru === terakhir.number,
    });
  });

  test('[Dampak] PJA-32 perubahan versi pajak tercatat di Riwayat Perubahan Tarif', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const j = await panggil(request, 'GET', 'cms/tariff/rates/versions', { headers: h, params: { page: 1, limit: 30 }, diam: true });
    const items: any[] = j.b?.result?.items ?? [];
    const terkait = items.filter((x) => JSON.stringify(x).includes(PJ) || /tax|pajak/i.test(String(x.source)));
    catatTemuan({
      id: 'PJA-T32', judul: 'Perubahan versi pajak tidak tercatat di Riwayat Perubahan Tarif (sama dengan PJ-T04)',
      langkah: [LOGIN, `Pajak ${PJ}: tambah, ubah nama, tambah/ubah/batalkan versi (PJA-20..26)`, 'GET cms/tariff/rates/versions'],
      ekspektasi: 'Ada entri riwayat untuk perubahan pajak (jejak audit)',
      aktual: terkait.length ? `Ada ${terkait.length} entri` : `Tidak ada entri; 5 terbaru: ${items.slice(0, 5).map((x) => `#${x.id} ${x.source}`).join(', ')}`,
      lolos: terkait.length > 0,
    });
  });

  test('[Dampak] PJA-30 pajak Aktif muncul di pilihan pajak form Komponen; Nonaktifkan → hilang; Aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const ada = async () => (await opsiPajak(request, h)).some((x) => String(x.value) === String(pjId));
    expect(await ada(), 'aktif → ada di pilihan').toBe(true);
    expect((await aksi(request, h, 'activation', [pjId])).s).toBeLessThan(300);
    expect((await detail(request, h, pjId)).is_active, 'jadi nonaktif').toBe(0);
    const nonaktifAda = await ada();
    catatTemuan({
      id: 'PJA-T30', judul: 'Pajak NONAKTIF masih muncul di pilihan pajak form Komponen',
      langkah: [LOGIN, `POST ${P}/action { action: activation, ids: [${pjId}] } → nonaktif`, 'GET cms/option/tax'],
      ekspektasi: `Pajak ${PJ} tidak ada di pilihan`, aktual: nonaktifAda ? 'Masih ada' : 'Tidak ada', lolos: !nonaktifAda,
    });
    expect((await aksi(request, h, 'activation', [pjId])).s).toBeLessThan(300);
    expect((await detail(request, h, pjId)).is_active, 'aktif lagi').toBe(1);
    expect(await ada(), 'aktif lagi → muncul lagi').toBe(true);
  });

  test('[Dampak] PJA-31 pajak dipasang di komponen uji (nonaktif) → hitungan pemakaian naik; hapus pajak & ubah kode ditolak', async ({ request }) => {
    test.skip(!pjOk, 'PJA-20a gagal');
    const h = await authHdr(request);
    const kmKode = `${AWALAN_KM}${acak(5)}`;
    const km = await panggil(request, 'POST', KM, { headers: h, data: {
      code: kmKode, name: `QA Komponen ${acak(4)}`, kind: 'insurance', calc_type: 'fixed', value: 100, charge_per: 'item',
      coa_code: '4100003', revenue_segment: 'custody', is_discountable: 0, is_active: 0, taxes: [{ tax_id: pjId }],
    } });
    expect(km.s, `komponen uji (nonaktif) tersimpan: ${km.b?.message} ${JSON.stringify(km.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, pjId);
    expect(d.usage?.components, 'pemakaian pajak tercatat 1 komponen').toBe(1);
    // ubah kode pajak yang sudah dipakai
    const kodeLain = kodeBaru();
    const u = await panggil(request, 'POST', P, { headers: h, data: { id: pjId, country_code: d.country_code, code: kodeLain, name: d.name, treatment: d.treatment, exempt_note: '', is_active: 1, rate: d.current.rate, valid_from: d.current.valid_from } });
    const kodeSekarang = (await detail(request, h, pjId)).code;
    if (kodeSekarang === kodeLain) PJ = kodeLain;
    catatTemuan({
      id: 'PJA-T31', judul: 'Kode pajak yang sudah dipakai komponen bisa diubah lewat API',
      langkah: [LOGIN, `Komponen ${kmKode} memakai pajak ${pjId}`, `POST ${P} { id: ${pjId}, code: ${kodeLain} }`],
      ekspektasi: 'Kode tidak berubah (ditolak 4xx)', aktual: `${u.s} ${u.b?.message ?? ''}; kode sekarang ${kodeSekarang}`,
      lolos: kodeSekarang !== kodeLain,
    });
    // hapus pajak yang dipakai
    const hp = await aksi(request, h, 'delete', [pjId]);
    const masih = await detail(request, h, pjId);
    catatTemuan({
      id: 'PJA-T02', judul: 'Pajak yang masih dipasang di komponen tarif bisa dihapus (sama dengan PJ-T02)',
      langkah: [LOGIN, `Komponen ${kmKode} memakai pajak ${pjId}`, `POST ${P}/action { action: delete, ids: [${pjId}] }`],
      ekspektasi: 'Ditolak 4xx: pajak masih dipakai komponen; pajak tetap ada',
      aktual: `${hp.s} ${hp.b?.message ?? ''}; pajak ${masih ? 'masih ada' : 'TERHAPUS'}`,
      lolos: hp.s >= 400 && hp.s < 500 && !!masih,
    });
    expect(hp.s).toBeLessThan(500);
    if (!masih) pjOk = false;
  });
});

/* =========================== D. EDGE & PENUTUP =========================== */
test.describe('Pajak API — edge & hapus', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Edge] PJA-23 tarif tepat 0% dan 100% → diterima apa adanya', async ({ request }) => {
    const h = await authHdr(request);
    for (const rate of [0, 100]) {
      const isi = pajakBaru({ rate, name: `QA Batas ${rate} ${acak(3)}` });
      const r = await tambah(request, h, isi);
      expect(r.s, `tarif ${rate}% diterima: ${r.b?.message}`).toBeLessThan(300);
      expect(Number(r.baris?.rate), `tersimpan ${rate}%`).toBe(rate);
      await aksi(request, h, 'delete', [r.baris.id]);
      expect(await cariKode(request, h, String(isi.code)), 'dihapus lagi').toBeNull();
    }
  });

  test('[Edge] PJA-24 nama pajak sama di negara yang sama (kode beda) → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    const nama = `QA Nama Sama ${acak(4)}`;
    const a = await tambah(request, h, pajakBaru({ name: nama }));
    expect(a.s).toBeLessThan(300);
    await harusDitolak(request, h, 'PJA-T24', 'Nama pajak yang sama di negara yang sama diterima (sama dengan PJ-T05)', pajakBaru({ name: nama }),
      'Ditolak 422 "nama pajak sudah dipakai di negara ini"');
    if (a.baris) await aksi(request, h, 'delete', [a.baris.id]);
  });

  test('[Positif] PJA-28 hapus komponen uji lalu pajak uji → hilang dari daftar & dari pilihan Komponen; tidak ada sisa QAPJA', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'tidak ada sisa pajak uji').toBe(0);
    if (pjId) {
      expect(await detail(request, h, pjId), 'detail pajak uji tidak ada lagi').toBeNull();
      expect((await opsiPajak(request, h)).some((x) => String(x.value) === String(pjId)), 'hilang dari pilihan Komponen').toBe(false);
    }
  });
});
