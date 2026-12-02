import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › KOMPONEN TARIF (COA)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/tariff-components):
 *   daftar  GET  cms/tariff/components?search&kinds[]&taxes[]&status[]      (result.content[0].rows)
 *   detail  GET  cms/tariff/components/{id}
 *   simpan  POST cms/tariff/components   (tanpa id = tambah, dengan id = ubah)
 *           { code, name, kind, calc_type: fixed|percent, value, charge_per: item|booking, coa_code,
 *             revenue_segment, is_discountable, is_active, taxes: [{ tax_id, application? }] }
 *   aksi    POST cms/tariff/components/action   { action: delete|activation, ids }
 *   pilihan komponen (form Grup Komponen):   GET cms/option/component
 *   grup    POST cms/tariff/component-groups { code, name, is_active, components: [id…] }
 *
 * PENTING: untuk "percent" server menyimpan PECAHAN (10% = 0.1). Layar membagi 100 sebelum mengirim.
 * Batas di layar: persen ≤ 100, nominal ≤ 9.999.999.999.999, maks 2 desimal; COA ≤ 30 karakter.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Hanya data uji: komponen QAKMA…, pajak QAPJA… (Antarctica), grup QAGRA…. Komponen/pajak/grup asli hanya DIBACA.
 *  - afterAll menghapus grup → komponen → pajak uji dan memastikan tidak ada sisa.
 * ID: KMA-01..40, temuan KMA-T…
 */

const K = 'cms/tariff/components';
const PJK = 'cms/tariff/taxes';
const GR = 'cms/tariff/component-groups';
const AW_KM = 'QAKMA';
const AW_PJ = 'QAPJA';
const AW_GR = 'QAGRA';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const MAKS_NOMINAL = 9_999_999_999_999;

const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const komponenBaru = (ubah: Record<string, unknown> = {}) => ({
  code: `${AW_KM}${acak(5)}`, name: `QA Komponen ${acak(5)}`, kind: 'other', calc_type: 'fixed', value: 0, charge_per: 'booking',
  coa_code: '4100099', revenue_segment: 'other', is_discountable: 0, is_active: 1, taxes: [] as unknown[], ...ubah,
});

async function baris(request: APIRequestContext, h: Hdr, url: string, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', url, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.content?.[0]?.rows ?? []) as any[] };
}
const cariKode = async (request: APIRequestContext, h: Hdr, url: string, kode: string) =>
  (await baris(request, h, url, { search: kode })).rows.find((x) => x.code === kode) ?? null;
const detail = async (request: APIRequestContext, h: Hdr, url: string, id: number) =>
  (await panggil(request, 'GET', `${url}/${id}`, { headers: h, diam: true })).b?.result ?? null;
const aksi = (request: APIRequestContext, h: Hdr, url: string, action: string, ids: number[]) =>
  panggil(request, 'POST', `${url}/action`, { headers: h, data: { action, ids } });
const opsiKomponen = async (request: APIRequestContext, h: Hdr) =>
  ((await panggil(request, 'GET', 'cms/option/component', { headers: h, diam: true })).b?.result ?? []) as any[];
/** Isi lengkap untuk "ubah" — mulai dari detail, lalu timpa sebagian. */
const isiUbah = (d: any, ubah: Record<string, unknown> = {}) => ({
  id: d.id, code: d.code, name: d.name, kind: d.kind, calc_type: d.calc_type, value: d.value, charge_per: d.charge_per,
  coa_code: d.coa_code, revenue_segment: d.revenue_segment, is_discountable: d.is_discountable, is_active: d.is_active,
  taxes: (d.taxes ?? []).map((t: any) => ({ tax_id: t.tax_id, ...(t.application ? { application: t.application } : {}) })), ...ubah,
});

/** Hapus semua data uji: grup → komponen → pajak. Kembalikan jumlah sisa. */
async function bersihkan(request: APIRequestContext, h: Hdr) {
  let sisa = 0;
  for (const [url, aw] of [[GR, AW_GR], [K, AW_KM], [PJK, AW_PJ]] as const) {
    const ids = (await baris(request, h, url, { search: aw })).rows.filter((x) => String(x.code).startsWith(aw)).map((x) => x.id);
    if (ids.length) await panggil(request, 'POST', `${url}/action`, { headers: h, data: { action: 'delete', ids }, diam: true });
  }
  for (const [url, aw] of [[GR, AW_GR], [K, AW_KM], [PJK, AW_PJ]] as const)
    sisa += (await baris(request, h, url, { search: aw })).rows.filter((x) => String(x.code).startsWith(aw)).length;
  return sisa;
}

async function tambah(request: APIRequestContext, h: Hdr, isi: Record<string, unknown>) {
  const j = await panggil(request, 'POST', K, { headers: h, data: isi });
  return { ...j, baris: typeof isi.code === 'string' ? await cariKode(request, h, K, isi.code) : null };
}
/** Kirim isi yang SEHARUSNYA ditolak. Kalau tersimpan → catat temuan + hapus lagi. */
async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: Record<string, unknown>, ekspektasi = 'Ditolak 422, tidak tersimpan') {
  const r = await tambah(request, h, isi);
  const tersimpan = r.baris ?? (r.s < 300 ? (await baris(request, h, K, { search: String(isi.name) })).rows.find((x) => x.name === isi.name) ?? null : null);
  if (tersimpan) await aksi(request, h, K, 'delete', [tersimpan.id]);
  catatTemuan({
    id, judul, langkah: [LOGIN, `POST ${K} ${JSON.stringify(isi).slice(0, 280)}`], ekspektasi,
    aktual: tersimpan ? `Diterima (${r.s}) dan tersimpan: ${tersimpan.code} ${tersimpan.calc_type} ${tersimpan.value}` : `${r.s} ${r.b?.message ?? ''} ${JSON.stringify(r.b?.errors ?? {}).slice(0, 200)}`,
    lolos: r.s >= 400 && r.s < 500 && !tersimpan,
  });
  expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
}

test.describe.configure({ mode: 'serial' });

let pjR = 0, pjC = 0;     // pajak uji: Dicatat saja (recorded) & Dipungut (collected)
let kmA = 0, kmB = 0;     // komponen uji: A nominal, B persen
let KODE_A = '', KODE_B = '';
let siap = false;

test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH) return;
  const sisa = await bersihkan(request, await authHdr(request));
  if (sisa) console.log(`[PERINGATAN] masih ada ${sisa} data uji QAGRA/QAKMA/QAPJA setelah pembersihan`);
});

/* =========================== A. BACA =========================== */
test.describe('Komponen API — baca', () => {
  test('[Positif] KMA-01 daftar komponen: 200; kolom lengkap; jenis/segmen/dikenakan-per sah; persen 0–1', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows } = await baris(request, h, K);
    expect(s).toBe(200);
    expect(rows.map((r) => r.code)).toContain('TARIF_DASAR');
    const kunci = ['id', 'code', 'name', 'kind', 'calc_type', 'value', 'charge_per', 'taxes', 'coa_code', 'revenue_segment', 'is_discountable', 'is_active'];
    const salah = rows.filter((r) => kunci.some((k) => !(k in r))
      || !['base', 'port_fee', 'insurance', 'surcharge', 'fee', 'other'].includes(r.kind)
      || !['crossing', 'port', 'custody', 'other'].includes(r.revenue_segment)
      || !['item', 'booking'].includes(r.charge_per)
      || !['fixed', 'percent'].includes(r.calc_type)
      || (r.calc_type === 'percent' && !(r.value >= 0 && r.value <= 1))
      || (r.calc_type === 'fixed' && !(r.value >= 0 && r.value <= MAKS_NOMINAL)));
    console.log(`[INFO] KMA-01 ${rows.length} komponen: ${rows.map((r) => `${r.code} ${r.kind} ${r.calc_type} ${r.value}`).join(' | ')}`);
    catatTemuan({
      id: 'KMA-T01', judul: 'Data daftar komponen tarif berisi nilai tidak wajar',
      langkah: [LOGIN, `GET ${K}?page=1&limit=100`],
      ekspektasi: 'Kolom lengkap; jenis/segmen/dikenakan-per/cara hitung sah; persen 0–1 (0–100%); nominal 0–9.999.999.999.999',
      aktual: salah.map((r) => `${r.code}: ${r.kind}/${r.revenue_segment}/${r.charge_per}/${r.calc_type} ${r.value}`).join(' | '),
      lolos: salah.length === 0,
    });
  });

  test('[Positif] KMA-02 filter jenis / pajak / status / cari benar-benar menyaring; [Negatif] kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await baris(request, h, K)).rows;
    const salah: string[] = [];
    for (const kind of [...new Set(semua.map((x) => x.kind))]) {
      const r = (await baris(request, h, K, { 'kinds[]': kind })).rows;
      if (r.length !== semua.filter((x) => x.kind === kind).length || r.some((x) => x.kind !== kind)) salah.push(`jenis ${kind}: ${r.length}`);
    }
    const r1 = (await baris(request, h, K, { 'taxes[]': 1 })).rows; // PPN
    const harapPpn = semua.filter((x) => (x.taxes ?? []).some((t: any) => t.tax_id === 1)).length;
    if (r1.length !== harapPpn || r1.some((x) => !(x.taxes ?? []).some((t: any) => t.tax_id === 1))) salah.push(`pajak PPN: ${r1.length} (harusnya ${harapPpn})`);
    for (const st of ['active', 'inactive']) {
      const r = (await baris(request, h, K, { 'status[]': st })).rows;
      const harap = semua.filter((x) => Number(x.is_active) === (st === 'active' ? 1 : 0)).length;
      if (r.length !== harap) salah.push(`status ${st}: ${r.length} (harusnya ${harap})`);
    }
    const cari = (await baris(request, h, K, { search: 'TARIF_DASAR' })).rows;
    if (!cari.some((x) => x.code === 'TARIF_DASAR')) salah.push('cari TARIF_DASAR tidak ketemu');
    if ((await baris(request, h, K, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] KMA-02 ${salah.length ? salah.join('; ') : 'semua filter benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] KMA-03 detail tiap komponen sama dengan daftar (nilai, pajak, COA, segmen, status)', async ({ request }) => {
    const h = await authHdr(request);
    const beda: string[] = [];
    for (const r of (await baris(request, h, K)).rows) {
      const d = await detail(request, h, K, r.id);
      for (const k of ['code', 'name', 'kind', 'calc_type', 'value', 'charge_per', 'coa_code', 'revenue_segment', 'is_discountable', 'is_active'])
        if (String(d?.[k]) !== String(r[k])) beda.push(`${r.code}.${k}: daftar ${r[k]} ≠ detail ${d?.[k]}`);
      const t1 = (r.taxes ?? []).map((t: any) => `${t.tax_id}/${t.application}`).sort().join(',');
      const t2 = (d?.taxes ?? []).map((t: any) => `${t.tax_id}/${t.application}`).sort().join(',');
      if (t1 !== t2) beda.push(`${r.code}.taxes: ${t1} ≠ ${t2}`);
    }
    catatTemuan({
      id: 'KMA-T03', judul: 'Detail komponen tarif berbeda dengan baris di daftar',
      langkah: [LOGIN, `GET ${K}`, `GET ${K}/{id} tiap komponen`], ekspektasi: 'Sama persis', aktual: beda.slice(0, 5).join(' | '), lolos: beda.length === 0,
    });
  });

  test('[Negatif] KMA-04 tanpa token / token palsu: daftar, detail, tambah, aksi → 401; tidak ada yang tersimpan', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const isi = komponenBaru();
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', K, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${K}/4`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', K, { headers: hh, data: isi })).s);
      hasil.push((await panggil(request, 'POST', `${K}/action`, { headers: hh, data: { action: 'activation', ids: [4] } })).s);
      hasil.push((await panggil(request, 'GET', 'cms/option/component', { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
    expect(await cariKode(request, h, K, String(isi.code)), 'komponen uji tidak tersimpan').toBeNull();
    expect((await detail(request, h, K, 4))?.is_active, 'TARIF_DASAR tetap aktif').toBe(1);
  });
});

/* =========================== B. SIAPKAN DATA UJI & VALIDASI =========================== */
test.describe('Komponen API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif] KMA-20 siapkan 2 pajak uji; tambah komponen A (Rp 2.500 + pajak dicatat) & B (10% + pajak dipungut eksklusif) → detail benar', async ({ request }) => {
    const h = await authHdr(request);
    expect(await bersihkan(request, h), 'sisa data uji lama dibersihkan').toBe(0);
    for (const treatment of ['recorded', 'collected']) {
      const kode = `${AW_PJ}${acak(5)}`;
      const r = await panggil(request, 'POST', PJK, { headers: h, data: { country_code: 'ATA', code: kode, name: `QA Pajak ${treatment} ${acak(4)}`, treatment, exempt_note: '', is_active: 1, rate: 5, valid_from: hariIni() } });
      expect(r.s, `pajak uji ${treatment}: ${r.b?.message}`).toBeLessThan(300);
      const id = (await cariKode(request, h, PJK, kode))?.id;
      if (treatment === 'recorded') pjR = id; else pjC = id;
    }
    const a = komponenBaru({ value: 2500, charge_per: 'booking', taxes: [{ tax_id: pjR }] });
    const b = komponenBaru({ kind: 'surcharge', calc_type: 'percent', value: 0.1, charge_per: 'item', revenue_segment: 'crossing', taxes: [{ tax_id: pjC, application: 'exclusive' }] });
    const ra = await tambah(request, h, a);
    const rb = await tambah(request, h, b);
    expect(ra.s, `A: ${ra.b?.message} ${JSON.stringify(ra.b?.errors ?? {})}`).toBeLessThan(300);
    expect(rb.s, `B: ${rb.b?.message} ${JSON.stringify(rb.b?.errors ?? {})}`).toBeLessThan(300);
    kmA = ra.baris.id; kmB = rb.baris.id; KODE_A = String(a.code); KODE_B = String(b.code);
    const da = await detail(request, h, K, kmA);
    const db = await detail(request, h, K, kmB);
    expect([da.kind, da.calc_type, Number(da.value), da.charge_per, da.coa_code, da.revenue_segment, da.is_active]).toEqual(['other', 'fixed', 2500, 'booking', '4100099', 'other', 1]);
    expect(da.taxes.map((t: any) => t.tax_id)).toEqual([pjR]);
    expect(Number(db.value), 'persen tersimpan sebagai pecahan 0.1').toBe(0.1);
    expect(db.taxes.map((t: any) => `${t.tax_id}/${t.application}`)).toEqual([`${pjC}/exclusive`]);
    siap = true;
  });

  test('[Negatif] KMA-10 simpan kosong → 422 dengan 9 kolom wajib', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', K, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['calc_type', 'charge_per', 'coa_code', 'code', 'is_discountable', 'kind', 'name', 'revenue_segment', 'value']);
  });

  test('[Negatif] KMA-11 kode huruf kecil / berspasi, nilai -5, jenis / segmen / dikenakan-per / cara hitung ngawur → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima kode komponen huruf kecil', komponenBaru({ code: `qakma${acak(4).toLowerCase()}` }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima kode komponen berspasi / bertanda baca', komponenBaru({ code: `${AW_KM} ${acak(3)}-X` }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima nilai komponen minus (Rp -5)', komponenBaru({ value: -5 }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima nilai nominal dengan 3 desimal (layar maks 2)', komponenBaru({ value: 10.125 }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima jenis komponen yang tidak dikenal', komponenBaru({ kind: 'abc' }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima segmen pendapatan yang tidak dikenal', komponenBaru({ revenue_segment: 'abc' }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima "dikenakan per" yang tidak dikenal', komponenBaru({ charge_per: 'abc' }));
    await harusDitolak(request, h, 'KMA-T11', 'Server menerima cara hitung yang tidak dikenal', komponenBaru({ calc_type: 'abc' }));
  });

  test('[Negatif] KMA-12 kode komponen dobel → ditolak; pajak yang sama dipasang 2× → ditolak', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const r = await panggil(request, 'POST', K, { headers: h, data: komponenBaru({ code: KODE_A, name: 'QA Komponen Ganda' }) });
    const sama = (await baris(request, h, K, { search: KODE_A })).rows.filter((x) => x.code === KODE_A);
    catatTemuan({
      id: 'KMA-T12', judul: 'Kode komponen tarif ganda diterima server', langkah: [LOGIN, `POST ${K} dengan kode ${KODE_A} yang sudah ada`],
      ekspektasi: 'Ditolak 422; tetap 1 baris', aktual: `${r.s} ${r.b?.message ?? ''}; baris: ${sama.length} (${sama.map((x) => x.name).join(', ')})`,
      lolos: r.s === 422 && sama.length === 1 && sama[0].name !== 'QA Komponen Ganda',
    });
    await harusDitolak(request, h, 'KMA-T12', 'Pajak yang sama dipasang dua kali di satu komponen diterima', komponenBaru({ taxes: [{ tax_id: pjR }, { tax_id: pjR }] }));
  });

  test('[Negatif] KMA-13 akun COA berisi huruf / simbol, atau lebih dari 30 karakter → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KMA-T13', 'Akun COA berisi huruf/simbol diterima (sama dengan KM-T05)', komponenBaru({ coa_code: 'ABC-41@' }));
    await harusDitolak(request, h, 'KMA-T13', 'Akun COA lebih dari 30 karakter diterima', komponenBaru({ coa_code: '4'.repeat(31) }));
  });

  test('[Negatif] KMA-14/15 pajak tidak ada; pajak "Dipungut" tanpa cara penerapan / penerapan ngawur → ditolak', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KMA-T14', 'Komponen dengan pajak yang tidak ada (id 999999) diterima', komponenBaru({ taxes: [{ tax_id: 999999 }] }));
    await harusDitolak(request, h, 'KMA-T15', 'Pajak "Dipungut" dipasang tanpa cara penerapan (inklusif/eksklusif/bebas) diterima', komponenBaru({ taxes: [{ tax_id: pjC }] }));
    await harusDitolak(request, h, 'KMA-T15', 'Cara penerapan pajak yang tidak dikenal diterima', komponenBaru({ taxes: [{ tax_id: pjC, application: 'abc' }] }));
  });

  test('[Edge] KMA-16 persen di atas 100%: value 1,5 (150%) dan value 5 (500%) → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusDitolak(request, h, 'KMA-T16', 'Komponen persen 150% (value 1.5) diterima server', komponenBaru({ calc_type: 'percent', value: 1.5 }));
    await harusDitolak(request, h, 'KMA-T16', 'Komponen persen 500% (value 5 — salah kirim angka persen utuh) diterima server', komponenBaru({ calc_type: 'percent', value: 5 }));
  });

  test('[Edge] KMA-24 batas: Rp 0, persen tepat 100%, nominal tepat 9.999.999.999.999 → diterima; nominal + 1 → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    for (const [nama, ubah] of [['Rp 0', { value: 0 }], ['100%', { calc_type: 'percent', value: 1 }], ['nominal maksimum', { value: MAKS_NOMINAL }]] as const) {
      const isi = komponenBaru(ubah);
      const r = await tambah(request, h, isi);
      const nilai = r.baris ? Number(r.baris.value) : null;
      if (r.baris) await aksi(request, h, K, 'delete', [r.baris.id]);
      catatTemuan({
        id: 'KMA-T24', judul: r.s >= 500 ? `Komponen dengan nilai batas yang sah (${nama}) membuat server error ${r.s} dan pesan galatnya membocorkan detail database (host, port, nama database, query SQL)` : `Komponen dengan nilai batas yang sah (${nama}) ditolak / tersimpan berubah`,
        langkah: [LOGIN, `POST ${K} ${JSON.stringify(ubah)}`], ekspektasi: `Diterima, tersimpan ${ubah.value} (batas yang diizinkan layar). Bila memang tidak didukung: ditolak 422 dengan pesan rapi, tanpa detail database`,
        aktual: `${r.s} ${r.b?.message ?? ''}; tersimpan ${nilai}`, lolos: r.s < 300 && nilai === ubah.value,
      });
    }
    await harusDitolak(request, h, 'KMA-T24', 'Nominal komponen melebihi batas (10.000.000.000.000) diterima', komponenBaru({ value: MAKS_NOMINAL + 1 }));
  });
});

/* =========================== C. UBAH & DAMPAK =========================== */
test.describe('Komponen API — ubah & dampak', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Dampak] KMA-34a pemakaian pajak uji tercatat: masing-masing dipakai 1 komponen', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    expect((await detail(request, h, PJK, pjR))?.usage?.components, 'pajak dicatat dipakai komponen A').toBe(1);
    expect((await detail(request, h, PJK, pjC))?.usage?.components, 'pajak dipungut dipakai komponen B').toBe(1);
  });

  test('[Positif] KMA-21 ubah A: nilai 10%, bisa didiskon, pajak dilepas → tersimpan; kode tetap; pemakaian pajak turun', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, K, kmA);
    const r = await panggil(request, 'POST', K, { headers: h, data: isiUbah(d0, { calc_type: 'percent', value: 0.1, is_discountable: 1, taxes: [] }) });
    expect(r.s, `ubah diterima: ${r.b?.message} ${JSON.stringify(r.b?.errors ?? {})}`).toBeLessThan(300);
    const d = await detail(request, h, K, kmA);
    expect([d.code, d.calc_type, Number(d.value), d.is_discountable, d.taxes.length]).toEqual([KODE_A, 'percent', 0.1, 1, 0]);
    expect((await baris(request, h, K, { search: AW_KM })).rows.filter((x) => x.id === kmA).length, 'tidak jadi data ganda').toBe(1);
    // KMA-34b dampak: pemakaian pajak turun
    const pakai = (await detail(request, h, PJK, pjR))?.usage?.components;
    catatTemuan({
      id: 'KMA-T34', judul: 'Hitungan pemakaian pajak tidak turun setelah pajak dilepas dari komponen',
      langkah: [LOGIN, `Komponen ${KODE_A} memakai pajak ${pjR}`, `POST ${K} ubah ${KODE_A}: taxes []`, `GET ${PJK}/${pjR}`],
      ekspektasi: 'usage.components = 0', aktual: `usage.components = ${pakai}`, lolos: pakai === 0,
    });
  });

  test('[Edge] KMA-22 nama komponen sama (kode beda) → ditolak', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const nama = (await detail(request, h, K, kmA)).name;
    await harusDitolak(request, h, 'KMA-T22', 'Nama komponen yang sudah dipakai diterima (sama dengan KM-T06)', komponenBaru({ name: nama }), 'Ditolak 422 "nama komponen sudah dipakai"');
  });

  test('[Edge] KMA-23 ubah KODE komponen yang belum dipakai grup → berubah, atau ditolak jelas (bukan diabaikan diam-diam)', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const d0 = await detail(request, h, K, kmA);
    const kodeLain = `${AW_KM}${acak(5)}`;
    const r = await panggil(request, 'POST', K, { headers: h, data: isiUbah(d0, { code: kodeLain }) });
    const d = await detail(request, h, K, kmA);
    if (d.code === kodeLain) KODE_A = kodeLain;
    console.log(`[INFO] KMA-23 ${r.s} ${r.b?.message ?? ''}; kode sekarang ${d.code}`);
    catatTemuan({
      id: 'KMA-T23', judul: 'Ubah kode komponen dijawab "berhasil" tetapi kodenya tidak berubah (diabaikan diam-diam)',
      langkah: [LOGIN, `POST ${K} { id: ${kmA}, code: ${kodeLain}, … }`],
      ekspektasi: 'Kode berubah, ATAU ditolak 4xx dengan pesan "kode tidak bisa diubah"', aktual: `${r.s} ${r.b?.message ?? ''}; kode sekarang ${d.code}`,
      lolos: !(r.s < 300 && d.code !== kodeLain),
    });
    expect(r.s).toBeLessThan(500);
  });

  test('[Dampak] KMA-31 pajak yang dinonaktifkan tetap terbaca di detail komponen B', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    expect((await aksi(request, h, PJK, 'activation', [pjC])).s).toBeLessThan(300);
    try {
      expect((await detail(request, h, PJK, pjC)).is_active, 'pajak uji jadi nonaktif').toBe(0);
      const d = await detail(request, h, K, kmB);
      const t = (d?.taxes ?? []).find((x: any) => x.tax_id === pjC);
      catatTemuan({
        id: 'KMA-T31', judul: 'Pajak yang dinonaktifkan hilang / tanpa nama di detail komponen (sama dengan KM-T08)',
        langkah: [LOGIN, `Komponen ${KODE_B} memakai pajak ${pjC}`, `POST ${PJK}/action activation → pajak nonaktif`, `GET ${K}/${kmB}`],
        ekspektasi: 'Pajak tetap ada di detail, lengkap dengan kode & nama', aktual: t ? JSON.stringify(t) : 'Pajak tidak ada di detail',
        lolos: !!t && !!t.code && !!t.name,
      });
    } finally {
      await aksi(request, h, PJK, 'activation', [pjC]);
      expect((await detail(request, h, PJK, pjC)).is_active, 'pajak uji aktif lagi').toBe(1);
    }
  });

  test('[Dampak] KMA-30 komponen Aktif ada di pilihan komponen (form Grup Komponen); Nonaktifkan B → hilang; Aktifkan → muncul lagi', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const ada = async (id: number) => (await opsiKomponen(request, h)).some((x) => String(x.value) === String(id));
    expect(await ada(kmA), 'A ada di pilihan').toBe(true);
    expect(await ada(kmB), 'B ada di pilihan').toBe(true);
    expect((await aksi(request, h, K, 'activation', [kmB])).s).toBeLessThan(300);
    expect((await detail(request, h, K, kmB)).is_active, 'B jadi nonaktif').toBe(0);
    const masih = await ada(kmB);
    catatTemuan({
      id: 'KMA-T30', judul: 'Komponen NONAKTIF masih muncul di pilihan komponen (form Grup Komponen / Aturan Harga)',
      langkah: [LOGIN, `POST ${K}/action activation [${kmB}] → nonaktif`, 'GET cms/option/component'],
      ekspektasi: `${KODE_B} tidak ada di pilihan`, aktual: masih ? 'Masih ada' : 'Tidak ada', lolos: !masih,
    });
    expect((await aksi(request, h, K, 'activation', [kmB])).s).toBeLessThan(300);
    expect(await ada(kmB), 'aktif lagi → muncul lagi').toBe(true);
  });

  test('[Dampak] KMA-33 perubahan komponen tercatat di Riwayat Perubahan Tarif', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const items: any[] = (await panggil(request, 'GET', 'cms/tariff/rates/versions', { headers: h, params: { page: 1, limit: 30 }, diam: true })).b?.result?.items ?? [];
    const terkait = items.filter((x) => JSON.stringify(x).includes(KODE_A) || JSON.stringify(x).includes(KODE_B) || /component|komponen/i.test(String(x.source)));
    catatTemuan({
      id: 'KMA-T33', judul: 'Perubahan nilai & pajak komponen tidak tercatat di Riwayat Perubahan Tarif (sama dengan KM-T09)',
      langkah: [LOGIN, `Ubah komponen ${KODE_A}: nominal → 10%, pajak dilepas (KMA-21)`, 'GET cms/tariff/rates/versions'],
      ekspektasi: 'Ada entri riwayat perubahan komponen (jejak audit)',
      aktual: terkait.length ? `Ada ${terkait.length} entri` : `Tidak ada entri; 5 terbaru: ${items.slice(0, 5).map((x) => `#${x.id} ${x.source}`).join(', ')}`,
      lolos: terkait.length > 0,
    });
  });

  test('[Dampak] KMA-32 komponen dipakai grup uji (QAGRA) → hapus komponen & ubah kodenya ditolak', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const kodeGr = `${AW_GR}${acak(5)}`;
    const g = await panggil(request, 'POST', GR, { headers: h, data: { code: kodeGr, name: `QA Grup ${acak(4)}`, is_active: 0, components: [4, kmA, kmB] } }); // aturan grup: komponen persen harus setelah TARIF_DASAR (id 4, hanya dirujuk)
    expect(g.s, `grup uji (nonaktif) tersimpan: ${g.b?.message} ${JSON.stringify(g.b?.errors ?? {})}`).toBeLessThan(300);
    const d0 = await detail(request, h, K, kmB);
    const kodeLain = `${AW_KM}${acak(5)}`;
    const u = await panggil(request, 'POST', K, { headers: h, data: isiUbah(d0, { code: kodeLain }) });
    const kodeSekarang = (await detail(request, h, K, kmB)).code;
    if (kodeSekarang === kodeLain) KODE_B = kodeLain;
    catatTemuan({
      id: 'KMA-T32', judul: 'Kode komponen yang sudah dipakai grup bisa diubah lewat API',
      langkah: [LOGIN, `Grup ${kodeGr} (nonaktif) = TARIF_DASAR → ${KODE_A} → ${KODE_B}`, `POST ${K} { id: ${kmB}, code: ${kodeLain} }`],
      ekspektasi: 'Kode tidak berubah (ditolak 4xx)', aktual: `${u.s} ${u.b?.message ?? ''}; kode sekarang ${kodeSekarang}`, lolos: kodeSekarang !== kodeLain,
    });
    const hp = await aksi(request, h, K, 'delete', [kmB]);
    const masih = await detail(request, h, K, kmB);
    catatTemuan({
      id: 'KMA-T32', judul: 'Komponen yang masih dipakai grup bisa dihapus',
      langkah: [LOGIN, `Grup ${kodeGr} memakai komponen ${KODE_B}`, `POST ${K}/action { action: delete, ids: [${kmB}] }`],
      ekspektasi: 'Ditolak 4xx: komponen masih dipakai grup; komponen tetap ada', aktual: `${hp.s} ${hp.b?.message ?? ''}; komponen ${masih ? 'masih ada' : 'TERHAPUS'}`,
      lolos: hp.s >= 400 && hp.s < 500 && !!masih,
    });
    expect(hp.s).toBeLessThan(500);
  });

  test('[Positif] KMA-40 hapus massal: grup uji → komponen A & B → pajak uji; hilang dari daftar & pilihan; tidak ada sisa', async ({ request }) => {
    test.skip(!siap, 'KMA-20 gagal');
    const h = await authHdr(request);
    const grup = (await baris(request, h, GR, { search: AW_GR })).rows.filter((x) => String(x.code).startsWith(AW_GR)).map((x) => x.id);
    if (grup.length) expect((await aksi(request, h, GR, 'delete', grup)).s, 'hapus grup uji').toBeLessThan(300);
    const hp = await aksi(request, h, K, 'delete', [kmA, kmB]);
    expect(hp.s, `hapus massal 2 komponen: ${hp.b?.message}`).toBeLessThan(300);
    expect(await detail(request, h, K, kmA), 'A terhapus').toBeNull();
    expect(await detail(request, h, K, kmB), 'B terhapus').toBeNull();
    const opsi = await opsiKomponen(request, h);
    expect(opsi.some((x) => [String(kmA), String(kmB)].includes(String(x.value))), 'hilang dari pilihan').toBe(false);
    expect(await bersihkan(request, h), 'tidak ada sisa QAGRA/QAKMA/QAPJA').toBe(0);
  });
});
