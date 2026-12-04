import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN TARIF › RIWAYAT PERUBAHAN TARIF  (dibuat 4 Des 2026)
 * Langsung ke server (tanpa layar). Endpoint dari kode halaman CMS (/tariff-change-sets):
 *   daftar    GET  cms/tariff/rates/versions?page&limit(maks 100)&route_id&status&source
 *             → result.items[] { id, source(tarif_subjek|import|rollback), summary, status(applied|scheduled|rolled_back),
 *               route_id, rollback_of_id, item_count, can_rollback, effective_from, is_overdue, applied_at } + result.pagination
 *   detail    GET  cms/tariff/rates/versions/{id} → + stats{ total, up, down, added, removed }, activities[],
 *             items[]{ pickup, dropoff, subject, ship_type, service, rate_group, old_value, new_value, change, change_pct, direction }
 *   rollback  POST cms/tariff/rates/versions/{id}/rollback
 *
 * Jalur simpan → versi → rollback sudah diuji di tests/API/tarif-dasar.spec.ts (TRA-20/40/41/22/23).
 * Di sini: ISI buku riwayat (hitungan, pasangan rollback, hak rollback, jadwal) + aturan rollback yang berisiko.
 *
 * PENGAMAN DATA (bagian yang mengubah data butuh ALLOW_WRITE=1):
 *  - Sama dengan Tarif Dasar: hanya SEL UJI yang awalnya KOSONG: LMB-PGA (49 → 67) · Lansia · EKONOMI · Water Taxi · ONLINE.
 *    Sel tidak kosong → test ubah DILEWATI. JANGAN jalankan bersamaan dengan test API Tarif Dasar (sel uji sama).
 *  - TIDAK PERNAH me-rollback versi milik orang lain: rollback hanya ke versi buatan test ini atau id yang tidak ada.
 *  - Setiap test ubah membersihkan sel uji lagi (rollback versi uji, terbaru dulu) + afterAll.
 * ID: RTA-01..21, temuan RTA-T..
 */

const RUTE = 82;
const SEL = { pickup_outlet_id: 49, dropoff_outlet_id: 67, subject_code: 'LNS', service_id: 27, ship_type_id: 5, rate_group_id: 2 };
const NAMA_SEL = 'LMB-PGA · Lansia · EKONOMI · Water Taxi · ONLINE';
const BOLEH_UBAH = process.env.ALLOW_WRITE === '1';
const P = 'cms/tariff/rates';
const V = 'cms/tariff/rates/versions';
const LANGKAH_LOGIN = 'Login API CMS (auth/login) → token Bearer';
const TIDAK_ADA = 99999999;

const item = (value: unknown) => ({ ...SEL, value });
const badan = (rates: unknown[]) => ({ route_id: RUTE, subject_type: 'pedestrian', rates });
const samaSel = (x: any) => Object.entries(SEL).every(([k, v]) => String(x?.[k]) === String(v));
const itemSelUji = (it: any) => it.subject?.code === 'LNS' && it.service?.id === 27 && it.ship_type?.id === 5 && it.rate_group?.id === 2;
/** Kunci satu sel tarif di item versi (untuk mencocokkan item versi asal ↔ versi rollback). */
const kunciItem = (it: any) => [it.pickup?.id, it.dropoff?.id, it.subject_type, it.subject?.code, it.ship_type?.id, it.service?.id, it.rate_group?.id].join('|');
const angka = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/* ---------------- baca ---------------- */
async function halaman(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', V, { headers: h, params: { page: 1, limit: 100, ...params }, diam: true });
  return { ...j, items: (j.b?.result?.items ?? []) as any[], pg: j.b?.result?.pagination ?? {} };
}
/** Semua versi (per 100, maks 20 halaman). */
async function semuaVersi(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const hasil: any[] = [];
  for (let p = 1; p <= 20; p++) {
    const j = await halaman(request, h, { ...params, page: p });
    expect(j.s, `daftar halaman ${p}`).toBe(200);
    hasil.push(...j.items);
    if (p >= Number(j.pg.last_page ?? 1)) break;
  }
  return hasil;
}
async function detail(request: APIRequestContext, h: Hdr, id: number) {
  const j = await panggil(request, 'GET', `${V}/${id}`, { headers: h, diam: true });
  return { ...j, r: j.b?.result ?? null, items: (j.b?.result?.items ?? []) as any[] };
}
async function nilaiSel(request: APIRequestContext, h: Hdr): Promise<number | null> {
  const j = await panggil(request, 'GET', P, { headers: h, params: { route_id: RUTE, subject_type: 'pedestrian', 'pickup_outlet_ids[]': 49, 'dropoff_outlet_ids[]': 67 }, diam: true });
  const r = ((Array.isArray(j.b?.result) ? j.b.result : []) as any[]).find(samaSel);
  return r ? Number(r.value) : null;
}
const maxVersi = async (request: APIRequestContext, h: Hdr) => Math.max(0, ...(await halaman(request, h, { limit: 20 })).items.map((x) => Number(x.id)));

/* ---------------- ubah (sel uji saja) ---------------- */
/** Simpan sel uji; kembalikan jawaban + versi BARU rute ini sesudahnya. */
async function simpan(request: APIRequestContext, h: Hdr, nilai: number) {
  const sebelum = await maxVersi(request, h);
  const j = await panggil(request, 'POST', P, { headers: h, data: badan([item(nilai)]) });
  const baru = (await halaman(request, h, { limit: 20 })).items.filter((x) => Number(x.id) > sebelum && x.route_id === RUTE).sort((a, b) => b.id - a.id);
  return { ...j, baru };
}
/**
 * PENGAMAN: selama sel uji masih berisi → rollback versi TERBARU (rute ini, sesudah test mulai, masih applied,
 * isinya hanya sel uji). Berhenti begitu sel kosong.
 */
async function bersihkan(request: APIRequestContext, h: Hdr, label: string) {
  for (let i = 0; i < 8 && (await nilaiSel(request, h)) !== null; i++) {
    let target: any = null;
    for (const v of (await halaman(request, h, { limit: 30 })).items.filter((x) => Number(x.id) > versiAwal && x.route_id === RUTE && x.status === 'applied').sort((a, b) => b.id - a.id)) {
      const d = await detail(request, h, v.id);
      if (d.items.length && d.items.every(itemSelUji)) { target = v; break; }
    }
    if (!target) break;
    const s = (await panggil(request, 'POST', `${V}/${target.id}/rollback`, { headers: h })).s;
    console.log(`[PENGAMAN] ${label}: rollback #${target.id} → ${s}`);
    if (s >= 300) break;
  }
  const akhir = await nilaiSel(request, h);
  if (akhir !== null) console.log(`[PERINGATAN] ${label}: sel uji ${NAMA_SEL} masih berisi Rp ${akhir}`);
  return akhir;
}

let aman = false;
let alasan = 'sel uji belum dicek';
let versiAwal = 0;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const h = await authHdr(request);
  versiAwal = await maxVersi(request, h);
  const v = await nilaiSel(request, h);
  aman = v === null;
  alasan = aman ? '' : `sel uji ${NAMA_SEL} tidak kosong (Rp ${v}) — test ubah dilewati supaya tarif tidak tertimpa`;
});
test.afterAll(async ({ request }) => {
  if (!BOLEH_UBAH || !aman) return;
  await bersihkan(request, await authHdr(request), 'afterAll');
});

/* =========================== A. BACA: DAFTAR, FILTER, DETAIL =========================== */
test.describe('Riwayat Tarif API — baca', () => {
  test('[Positif] RTA-01 daftar: kolom lengkap; terbaru di atas; halaman 1 & 2 tidak tumpang tindih; jumlah = total', async ({ request }) => {
    const h = await authHdr(request);
    const p1 = await halaman(request, h, { limit: 10, page: 1 });
    const p2 = await halaman(request, h, { limit: 10, page: 2 });
    expect(p1.s).toBe(200);
    expect(p2.s).toBe(200);
    const total = Number(p1.pg.total);
    expect(total, 'ada riwayat').toBeGreaterThan(0);
    expect(p1.items.length).toBe(Math.min(10, total));
    expect(Number(p1.pg.last_page), 'last_page = ⌈total / 10⌉').toBe(Math.ceil(total / 10));
    const kunci = ['id', 'source', 'summary', 'status', 'route_id', 'rollback_of_id', 'item_count', 'requested_by', 'can_rollback', 'effective_from', 'is_overdue', 'applied_at'];
    const salah: string[] = [];
    for (const r of [...p1.items, ...p2.items]) {
      const hilang = kunci.filter((k) => !(k in r));
      if (hilang.length) salah.push(`#${r.id}: kolom hilang ${hilang.join(', ')}`);
    }
    const id1 = p1.items.map((x) => Number(x.id));
    const id2 = p2.items.map((x) => Number(x.id));
    const semua = [...id1, ...id2];
    if (semua.some((x, i) => i > 0 && x > semua[i - 1])) salah.push(`urutan bukan terbaru dulu: ${semua.join(',')}`);
    const dobel = id2.filter((x) => id1.includes(x));
    if (dobel.length) salah.push(`halaman 2 mengulang ${dobel.join(',')}`);
    const lengkap = await semuaVersi(request, h);
    const unik = new Set(lengkap.map((x) => x.id)).size;
    console.log(`[INFO] RTA-01 total ${total}; dibaca per 100: ${lengkap.length} (unik ${unik})`);
    if (unik !== lengkap.length) salah.push(`baca semua halaman: ${lengkap.length - unik} versi muncul dua kali`);
    if (Math.abs(lengkap.length - total) > 2) salah.push(`jumlah dibaca ${lengkap.length} ≠ total ${total}`);
    expect(salah, salah.join(' | ')).toEqual([]);
  });

  test('[Positif] RTA-02 filter rute / status / sumber → hanya data itu; jumlah = hitungan dari daftar lengkap', async ({ request }) => {
    const h = await authHdr(request);
    const lengkap = await semuaVersi(request, h);
    const rute = lengkap.find((x) => x.route_id !== RUTE)?.route_id ?? RUTE;
    const salah: string[] = [];
    for (const [k, v] of [['route_id', rute], ['status', 'applied'], ['status', 'rolled_back'], ['status', 'scheduled'], ['source', 'import'], ['source', 'rollback'], ['source', 'tarif_subjek']] as [string, string | number][]) {
      const f = await semuaVersi(request, h, { [k]: v });
      const lain = f.filter((x) => String(x[k]) !== String(v));
      const harap = lengkap.filter((x) => String(x[k]) === String(v)).length;
      console.log(`[INFO] RTA-02 ${k}=${v}: ${f.length} versi (harap ${harap})`);
      if (lain.length) salah.push(`${k}=${v} berisi ${lain.length} versi lain (mis. #${lain[0].id} ${k}=${lain[0][k]})`);
      if (Math.abs(f.length - harap) > 1) salah.push(`${k}=${v}: ${f.length} ≠ ${harap}`);
    }
    expect(salah, salah.join(' | ')).toEqual([]);
  });

  test('[Positif] RTA-03 detail: selisih, persen, arah & statistik sesuai isi; sama dengan baris daftar', async ({ request }) => {
    const h = await authHdr(request);
    const lengkap = await semuaVersi(request, h);
    // contoh campuran: 6 terbaru per sumber (import biasanya berisi banyak sel)
    const contoh = ['tarif_subjek', 'import', 'rollback'].flatMap((s) => lengkap.filter((x) => x.source === s).slice(0, 6));
    const salah: string[] = [];
    for (const v of contoh) {
      const d = await detail(request, h, v.id);
      if (d.s !== 200) { salah.push(`#${v.id}: detail ${d.s}`); continue; }
      const r = d.r;
      for (const k of ['source', 'status', 'item_count', 'summary', 'route_id', 'rollback_of_id']) if (String(r[k]) !== String(v[k])) salah.push(`#${v.id}: ${k} daftar "${v[k]}" ≠ detail "${r[k]}"`);
      const totalItem = Number(d.b?.result?.pagination?.total ?? d.items.length);
      if (totalItem !== Number(v.item_count)) salah.push(`#${v.id}: item_count ${v.item_count} ≠ isi ${totalItem}`);
      if (Number(r.stats?.total) !== totalItem) salah.push(`#${v.id}: stats.total ${r.stats?.total} ≠ isi ${totalItem}`);
      const hitung = { up: 0, down: 0, added: 0, removed: 0 } as Record<string, number>;
      for (const it of d.items) {
        const lama = angka(it.old_value), baru = angka(it.new_value);
        const arah = lama === null ? 'added' : baru === null ? 'removed' : baru > lama ? 'up' : baru < lama ? 'down' : 'same';
        if (arah in hitung) hitung[arah]++;
        const nama = `#${v.id} ${it.subject?.code}/${it.service?.name}/${it.ship_type?.name}/${it.rate_group?.name}`;
        if (it.direction !== arah) salah.push(`${nama}: arah "${it.direction}", seharusnya "${arah}" (${lama} → ${baru})`);
        if (lama !== null && baru !== null) {
          if (Number(it.change) !== baru - lama) salah.push(`${nama}: change ${it.change} ≠ ${baru - lama}`);
          if (lama !== 0) {
            const pct = Math.round(((baru - lama) / lama) * 10_000) / 100;
            if (Math.abs(Number(it.change_pct) - pct) > 0.011) salah.push(`${nama}: change_pct ${it.change_pct} ≠ ${pct}`);
          }
        }
      }
      // statistik naik/turun/tambah/hapus hanya bisa dihitung ulang bila semua isi ada di halaman ini
      if (d.items.length === totalItem) {
        for (const k of Object.keys(hitung)) if (Number(r.stats?.[k] ?? 0) !== hitung[k]) salah.push(`#${v.id}: stats.${k} ${r.stats?.[k]} ≠ ${hitung[k]}`);
      }
    }
    console.log(`[INFO] RTA-03 ${contoh.length} versi diperiksa (${contoh.map((x) => '#' + x.id).join(', ')})`);
    catatTemuan({
      id: 'RTA-T03',
      judul: 'Detail versi riwayat tarif tidak konsisten (selisih/persen/arah/statistik)',
      langkah: [LANGKAH_LOGIN, `GET ${V} (daftar)`, `GET ${V}/{id} untuk ${contoh.length} versi`],
      ekspektasi: 'change = baru − lama; change_pct = change ÷ lama × 100; arah sesuai; stats & item_count = isi; daftar = detail',
      aktual: salah.slice(0, 8).join(' | ') + (salah.length > 8 ? ` | … (${salah.length} total)` : ''),
      lolos: salah.length === 0,
    });
    expect(contoh.length).toBeGreaterThan(0);
  });

  test('[Positif] RTA-04 versi "rollback" menunjuk versi asal yang berstatus di-rollback; nilai kembali ke nilai lama asal', async ({ request }) => {
    const h = await authHdr(request);
    const lengkap = await semuaVersi(request, h);
    const byId = new Map(lengkap.map((x) => [x.id, x]));
    const rb = lengkap.filter((x) => x.source === 'rollback');
    test.skip(!rb.length, 'Belum ada versi rollback');
    const salah: string[] = [];
    for (const v of rb) {
      const asal = byId.get(v.rollback_of_id);
      if (!asal) { salah.push(`#${v.id}: rollback_of_id ${v.rollback_of_id} tidak ditemukan`); continue; }
      if (asal.status !== 'rolled_back') salah.push(`#${v.id} membatalkan #${asal.id}, tapi #${asal.id} berstatus "${asal.status}"`);
    }
    // setiap versi rolled_back punya tepat satu versi rollback
    for (const a of lengkap.filter((x) => x.status === 'rolled_back')) {
      const n = rb.filter((x) => x.rollback_of_id === a.id).length;
      if (n !== 1) salah.push(`#${a.id} rolled_back punya ${n} versi rollback`);
    }
    // isi: nilai baru di versi rollback = nilai lama di versi asal (5 pasangan terbaru)
    for (const v of rb.slice(0, 5)) {
      const [dv, da] = [await detail(request, h, v.id), await detail(request, h, v.rollback_of_id)];
      const asal = new Map(da.items.map((it) => [kunciItem(it), it]));
      for (const it of dv.items) {
        const a = asal.get(kunciItem(it));
        if (!a) { salah.push(`#${v.id}: sel ${kunciItem(it)} tidak ada di versi asal #${v.rollback_of_id}`); continue; }
        if (angka(it.new_value) !== angka(a.old_value)) salah.push(`#${v.id}: nilai kembali ${it.new_value}, seharusnya nilai lama #${v.rollback_of_id} = ${a.old_value}`);
      }
    }
    console.log(`[INFO] RTA-04 ${rb.length} versi rollback diperiksa`);
    catatTemuan({
      id: 'RTA-T04',
      judul: 'Pasangan versi rollback ↔ versi asal di riwayat tarif tidak cocok',
      langkah: [LANGKAH_LOGIN, `GET ${V} (semua halaman)`, 'Cocokkan source=rollback dengan rollback_of_id', `GET ${V}/{id} versi rollback & asal`],
      ekspektasi: 'Versi asal berstatus rolled_back, tepat satu versi rollback, nilai kembali = nilai lama versi asal',
      aktual: salah.slice(0, 8).join(' | ') + (salah.length > 8 ? ` | … (${salah.length} total)` : ''),
      lolos: salah.length === 0,
    });
  });

  test('[Positif] RTA-05 hak rollback: versi terjadwal / sudah di-rollback TIDAK bisa di-rollback', async ({ request }) => {
    const h = await authHdr(request);
    const lengkap = await semuaVersi(request, h);
    const salah = lengkap.filter((x) => x.can_rollback && x.status !== 'applied').map((x) => `#${x.id} (${x.status}) can_rollback=true`);
    const rbBisa = lengkap.filter((x) => x.source === 'rollback' && x.can_rollback).map((x) => `#${x.id}`);
    console.log(`[INFO] RTA-05 ${lengkap.length} versi; applied & bisa rollback: ${lengkap.filter((x) => x.status === 'applied' && x.can_rollback).length}; versi rollback yang bisa di-rollback: ${rbBisa.join(', ') || '-'}`);
    catatTemuan({
      id: 'RTA-T05',
      judul: 'Versi tarif terjadwal / sudah di-rollback ditandai bisa di-rollback',
      langkah: [LANGKAH_LOGIN, `GET ${V} (semua halaman)`, 'Lihat can_rollback per status'],
      ekspektasi: 'can_rollback = true hanya untuk status applied',
      aktual: salah.slice(0, 10).join(', '),
      lolos: salah.length === 0,
    });
    catatTemuan({
      id: 'RTA-T05b',
      judul: 'Versi hasil rollback ditandai bisa di-rollback lagi ("membatalkan pembatalan")',
      langkah: [LANGKAH_LOGIN, `GET ${V}?source=rollback`, 'Lihat can_rollback'],
      ekspektasi: 'Versi source=rollback tidak bisa di-rollback (can_rollback=false) [perlu konfirmasi PM]',
      aktual: `can_rollback=true pada ${rbBisa.length} versi rollback: ${rbBisa.slice(0, 10).join(', ')}`,
      lolos: rbBisa.length === 0,
    });
  });

  test('[Edge] RTA-06 versi terjadwal yang sudah lewat waktunya seharusnya sudah diterapkan; tanda is_overdue sesuai', async ({ request }) => {
    const h = await authHdr(request);
    const j = await halaman(request, h, { status: 'scheduled' });
    expect(j.s).toBe(200);
    const sekarang = new Date(String(j.b?.time ?? '').replace(' ', 'T')).getTime() || Date.now();
    const jadwal = await semuaVersi(request, h, { status: 'scheduled' });
    test.skip(!jadwal.length, 'Tidak ada versi terjadwal');
    const telat: string[] = [];
    const tanda: string[] = [];
    for (const v of jadwal) {
      const t = new Date(String(v.effective_from).replace(' ', 'T')).getTime();
      const menit = Math.round((sekarang - t) / 60_000);
      if (menit > 15) telat.push(`#${v.id} ${v.summary} (berlaku ${v.effective_from}, telat ${menit >= 1440 ? Math.round(menit / 1440) + ' hari' : menit + ' menit'})`);
      if (!!v.is_overdue !== (menit > 0) && Math.abs(menit) > 2) tanda.push(`#${v.id} is_overdue=${v.is_overdue}, selisih ${menit} menit`);
    }
    console.log(`[INFO] RTA-06 ${jadwal.length} versi terjadwal; lewat waktu > 15 menit: ${telat.length}`);
    catatTemuan({
      id: 'RTA-T06',
      judul: 'Versi tarif terjadwal tidak diterapkan walaupun waktu berlakunya sudah lewat',
      langkah: [LANGKAH_LOGIN, `GET ${V}?status=scheduled`, 'Bandingkan effective_from dengan waktu server'],
      ekspektasi: 'Versi terjadwal otomatis diterapkan (status applied) begitu waktu berlaku tiba',
      aktual: `${telat.length} versi masih "scheduled": ${telat.slice(0, 5).join(' · ')}${telat.length > 5 ? ' · …' : ''}`,
      lolos: telat.length === 0,
    });
    catatTemuan({
      id: 'RTA-T06b',
      judul: 'Tanda is_overdue versi terjadwal tidak sesuai waktu berlaku',
      langkah: [LANGKAH_LOGIN, `GET ${V}?status=scheduled`],
      ekspektasi: 'is_overdue = true tepat bila effective_from sudah lewat',
      aktual: tanda.join(' | '),
      lolos: tanda.length === 0,
    });
  });
});

/* =========================== B. NEGATIF: TOKEN, ID, PARAMETER =========================== */
test.describe('Riwayat Tarif API — negatif', () => {
  test('[Negatif] RTA-10 tanpa token / token palsu: daftar, detail, rollback → 401', async ({ request }) => {
    const h = await authHdr(request);
    const id = (await halaman(request, h, { limit: 1 })).items[0]?.id ?? TIDAK_ADA;
    const salah: string[] = [];
    for (const [nama, hdr] of [['tanpa token', HDR_TANPA_TOKEN], ['token palsu', { ...HDR_TANPA_TOKEN, Authorization: 'Bearer palsu.qa.token' }]] as [string, Hdr][]) {
      const cek = [
        ['GET daftar', await panggil(request, 'GET', V, { headers: hdr, params: { page: 1, limit: 5 } })],
        ['GET detail', await panggil(request, 'GET', `${V}/${id}`, { headers: hdr })],
        // rollback memakai id yang TIDAK ADA → aman walaupun server lupa memeriksa token
        ['POST rollback', await panggil(request, 'POST', `${V}/${TIDAK_ADA}/rollback`, { headers: hdr })],
      ] as const;
      for (const [aksi, j] of cek) if (j.s !== 401) salah.push(`${nama} ${aksi} → ${j.s}`);
    }
    catatTemuan({
      id: 'RTA-T10',
      judul: 'Riwayat tarif bisa diakses tanpa login / dengan token palsu',
      langkah: ['Kirim tanpa header Authorization / dengan Bearer palsu', `GET ${V}`, `GET ${V}/${id}`, `POST ${V}/${TIDAK_ADA}/rollback`],
      ekspektasi: '401 untuk semua',
      aktual: salah.join(' | '),
      lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 2\d\d$/.test(x)), 'tidak ada yang lolos 2xx tanpa login').toEqual([]);
  });

  test('[Negatif] RTA-11 detail / rollback id tidak ada, huruf, minus → 404/422 rapi, bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const salah: string[] = [];
    for (const id of [String(TIDAK_ADA), 'abc', '-1', '0', '1.5']) {
      const d = await panggil(request, 'GET', `${V}/${id}`, { headers: h });
      if (d.s < 400 || d.s >= 500) salah.push(`GET detail "${id}" → ${d.s}`);
    }
    for (const id of [String(TIDAK_ADA), 'abc', '-1']) {
      const r = await panggil(request, 'POST', `${V}/${id}/rollback`, { headers: h });
      if (r.s < 400 || r.s >= 500) salah.push(`POST rollback "${id}" → ${r.s}`);
    }
    catatTemuan({
      id: 'RTA-T11',
      judul: 'Detail / rollback versi tarif dengan id tidak valid tidak ditolak rapi',
      langkah: [LANGKAH_LOGIN, `GET ${V}/{id} dan POST ${V}/{id}/rollback dengan id ${TIDAK_ADA}, abc, -1, 0, 1.5`],
      ekspektasi: '404 / 422 dengan pesan, bukan 200 atau 500',
      aktual: salah.join(' | '),
      lolos: salah.length === 0,
    });
    expect(salah.filter((x) => / → 5\d\d$/.test(x)), 'tidak ada 500').toEqual([]);
  });

  test('[Negatif] RTA-12 parameter halaman aneh (0, minus, huruf, limit 0/200/10.000, lewat halaman terakhir) → bukan 500', async ({ request }) => {
    const h = await authHdr(request);
    const total = Number((await halaman(request, h, { limit: 10 })).pg.total);
    const akhir = Math.ceil(total / 10);
    const salah: string[] = [];
    const diam: string[] = [];
    for (const p of [{ page: 0 }, { page: -1 }, { page: 'abc' }, { limit: 0 }, { limit: -5 }, { limit: 'x' }, { limit: 200 }, { limit: 10_000 }, { page: akhir + 1, limit: 10 }] as Record<string, string | number>[]) {
      const j = await panggil(request, 'GET', V, { headers: h, params: { page: 1, limit: 10, ...p } });
      const n = (j.b?.result?.items ?? []).length;
      const ket = `${JSON.stringify(p)} → ${j.s}, ${n} baris`;
      console.log(`[INFO] RTA-12 ${ket}`);
      if (j.s >= 500) salah.push(ket);
      // 200 tetapi kosong padahal ada data (selain "lewat halaman terakhir") = tampilan kosong tanpa penjelasan
      else if (j.s === 200 && n === 0 && total > 0 && !(Number(p.page) > akhir)) diam.push(ket);
    }
    catatTemuan({
      id: 'RTA-T12',
      judul: 'Parameter halaman tidak valid membuat server error (500)',
      langkah: [LANGKAH_LOGIN, `GET ${V} dengan page/limit tidak valid`],
      ekspektasi: '422 dengan pesan atau dinormalkan (mis. limit dibatasi 100)',
      aktual: salah.join(' | '),
      lolos: salah.length === 0,
    });
    catatTemuan({
      id: 'RTA-T12b',
      judul: 'Limit / halaman di luar batas mengembalikan daftar KOSONG (200) padahal ada data, tanpa pesan',
      langkah: [LANGKAH_LOGIN, `GET ${V}?page=1&limit=200 (dan nilai lain)`],
      ekspektasi: 'Ditolak 422 "maks 100" atau dibatasi ke 100 baris — bukan daftar kosong yang terlihat seperti "tidak ada riwayat"',
      aktual: diam.join(' | '),
      lolos: diam.length === 0,
    });
    expect(salah, 'tidak ada 500').toEqual([]);
  });
});

/* =========================== C. ATURAN ROLLBACK (mengubah sel uji, lalu dikembalikan) =========================== */
test.describe('Riwayat Tarif API — aturan rollback', () => {
  test.skip(!BOLEH_UBAH, 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

  test('[Negatif] RTA-20 versi hasil rollback tidak boleh di-rollback lagi ("membatalkan pembatalan")', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    try {
      const a = await simpan(request, h, 12345);
      expect(a.s, `simpan sel uji: ${a.b?.message}`).toBeLessThan(300);
      expect(a.baru.length, 'satu versi baru').toBe(1);
      const sebelumRb = await maxVersi(request, h);
      const rb = await panggil(request, 'POST', `${V}/${a.baru[0].id}/rollback`, { headers: h });
      expect(rb.s, `rollback versi uji: ${rb.b?.message}`).toBeLessThan(300);
      expect(await nilaiSel(request, h), 'sel kosong lagi').toBeNull();
      const vr = (await halaman(request, h, { limit: 10 })).items.find((x) => x.id > sebelumRb && x.source === 'rollback' && x.rollback_of_id === a.baru[0].id);
      expect(vr, 'versi rollback tercatat').toBeTruthy();
      const lagi = await panggil(request, 'POST', `${V}/${vr.id}/rollback`, { headers: h });
      const nilai = await nilaiSel(request, h);
      catatTemuan({
        id: 'RTA-T20',
        judul: 'Versi hasil rollback bisa di-rollback lagi — tarif yang sudah dibatalkan hidup kembali',
        langkah: [LANGKAH_LOGIN, `POST ${P} sel ${NAMA_SEL} = 12.345 → versi #${a.baru[0].id}`, `POST ${V}/${a.baru[0].id}/rollback → versi rollback #${vr.id}`, `POST ${V}/${vr.id}/rollback`],
        ekspektasi: 'Ditolak 4xx; sel tetap kosong',
        aktual: `${lagi.s} ${lagi.b?.message ?? ''}; sel sekarang ${nilai === null ? 'kosong' : 'Rp ' + nilai}`,
        lolos: lagi.s >= 400 && lagi.s < 500 && nilai === null,
      });
      expect(lagi.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'RTA-20'), 'sel uji kosong lagi').toBeNull();
    }
  });

  test('[Edge] RTA-21 rollback versi LAMA (A) saat sel sudah diubah lagi oleh versi B → ditolak, bukan diam-diam menimpa B [perlu konfirmasi]', async ({ request }) => {
    test.skip(!aman, alasan);
    const h = await authHdr(request);
    try {
      const a = await simpan(request, h, 12345);
      expect(a.s, `simpan A: ${a.b?.message}`).toBeLessThan(300);
      const b = await simpan(request, h, 23456);
      expect(b.s, `simpan B: ${b.b?.message}`).toBeLessThan(300);
      expect(await nilaiSel(request, h), 'sel = nilai B').toBe(23456);
      const [va, vb] = [a.baru[0], b.baru[0]];
      expect(va && vb, 'versi A & B tercatat').toBeTruthy();
      const daftarAB = (await halaman(request, h, { limit: 10 })).items;
      const bisaA = daftarAB.find((x) => x.id === va.id)?.can_rollback;
      const rb = await panggil(request, 'POST', `${V}/${va.id}/rollback`, { headers: h });
      const nilai = await nilaiSel(request, h);
      console.log(`[INFO] RTA-21 A=#${va.id} (can_rollback=${bisaA}), B=#${vb.id}; rollback A → ${rb.s}; sel sekarang ${nilai}`);
      catatTemuan({
        id: 'RTA-T21',
        judul: 'Rollback versi tarif lama diam-diam menimpa perubahan yang lebih baru',
        langkah: [LANGKAH_LOGIN, `Sel ${NAMA_SEL}: kosong → 12.345 (versi A #${va.id})`, `12.345 → 23.456 (versi B #${vb.id})`, `POST ${V}/${va.id}/rollback (versi A, yang lebih lama)`],
        ekspektasi: 'Ditolak 4xx ("ada perubahan lebih baru, rollback dulu versi terbaru") dan tombol rollback A tidak aktif; sel tetap Rp 23.456',
        aktual: `can_rollback A = ${bisaA}; rollback A → ${rb.s} ${rb.b?.message ?? ''}; sel sekarang ${nilai === null ? 'kosong' : 'Rp ' + nilai}`,
        lolos: rb.s >= 400 && rb.s < 500 && nilai === 23456,
      });
      expect(rb.s).toBeLessThan(500);
    } finally {
      expect(await bersihkan(request, h, 'RTA-21'), 'sel uji kosong lagi').toBeNull();
    }
  });
});
