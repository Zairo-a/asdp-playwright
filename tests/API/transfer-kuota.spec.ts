import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KUOTA › TRANSFER KUOTA ANTAR CHANNEL (FKM)  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/capacity-transfers):
 *   daftar    GET  cms/capacity/transfers?page&per_page&search&status[]   → { rows, counts{pending,applied,rejected,failed,expired,cancelled}, pagination }
 *   detail    GET  cms/capacity/transfers/{id}   (items, impact, timeline, level, cutoff_at)
 *   periksa   POST cms/capacity/departures/{tgl}/{jadwal}/transfers/check   { reason, items: [{ resource, ref, from, to, qty }] }  ← TIDAK mengajukan
 *   ajukan    POST cms/capacity/departures/{tgl}/{jadwal}/transfers
 *   keputusan POST cms/capacity/transfers/{id}/decision   · batal POST cms/capacity/transfers/{id}/cancel
 *
 * HANYA BACA + PERIKSA (permintaan user: menu ini menunggu perbaikan engineer):
 *  - TIDAK ada transfer yang diajukan / disetujui / dibatalkan. Validasi memakai "Periksa kebijakan" (tidak memindahkan kuota).
 *  - Ajukan / keputusan / batal hanya dikirim dengan isi kosong atau id yang tidak ada (pasti ditolak).
 *  - Keberangkatan uji periksa: LMB-PGA-1015 (id 1117) 2 Mei 2027 (tanpa penjualan).
 * ID: TFA-01..13, temuan TFA-T…
 */

const T = 'cms/capacity/transfers';
const CEK = 'cms/capacity/departures/2027-05-02/1117/transfers/check';
const AJU = 'cms/capacity/departures/2027-05-02/1117/transfers';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const STATUS = ['pending', 'applied', 'rejected', 'failed', 'expired', 'cancelled'];
const item = (ubah: Record<string, unknown> = {}) => ({ resource: 'pax', ref: '2', from: 'retail', to: 'mitra', qty: 1, ...ubah });
const isiCek = (ubah: Record<string, unknown> = {}) => ({ reason: 'QA automation - periksa kebijakan saja', items: [item()], ...ubah });

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', T, { headers: h, params: { page: 1, per_page: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.rows ?? []) as any[], counts: j.b?.result?.counts ?? {}, total: j.b?.result?.pagination?.total };
}
const periksa = (request: APIRequestContext, h: Hdr, isi: unknown) => panggil(request, 'POST', CEK, { headers: h, data: isi });

let jumlahAwal = 0;
test.beforeAll(async ({ request }) => { jumlahAwal = (await daftar(request, await authHdr(request))).total ?? 0; });
test.afterAll(async ({ request }) => {
  const akhir = (await daftar(request, await authHdr(request))).total ?? 0;
  if (akhir !== jumlahAwal) console.log(`[PERINGATAN] jumlah transfer berubah ${jumlahAwal} → ${akhir} — periksa!`);
});

/* =========================== A. BACA =========================== */
test.describe('Transfer Kuota API — baca', () => {
  test('[Positif] TFA-01 angka 6 kotak status = jumlah transfer per status; filter status; cari ID; kata acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(Object.keys(d.counts).sort()).toEqual([...STATUS].sort());
    console.log(`[INFO] TFA-01 ${d.rows.length} transfer; kotak ${JSON.stringify(d.counts)}`);
    const salah: string[] = [];
    for (const st of STATUS) {
      const n = d.rows.filter((r) => r.status === st).length;
      if (d.counts[st] !== n) salah.push(`kotak ${st} ${d.counts[st]} ≠ ${n} baris`);
      const f = (await daftar(request, h, { 'status[]': st })).rows;
      if (f.length !== n || f.some((r) => r.status !== st)) salah.push(`filter ${st}: ${f.length} (harusnya ${n})`);
    }
    const kode = d.rows[0]?.code;
    if (kode && !(await daftar(request, h, { search: kode })).rows.some((r) => r.code === kode)) salah.push(`cari ${kode} tidak ketemu`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    expect(salah).toEqual([]);
  });

  test('[Positif] TFA-02 detail: dampak ke alokasi (sesudah = sebelum ± jumlah); total = jumlah item; alur approval berurutan', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows) {
      const d = (await panggil(request, 'GET', `${T}/${r.id}`, { headers: h, diam: true })).b?.result;
      if (!d) { salah.push(`#${r.id}: detail tidak terbuka`); continue; }
      for (const im of d.impact?.pax ?? []) {
        // satu kelompok bisa jadi asal/tujuan beberapa item (mis. Retail → Mitra 6 + Retail → Korporasi 2) → jumlahkan semuanya
        const q = (d.items ?? []).filter((x: any) => x.resource === 'pax' && String(x.ref) === String(im.ref) && (im.role === 'from' ? x.from : x.to) === im.group)
          .reduce((s: number, x: any) => s + Number(x.qty ?? 0), 0);
        const harap = im.role === 'from' ? im.quota_before - q : im.quota_before + q;
        if (im.quota_after !== harap) salah.push(`${d.code} ${im.name} ${im.group}: sesudah ${im.quota_after} ≠ ${im.quota_before} ${im.role === 'from' ? '−' : '+'} ${q}`);
      }
      const totalPax = (d.items ?? []).filter((x: any) => x.resource === 'pax').reduce((s: number, x: any) => s + x.qty, 0);
      if (d.impact?.totals && d.impact.totals.pax_qty !== totalPax) salah.push(`${d.code}: total kursi ${d.impact.totals.pax_qty} ≠ Σ item ${totalPax}`);
      const langkah = (d.timeline ?? []).map((t: any) => t.step);
      if (langkah[0] !== 'submitted') salah.push(`${d.code}: alur tidak diawali "submitted" (${langkah.join('→')})`);
      if (!(d.level?.current >= 0 && d.level?.current <= d.level?.total)) salah.push(`${d.code}: level ${d.level?.current}/${d.level?.total}`);
    }
    catatTemuan({ id: 'TFA-T02', judul: 'Detail transfer kuota tidak konsisten (dampak alokasi / total / alur approval)', langkah: [LOGIN, `GET ${T}`, `GET ${T}/{id}`],
      ekspektasi: 'Kuota sesudah = sebelum ± jumlah; total = Σ item; alur diawali "submitted"; level ≤ total', aktual: salah.slice(0, 5).join(' | '), lolos: salah.length === 0 });
  });

  test('[Positif] TFA-03 data wajar: kedaluwarsa = lewat batas waktu; diterapkan punya langkah "applied" selesai', async ({ request }) => {
    const h = await authHdr(request);
    const kini = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const salah: string[] = [];
    for (const r of (await daftar(request, h)).rows.filter((x) => ['expired', 'applied', 'pending'].includes(x.status))) {
      const d = (await panggil(request, 'GET', `${T}/${r.id}`, { headers: h, diam: true })).b?.result;
      if (d?.status === 'expired' && d.cutoff_at && d.cutoff_at > kini) salah.push(`${d.code}: kedaluwarsa padahal batas ${d.cutoff_at} belum lewat`);
      if (d?.status === 'pending' && d.cutoff_at && d.cutoff_at < kini) salah.push(`${d.code}: masih menunggu padahal batas ${d.cutoff_at} sudah lewat`);
      if (d?.status === 'applied' && !(d.timeline ?? []).some((t: any) => t.step === 'applied' && t.state === 'done')) salah.push(`${d.code}: diterapkan tetapi langkah "applied" belum selesai`);
    }
    catatTemuan({ id: 'TFA-T03', judul: 'Status transfer kuota tidak cocok dengan batas waktu / alur approval', langkah: [LOGIN, `GET ${T}/{id}`],
      ekspektasi: 'Kedaluwarsa ⇔ batas lewat; Diterapkan ⇔ langkah applied selesai', aktual: salah.join(' | '), lolos: salah.length === 0 });
  });

  test('[Negatif] TFA-04 detail transfer yang tidak ada → 404 rapi', async ({ request }) => {
    const h = await authHdr(request);
    const r = await panggil(request, 'GET', `${T}/999999999`, { headers: h });
    expect(r.s).toBe(404);
    catatTemuan({ id: 'TFA-T04', judul: 'Pesan "transfer tidak ditemukan" berupa kunci terjemahan mentah', langkah: [LOGIN, `GET ${T}/999999999`],
      ekspektasi: 'Pesan yang bisa dibaca manusia', aktual: `${r.s} "${r.b?.message ?? ''}"`, lolos: !/messages\.\w+/.test(String(r.b?.message ?? '')) });
  });

  test('[Negatif] TFA-05 tanpa token / token palsu: daftar, detail, periksa, ajukan, keputusan, batal → 401', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', T, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${T}/1`, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', CEK, { headers: hh, data: isiCek() })).s);
      hasil.push((await panggil(request, 'POST', AJU, { headers: hh, data: isiCek() })).s);
      hasil.push((await panggil(request, 'POST', `${T}/1/decision`, { headers: hh, data: { decision: 'reject' } })).s);
      hasil.push((await panggil(request, 'POST', `${T}/1/cancel`, { headers: hh, data: {} })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(12).fill(401));
    expect((await daftar(request, await authHdr(request))).total, 'jumlah transfer tidak berubah').toBe(jumlahAwal);
  });
});

/* =========================== B. PERIKSA KEBIJAKAN (tidak mengajukan) =========================== */
test.describe('Transfer Kuota API — periksa kebijakan', () => {
  /** Periksa isi yang SEHARUSNYA gagal: 4xx, atau 200 dengan ok=false. */
  async function harusGagal(request: APIRequestContext, h: Hdr, id: string, judul: string, isi: unknown, ekspektasi = 'Ditolak 422 / kebijakan tidak lolos (ok = false)') {
    const r = await periksa(request, h, isi);
    const gagal = (r.s >= 400 && r.s < 500) || (r.s === 200 && r.b?.result?.ok === false);
    const alasan = r.s === 200 ? (r.b?.result?.checks ?? []).filter((c: any) => !c.ok).map((c: any) => c.code).join(',') : Object.keys(r.b?.errors ?? {}).join(',');
    console.log(`[INFO] ${id} ${judul.slice(0, 60)} → ${r.s}${r.s === 200 ? ` ok=${r.b?.result?.ok}` : ''} (${alasan})`);
    catatTemuan({ id, judul, langkah: [LOGIN, `POST ${CEK} ${JSON.stringify(isi).slice(0, 240)}`], ekspektasi, aktual: `${r.s} ${r.b?.message ?? ''}${r.s === 200 ? `; ok = ${r.b?.result?.ok}` : ''}`, lolos: gagal });
    expect(r.s, 'tidak boleh error server').toBeLessThan(500);
  }

  test('[Negatif] TFA-10 periksa dengan form kosong → 422', async ({ request }) => {
    const h = await authHdr(request);
    const r = await periksa(request, h, {});
    expect(r.s).toBe(422);
    console.log(`[INFO] TFA-10 kolom wajib: ${Object.keys(r.b?.errors ?? {}).join(', ')}`);
    const tanpaAlasan = await periksa(request, h, { items: [item()] });
    console.log(`[INFO] TFA-10 tanpa alasan → ${tanpaAlasan.s}`);
  });

  test('[Negatif/Edge] TFA-11 jumlah 9999; Dari = Ke; jumlah 1,5 / -5 / 0; alasan 300 karakter; 51 item; tanggal kemarin; kelas tidak ada → ditolak', async ({ request }) => {
    const h = await authHdr(request);
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan jumlah 9999 kursi melebihi sisa (TF-13)', isiCek({ items: [item({ qty: 9999 })] }), 'Kebijakan tidak lolos: "Sisa Retail tidak mencukupi"');
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan transfer Dari = Ke (Retail → Retail) (TF-14)', isiCek({ items: [item({ to: 'retail' })] }));
    for (const q of [1.5, -5, 0]) await harusGagal(request, h, 'TFA-T11', `Periksa kebijakan meloloskan jumlah ${q} (TF-15: bilangan bulat > 0)`, isiCek({ items: [item({ qty: q })] }));
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan alasan 300 karakter (TF-16: maks 255)', isiCek({ reason: 'Q'.repeat(300) }));
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan 51 item (TF-18: maks 50)', isiCek({ items: Array.from({ length: 51 }, () => item()) }));
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan kelas yang tidak ada di keberangkatan', isiCek({ items: [item({ ref: '999999' })] }));
    await harusGagal(request, h, 'TFA-T11', 'Periksa kebijakan meloloskan kelompok kanal yang tidak dikenal', isiCek({ items: [item({ to: 'abc' })] }));
    const kemarin = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
    const r = await panggil(request, 'POST', `cms/capacity/departures/${kemarin}/1117/transfers/check`, { headers: h, data: isiCek() });
    const gagal = (r.s >= 400 && r.s < 500) || (r.s === 200 && r.b?.result?.ok === false);
    console.log(`[INFO] TFA-11 tanggal kemarin ${kemarin} → ${r.s}${r.s === 200 ? ` ok=${r.b?.result?.ok}` : ''} ${r.b?.message ?? ''}`);
    catatTemuan({ id: 'TFA-T11', judul: 'Periksa kebijakan meloloskan transfer untuk keberangkatan KEMARIN (TF-11: hanya hari ini dan seterusnya)', langkah: [LOGIN, `POST cms/capacity/departures/${kemarin}/1117/transfers/check`],
      ekspektasi: '4xx / kebijakan tidak lolos (lewat batas waktu)', aktual: `${r.s} ${r.b?.message ?? ''}${r.s === 200 ? `; ok = ${r.b?.result?.ok}` : ''}`, lolos: gagal });
  });

  test('[Positif] TFA-12 periksa kebijakan yang sah (REGULER 1 kursi Retail → Mitra) → lolos; jumlah transfer TIDAK bertambah', async ({ request }) => {
    const h = await authHdr(request);
    const r = await periksa(request, h, isiCek());
    expect(r.s).toBe(200);
    console.log(`[INFO] TFA-12 ${JSON.stringify(r.b?.result).slice(0, 300)}`);
    expect(r.b?.result?.ok, 'kebijakan lolos').toBe(true);
    expect((r.b?.result?.checks ?? []).map((c: any) => c.code).sort()).toEqual(['cutoff', 'limit', 'pair_allowed', 'pending_origin']);
    expect((await daftar(request, h)).total, 'periksa tidak membuat transfer').toBe(jumlahAwal);
  });

  test('[Negatif] TFA-13 ajukan dengan isi kosong → 422 (tidak tercipta); keputusan / batal untuk transfer yang tidak ada → 404', async ({ request }) => {
    const h = await authHdr(request);
    const a = await panggil(request, 'POST', AJU, { headers: h, data: {} });
    const k = await panggil(request, 'POST', `${T}/999999999/decision`, { headers: h, data: { decision: 'reject', note: 'QA' } });
    const b = await panggil(request, 'POST', `${T}/999999999/cancel`, { headers: h, data: {} });
    console.log(`[INFO] TFA-13 ajukan kosong → ${a.s}; keputusan tidak ada → ${k.s}; batal tidak ada → ${b.s}`);
    expect(a.s).toBe(422);
    expect(k.s, 'keputusan transfer tidak ada').toBeGreaterThanOrEqual(400);
    expect(b.s, 'batal transfer tidak ada').toBeGreaterThanOrEqual(400);
    expect([k.s, b.s].every((x) => x < 500), 'bukan error server').toBe(true);
    expect((await daftar(request, h)).total, 'tidak ada transfer baru').toBe(jumlahAwal);
  });
});
