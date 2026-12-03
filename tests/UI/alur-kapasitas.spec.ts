import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { DATA, KeberangkatanListPage, DetailKeberangkatanPage, cekTemuan } from './pages/kapasitas.pages';
import { TransferPage } from './pages/kuota.pages';

/**
 * ALUR BISNIS LINTAS MODUL — KAPASITAS (Phase 4 · READ-ONLY, tidak ada data diubah)
 * Satu keberangkatan uji (DATA: rute LMB-PGA, tanggal uji, jadwal A, kelas uji) diikuti sepanjang rantai:
 *   Kapal (kapasitas fisik) → Jadwal/Keberangkatan (% kapasitas operasional → kuota)
 *   → Alokasi (Retail/Mitra/Korporasi per kelas) → Transfer Kuota (sisa bebas per kelompok)
 * Angka di setiap modul harus konsisten satu sama lain. Sumber: TC-FCAP-08-01 (kuota = fisik × %),
 * TC-FCAP-AL-06-01 (Retail = kuota − Mitra − Korporasi), TC-FKM-08 (transfer memakai sisa bebas channel).
 * ID: FLOW-KAP-0x
 */

test.describe.configure({ mode: 'serial' });

type Rantai = { kuotaList: number; persen: number; fisik: number; kuotaKelas: number; jumlahKuotaKelas: number; retail: number; mitra: number; korp: number };
const r: Partial<Rantai> = {};
const TGL = new Date(`${DATA.tanggalUji}T00:00:00`);

async function bukaDetail(page: import('@playwright/test').Page): Promise<DetailKeberangkatanPage> {
  const list = new KeberangkatanListPage(page);
  await list.gotoTanggal(DATA.tanggalUji);
  r.kuotaList = await list.kuota(DATA.jadwalA);
  return list.bukaDetail(DATA.jadwalA);
}

test('[Positif] FLOW-KAP-01 daftar Keberangkatan → detail: kuota di daftar = jumlah kuota semua kelas di tab Alokasi', async ({ page }) => {
  const d = await bukaDetail(page);
  await d.bukaTab('Alokasi');
  r.jumlahKuotaKelas = await d.jumlahKuotaKelas();
  r.kuotaKelas = await d.kuotaKelas(DATA.kelas);
  r.retail = await d.nilai('Retail', DATA.kelas);
  r.mitra = await d.nilai('Mitra', DATA.kelas);
  r.korp = await d.nilai('Korporasi', DATA.kelas);
  console.log(`[INFO] FLOW-KAP-01 ${DATA.jadwalA} ${DATA.tanggalUji}: ${JSON.stringify(r)}`);
  expect(r.kuotaList, 'kuota di daftar Keberangkatan').toBe(r.jumlahKuotaKelas);
});

test('[Positif] FLOW-KAP-02 Alokasi: Retail + Mitra + Korporasi = kuota kelas (FCAP-AL-06-01)', async () => {
  test.skip(r.kuotaKelas === undefined, 'FLOW-KAP-01 gagal');
  expect(r.retail! + r.mitra! + r.korp!, `kelas ${DATA.kelas}: Retail ${r.retail} + Mitra ${r.mitra} + Korporasi ${r.korp}`).toBe(r.kuotaKelas);
});

test('[Positif] FLOW-KAP-03 Kapal → Kapasitas Operasional: total kuota = kapasitas fisik × % operasional (FCAP-08-01)', async ({ page }) => {
  const d = await bukaDetail(page);
  await d.bukaTab('Kapasitas Operasional');
  const rumus = await d.rumusFisik();
  r.fisik = Math.min(rumus.skkp - rumus.abk, rumus.pelampung);
  r.persen = await d.persenKapasitas();
  const harapBawah = Math.floor((r.fisik * r.persen) / 100);
  const harapBulat = Math.round((r.fisik * r.persen) / 100);
  console.log(`[INFO] FLOW-KAP-03 fisik min(SKKP ${rumus.skkp} − ABK ${rumus.abk}, pelampung ${rumus.pelampung}) = ${r.fisik}; ${r.persen}% → ${harapBawah} (bawah) / ${harapBulat} (bulat); kuota ${r.kuotaList}`);
  expect([harapBawah, harapBulat], `kuota ${r.kuotaList} harus = fisik ${r.fisik} × ${r.persen}%`).toContain(r.kuotaList);
  await cekTemuan(page, {
    id: 'FLOW-T01',
    judul: 'Aturan pembulatan kuota (fisik × %) tidak dibulatkan ke bawah [perlu konfirmasi]',
    langkah: [`Keberangkatan ${DATA.jadwalA} ${DATA.tanggalUji} → Kapasitas Operasional`, 'Bandingkan kuota dengan fisik × %'],
    ekspektasi: `Kuota = bulat ke bawah (${harapBawah}) agar tidak melebihi kapasitas fisik`,
    aktual: `Kuota ${r.kuotaList}`,
    cek: async () => expect(r.kuotaList).toBe(harapBawah),
  });
});

test('[Positif] FLOW-KAP-04 Alokasi → Transfer Kuota: "Sisa bebas" Retail/Mitra/Korporasi = alokasi keberangkatan (belum ada penjualan)', async ({ page }) => {
  test.skip(r.retail === undefined, 'FLOW-KAP-01 gagal');
  const t = new TransferPage(page);
  await t.goto();
  await t.bukaAjukan();
  await t.pilihKeberangkatan(TGL, /LMB-PGA/, new RegExp(DATA.jadwalA));
  const sisa = await t.sisaBebas();
  await t.tutup();
  console.log(`[INFO] FLOW-KAP-04 sisa bebas: ${JSON.stringify(sisa)}`);
  const ambil = (kelompok: string) => {
    const isi = sisa[kelompok] ?? {};
    const k = Object.keys(isi).find((x) => x.toUpperCase().startsWith(DATA.kelas.toUpperCase()));
    // "–" (null) = kelompok tanpa alokasi untuk kelas itu → setara 0
    return k === undefined ? undefined : (isi[k] ?? 0);
  };
  expect.soft(ambil('Retail'), `sisa bebas Retail ${DATA.kelas}`).toBe(r.retail);
  expect.soft(ambil('Mitra'), `sisa bebas Mitra ${DATA.kelas}`).toBe(r.mitra);
  expect.soft(ambil('Korporasi'), `sisa bebas Korporasi ${DATA.kelas}`).toBe(r.korp);
});
