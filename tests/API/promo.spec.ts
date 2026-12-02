import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, acak, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › PROMO  (dibuat 2 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/promo):
 *   daftar   GET  cms/promo?page&limit&search&status=ongoing,upcoming,expired,inactive
 *   detail   GET  cms/promo/{kode}   · template GET cms/promo/template?category=…   · kinerja GET cms/promo/performance
 *   buat     POST cms/promo   (13 kolom wajib)   · aksi POST cms/promo/action
 *
 * WAF (2 Des 2026): satu kiriman simpan promo berisi lengkap (prioritas sengaja salah supaya pasti ditolak) dijawab
 *   403 halaman HTML "Forbidden" dari WAF — sama dengan layar CMS (PR-T01). Tidak ada promo tersimpan; akses API tetap normal.
 *   Sesuai catatan 25 Nov, pemicunya TIDAK dicari dengan mengirim ulang (server bisa memblokir IP).
 *   → Keputusan user 2 Des 2026: Promo diuji TANPA uji simpan. PRA-11/12/20/21/22 dilewati sampai WAF diperbaiki.
 *   Simpan KOSONG ({}) tidak diblokir WAF (→ 422), jadi PRA-10 tetap dijalankan.
 * ID: PRA-01..22
 */

const P = 'cms/promo';
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const ALASAN_WAF = 'Diblokir WAF: simpan promo berisi lengkap → 403 HTML "Forbidden" (PR-T01, dicoba sekali 2 Des 2026). Dilewati sampai WAF diperbaiki — jangan dicoba berulang.';

async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', P, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  const tb = j.b?.result?.content?.[0] ?? {};
  return { ...j, rows: (tb.rows ?? []) as any[], total: tb.pagination?.total, kolom: (tb.columns ?? []).map((c: any) => c.key), filters: (j.b?.result?.filters ?? []) as any[] };
}

test.describe('Promo API — baca', () => {
  test('[Positif] PRA-01 daftar: 11 kolom; filter status (berlangsung / akan datang / berakhir / nonaktif); cari acak → 0', async ({ request }) => {
    const h = await authHdr(request);
    const d = await daftar(request, h);
    expect(d.s).toBe(200);
    expect(d.kolom).toEqual(['code', 'name', 'departure_period', 'active_period', 'active_days', 'type', 'discount', 'target', 'route_schedule', 'sales_channel', 'status']);
    const status = (d.filters.find((f) => f.key === 'status')?.options ?? []).map((o: any) => o.value).sort();
    expect(status).toEqual(['expired', 'inactive', 'ongoing', 'upcoming']);
    const salah: string[] = [];
    for (const st of status) { const r = await daftar(request, h, { status: st }); if (r.s !== 200) salah.push(`status ${st} → ${r.s}`); }
    const gabung = await daftar(request, h, { status: status.join(',') });
    if (gabung.s !== 200) salah.push(`status gabungan → ${gabung.s}`);
    if ((await daftar(request, h, { search: `ZZ${acak(8)}` })).rows.length) salah.push('kata acak menghasilkan data');
    console.log(`[INFO] PRA-01 ${d.total} promo; ${salah.join('; ') || 'semua filter benar'}`);
    expect(salah).toEqual([]);
  });

  test('[Positif/Negatif] PRA-02 template per kategori: tipe & diskon sah; kategori ngawur / kosong → 422', async ({ request }) => {
    const h = await authHdr(request);
    const hasil: string[] = [];
    const salah: string[] = [];
    for (const cat of ['early_bird', 'last_minute', 'generic_occupancy', 'generic_seats_sold', 'dynamic_price', 'regular', 'general']) {
      const t = await panggil(request, 'GET', `${P}/template`, { headers: h, params: { category: cat }, diam: true });
      const tpl: any[] = Array.isArray(t.b?.result) ? t.b.result : [];
      hasil.push(`${cat} → ${t.s}${t.s === 200 ? ` (${tpl.length} template)` : ''}`);
      if (t.s >= 500) salah.push(`${cat} → ${t.s}`);
      for (const x of tpl) {
        const disk = x.data?.discount_data?.discount;
        if (x.source !== 'custom' && disk !== undefined && disk !== null && !(Number(disk) > 0)) salah.push(`${cat}: template "${(x.name ?? []).join(' ')}" diskon ${disk}`);
      }
    }
    const kosong = await panggil(request, 'GET', `${P}/template`, { headers: h, diam: true });
    const ngawur = await panggil(request, 'GET', `${P}/template`, { headers: h, params: { category: 'abc' }, diam: true });
    console.log(`[INFO] PRA-02 ${hasil.join(' | ')}; tanpa kategori → ${kosong.s}; ngawur → ${ngawur.s}`);
    expect(kosong.s).toBe(422);
    expect(ngawur.s).toBe(422);
    expect(salah).toEqual([]);
  });

  test('[Positif] PRA-03 kinerja promo: ringkasan (promo aktif, transaksi, pendapatan, total diskon) ada & tidak minus', async ({ request }) => {
    const h = await authHdr(request);
    const p = await panggil(request, 'GET', `${P}/performance`, { headers: h, diam: true });
    expect(p.s).toBe(200);
    const sum = p.b?.result?.summary ?? {};
    expect(Object.keys(sum).sort()).toEqual(['active_promo', 'promo_revenue', 'promo_transactions', 'total_discount']);
    for (const [k, v] of Object.entries<any>(sum)) expect(Number(v?.value), `${k} tidak minus`).toBeGreaterThanOrEqual(0);
    const aktif = (await daftar(request, h, { status: 'ongoing' })).total ?? 0;
    console.log(`[INFO] PRA-03 ringkasan ${JSON.stringify(sum)}; promo berlangsung di daftar ${aktif}`);
    expect(Number(sum.active_promo?.value), 'promo aktif = promo berlangsung di daftar').toBe(aktif);
  });

  test('[Negatif] PRA-04 detail promo tidak ada → 404; tanpa token / token palsu → 401 (lihat, buat, aksi, template, kinerja)', async ({ request }) => {
    const h = await authHdr(request);
    const d = await panggil(request, 'GET', `${P}/QAPROMO${acak(5)}`, { headers: h });
    expect(d.s, 'detail promo tidak ada').toBe(404);
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'GET', P, { headers: hh })).s);
      hasil.push((await panggil(request, 'POST', P, { headers: hh, data: {} })).s);
      hasil.push((await panggil(request, 'POST', `${P}/action`, { headers: hh, data: { action: 'delete', ids: ['X'] } })).s);
      hasil.push((await panggil(request, 'GET', `${P}/template`, { headers: hh, params: { category: 'early_bird' } })).s);
      hasil.push((await panggil(request, 'GET', `${P}/performance`, { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(10).fill(401));
  });
});

test.describe('Promo API — validasi & simpan', () => {
  test('[Negatif] PRA-10 buat kosong → 422 dengan 13 kolom wajib; tidak ada promo dibuat', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).total;
    const r = await panggil(request, 'POST', P, { headers: h, data: {} });
    expect(r.s).toBe(422);
    for (const k of ['name', 'departure_from', 'departure_to', 'active_days', 'priority', 'type', 'time_type', 'discount_data', 'coverage_type', 'round_trip_type', 'connecting_type', 'is_active'])
      expect(Object.keys(r.b?.errors ?? {}), `${k} wajib`).toContain(k);
    expect((await daftar(request, h)).total, 'tidak ada promo baru').toBe(sebelum);
  });

  test.skip('[Negatif/Edge] PRA-11 diskon 0% / 101% / minus ditolak; 100% diterima; periode berangkat terbalik; prioritas/tipe/jenis waktu ngawur → ditolak', () => { /* ALASAN_WAF */ });
  test.skip('[Negatif] PRA-12 early bird / last minute tanpa batas waktu (H-…) → ditolak', () => { /* ALASAN_WAF */ });
  test.skip('[Positif] PRA-20 buat 1 promo uji (Umum, 1%, LMB-PGA, H+60, NONAKTIF) → 1 baris Nonaktif, detail benar', () => { /* ALASAN_WAF */ });
  test.skip('[Negatif] PRA-21 kode promo dobel → ditolak', () => { /* ALASAN_WAF */ });
  test.skip('[Positif] PRA-22 hapus promo uji → hilang; tidak ada sisa "QA Promo"', () => { /* ALASAN_WAF */ });
  test('[Info] PRA-WAF alasan PRA-11/12/20/21/22 dilewati', () => { test.info().annotations.push({ type: 'dilewati', description: ALASAN_WAF }); console.log(`[INFO] ${ALASAN_WAF}`); });
});
