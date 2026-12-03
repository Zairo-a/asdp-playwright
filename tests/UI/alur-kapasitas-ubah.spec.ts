import { test, expect, type Page } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { DATA, KeberangkatanListPage, DetailKeberangkatanPage } from './pages/kapasitas.pages';
import { TransferPage } from './pages/kuota.pages';

/**
 * ALUR BISNIS LINTAS MODUL — perubahan Alokasi menjalar ke Transfer Kuota (Phase 4 · butuh ALLOW_WRITE=1)
 * Keberangkatan uji (DATA) diberi override Mitra 2 + Korporasi 3 pada kelas uji → form Ajukan Transfer
 * (TIDAK diajukan) harus menampilkan sisa bebas yang sama → override dipulihkan ke jadwal di `finally`.
 * Sumber: TC-FCAP-AL-06-01, TC-FKM-04-01 (alokasi dipakai tiap channel), TC-FKM-08 (transfer dari sisa channel).
 * ID: FLOW-KAP-1x
 */

test.describe.configure({ mode: 'serial', retries: 0 });
test.skip(process.env.ALLOW_WRITE !== '1', 'Set ALLOW_WRITE=1 untuk menjalankan test yang mengubah data');

const TGL = new Date(`${DATA.tanggalUji}T00:00:00`);

async function bukaAlokasi(page: Page): Promise<DetailKeberangkatanPage> {
  const list = new KeberangkatanListPage(page);
  await list.gotoTanggal(DATA.tanggalUji);
  const d = await list.bukaDetail(DATA.jadwalA);
  await d.bukaTab('Alokasi');
  return d;
}
async function pulihkan(page: Page) {
  await (await bukaAlokasi(page)).pulihkanSemuaSubTab();
  const d = await bukaAlokasi(page);
  await expect(d.inputMitra(DATA.kelas)).toHaveValue('0');
  await expect(d.inputKorporasi(DATA.kelas)).toHaveValue('0');
}
async function sisaKelas(page: Page) {
  const t = new TransferPage(page);
  await t.goto();
  await t.bukaAjukan();
  await t.pilihKeberangkatan(TGL, /LMB-PGA/, new RegExp(DATA.jadwalA));
  const sisa = await t.sisaBebas();
  await t.tutup();
  const ambil = (g: string) => {
    const isi = sisa[g] ?? {};
    const k = Object.keys(isi).find((x) => x.toUpperCase().startsWith(DATA.kelas.toUpperCase()));
    return k === undefined ? undefined : (isi[k] ?? 0);
  };
  return { Retail: ambil('Retail'), Mitra: ambil('Mitra'), Korporasi: ambil('Korporasi') };
}

test('[Dampak] FLOW-KAP-10 simpan alokasi Mitra 2 + Korporasi 3 → Transfer Kuota: sisa bebas Mitra 2, Korporasi 3, Retail berkurang 5; dipulihkan', async ({ page }) => {
  await (await bukaAlokasi(page)).pulihkanSemuaSubTab(); // mulai dari kondisi bersih (tanpa override)
  const d = await bukaAlokasi(page); // muat ulang agar tabel alokasi penumpang tampil utuh
  const retailAwal = await d.nilai('Retail', DATA.kelas);
  test.skip(retailAwal < 5, `Retail ${DATA.kelas} kurang dari 5`);
  const sebelum = await sisaKelas(page);
  expect(sebelum, 'sisa bebas sebelum perubahan').toEqual({ Retail: retailAwal, Mitra: 0, Korporasi: 0 });
  try {
    const d2 = await bukaAlokasi(page);
    await d2.isiMitra(DATA.kelas, '2');
    await d2.isiKorporasi(DATA.kelas, '3');
    await d2.simpanAlokasi();
    await d2.expectToast('Alokasi berhasil disimpan');
    const sesudah = await sisaKelas(page);
    console.log(`[INFO] FLOW-KAP-10 sebelum ${JSON.stringify(sebelum)} → sesudah ${JSON.stringify(sesudah)}`);
    expect(sesudah, 'sisa bebas di Transfer mengikuti alokasi baru').toEqual({ Retail: retailAwal - 5, Mitra: 2, Korporasi: 3 });
  } finally {
    await pulihkan(page);
  }
  expect(await sisaKelas(page), 'setelah dipulihkan, sisa bebas kembali').toEqual(sebelum);
});
