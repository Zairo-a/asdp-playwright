import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › KATEGORI BARANG & HEWAN  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/cargo-categories):
 *   daftar  GET  cms/cargo-categories?page&limit&search&types[]&status[]   (result.content[table].rows)
 *   detail  GET  cms/cargo-categories/{id}
 *   simpan  POST cms/cargo-categories  (tanpa id = tambah, dengan id = ubah; KODE dibuat otomatis)
 *           { name, type: goods|animal, unit: item|kg|head, is_bulk, go_show_only, is_active }
 *   aksi    POST cms/cargo-categories/action  { action: delete|activation, ids }
 *   pilihan kategori di form Kapal (langkah 5): GET cms/option/cargo-category
 *   batas per kategori di kapal: cms/vessels … cargo_capacities[{ category_id, max }]
 *   alokasi barang keberangkatan uji: GET cms/capacity/departures/2027-05-02/1/allocations?resource=goods
 * Aturan layar: Hewan → satuan Ekor & tidak boleh curah; Curah → otomatis hanya go-show.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya kategori uji bernama "QA BARANG …" dan kapal uji NONAKTIF QAKBP… (hanya untuk KBA-24) — dihapus lagi.
 *  - Kategori & kapal asli hanya DIBACA.
 * ID: KBA-01..25, temuan KBA-T…
 */

const C = 'cms/cargo-categories';
const AW = 'QA BARANG';
const AW_KAPAL = 'QAKBP';
const KAPAL_CONTOH = 'FETW354';
const UJI = 'cms/capacity/departures/2027-05-02/1';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const katBaru = (ubah: Record<string, unknown> = {}) => ({ name: `${AW} ${acak(5)}`, type: 'goods', unit: 'kg', is_bulk: 0, go_show_only: 0, is_active: 1, ...ubah });
const LABEL: Record<string, string> = { goods: 'Goods', animal: 'Animal', item: 'Item', kg: 'Kg', head: 'Head' };

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', C, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = (j.b?.result?.content ?? []).find((c: any) => c.type === 'table') ?? j.b?.result?.content?.[0];
  return { ...j, rows: (tb?.rows ?? []) as any[] };
}
const cariNama = async (request: APIRequestContext, h: Hdr, nama: string) =>
  (await daftar(request, h, { search: nama.slice(0, 40) })).rows.find((x) => String(x.name).toUpperCase() === nama.toUpperCase()) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, id: number) => {
  const j = await panggil(request, 'GET', `${C}/${id}`, { headers: h, diam: true });
  return j.s === 200 ? j.b?.result ?? null : null;
};
const aksi = (request: APIRequestContext, h: Hdr, action: string, ids: number[]) => panggil(request, 'POST', `${C}/action`, { headers: h, data: { action, ids } });
const opsi = async (request: APIRequestContext, h: Hdr) => ((await panggil(request, 'GET', 'cms/option/cargo-category', { headers: h, diam: true })).b?.result ?? []) as any[];
const diOpsi = async (request: APIRequestContext, h: Hdr, id: number) => (await opsi(request, h)).find((x) => String(x.value) === String(id)) ?? null;

async function bersihkan(request: APIRequestContext, h: Hdr) {
  for (const st of ['active', 'inactive']) {
    const kapal = ((await panggil(request, 'GET', 'cms/vessels', { headers: h, params: { limit: 100, 'status[]': st, search: AW_KAPAL }, diam: true })).b?.result?.content?.[0]?.rows ?? [])
      .filter((x: any) => String(x.vehicle_code).startsWith(AW_KAPAL)).map((x: any) => x.vehicle_code);
    if (kapal.length) await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: kapal }, diam: true });
  }
  const ids = (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.name).toUpperCase().startsWith(AW)).map((x) => x.id);
  if (ids.length) await panggil(request, 'POST', `${C}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  return (await daftar(request, h, { search: AW })).rows.filter((x) => String(x.name).toUpperCase().startsWith(AW)).length;
}
async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', C, { headers: h, data: isi });
  return { ...j, baris: typeof isi.name === 'string' ? await cariNama(request, h, isi.name) : null };
}
/** Isi yang seharusnya ditolak (atau dinormalkan). `bolehNormal` menilai hasil simpan: true = dinormalkan dengan benar. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>,
  ekspektasi = 'Ditolak 422, tidak tersimpan', bolehNormal?: (d: any) => boolean) {
  const r = await tambah(request, h, isi);
  const d = r.baris ? await detail(request, h, r.baris.id) : null;
  if (r.baris) await aksi(request, h, 'delete', [r.baris.id]);
  const normal = !!d && !!bolehNormal && bolehNormal(d);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${C} ${JSON.stringify(isi).slice(0, 240)}`], ekspektasi,
    aktual: d ? `Diterima (${r.s}) dan tersimpan: ${d.code} ${d.type}/${d.unit} curah ${d.is_bulk} go-show ${d.go_show_only}${normal ? ' (dinormalkan dengan benar)' : ''}` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: (r.s >= 400 && r.s < 500 && !d) || normal,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
  if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 55)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
}

test.describe.configure({ mode: 'serial' });

let kId = 0, NAMA = '', KODE = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} kategori uji "${AW}…" setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Kategori Barang & Hewan API — baca', () => {
  test('[Positif] KBA-01 daftar: 7 kolom; filter tipe & status; cari kode/nama (huruf kecil); karakter khusus bukan 500; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await daftar(request, h);
    expect(s).toBe(200);
    console.log(`[INFO] KBA-01 ${rows.length} kategori: ${rows.map((r) => `${r.code}=${r.name} ${r.type}/${r.unit} curah ${r.bulk} go-show ${r.go_show}`).join(' | ')}`);
    const salah: string[] = [];
    for (const r of rows) if (['id', 'code', 'name', 'type', 'unit', 'bulk', 'go_show', 'status', 'is_active'].some((k) => !(k in r))) salah.push(`${r.code}: kolom hilang`);
    for (const t of ['goods', 'animal']) {
      const f = (await daftar(request, h, { 'types[]': t })).rows;
      const harap = rows.filter((x) => x.type === LABEL[t]).length;
      if (f.length !== harap || f.some((x) => x.type !== LABEL[t])) salah.push(`tipe ${t}: ${f.length} (harusnya ${harap})`);
    }
    for (const st of ['active', 'inactive']) {
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      if (f.length !== rows.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length) salah.push(`status ${st}: ${f.length}`);
    }
    if (!(await daftar(request, h, { search: 'HK' })).rows.some((x) => x.code === 'HK')) salah.push('cari kode HK tidak ketemu');
    const kecil = (await daftar(request, h, { search: 'hewan' })).rows;
    if (!kecil.length || kecil.some((x) => !/hewan/i.test(`${x.code} ${x.name}`))) salah.push(`cari "hewan": ${kecil.map((x) => x.code).join(',')}`);
    for (const k of ['%', '\\', "'", '<script>']) if ((await daftar(request, h, { search: k })).s >= 500) salah.push(`cari ${k} → 5xx`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] KBA-01 ${salah.join('; ') || 'semua benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] KBA-02 aturan data: hewan → Ekor & tidak curah; curah → go-show; nama "curah" → curah; satuan sah; nama unik', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const salah: string[] = [];
    for (const r of rows) {
      if (r.type === 'Animal' && r.unit !== 'Head') salah.push(`${r.code} "${r.name}": hewan bersatuan ${r.unit}`);
      if (r.type === 'Animal' && r.is_bulk) salah.push(`${r.code} "${r.name}": hewan bertanda curah`);
      if (r.is_bulk && !r.go_show_only) salah.push(`${r.code} "${r.name}": curah tetapi bukan go-show`);
      if (/curah/i.test(r.name) && !r.is_bulk) salah.push(`${r.code} "${r.name}": nama "curah" tetapi Curah = Tidak (sama dengan KB-T01)`);
      if (!['Item', 'Kg', 'Head'].includes(r.unit)) salah.push(`${r.code}: satuan "${r.unit}"`);
    }
    catatTemuan({
      id: 'KBA-T01', judul: 'Data kategori barang & hewan melanggar aturan curah / go-show / satuan hewan (sama dengan KB-T01)',
      langkah: [LOGIN, `GET ${C}?limit=100`], ekspektasi: 'Hewan → Ekor & tidak curah; curah → go-show; kategori bernama "curah" bertanda Curah', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
    const nama = rows.map((r) => String(r.name).trim().toUpperCase());
    const kembar = [...new Set(nama.filter((x, i) => nama.indexOf(x) !== i))];
    const janggal = rows.filter((r) => (r.type === 'Animal' && /box|kotak|paket|barang/i.test(r.name)) || /super ?admin/i.test(r.name)).map((r) => `${r.code} "${r.name}" (${r.type})`);
    catatTemuan({
      id: 'KBA-T02', judul: 'Nama kategori barang & hewan kembar / tidak wajar (mis. "box" bertipe Hewan, "Super Admin") [perlu konfirmasi]',
      langkah: [LOGIN, `GET ${C}?limit=100`], ekspektasi: 'Nama unik & sesuai tipenya', aktual: [...kembar.map((k) => `nama kembar "${k}"`), ...janggal].join(' | '), lolos: !kembar.length && !janggal.length,
    });
  });

  test('[Positif] KBA-03 detail = daftar (tipe, satuan, curah, go-show, status)', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = await detail(request, h, r.id);
      if (!d) { salah.push(`${r.code}: detail tidak terbuka`); continue; }
      if (d.code !== r.code || d.name !== r.name || LABEL[d.type] !== r.type || LABEL[d.unit] !== r.unit || d.is_bulk !== r.is_bulk || d.go_show_only !== r.go_show_only || d.is_active !== r.is_active)
        salah.push(`${r.code}: daftar ${r.type}/${r.unit}/${r.is_bulk}/${r.go_show_only}/${r.is_active} ≠ detail ${d.type}/${d.unit}/${d.is_bulk}/${d.go_show_only}/${d.is_active}`);
    }
    catatTemuan({ id: 'KBA-T03', judul: 'Detail kategori barang & hewan berbeda dengan daftar', langkah: [LOGIN, `GET ${C}`, `GET ${C}/{id}`],
      ekspektasi: 'Sama', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0 });
  });

  test('[Dampak] KBA-04 pilihan kategori di form Kapal = tepat kategori Aktif (tipe, satuan, curah, go-show sama)', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const o = await opsi(request, h);
    expect(o.map((x) => String(x.value)).sort(), 'pilihan = kategori aktif').toEqual(rows.filter((r) => r.is_active).map((r) => String(r.id)).sort());
    const beda: string[] = [];
    for (const x of o) {
      const r = rows.find((y) => String(y.id) === String(x.value));
      if (r && (LABEL[x.data?.type] !== r.type || LABEL[x.data?.unit] !== r.unit || !!x.data?.is_bulk !== !!r.is_bulk || !!x.data?.go_show_only !== !!r.go_show_only)) beda.push(`${r.code}: pilihan ${JSON.stringify(x.data)} ≠ master ${r.type}/${r.unit}/${r.is_bulk}/${r.go_show_only}`);
    }
    expect(beda).toEqual([]);
  });

  test('[Dampak] KBA-05 Barang & Hewan di keberangkatan uji: kategori ada di master & Aktif; go-show → dijual hanya di loket', async ({ request }) => {
    const h = await authHdr(request);
    const rows = (await daftar(request, h)).rows;
    const al: any[] = (await panggil(request, 'GET', `${UJI}/allocations`, { headers: h, params: { resource: 'goods' }, diam: true })).b?.result?.rows ?? [];
    expect(al.length, 'keberangkatan uji punya baris barang & hewan').toBeGreaterThan(0);
    const salah: string[] = [];
    for (const a of al) {
      const r = rows.find((x) => x.id === a.category_id);
      if (!r) salah.push(`${a.code}: tidak ada di master`);
      else if (!r.is_active) salah.push(`${a.code}: Nonaktif di master tetapi muncul di keberangkatan`);
      else if (!!r.go_show_only !== (a.sale_channel === 'counter_only')) salah.push(`${a.code}: go-show ${r.go_show_only} tetapi saluran jual "${a.sale_channel}"`);
    }
    for (const r of rows.filter((x) => x.is_active)) if (!al.some((a) => a.category_id === r.id)) salah.push(`${r.code} (Aktif) tidak ada di keberangkatan`);
    catatTemuan({
      id: 'KBA-T05', judul: 'Barang & Hewan di Keberangkatan tidak sesuai master Kategori (status / go-show → saluran jual) (KB-21)',
      langkah: [LOGIN, `GET ${C}`, `GET ${UJI}/allocations?resource=goods`], ekspektasi: 'Semua kategori Aktif ada; go-show → hanya loket (counter_only)',
      aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Negatif] KBA-06 tanpa token / token palsu: daftar, detail, tambah, aksi, pilihan → 401; tidak tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = katBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', C, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${C}/1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', C, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${C}/action`, { headers: hh, data: { action: 'activation', ids: [1] } })).s);
      hasil.push((await panggil(request, 'GET', 'cms/option/cargo-category', { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await cariNama(request, h, String(isi.name)), 'tidak tersimpan').toBeNull();
    expect((await detail(request, h, 1))?.is_active, 'HK tetap aktif').toBe(1);
  });
});

/* =========================== B. VALIDASI =========================== */
test.describe('Kategori Barang & Hewan API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] KBA-10 simpan kosong → 422 dengan 6 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    const r = await panggil(request, 'POST', C, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['go_show_only', 'is_active', 'is_bulk', 'name', 'type', 'unit']);
  });

  test('[Negatif] KBA-11 tipe/satuan ngawur; nama 300 karakter; hewan + curah; hewan + Kg; curah tanpa go-show; status 5 → ditolak / dinormalkan', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima tipe kategori yang tidak dikenal', katBaru({ type: 'abc' }));
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima satuan yang tidak dikenal', katBaru({ unit: 'liter' }));
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima nama kategori 300 karakter', katBaru({ name: `${AW} ${'N'.repeat(290)}` }));
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima kategori HEWAN bertanda CURAH (layar mengunci curah untuk hewan — KB-36)', katBaru({ type: 'animal', unit: 'head', is_bulk: 1, go_show_only: 1 }),
      'Ditolak 422, ATAU tersimpan dengan Curah = Tidak', (d) => d.is_bulk === 0);
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima kategori HEWAN bersatuan Kg (layar: hewan → Ekor) [perlu konfirmasi]', katBaru({ type: 'animal', unit: 'kg' }),
      'Ditolak 422, ATAU tersimpan bersatuan Ekor', (d) => d.unit === 'head');
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima kategori CURAH yang bukan go-show (layar: curah → go-show otomatis — KB-12)', katBaru({ is_bulk: 1, go_show_only: 0 }),
      'Ditolak 422, ATAU tersimpan dengan Go-show = Ya', (d) => d.go_show_only === 1);
    await harusDitolak(request, h, 'KBA-T11', 'Server menerima status aktif yang tidak sah (is_active 5)', katBaru({ is_active: 5 }));
  });

  test('[Positif] KBA-20 tambah kategori uji (Barang, Kg) → kode otomatis, Aktif, ada di pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const isi = katBaru();
    const r = await tambah(request, h, isi);
    expect(r.s, `tambah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    expect(r.baris, 'muncul di daftar').not.toBeNull();
    kId = r.baris.id; NAMA = r.baris.name; KODE = r.baris.code; siap = true;
    expect(KODE, 'kode dibuat otomatis').toMatch(/^[A-Z0-9_]+$/);
    const d = await detail(request, h, kId);
    expect([d.type, d.unit, d.is_bulk, d.go_show_only, d.is_active]).toEqual(['goods', 'kg', 0, 0, 1]);
    const o = await diOpsi(request, h, kId);
    expect([o?.label, o?.data?.type, o?.data?.unit], 'ada di pilihan form Kapal').toEqual([NAMA, 'goods', 'kg']);
  });

  test('[Edge] KBA-12 nama kategori sama dengan kategori lain → ditolak', async ({ request }) => {
    test.skip(!siap, 'KBA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', C, { headers: h, data: katBaru({ name: NAMA }) });
    const sama = (await daftar(request, h, { search: NAMA.slice(0, 40) })).rows.filter((x) => String(x.name).toUpperCase() === NAMA.toUpperCase());
    for (const x of sama.filter((y) => y.id !== kId)) await aksi(request, h, 'delete', [x.id]);
    catatTemuan({
      id: 'KBA-T12', judul: 'Nama kategori barang & hewan yang sudah dipakai diterima (sama dengan KB-T06) [perlu konfirmasi]', langkah: [LOGIN, `POST ${C} { name: "${NAMA}" } (nama sudah ada)`],
      ekspektasi: 'Ditolak 422 "nama sudah dipakai"', aktual: `${r.s} ${r.b?.message ?? ''}; baris bernama sama: ${sama.length}`, lolos: r.s === 422 && sama.length === 1,
    });
  });
});

/* =========================== C. UBAH, STATUS, HAPUS =========================== */
test.describe('Kategori Barang & Hewan API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] KBA-21 ubah nama & satuan → pilihan form Kapal ikut; kode tetap', async ({ request }) => {
    test.skip(!siap, 'KBA-20 gagal');
    const h = await authHdr(request);
    const namaBaru = `${NAMA} EDIT`;
    const r = await panggil(request, 'POST', C, { headers: h, data: { id: kId, code: KODE, name: namaBaru, type: 'goods', unit: 'item', is_bulk: 0, go_show_only: 0, is_active: 1 } });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, kId);
    expect([String(d.name).toUpperCase(), d.unit, d.code]).toEqual([namaBaru.toUpperCase(), 'item', KODE]);
    NAMA = d.name;
    const o = await diOpsi(request, h, kId);
    expect([o?.label, o?.data?.unit], 'pilihan form Kapal ikut').toEqual([NAMA, 'item']);
  });

  test('[Dampak] KBA-22 nonaktifkan → hilang dari pilihan form Kapal; aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!siap, 'KBA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, 'activation', [kId])).s).toBeLessThan(300);
    expect((await detail(request, h, kId)).is_active).toBe(0);
    expect(await diOpsi(request, h, kId), 'hilang').toBeNull();
    expect((await aksi(request, h, 'activation', [kId])).s).toBeLessThan(300);
    expect((await detail(request, h, kId)).is_active).toBe(1);
    expect(await diOpsi(request, h, kId), 'muncul lagi').not.toBeNull();
  });

  test('[Edge] KBA-23 tambah kategori Nonaktif sejak awal → tersimpan Nonaktif, tidak ada di pilihan form Kapal', async ({ request }) => {
    const h = await authHdr(request);
    const r = await tambah(request, h, katBaru({ is_active: 0 }));
    expect(r.s, `diterima: ${r.b?.message}`).toBeLessThan(300);
    expect(r.baris?.is_active).toBe(0);
    expect(await diOpsi(request, h, r.baris.id), 'tidak ditawarkan').toBeNull();
    await aksi(request, h, 'delete', [r.baris.id]);
  });

  test('[Negatif] KBA-24 hapus kategori yang DIPAKAI kapal uji (batas barang) → ditolak, kategori tetap ada', async ({ request }) => {
    test.skip(!siap, 'KBA-20 gagal');
    const h = await authHdr(request);
    const v = (await panggil(request, 'GET', `cms/vessels/${KAPAL_CONTOH}`, { headers: h, diam: true })).b?.result;
    test.skip(!v, `kapal contoh ${KAPAL_CONTOH} tidak ada`);
    const kelas = ((await panggil(request, 'GET', 'cms/option/service', { headers: h, diam: true })).b?.result ?? [])[0];
    const kodeKapal = `${AW_KAPAL}${acak(3)}`;
    const k = await panggil(request, 'POST', 'cms/vessels', { headers: h, data: {
      vehicle_code: kodeKapal, vessel_name: `QA AUTO KAPAL ${kodeKapal}`, vessel_type_id: v.vessel_type_id, company_code: v.company_code, imo_number: null, grt: 100,
      manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50, skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31',
      capacity_mode: 'pax', vehicle_capacity_sup: 10, seat_layout_id: null, class_quotas: [{ service_id: Number(kelas?.value), quota: 10 }],
      vehicle_classes: [{ code: 'IVA', qty: 2 }], cargo_capacities: [{ category_id: kId, max: 25 }], is_active: 0,
    } });
    expect(k.s, `kapal uji (nonaktif) tersimpan: ${k.b?.message} ${JSON.stringify(k.b?.errors ?? {})}`).toBeLessThan(300);
    try {
      const cap = (await panggil(request, 'GET', `cms/vessels/${kodeKapal}`, { headers: h, diam: true })).b?.result?.cargo_capacities ?? [];
      expect(JSON.stringify(cap), 'batas kategori uji tersimpan di kapal').toContain(String(kId));
      const hp = await aksi(request, h, 'delete', [kId]);
      const masih = await detail(request, h, kId);
      catatTemuan({
        id: 'KBA-T24', judul: 'Kategori barang & hewan yang masih dipakai kapal (batas muatan) bisa dihapus',
        langkah: [LOGIN, `Kapal uji ${kodeKapal}: batas ${NAMA} = 25`, `POST ${C}/action { action: delete, ids: [${kId}] }`],
        ekspektasi: 'Ditolak 4xx "kategori masih dipakai kapal"; kategori tetap ada', aktual: `${hp.s} ${hp.b?.message ?? ''}; kategori ${masih ? 'masih ada' : 'TERHAPUS'}`,
        lolos: hp.s >= 400 && hp.s < 500 && !!masih,
      });
      expect(hp.s).toBeLessThan(500);
      if (!masih) siap = false;
    } finally {
      await panggil(request, 'POST', 'cms/vessels/action', { headers: h, data: { action: 'delete', ids: [kodeKapal] } });
    }
  });

  test('[Positif] KBA-25 hapus massal 2 kategori uji → hilang dari daftar & pilihan; tidak ada sisa', async ({ request }) => {
    const h = await authHdr(request);
    const b = await tambah(request, h, katBaru());
    expect(b.s).toBeLessThan(300);
    const ids = [b.baris.id, ...(siap ? [kId] : [])];
    const hp = await aksi(request, h, 'delete', ids);
    expect(hp.s, `hapus massal: ${hp.b?.message}`).toBeLessThan(300);
    for (const id of ids) {
      expect(await detail(request, h, id), `kategori ${id} terhapus`).toBeNull();
      expect(await diOpsi(request, h, id), `kategori ${id} hilang dari pilihan`).toBeNull();
    }
    expect(await bersihkan(request, h), 'tidak ada sisa "QA BARANG" / QAKBP').toBe(0);
  });
});
