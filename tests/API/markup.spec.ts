import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › MARKUP  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/markup):
 *   daftar   GET  cms/markups?page&limit&search&status   · detail GET cms/markups/{kode}
 *   template GET  cms/markups/template   · kode otomatis GET cms/markups/generate-code
 *   buat     POST cms/markups  { name, date_from/to, priority, markup_value (< 1 = persen), coverage_type, coverage_value,
 *                                 active_days, sales_channel, services, layout_seats }   (TIDAK ada kolom aktif → langsung berlaku)
 *   aksi     POST cms/markups/action
 *
 * WAF (2 Des 2026): SATU kiriman simpan markup berisi lengkap (prioritas sengaja salah supaya pasti ditolak) dijawab
 *   403 halaman HTML "Forbidden" dari WAF — sama dengan layar (MK-T02) dan dengan Promo (PR-T01). Markup tetap 0.
 *   Pemicunya TIDAK dicari dengan mengirim ulang (server bisa memblokir IP). Simpan KOSONG ({}) tidak diblokir (→ 422).
 *   → Markup diuji TANPA uji simpan (sesuai rencana yang disetujui user). MKA-11/20/21 dilewati sampai WAF diperbaiki.
 * ID: MKA-01..21
 */

const M = 'cms/markups';
const ALASAN_WAF = 'Diblokir WAF: simpan markup berisi lengkap → 403 HTML "Forbidden" (MK-T02, dicoba sekali 2 Des 2026). Dilewati sampai WAF diperbaiki — jangan dicoba berulang.';

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', M, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0] ?? {};
  return { ...j, rows: (tb.rows ?? []) as any[], total: tb.pagination?.total, kolom: (tb.columns ?? []).map((c: any) => c.key), filters: (j.b?.result?.filters ?? []) as any[] };
}

test.describe('Markup API — baca', () => {
  test('[Positif] MKA-01 daftar: 8 kolom; filter status (berlangsung / akan datang / berakhir / nonaktif); cari acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(d.kolom).toEqual(['code', 'name', 'period', 'active_days', 'markup_value', 'route_schedule', 'sales_channel', 'status']);
    const status = (d.filters.find((f) => f.key === 'status')?.options ?? []).map((o: any) => o.value).sort();
    expect(status).toEqual(['expired', 'inactive', 'ongoing', 'upcoming']);
    const salah: string[] = [];
    for (const st of status) { const r = await daftar(request, h, { status: st }); if (r.s !== 200) salah.push(`status ${st} → ${r.s}`); }
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] MKA-01 ${d.total} markup; ${salah.join('; ') || 'semua filter benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] MKA-02 template markup (10%, 20%, 50%, Rp 5.000 / 10.000 / 25.000 / 50.000, Custom): nilai sah (persen 0–1, rupiah > 0)', async ({ request }) => {
    const h = await authHdr(request);
    const t = await panggil(request, 'GET', `${M}/template`, { headers: h, diam: true });
    expect(t.s).toBe(200);
    const tpl: any[] = t.b?.result ?? [];
    console.log(`[INFO] MKA-02 ${tpl.length} template: ${tpl.map((x) => `${(x.name ?? []).join(' ')} = ${x.data?.markup_value} (${x.source})`).join(' | ')}`);
    const nama = tpl.map((x) => (x.name ?? []).join(' '));
    for (const n of ['10%', '20%', '50%']) expect(nama, `template ${n}`).toContain(n);
    const salah = tpl.filter((x) => x.source !== 'custom').filter((x) => {
      const v = Number(x.data?.markup_value);
      return !(v > 0) || (/%/.test((x.name ?? []).join(' ')) && !(v <= 1));
    }).map((x) => `${(x.name ?? []).join(' ')} = ${x.data?.markup_value}`);
    expect(salah).toEqual([]);
  });

  test('[Positif] MKA-03 kode markup otomatis: berbentuk kode wajar & tidak bentrok dengan markup yang ada', async ({ request }) => {
    const h = await authHdr(request);
    const a = await panggil(request, 'GET', `${M}/generate-code`, { headers: h, diam: true });
    const b = await panggil(request, 'GET', `${M}/generate-code`, { headers: h, diam: true });
    const kode = (j: any) => String(j.b?.result?.code ?? j.b?.result ?? '');
    console.log(`[INFO] MKA-03 kode otomatis: ${kode(a)} | ${kode(b)}`);
    expect(a.s).toBe(200);
    expect(kode(a), 'kode berisi huruf besar / angka').toMatch(/^[A-Z0-9_-]{3,}$/);
    const ada = (await daftar(request, h)).rows.map((x) => x.code);
    expect(ada, 'kode otomatis belum dipakai').not.toContain(kode(a));
  });

  test('[Negatif] MKA-04 detail markup tidak ada → 404; tanpa token / token palsu → 401 (lihat, buat, aksi, template, kode otomatis)', async ({ request }) => {
    const h = await authHdr(request);
    const d = await panggil(request, 'GET', `${M}/QAMK${acak(6)}`, { headers: h });
    expect(d.s, 'detail markup tidak ada').toBe(404);
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', M, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', M, { headers: hh, data: {} })).s);
      hasil.push((await panggil(request, 'POST', `${M}/action`, { headers: hh, data: { action: 'delete', ids: ['X'] } })).s);
      hasil.push((await panggil(request, 'GET', `${M}/template`, { headers: hh })).s);
      hasil.push((await panggil(request, 'GET', `${M}/generate-code`, { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
  });
});

test.describe('Markup API — validasi & simpan', () => {
  test('[Negatif] MKA-10 buat kosong → 422 dengan kolom wajib (nama, hari aktif, prioritas, nilai, cakupan); tidak ada markup dibuat', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).total;
    const r = await panggil(request, 'POST', M, { headers: h, data: {} });
    expect(r.s).toBe(422);
    for (const k of ['name', 'active_days', 'priority', 'markup_value', 'coverage_type']) expect(Object.keys(r.b?.errors ?? {}), `${k} wajib`).toContain(k);
    expect((await daftar(request, h)).total, 'tidak ada markup baru').toBe(sebelum);
  });

  test.skip('[Negatif/Edge] MKA-11 nilai markup 0 / negatif / persen 150% → ditolak (MK-11)', () => { /* ALASAN_WAF */ });
  test.skip('[Positif] MKA-20 buat 1 markup uji (Rp 5.000, LMB-PGA, TIKETUX, H+60) → tersimpan; detail benar (MK-20)', () => { /* ALASAN_WAF */ });
  test.skip('[Positif] MKA-21 hapus markup uji → hilang; tidak ada sisa QAMK', () => { /* ALASAN_WAF */ });
  test('[Info] MKA-WAF alasan MKA-11/20/21 dilewati', () => { test.info().annotations.push({ type: 'dilewati', description: ALASAN_WAF }); console.log(`[INFO] ${ALASAN_WAF}`); });
});
