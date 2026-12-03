import { test, expect, type APIRequestContext } from '@playwright/test';
import { authHdr, panggil, catatTemuan, HDR_TANPA_TOKEN, type Hdr } from './pages/api';

/**
 * TEST API — MANAJEMEN KAPASITAS › PENAMBAHAN KUOTA  (TAMBAHAN, dibuat 2 Des 2026)
 * Melengkapi test API lama tests/capacity-kuota / capacity-cek-kuota / capacity-bukti (daftar, paging, cek kuota, lampiran 401).
 * Endpoint dari kode halaman CMS (/capacity-quota-increase):
 *   daftar   GET  cms/capacity/quota-increase?status&date&schedule_id&page&per_page
 *   ajukan   POST cms/capacity/departures/{tanggal}/{jadwal}/quota-increase   (multipart: reason, attachment, lines[i][resource|ref|add_units])
 *   aksi     POST cms/capacity/quota-increase/action  { id, action: approve|reject, description }
 *   lampiran GET  cms/capacity/quota-increase/{id}/attachment
 *
 * TIDAK ADA pengajuan yang dibuat dan TIDAK ADA approve/reject pada pengajuan sungguhan:
 *  - alurnya persetujuan tanpa batal/hapus + maker-checker → pengajuan uji tidak bisa dibersihkan dengan satu akun
 *    (lihat juga Aturan Harga). Keputusan user 2 Des 2026: test tanpa membuat pengajuan.
 *  - KQA-03/07 hanya mengirim isi yang PASTI ditolak sebelum disimpan (kolom wajib kosong / keberangkatan tidak ada).
 *  - KQA-04 hanya memakai id yang tidak ada (999999999).
 * ID: KQA-01..07, temuan KQA-T…
 */

const Q = 'cms/capacity/quota-increase';
const UJI = 'cms/capacity/departures/2027-05-02/1'; // keberangkatan uji khusus (sama dengan test lama)
const LOGIN = 'Login API CMS (auth/login) → token Bearer';
const STATUS = ['pending', 'applied', 'failed', 'rejected'];

const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function daftar(request: APIRequestContext, h: Hdr, params: Record<string, string | number> = {}) {
  const j = await panggil(request, 'GET', Q, { headers: h, params: { page: 1, per_page: 100, ...params }, diam: true });
  return { ...j, rows: (j.b?.result?.rows ?? []) as any[], total: j.b?.result?.pagination?.total };
}

test.describe('Penambahan Kuota API — baca', () => {
  test('[Positif] KQA-01 data wajar: status sah; tambahan SUP = unit × SUP/unit; pengajuan untuk keberangkatan yang sudah lewat tidak boleh masih Menunggu', async ({ request }) => {
    const h = await authHdr(request);
    const { s, rows, total } = await daftar(request, h);
    expect(s).toBe(200);
    expect(rows.length, 'semua pengajuan muat di satu halaman').toBe(total);
    console.log(`[INFO] KQA-01 ${rows.length} pengajuan: ${rows.map((r) => `${r.code} ${r.status} ${r.departure?.key} oleh ${r.requested_by}`).join(' | ')}`);
    const salah: string[] = [];
    const basi: string[] = [];
    for (const r of rows) {
      if (!STATUS.includes(r.status)) salah.push(`${r.code}: status "${r.status}"`);
      if (!r.lines?.length) salah.push(`${r.code}: tanpa baris`);
      for (const l of r.lines ?? []) if (!(l.add_units > 0)) salah.push(`${r.code}: ${l.ref} tambah ${l.add_units} unit`);
      // SUP per golongan dari alokasi kendaraan keberangkatan itu
      const kend = (r.lines ?? []).filter((l: any) => l.resource === 'vehicle');
      if (kend.length) {
        const [tgl, jadwal] = String(r.departure?.key).split('|');
        const al = (await panggil(request, 'GET', `cms/capacity/departures/${tgl}/${jadwal}/allocations`, { headers: h, params: { resource: 'vehicle' }, diam: true })).b?.result;
        for (const l of kend) {
          const g = (al?.golongan ?? []).find((x: any) => x.code === l.ref);
          if (g && l.additional_sup !== l.add_units * g.sup_per_unit) salah.push(`${r.code}: ${l.ref} ${l.add_units} unit × ${g.sup_per_unit} SUP ≠ ${l.additional_sup}`);
        }
      }
      if (r.status === 'pending' && r.departure?.date && r.departure.date < hariIni()) basi.push(`${r.code} (keberangkatan ${r.departure.schedule_code} ${r.departure.date}, diajukan ${r.created_at} oleh ${r.requested_by})`);
    }
    catatTemuan({
      id: 'KQA-T01', judul: 'Data Penambahan Kuota tidak wajar (status / baris / hitungan SUP)',
      langkah: [LOGIN, `GET ${Q}?per_page=100`, 'GET cms/capacity/departures/{tgl}/{jadwal}/allocations?resource=vehicle (SUP per golongan)'],
      ekspektasi: 'Status pending/applied/failed/rejected; tiap baris tambah > 0; tambahan SUP = unit × SUP/unit', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
    catatTemuan({
      id: 'KQA-T02', judul: 'Pengajuan Penambahan Kuota untuk keberangkatan yang SUDAH LEWAT masih berstatus Menunggu (tidak kedaluwarsa otomatis)',
      langkah: [LOGIN, `GET ${Q}`, `Cari status pending dengan tanggal keberangkatan < hari ini (${hariIni()})`],
      ekspektasi: 'Otomatis kedaluwarsa / gagal setelah keberangkatan lewat — tidak bisa disetujui lagi', aktual: basi.join(' | '), lolos: basi.length === 0,
    });
  });

  test('[Positif] KQA-02 filter status & tanggal benar-benar menyaring', async ({ request }) => {
    const h = await authHdr(request);
    const semua = (await daftar(request, h)).rows;
    const salah: string[] = [];
    for (const st of STATUS) {
      const r = (await daftar(request, h, { status: st })).rows;
      const harap = semua.filter((x) => x.status === st).length;
      if (r.length !== harap || r.some((x) => x.status !== st)) salah.push(`status ${st}: ${r.length} (harusnya ${harap})`);
    }
    for (const tgl of [...new Set(semua.map((x) => x.departure?.date))].slice(0, 3)) {
      const r = (await daftar(request, h, { date: tgl })).rows;
      const harap = semua.filter((x) => x.departure?.date === tgl).length;
      if (r.length !== harap || r.some((x) => x.departure?.date !== tgl)) salah.push(`tanggal ${tgl}: ${r.length} (harusnya ${harap})`);
    }
    const kosong = (await daftar(request, h, { date: '2099-01-01' })).rows.length;
    if (kosong) salah.push(`tanggal 2099-01-01: ${kosong} baris`);
    console.log(`[INFO] KQA-02 ${salah.join('; ') || 'semua filter benar'}`);
    catatTemuan({
      id: 'KQA-T03', judul: 'Filter daftar Penambahan Kuota tidak menyaring dengan benar',
      langkah: [LOGIN, `GET ${Q}?status=… / date=…`], ekspektasi: 'Hanya baris yang sesuai; jumlah cocok', aktual: salah.join(' | '), lolos: salah.length === 0,
    });
  });

  test('[Negatif] KQA-03 ajukan kosong ke keberangkatan uji → 422 dengan 3 kolom wajib; tidak ada pengajuan baru', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).total;
    const r = await panggil(request, 'POST', `${UJI}/quota-increase`, { headers: h, data: {} });
    expect(r.s).toBe(422);
    expect(Object.keys(r.b?.errors ?? {}).sort()).toEqual(['attachment', 'lines', 'reason']);
    expect((await daftar(request, h)).total, 'tidak ada pengajuan baru').toBe(sebelum);
  });

  test('[Negatif] KQA-07 ajukan ke keberangkatan tidak ada / tanggal salah → 4xx sebelum memeriksa isi', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).total;
    const hasil: string[] = [];
    for (const u of ['cms/capacity/departures/2027-05-02/999999999/quota-increase', 'cms/capacity/departures/bukan-tanggal/1/quota-increase']) {
      const r = await panggil(request, 'POST', u, { headers: h, data: {} });
      hasil.push(`${u.split('departures/')[1]} → ${r.s} "${r.b?.message ?? ''}"`);
    }
    console.log(`[INFO] KQA-07 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → 5\d\d/.test(x)), 'tidak ada error server').toEqual([]);
    catatTemuan({
      id: 'KQA-T07', judul: 'Ajukan penambahan kuota ke keberangkatan yang tidak ada tidak dijawab 404 / pesan tidak jelas',
      langkah: [LOGIN, 'POST cms/capacity/departures/2027-05-02/999999999/quota-increase', 'POST cms/capacity/departures/bukan-tanggal/1/quota-increase'],
      ekspektasi: '404 "keberangkatan tidak ditemukan" (bukan validasi isi / kunci terjemahan mentah)', aktual: hasil.join(' | '),
      lolos: hasil.every((x) => / → 404 /.test(x) && !/messages\.\w+/.test(x)),
    });
    expect((await daftar(request, h)).total, 'tidak ada pengajuan baru').toBe(sebelum);
  });

  test('[Negatif] KQA-04 aksi pada pengajuan tidak ada / aksi ngawur / tanpa id → 4xx rapi; tidak ada yang berubah', async ({ request }) => {
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).rows.map((r) => `${r.id}:${r.status}`).join(',');
    const hasil: string[] = [];
    for (const [nama, data] of [
      ['approve id tidak ada', { id: 999999999, action: 'approve', description: 'QA automation - id tidak ada' }],
      ['reject id tidak ada', { id: 999999999, action: 'reject', description: 'QA automation - id tidak ada' }],
      ['aksi ngawur', { id: 999999999, action: 'hapus' }],
      ['id huruf', { id: 'abc', action: 'reject' }],
      ['tanpa id', { action: 'reject' }],
    ] as const) {
      const r = await panggil(request, 'POST', `${Q}/action`, { headers: h, data });
      hasil.push(`${nama} → ${r.s} "${r.b?.message ?? ''}"`);
    }
    console.log(`[INFO] KQA-04 ${hasil.join(' | ')}`);
    expect(hasil.filter((x) => / → (2|5)\d\d/.test(x)), 'tidak ada yang diterima / error server').toEqual([]);
    catatTemuan({
      id: 'KQA-T04', judul: 'Pesan galat aksi Penambahan Kuota berupa kunci terjemahan mentah',
      langkah: [LOGIN, `POST ${Q}/action dengan id tidak ada / aksi ngawur / tanpa id`], ekspektasi: 'Pesan yang bisa dibaca manusia', aktual: hasil.join(' | '),
      lolos: !hasil.some((x) => /messages\.\w+/.test(x)),
    });
    expect((await daftar(request, h)).rows.map((r) => `${r.id}:${r.status}`).join(','), 'status pengajuan tidak berubah').toBe(sebelum);
  });

  test('[Negatif] KQA-05 tanpa token / token palsu: ajukan & aksi → 401; tidak ada yang berubah', async ({ request }) => {
    const palsu = { ...HDR_TANPA_TOKEN, Authorization: 'Bearer abc.def.ghi' };
    const h = await authHdr(request);
    const sebelum = (await daftar(request, h)).rows.map((r) => `${r.id}:${r.status}`).join(',');
    const hasil: number[] = [];
    for (const hh of [HDR_TANPA_TOKEN, palsu]) {
      hasil.push((await panggil(request, 'POST', `${UJI}/quota-increase`, { headers: hh, data: {} })).s);
      hasil.push((await panggil(request, 'POST', `${Q}/action`, { headers: hh, data: { id: 999999999, action: 'reject', description: 'x' } })).s);
      hasil.push((await panggil(request, 'GET', `${UJI}/quota-increase/check`, { headers: hh })).s);
    }
    expect(hasil, 'semua ditolak 401').toEqual(Array(6).fill(401));
    expect((await daftar(request, h)).rows.map((r) => `${r.id}:${r.status}`).join(','), 'tidak ada yang berubah').toBe(sebelum);
  });

  test('[Positif/Negatif] KQA-06 lampiran pengajuan yang ada → terunduh, jenis file wajar; lampiran id tidak ada → 404', async ({ request }) => {
    const h = await authHdr(request);
    const ada = (await daftar(request, h)).rows.find((r) => r.has_attachment);
    const hasil: string[] = [];
    if (ada) {
      const r = await request.get(`${Q}/${ada.id}/attachment`, { headers: h });
      const jenis = r.headers()['content-type'] ?? '';
      const isi = await r.body();
      let url = '';
      if (/json/.test(jenis)) { try { url = JSON.stringify(JSON.parse(isi.toString())?.result ?? '').slice(0, 120); } catch { /* */ } }
      hasil.push(`${ada.code} → ${r.status()} ${jenis} ${isi.length} byte ${url}`);
      expect(r.status(), `lampiran ${ada.code}`).toBe(200);
      expect(/pdf|image|octet-stream|json/.test(jenis), `jenis file ${jenis}`).toBe(true);
    } else hasil.push('tidak ada pengajuan berlampiran');
    const tidak = await request.get(`${Q}/999999999/attachment`, { headers: h });
    hasil.push(`id tidak ada → ${tidak.status()}`);
    console.log(`[INFO] KQA-06 ${hasil.join(' | ')}`);
    expect(tidak.status(), 'lampiran id tidak ada').toBe(404);
  });

  test('[Negatif] KQA-08 pilihan Jadwal untuk form Ajukan (cms/option/schedule) seharusnya tersaring tanggal / rute', async ({ request }) => {
    const h = await authHdr(request);
    const semua = await panggil(request, 'GET', 'cms/option/schedule', { headers: h, diam: true });
    const pakaiTgl = await panggil(request, 'GET', 'cms/option/schedule', { headers: h, params: { date: '2027-05-02', route_id: 82 }, diam: true });
    const n = (b: any) => (Array.isArray(b?.result) ? b.result : b?.result?.rows ?? b?.result?.options ?? []).length;
    const a = n(semua.b), b = n(pakaiTgl.b);
    console.log(`[INFO] KQA-08 tanpa parameter ${semua.s}: ${a} jadwal | date=2027-05-02&route_id=82 ${pakaiTgl.s}: ${b} jadwal`);
    expect(semua.s).toBe(200);
    catatTemuan({
      id: 'KQA-T08',
      judul: 'Pilihan jadwal (cms/option/schedule) untuk Ajukan Penambahan Kuota tidak tersaring tanggal / rute — semua jadwal dikirim',
      langkah: [LOGIN, 'GET cms/option/schedule', 'GET cms/option/schedule?date=2027-05-02&route_id=82'],
      ekspektasi: 'Dengan tanggal / rute → hanya jadwal yang aktif pada tanggal & rute itu (jauh lebih sedikit)',
      aktual: `tanpa parameter ${a} jadwal; dengan tanggal & rute ${b} jadwal`,
      lolos: b > 0 && b < a,
    });
  });
});
