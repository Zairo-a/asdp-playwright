import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › TEMPLATE ALOKASI RUTE  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/capacity-templates):
 *   lihat   GET  cms/capacity/routes/{rute}/template   → { pax: { classes, rows[] }, vehicle: { golongan, rows[] } }
 *           rows: retail (tidak bisa diisi) · mitra · korporasi; cells [{ ref, pct }]; Retail = 100 − Mitra − Korporasi
 *   simpan  PUT  cms/capacity/routes/{rute}/template   { resource: pax|vehicle, cells: [{ channel_group, ref, pct }] }
 * Aturan layar: template LANGSUNG berlaku untuk keberangkatan rute itu yang belum di-override (dibulatkan ke bawah);
 *               override di tab Alokasi keberangkatan tetap diutamakan.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1) — keputusan user 2 Des 2026:
 *  - Hanya template rute uji AMR-KPN (rute 1) — rute keberangkatan uji 2 Mei 2027. Rute LMB-PGA hanya DIBACA.
 *  - Nilai awal template dicatat; setiap perubahan dikembalikan (finally + afterAll) dan dicek sama persis.
 *  - Override buatan di keberangkatan uji 2027-05-03 jadwal 1 (tanpa penjualan) di-reset lagi.
 * ID: TAA-01..22, temuan TAA-T…
 */

const RUTE = 1;
const T = `cms/capacity/routes/${RUTE}/template`;
const D_TANPA = 'cms/capacity/departures/2027-05-02/1';     // keberangkatan uji TANPA override
const D_OVERRIDE = 'cms/capacity/departures/2027-05-03/1';  // keberangkatan uji yang diberi override
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';

const ambil = async (request: APIRequestContext, h: Hdr, rute: number | string = RUTE) => panggil(request, 'GET', `cms/capacity/routes/${rute}/template`, { headers: h, diam: true });
const simpan = (request: APIRequestContext, h: Hdr, data: unknown) => panggil(request, 'PUT', T, { headers: h, data });
/** Ringkas baris yang bisa diisi → { mitra: 'ref:pct,…', korporasi: … } per resource (untuk membandingkan awal vs akhir). */
const ringkas = (t: any) => Object.fromEntries((['pax', 'vehicle'] as const).map((r) => [r,
  Object.fromEntries((t?.[r]?.rows ?? []).filter((x: any) => x.editable).map((x: any) => [x.channel_group, (x.cells ?? []).map((c: any) => `${c.ref}:${c.pct}`).join(',')]))]));
/** Isi PUT untuk mengembalikan satu resource ke keadaan `t`. */
const isiKembali = (t: any, r: 'pax' | 'vehicle') => ({ resource: r, cells: (t?.[r]?.rows ?? []).filter((x: any) => x.editable).flatMap((x: any) => x.cells.map((c: any) => ({ channel_group: x.channel_group, ref: c.ref, pct: c.pct }))) });
const pct = (t: any, r: 'pax' | 'vehicle', grup: string, ref: unknown) => (t?.[r]?.rows ?? []).find((x: any) => x.channel_group === grup)?.cells?.find((c: any) => String(c.ref) === String(ref))?.pct;
const alokasi = async (request: APIRequestContext, h: Hdr, d: string, resource = 'pax') => (await panggil(request, 'GET', `${d}/allocations`, { headers: h, params: { resource }, diam: true })).b?.result;
const sel = (al: any, grup: string, id: number) => (al?.rows ?? []).find((r: any) => r.channel_group === grup)?.cells?.find((c: any) => c.class_id === id);

/** Periksa satu template: Retail = 100 − Mitra − Korporasi; 0–100; rujukan kelas/golongan ada di master. */
function periksa(t: any, masterKelas: Set<number>, masterGol: Set<string>, nama: string) {
  const salah: string[] = [], yatim: string[] = [];
  for (const r of ['pax', 'vehicle'] as const) {
    const rows = t?.[r]?.rows ?? [];
    const refs = (rows[0]?.cells ?? []).map((c: any) => c.ref);
    for (const ref of refs) {
      const [ret, mit, kor] = ['retail', 'mitra', 'korporasi'].map((g) => Number(pct(t, r, g, ref) ?? 0));
      if ([ret, mit, kor].some((x) => x < 0 || x > 100)) salah.push(`${nama} ${r} ${ref}: % di luar 0–100 (${ret}/${mit}/${kor})`);
      if (Math.abs(ret - (100 - mit - kor)) > 0.001) salah.push(`${nama} ${r} ${ref}: Retail ${ret} ≠ 100 − ${mit} − ${kor}`);
    }
    for (const k of t?.pax?.classes ?? []) if (r === 'pax' && !masterKelas.has(Number(k.ref))) yatim.push(`${nama}: kelas ${k.code} "${k.name}" (id ${k.ref})`);
    for (const g of t?.vehicle?.golongan ?? []) if (r === 'vehicle' && !masterGol.has(String(g.ref))) yatim.push(`${nama}: golongan ${g.code}`);
  }
  return { salah, yatim };
}

test.describe.configure({ mode: 'serial' });

let awal: any = null;
let aman = false;
let alasan = 'keadaan awal belum dicek';

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  awal = (await ambil(request, h)).b?.result;
  const masalah: string[] = [];
  if (awal?.route?.code !== 'AMR-KPN') masalah.push(`rute ${RUTE} bukan AMR-KPN (${awal?.route?.code})`);
  for (const d of [D_TANPA, D_OVERRIDE]) {
    const x = (await panggil(request, 'GET', d, { headers: h, diam: true })).b?.result;
    if (!x) masalah.push(`${d} tidak ada`);
    else if (x.has_overrides || (x.summary?.pax?.sold ?? 0) > 0 || (x.summary?.pax?.held ?? 0) > 0) masalah.push(`${d}: ada override / penjualan`);
  }
  aman = masalah.length === 0;
  alasan = masalah.join('; ');
  console.log(`[INFO] template awal AMR-KPN: ${JSON.stringify(ringkas(awal))} → ${aman ? 'aman dipakai' : 'TIDAK AMAN: ' + alasan}`);
});
async function pulihkan(request: APIRequestContext, h: Hdr) {
  for (const r of ['pax', 'vehicle'] as const) await panggil(request, 'PUT', T, { headers: h, data: isiKembali(awal, r), diam: true });
  for (const r of ['pax', 'vehicle']) await panggil(request, 'POST', `${D_OVERRIDE}/allocations/reset`, { headers: h, data: { resource: r }, diam: true });
}
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH || !aman) return;
  const h = await authHdr(request);
  await pulihkan(request, h);
  const akhir = (await ambil(request, h)).b?.result;
  if (JSON.stringify(ringkas(akhir)) !== JSON.stringify(ringkas(awal))) console.log(`[PERINGATAN] template AMR-KPN belum kembali: ${JSON.stringify(ringkas(akhir))}`);
});

/* =========================== A. BACA =========================== */
test.describe('Template Alokasi API — baca', () => {
  let masterKelas = new Set<number>(), masterGol = new Set<string>();
  test.beforeAll(async ({ request }) => {
    const h = await authHdr(request);
    masterKelas = new Set((((await panggil(request, 'GET', 'cms/services', { headers: h, params: { limit: 100 }, diam: true })).b?.result?.content ?? []).find((c: any) => c.type === 'table')?.rows ?? []).map((x: any) => x.id));
    masterGol = new Set(((await panggil(request, 'GET', 'cms/vehicle-classes', { headers: h, params: { limit: 100 }, diam: true })).b?.result?.content?.[0]?.rows ?? []).map((x: any) => x.code));
  });

  test('[Positif] TAA-01 template AMR-KPN: Retail = 100 − Mitra − Korporasi; 0–100; kelas & golongan di template ada di master', async ({ request }) => {
    const h = await authHdr(request);
    const j = await ambil(request, h);
    expect(j.s).toBe(200);
    expect(j.b.result.pax.rows.map((r: any) => `${r.channel_group}:${r.editable}`)).toEqual(['retail:false', 'mitra:true', 'korporasi:true']);
    const { salah, yatim } = periksa(j.b.result, masterKelas, masterGol, 'AMR-KPN');
    expect(salah, 'Retail = 100 − Mitra − Korporasi').toEqual([]);
    catatTemuan({
      id: 'TAA-T01', judul: 'Template alokasi rute memuat kelas penumpang / golongan yang sudah DIHAPUS dari master (lihat KLA-T04)',
      langkah: [LOGIN, `GET ${T}`, 'Bandingkan kelas & golongan dengan master Kelas Penumpang / Golongan Kendaraan'],
      ekspektasi: 'Hanya kelas & golongan yang ada di master', aktual: yatim.join(' | '), lolos: yatim.length === 0,
    });
  });

  test('[Positif] TAA-02 template rute lain (LMB-PGA, PGA-LMB) memenuhi aturan yang sama (hanya membaca)', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [], yatim: string[] = [];
    for (const r of [82, 83]) {
      const j = await ambil(request, h, r);
      if (j.s !== 200) { salah.push(`rute ${r}: ${j.s}`); continue; }
      const p = periksa(j.b.result, masterKelas, masterGol, j.b.result.route?.code ?? String(r));
      salah.push(...p.salah); yatim.push(...p.yatim);
      console.log(`[INFO] TAA-02 ${j.b.result.route?.code}: ${JSON.stringify(ringkas(j.b.result))}`);
    }
    expect(salah).toEqual([]);
    catatTemuan({ id: 'TAA-T01', judul: 'Template alokasi rute memuat kelas / golongan yang sudah DIHAPUS dari master (rute lain)', langkah: [LOGIN, 'GET cms/capacity/routes/{82,83}/template'],
      ekspektasi: 'Hanya kelas & golongan yang ada di master', aktual: yatim.join(' | '), lolos: yatim.length === 0 });
  });

  test('[Negatif] TAA-03 rute tidak ada / rute huruf → 404 / 4xx; simpan ke rute tidak ada → 404 (bukan validasi isi)', async ({ request }) => {
    const h = await authHdr(request);
    const hasil: string[] = [];
    for (const r of [999999, 'abc']) { const j = await ambil(request, h, r); hasil.push(`GET ${r} → ${j.s}`); }
    const p = await panggil(request, 'PUT', 'cms/capacity/routes/999999/template', { headers: h, data: { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 1 }] } });
    const p0 = await panggil(request, 'PUT', 'cms/capacity/routes/999999/template', { headers: h, data: {} });
    hasil.push(`PUT 999999 (isi benar) → ${p.s} "${p.b?.message ?? ''}"`, `PUT 999999 (kosong) → ${p0.s}`);
    console.log(`[INFO] TAA-03 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
    expect(hasil[0]).toMatch(/→ 404/);
    catatTemuan({
      id: 'TAA-T03', judul: 'Simpan template ke rute yang tidak ada tidak dijawab 404 (divalidasi isinya dulu)', langkah: [LOGIN, 'PUT cms/capacity/routes/999999/template'],
      ekspektasi: '404 "rute tidak ditemukan" untuk kiriman yang isinya benar (kiriman kosong boleh 422 lebih dulu)', aktual: hasil.slice(2).join(' | '), lolos: p.s === 404 && p0.s < 500,
    });
  });

  test('[Negatif] TAA-04 tanpa token / token palsu: lihat & simpan → 401; template tidak berubah', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', T, { headers: hh })).s);
      hasil.push((await panggil(request, 'PUT', T, { headers: hh, data: { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 50 }] } })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual([401, 401, 401, 401]);
    expect(ringkas((await ambil(request, h)).b?.result), 'template tidak berubah').toEqual(ringkas(awal));
  });
});

/* =========================== B. VALIDASI SIMPAN =========================== */
test.describe('Template Alokasi API — validasi simpan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  /** Kirim isi yang seharusnya ditolak; kalau diterima → catat temuan + kembalikan template. */
  async function harusDitolak(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: unknown, ekspektasi = 'Ditolak 422; template tidak berubah') {
    const r = await simpan(request, h, isi);
    const t = (await ambil(request, h)).b?.result;
    const berubah = JSON.stringify(ringkas(t)) !== JSON.stringify(ringkas(awal));
    if (berubah) await pulihkan(request, h);
    catatTemuan({
      id, judul, langkah: [LOGIN, `PUT ${T} ${JSON.stringify(isi).slice(0, 260)}`], ekspektasi,
      aktual: `${r.s} ${r.b?.message ?? ''}${berubah ? `; template BERUBAH: ${JSON.stringify(ringkas(t)).slice(0, 200)}` : '; template tetap'}`,
      lolos: r.s >= 400 && r.s < 500 && !berubah,
    });
    expect(r.s, 'tidak boleh error server (5xx)').toBeLessThan(500);
    if (r.s === 422) console.log(`[INFO] ${id} "${judul.slice(0, 50)}" ditolak karena: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
  }

  test('[Negatif] TAA-10 simpan kosong → 422 (resource, cells)', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const r = await simpan(request, h, {});
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['cells', 'resource']);
  });

  test('[Negatif] TAA-11 % -1 / 101 / "abc"; Mitra 60% + Korporasi 50%; resource ngawur; isi baris Retail; kelas tidak ada → ditolak', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    const m = (pct: unknown, ref: unknown = 2) => ({ resource: 'pax', cells: [{ channel_group: 'mitra', ref, pct }] });
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima persentase minus (-1%)', m(-1));
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima persentase di atas 100 (101%)', m(101));
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima persentase berupa huruf', m('abc'));
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima Mitra 60% + Korporasi 50% (Retail jadi minus) — di layar Simpan terkunci (TA-06)',
      { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 60 }, { channel_group: 'korporasi', ref: 2, pct: 50 }] }, 'Ditolak 422 "jumlah melebihi 100%"');
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima resource yang tidak dikenal', { resource: 'abc', cells: [{ channel_group: 'mitra', ref: 2, pct: 1 }] });
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima isian baris Retail (baris otomatis, tidak bisa diisi)', { resource: 'pax', cells: [{ channel_group: 'retail', ref: 2, pct: 50 }] });
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima kelas yang tidak ada (ref 999999)', m(5, 999999));
    await harusDitolak(request, h, 'TAA-T11', 'Server menerima golongan yang tidak ada (ref ZZZ)', { resource: 'vehicle', cells: [{ channel_group: 'mitra', ref: 'ZZZ', pct: 5 }] });
  });

  test('[Edge] TAA-12 Mitra 60% + Korporasi 40% → Retail 0% diterima; desimal 12,5% → Retail 87,5%', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    try {
      const a = await simpan(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 60 }, { channel_group: 'korporasi', ref: 2, pct: 40 }] });
      expect(a.s, `60 + 40 diterima: ${a.b?.message} ${JSON.stringify(a.b?.errors ?? {})}`).toBeLessThan(300);
      let t = (await ambil(request, h)).b.result;
      expect([pct(t, 'pax', 'mitra', 2), pct(t, 'pax', 'korporasi', 2), pct(t, 'pax', 'retail', 2)].map(Number)).toEqual([60, 40, 0]);
      const b = await simpan(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 12.5 }, { channel_group: 'korporasi', ref: 2, pct: 0 }] });
      t = (await ambil(request, h)).b.result;
      catatTemuan({
        id: 'TAA-T12', judul: 'Persentase desimal 12,5% di template ditolak / dibulatkan (layar menerima: Retail 87,50% — TA-07)', langkah: [LOGIN, `PUT ${T} Mitra REGULER 12.5`],
        ekspektasi: 'Tersimpan 12,5; Retail 87,5', aktual: `${b.s} ${b.b?.message ?? ''}; Mitra ${pct(t, 'pax', 'mitra', 2)}, Retail ${pct(t, 'pax', 'retail', 2)}`,
        lolos: b.s < 300 && Number(pct(t, 'pax', 'mitra', 2)) === 12.5 && Number(pct(t, 'pax', 'retail', 2)) === 87.5,
      });
    } finally {
      await pulihkan(request, h);
      expect(ringkas((await ambil(request, h)).b?.result), 'template kembali').toEqual(ringkas(awal));
    }
  });
});

/* =========================== C. SIMPAN & DAMPAK =========================== */
test.describe('Template Alokasi API — simpan & dampak ke keberangkatan', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Positif/Dampak] TAA-20/21 Mitra REGULER 50% & Mitra IVB 50% → tersimpan; keberangkatan TANPA override ikut (dibulatkan ke bawah); keberangkatan DENGAN override tetap', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    try {
      // override di keberangkatan kedua: Mitra REGULER = 1
      const o = await panggil(request, 'PUT', `${D_OVERRIDE}/allocations`, { headers: h, data: { resource: 'pax', cells: [{ channel_group: 'mitra', class_id: 2, quota: 1 }] } });
      expect(o.s, `override keberangkatan 2027-05-03: ${o.b?.message}`).toBeLessThan(300);
      const kuotaReg = (await alokasi(request, h, D_TANPA))?.classes?.find((c: any) => c.id === 2)?.quota;
      // TAA-20 simpan template
      const a = await simpan(request, h, { resource: 'pax', cells: [{ channel_group: 'mitra', ref: 2, pct: 50 }] });
      expect(a.s, `simpan penumpang: ${a.b?.message} ${JSON.stringify(a.b?.errors ?? {})}`).toBeLessThan(300);
      const v = await simpan(request, h, { resource: 'vehicle', cells: [{ channel_group: 'mitra', ref: 'IVB', pct: 50 }] });
      expect(v.s, `simpan kendaraan: ${v.b?.message} ${JSON.stringify(v.b?.errors ?? {})}`).toBeLessThan(300);
      const t = (await ambil(request, h)).b.result;
      expect([pct(t, 'pax', 'mitra', 2), pct(t, 'pax', 'retail', 2), pct(t, 'vehicle', 'mitra', 'IVB'), pct(t, 'vehicle', 'retail', 'IVB')].map(Number), 'tersimpan & Retail ikut').toEqual([50, 50, 50, 50]);
      // TAA-21 dampak
      const harap = Math.floor((kuotaReg ?? 0) * 0.5);
      const tanpa = sel(await alokasi(request, h, D_TANPA), 'mitra', 2)?.quota;
      const dengan = sel(await alokasi(request, h, D_OVERRIDE), 'mitra', 2)?.quota;
      console.log(`[INFO] TAA-21 kuota REGULER ${kuotaReg}; template 50% → harap Mitra ${harap}; tanpa override ${tanpa}; dengan override ${dengan}`);
      catatTemuan({
        id: 'TAA-T21', judul: 'Simpan template rute tidak langsung berlaku ke keberangkatan yang belum di-override (aturan layar: "berlaku langsung, dibulatkan ke bawah")',
        langkah: [LOGIN, `PUT ${T} Mitra REGULER 50%`, `GET ${D_TANPA}/allocations?resource=pax`], ekspektasi: `Mitra REGULER = bulat ke bawah(${kuotaReg} × 50%) = ${harap}`,
        aktual: `Mitra REGULER = ${tanpa}`, lolos: tanpa === harap,
      });
      catatTemuan({
        id: 'TAA-T22', judul: 'Simpan template rute MENIMPA override di keberangkatan (aturan layar: override tetap diutamakan)',
        langkah: [LOGIN, `PUT ${D_OVERRIDE}/allocations Mitra REGULER = 1 (override)`, `PUT ${T} Mitra REGULER 50%`, `GET ${D_OVERRIDE}/allocations`],
        ekspektasi: 'Mitra REGULER tetap 1', aktual: `Mitra REGULER = ${dengan}`, lolos: dengan === 1,
      });
    } finally {
      await pulihkan(request, h);
    }
  });

  test('[Positif] TAA-22 template dikembalikan → sama persis dengan awal; keberangkatan uji kembali (Mitra REGULER 0, tanpa override)', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    await pulihkan(request, h);
    expect(ringkas((await ambil(request, h)).b?.result), 'template = awal').toEqual(ringkas(awal));
    for (const d of [D_TANPA, D_OVERRIDE]) {
      const x = (await panggil(request, 'GET', d, { headers: h, diam: true })).b?.result;
      expect(x?.has_overrides, `${d} tanpa override`).toBe(false);
      if (Number(pct(awal, 'pax', 'mitra', 2)) === 0) expect(sel(await alokasi(request, h, d), 'mitra', 2)?.quota ?? 0, `${d} Mitra REGULER kembali 0`).toBe(0);
    }
  });
});
