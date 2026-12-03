import { test, expect, type APIRequestContext, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { JenisKapalPage, acak } from './pages/master-lain.pages';
import { cekTemuan } from './pages/kapasitas.pages';

/**
 * JENIS KAPAL — UJI AKSI (butuh ALLOW_WRITE=1) — DISETUJUI USER 25 Nov 2026
 * Data uji: jenis kapal "QAJK…" (+ 1 kapal QA sementara untuk cek "dipakai"). SEMUA dihapus lagi.
 * ID: JK-1x/2x/3x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const X = acak(4);
const AW = 'QAJK';
const KODE = `${AW}${X}`;
const NAMA = `QA Jenis ${X}`;
const KAPAL = `QAKPJK${acak(3)}`; // acak: kode kapal yang dihapus tidak bisa dipakai lagi (soft delete)
const KAPAL_CONTOH = process.env.KP_KAPAL_WEB ?? 'QAWTAXI01';
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };
let ok = false;

async function barisJenis(request: APIRequestContext, cari: string): Promise<any[]> {
  const r = await request.fetch(`/api/proxy/cms/vessel-types?page=1&limit=100&search=${encodeURIComponent(cari)}`, { headers: H });
  const j: any = await r.json().catch(() => null);
  return j?.result?.content?.[0]?.rows ?? [];
}
const kodeOf = (x: any) => String(x.code ?? x.vessel_type_code ?? '');
async function bersihkan(playwright: any) {
  const u = test.info().project.use as any;
  const req: APIRequestContext = await playwright.request.newContext({ baseURL: u.baseURL, storageState: u.storageState });
  try {
    await req.fetch('/api/proxy/cms/vessels/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: [KAPAL] }) }).catch(() => {});
    const qa = (await barisJenis(req, AW)).filter((x) => kodeOf(x).startsWith(AW));
    if (qa.length) {
      const r = await req.fetch('/api/proxy/cms/vessel-types/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: qa.map((x) => x.id) }) });
      if (r.status() >= 400) console.log(`[INFO] hapus jenis QA via API: ${r.status()} ${(await r.text()).slice(0, 200)}`);
    }
    console.log(`[INFO] pembersihan jenis QA: ${qa.map(kodeOf).join(', ') || '-'}`);
    const sisa = (await barisJenis(req, AW)).filter((x) => kodeOf(x).startsWith(AW)).length;
    if (sisa) console.log(`[PERINGATAN] ${sisa} jenis kapal QA belum terhapus`);
  } finally { await req.dispose(); }
}
test.beforeAll(async ({ playwright }) => bersihkan(playwright));
test.afterAll(async ({ playwright }) => bersihkan(playwright));

async function idJenis(request: APIRequestContext, kode: string) {
  const r = await request.fetch(`/api/proxy/cms/vessel-types?page=1&limit=50&search=${kode}`, { headers: H });
  const j: any = await r.json().catch(() => null);
  const rows: any[] = j?.result?.content?.[0]?.rows ?? [];
  return rows.find((x) => (x.code ?? x.vessel_type_code) === kode)?.id;
}
async function diFormKapal(page: Page) {
  await page.goto('/vessels');
  await page.locator('main:not(:has(main))').getByRole('button', { name: 'Tambah', exact: true }).click();
  const cb = page.getByRole('combobox', { name: 'Jenis kapal' });
  await cb.click();
  await expect(page.getByRole('option').first()).toBeVisible();
  const o = (await page.getByRole('option').allInnerTexts()).map((x) => x.split(/\n/)[0].trim());
  await page.keyboard.press('Escape');
  return o;
}

test.describe('Jenis Kapal — negatif', () => {
  test('[Negatif] JK-10 Simpan form kosong → pesan wajib Kode & Nama; tidak tersimpan', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    const awal = await p.totalData();
    await p.bukaTambah();
    const h = await p.simpan();
    const pesan = await p.pesan();
    await p.tutup();
    expect(h).not.toMatch(/berhasil/i);
    expect(pesan.length, pesan.join(' / ')).toBeGreaterThanOrEqual(2);
    await p.goto();
    expect(await p.totalData()).toBe(awal);
  });

  test('[Edge] JK-11 kode huruf kecil & > 20 karakter, nama > 50 karakter → dinormalkan/dibatasi atau ditolak', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.kode.fill(`qajk_${X.toLowerCase()}_panjang_sekali_lebih`);
    await p.nama.fill(`QA${X}`.padEnd(60, 'Q'));
    const kode = await p.kode.inputValue();
    const nama = await p.nama.inputValue();
    const h = await p.simpan();
    const pesan = (await p.pesan()).join(' / ');
    await p.tutup().catch(() => {});
    console.log(`[INFO] JK-11 kode → "${kode}" (${kode.length}), nama → ${nama.length} karakter; hasil: ${h}`);
    // kalau ternyata tersimpan, pembersihan (awalan QAJK) akan menghapusnya
    await cekTemuan(page, {
      id: 'JK-T01',
      judul: 'Kode/nama jenis kapal melebihi batas (kode 20, nama 50) atau huruf kecil tetap tersimpan',
      langkah: ['Jenis Kapal → Tambah', `Kode "qajk_…_panjang_sekali_lebih" (${kode.length} karakter), Nama 60 karakter → Simpan`],
      ekspektasi: 'Kode huruf besar & maks 20, nama maks 50 (dibatasi saat mengetik atau ditolak)',
      aktual: `Kode tersisa "${kode}", nama ${nama.length} karakter; ${h}${pesan ? ` (${pesan})` : ''}`,
      cek: async () => {
        if (/berhasil/i.test(h)) { expect(kode.length).toBeLessThanOrEqual(20); expect(nama.length).toBeLessThanOrEqual(50); expect(kode).toBe(kode.toUpperCase()); }
      },
    });
  });
});

test.describe('Jenis Kapal — aksi', () => {
  test('[Positif] JK-20 Tambah jenis kapal QA (Aktif) → muncul: Aktif, Dipakai "—"', async ({ page }) => {
    const p = new JenisKapalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ kode: KODE, nama: NAMA, deskripsi: 'QA automation' });
    expect(await p.simpan()).toMatch(/berhasil/i);
    ok = true;
    await p.goto({ search: KODE });
    const r = p.barisTeks(KODE);
    await expect(r).toContainText(NAMA);
    await expect(r).toContainText('Aktif');
    await expect(r).toContainText('—');
  });

  test('[Negatif] JK-12 kode yang sudah dipakai → ditolak, tidak ada data ganda', async ({ page }) => {
    test.skip(!ok, 'JK-20 gagal');
    const p = new JenisKapalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ kode: KODE, nama: NAMA + ' dup' });
    expect(await p.simpan()).not.toMatch(/berhasil/i);
    await p.tutup().catch(() => {});
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE)).toHaveCount(1);
  });

  test('[Positif] JK-21 Ubah nama & deskripsi → tersimpan; kode tetap', async ({ page }) => {
    test.skip(!ok, 'JK-20 gagal');
    const p = new JenisKapalPage(page);
    await p.goto({ search: KODE });
    await p.menuBaris(KODE);
    await p.menu.getByRole('menuitem', { name: 'Ubah Data' }).click();
    await expect(p.kode).toHaveValue(KODE);
    await p.isi({ nama: NAMA + ' Edit', deskripsi: 'QA automation diubah' });
    expect(await p.simpan()).toMatch(/berhasil/i);
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE)).toContainText(NAMA + ' Edit');
    await expect(p.barisTeks(KODE)).toContainText('QA automation diubah');
  });

  test('[Dampak] JK-30 jenis Aktif ada di pilihan form Kapal; Nonaktifkan → hilang; Aktifkan → ada lagi', async ({ page }) => {
    test.skip(!ok, 'JK-20 gagal');
    const nama = NAMA + ' Edit';
    expect(await diFormKapal(page)).toContain(nama);
    const p = new JenisKapalPage(page);
    await p.goto({ search: KODE });
    expect((await p.aksiBaris(KODE, 'Nonaktifkan')).toast).toMatch(/berhasil|nonaktif/i);
    await p.goto({ search: KODE });
    await expect(p.barisTeks(KODE)).toContainText(/Nonaktif|Tidak Aktif/);
    expect(await diFormKapal(page)).not.toContain(nama);
    await p.goto({ search: KODE });
    expect((await p.aksiBaris(KODE, 'Aktifkan')).toast).toMatch(/berhasil|aktif/i);
    expect(await diFormKapal(page)).toContain(nama);
  });

  test('[Dampak] JK-31 jenis dipakai 1 kapal QA → kolom "Dipakai 1 kapal"; Hapus ditolak; kapal QA dihapus lagi', async ({ page }) => {
    test.skip(!ok, 'JK-20 gagal');
    const id = await idJenis(page.request, KODE);
    test.skip(!id, 'id jenis kapal QA tidak ditemukan dari API');
    const g = await page.request.fetch(`/api/proxy/cms/vessels/${encodeURIComponent(KAPAL_CONTOH)}`, { headers: H });
    const v: any = (await g.json().catch(() => null))?.result;
    test.skip(!v, `kapal contoh ${KAPAL_CONTOH} tidak ada`);
    const body = {
      vehicle_code: KAPAL, vessel_name: `QA AUTO KAPAL ${KAPAL}`, vessel_type_id: id, company_code: v.company_code,
      imo_number: null, grt: 100, manufacture_year: null, outlet_id: v.outlet_id, crew_count: 2, lifejacket_count: 50,
      skkp_number: 'QA-SKKP', skkp_max_persons: 50, skkp_expired_at: '2030-12-31', capacity_mode: 'pax', vehicle_capacity_sup: 10,
      seat_layout_id: null, class_quotas: (v.class_quotas ?? []).map((c: any) => ({ service_id: c.service_id, quota: 10 })),
      vehicle_classes: (v.vehicle_classes ?? []).slice(0, 1).map((c: any) => ({ code: c.code ?? c.vehicle_class_code, qty: 1 })), is_active: 0,
    };
    const r = await page.request.fetch('/api/proxy/cms/vessels', { method: 'POST', headers: H, data: JSON.stringify(body) });
    expect(r.status(), `buat kapal QA: ${(await r.text()).slice(0, 300)}`).toBeLessThan(400);
    try {
      const p = new JenisKapalPage(page);
      await p.goto({ search: KODE });
      await expect(p.barisTeks(KODE)).toContainText('1 kapal');
      const { dialog, toast } = await p.aksiBaris(KODE, 'Hapus Data');
      await p.goto({ search: KODE });
      const masih = await p.barisTeks(KODE).count();
      await cekTemuan(page, {
        id: 'JK-T02',
        judul: 'Jenis kapal yang masih dipakai kapal bisa dihapus',
        langkah: [`Kapal ${KAPAL} memakai jenis ${KODE}`, `Jenis Kapal → ${KODE} → Hapus Data → Hapus`],
        ekspektasi: 'Ditolak: jenis kapal masih dipakai',
        aktual: `Dialog "${dialog}"; toast "${toast}"; jenis ${masih ? 'masih ada' : 'TERHAPUS'}`,
        cek: async () => expect(masih).toBe(1),
      });
    } finally {
      await page.request.fetch('/api/proxy/cms/vessels/action', { method: 'POST', headers: H, data: JSON.stringify({ action: 'delete', ids: [KAPAL] }) });
    }
  });

  test('[Positif] JK-22 Hapus massal: jenis QA + 1 jenis QA kedua → Batal (tetap) → Hapus → keduanya hilang', async ({ page }) => {
    test.skip(!ok, 'JK-20 gagal');
    const p = new JenisKapalPage(page);
    await p.goto();
    await p.bukaTambah();
    await p.isi({ kode: `${AW}${X}B`, nama: `${NAMA} B` }); // kode hanya huruf besar & _
    expect(await p.simpan()).toMatch(/berhasil/i);
    const { toast } = await p.hapusMassal(`${AW}${X}`, 2);
    expect(toast).toMatch(/berhasil|dihapus/i);
  });
});
