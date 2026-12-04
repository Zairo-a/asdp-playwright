import { expect, test, type Locator } from '@playwright/test';
import { Narasi } from './narasi';
import type { MasterDataPage } from '../../UI/pages/master-data.pages';
import { bacaTeksFile } from '../../UI/pages/baca-file';

/**
 * MESIN VIDEO ALUR KE-2, KE-3, … (3 Des 2026)
 * Satu alur = daftar "babak" yang dijalankan berurutan dan direkam jadi satu video:
 *   kartu pembuka (daftar babak) → Babak 1 … Babak n (narasi + sorotan) → kartu penutup (✅ / ❌ per babak).
 * Babak yang gagal TIDAK menghentikan video: dicatat ❌, babak berikutnya tetap jalan, test gagal di akhir.
 * Setiap modul menyusun alurnya sendiri dari babak siap pakai di bawah ini + babak khusus modul (fungsi bebas).
 */
export type Babak = { judul: string; jalan: () => Promise<string | void> };

/** Nama file video untuk test ini (hasil/video/<nama>.webm) — dibaca simpanVideo(). */
export function namaVideo(nama: string) {
  test.info().annotations.push({ type: 'nama-video', description: nama });
}

/**
 * `opsi.lihatSaja` = alasan video ini HANYA MELIHAT (tidak menyimpan/mengubah data), mis.
 * "menjelajah data" atau "maker-checker: pengajuan tidak bisa dibatalkan akun yang sama".
 * Ditampilkan di kartu pembuka, sebagai pita di pojok video, dan sebagai lencana di dashboard.
 */
export async function rekamBabak(n: Narasi, judul: string, keterangan: string, babak: Babak[], opsi: { lihatSaja?: string } = {}) {
  // (peringatan "modul punya test gagal" dipasang Narasi sendiri: pita + baris di kartu pembuka)
  if (opsi.lihatSaja) {
    test.info().annotations.push({ type: 'video-lihat', description: opsi.lihatSaja });
    n.pita = [`👁 HANYA MELIHAT — ${opsi.lihatSaja}`, n.pita].filter(Boolean).join('\n');
  }
  await n.kartu(`Alur Positif · ${judul}`, [
    ...(opsi.lihatSaja ? [`👁 VIDEO HANYA MELIHAT — tidak ada data yang disimpan / diubah`, `Alasan: ${opsi.lihatSaja}`] : []),
    keterangan,
    babak.map((b, i) => `${i + 1} ${b.judul}`).join('  →  '),
  ], opsi.lihatSaja ? 6_000 : 4_500);
  const hasil: string[] = [];
  const gagal: string[] = [];
  for (const [i, b] of babak.entries()) {
    await n.bagian(b.judul.toUpperCase(), `Menu ${n.modul}`);
    try {
      const ket = await b.jalan();
      hasil.push(`✅ ${i + 1}. ${b.judul}${ket ? ` — ${ket}` : ''}`);
    } catch (e) {
      const pesan = String((e as Error).message ?? e).replace(/\u001b\[[0-9;]*m/g, '').split('\n').find((x) => x.trim()) ?? '';
      gagal.push(`${b.judul}: ${pesan}`);
      hasil.push(`❌ ${i + 1}. ${b.judul}`);
      await n.langkah(`❌ ${b.judul} — ${pesan.slice(0, 120)}`, 3_000).catch(() => {});
      await n.page.keyboard.press('Escape').catch(() => {});
    }
  }
  await n.kartu(`Selesai · ${judul}`, hasil, 5_500).catch(() => {});
  // nama babak yang gagal ditulis di baris PERTAMA pesan → selalu terbaca di dashboard (pesan dipotong 6 baris)
  if (gagal.length) throw new Error(`${gagal.length} dari ${babak.length} babak gagal:\n${gagal.map((g) => `- ${g.slice(0, 200)}`).join('\n')}`);
}

/* ------------------------------------------------------------------ */
/* BABAK SIAP PAKAI untuk halaman daftar standar (MasterDataPage)      */
/* ------------------------------------------------------------------ */

/** Ketik `kata` di kolom cari (huruf demi huruf agar terlihat di video) lalu tunggu hasilnya. */
export async function ketikCari(n: Narasi, p: MasterDataPage, kata: string) {
  await p.goto();
  await p.tungguData();
  await n.sorot(p.cari, 800);
  await p.denganDataBaru(async () => {
    await p.cari.click();
    await p.cari.pressSequentially(kata, { delay: 90 });
    await expect(p.page).toHaveURL(/search=/);
  }, (url) => /search=/.test(url));
  await n.jeda(800);
}

export const babakCari = (n: Narasi, p: MasterDataPage, kata: string, kolomCocok?: string): Babak => ({
  judul: `Cari "${kata}"`,
  async jalan() {
    await n.langkah(`Ketik "${kata}" di kolom cari`);
    await ketikCari(n, p, kata);
    await expect.poll(() => p.totalData(), { timeout: 15_000 }).toBeGreaterThan(0);
    if (kolomCocok) {
      const isi = await p.nilaiKolom(kolomCocok);
      expect(isi.every((x) => x.toLowerCase().includes(kata.toLowerCase())), `semua "${kolomCocok}" mengandung "${kata}"`).toBe(true);
    }
    const total = await p.totalData();
    await n.sorot(p.rows.first(), 1_500);
    await n.langkah(`✅ ${total} data cocok dengan "${kata}"`, 1_800);
    return `${total} data`;
  },
});

export const babakCariKosong = (n: Narasi, p: MasterDataPage, kata = 'ZZQATIDAKADA'): Babak => ({
  judul: 'Cari kata yang tidak ada',
  async jalan() {
    await n.langkah(`Ketik "${kata}" → seharusnya tidak ada data`);
    await ketikCari(n, p, kata);
    await expect.poll(() => p.totalData(), { timeout: 15_000 }).toBe(0);
    await n.sorot(p.ringkasan, 1_200);
    await n.langkah('✅ 0 data — tabel kosong dengan rapi', 1_800);
  },
});

/** Filter Aktif / Nonaktif dari tombol Filter → semua baris kolom `kolom` sesuai. */
/** `boleh` = label status lain yang termasuk `pilihan`, mis. Kapal: "SKKP Kedaluwarsa" tetap kapal Aktif. */
export const babakFilterStatus = (n: Narasi, p: MasterDataPage, pilihan: 'Aktif' | 'Nonaktif', kolom = 'Status', boleh: string[] = []): Babak => ({
  judul: `Filter status ${pilihan}`,
  async jalan() {
    await p.goto();
    await p.tungguData();
    await n.langkah(`Klik "Filter" → centang "${pilihan}"`);
    await p.btnFilter.click();
    await expect(p.popover).toBeVisible();
    await n.sorot(p.popover, 1_200);
    await p.denganDataBaru(async () => { await p.popover.getByRole('checkbox', { name: pilihan, exact: true }).click(); });
    await p.page.keyboard.press('Escape');
    await p.tungguData();
    const total = await p.totalData();
    if (total > 0) {
      await expect.poll(async () => (await p.nilaiKolom(kolom)).every((s) => s === pilihan || boleh.includes(s)), { timeout: 10_000 }).toBe(true);
      await n.sorot(p.tabel, 1_500);
    } else await n.sorot(p.ringkasan, 1_200);
    await n.langkah(`✅ ${total} data — semua berstatus ${pilihan}`, 1_800);
    return `${total} data ${pilihan}`;
  },
});

/**
 * Filter centang lain di popover Filter (mis. Perusahaan, Kategori, Tipe).
 * Bila `labelCari` diisi, sebagian nama opsi diketik di kolom cari popover; lalu centang `opsi`; kolom `kolom` harus cocok.
 */
export const babakFilterCentang = (
  n: Narasi, p: MasterDataPage,
  o: { opsi: string | (() => Promise<string>); kolom: string; labelCari?: string; judul?: string; cocok?: (sel: string, opsi: string) => boolean },
): Babak => ({
  judul: o.judul ?? `Filter ${o.kolom}`,
  async jalan() {
    await p.goto();
    await p.tungguData();
    const opsi = typeof o.opsi === 'string' ? o.opsi : await o.opsi();
    await n.langkah(`Klik "Filter" → ${o.kolom} "${opsi}"`);
    await p.btnFilter.click();
    await expect(p.popover).toBeVisible();
    if (o.labelCari) await p.popover.getByRole('textbox', { name: o.labelCari }).pressSequentially(opsi.replace(/^PT\.? /, '').slice(0, 8), { delay: 80 });
    const cb = p.popover.getByRole('checkbox', { name: opsi, exact: true });
    await n.sorot(cb, 1_200);
    await p.denganDataBaru(async () => { await cb.click(); });
    await p.page.keyboard.press('Escape');
    await p.tungguData();
    const cocok = o.cocok ?? ((s: string, x: string) => s === x);
    await expect.poll(async () => (await p.nilaiKolom(o.kolom)).every((s) => cocok(s, opsi)), { timeout: 10_000 }).toBe(true);
    const total = await p.totalData();
    await n.sorot(p.tabel, 1_500);
    await n.langkah(`✅ ${total} data — semua ${o.kolom} = "${opsi}"`, 1_800);
    return `${total} data`;
  },
});

/** Klik header kolom 2x: urut naik lalu turun. */
export const babakSort = (n: Narasi, p: MasterDataPage, kolom: string, banding: 'teks' | 'angka' = 'teks'): Babak => ({
  judul: `Urutkan ${kolom}`,
  async jalan() {
    await p.goto();
    await p.tungguData();
    const kepala = p.tabel.locator('thead').getByRole('button', { name: kolom, exact: true });
    await n.langkah(`Klik judul kolom "${kolom}" → urut naik`);
    await n.sorot(kepala, 800);
    const naik = await p.sortBy(kolom);
    await n.sorot(p.tabel, 1_500);
    await n.langkah(`Klik "${kolom}" sekali lagi → urut turun`);
    const turun = await p.sortBy(kolom);
    await n.sorot(p.tabel, 1_500);
    const angka = (s: string) => Number(s.replace(/[^\d,-]/g, '').replace(',', '.'));
    if (banding === 'angka') {
      expect(angka(naik[0]), 'urut naik').toBeLessThanOrEqual(angka(naik[naik.length - 1]));
      expect(angka(turun[0]), 'urut turun').toBeGreaterThanOrEqual(angka(turun[turun.length - 1]));
    } else expect(naik[0], 'klik kedua mengubah urutan').not.toBe(turun[0]);
    await n.langkah(`✅ "${kolom}": ${naik[0]} … ↔ ${turun[0]} …`, 1_800);
  },
});

/** Limit 25 → kembali Limit 10 → pindah ke halaman berikutnya (11-20). */
export const babakHalaman = (n: Narasi, p: MasterDataPage, limit: 25 | 50 = 25): Babak => ({
  judul: `Limit ${limit} & pindah halaman`,
  async jalan() {
    await p.goto();
    await p.tungguData();
    const total = await p.totalData();
    await n.langkah(`Total ${total} data · ubah "Limit 10" → "Limit ${limit}"`);
    await n.sorot(p.btnLimit, 800);
    await p.setLimit(limit);
    await expect(p.ringkasan).toHaveText(new RegExp(`Menampilkan 1-${Math.min(limit, total)} dari ${total} data`));
    await n.sorot(p.ringkasan, 1_500);
    await p.setLimit(10);
    if (total <= 10) { await n.langkah(`(hanya ${total} data — tidak ada halaman 2)`, 1_500); return; }
    await n.langkah('Klik "Berikutnya" → halaman 2');
    await n.sorot(p.btnBerikutnya, 800);
    await p.denganDataBaru(async () => { await p.btnBerikutnya.click(); });
    await expect(p.ringkasan).toHaveText(new RegExp(`Menampilkan 11-${Math.min(20, total)} dari ${total} data`));
    await n.sorot(p.ringkasan, 1_500);
    await n.langkah(`✅ Halaman 2: data 11-${Math.min(20, total)} dari ${total}`, 1_800);
  },
});

/** Menu Tampilan: sembunyikan kolom → hilang; tampilkan lagi → muncul. */
export const babakKolom = (n: Narasi, p: MasterDataPage, kolom: string): Babak => ({
  judul: `Sembunyikan & tampilkan kolom ${kolom}`,
  async jalan() {
    await p.goto();
    await p.tungguData();
    await n.langkah(`Klik "Tampilan" → hilangkan centang "${kolom}"`);
    await n.sorot(p.btnTampilan, 800);
    await p.btnTampilan.click();
    await n.sorot(p.menu, 1_200);
    await p.menu.getByRole('menuitemcheckbox', { name: kolom, exact: true }).click();
    await p.page.keyboard.press('Escape');
    await expect.poll(() => p.header()).not.toContain(kolom);
    await n.sorot(p.tabel.locator('thead'), 1_500);
    await n.langkah(`✅ Kolom "${kolom}" hilang · tampilkan lagi`);
    await p.toggleKolom(kolom);
    await expect.poll(() => p.header()).toContain(kolom);
    await n.sorot(p.tabel.locator('thead'), 1_200);
    await n.langkah(`✅ Kolom "${kolom}" muncul kembali`, 1_500);
  },
});

/** Export Ke Excel (dari hasil cari `kata`, kosong = semua) → file terunduh & berisi `harap`. */
export const babakExport = (n: Narasi, p: MasterDataPage, kata: string, harap = kata): Babak => ({
  judul: 'Export ke Excel',
  async jalan() {
    await p.goto(kata ? { search: kata } : {});
    await p.tungguData();
    await n.langkah(`${kata ? `Hasil cari "${kata}"` : 'Halaman daftar'} → klik "Export Ke Excel"`);
    await n.sorot(p.btnExport, 1_000);
    const dl = await p.exportExcel();
    const isi = bacaTeksFile((await dl.path())!);
    expect(isi, `file export berisi "${harap}"`).toContain(harap);
    await n.langkah(`✅ File "${dl.suggestedFilename()}" terunduh & berisi "${harap}"`, 2_200);
    return dl.suggestedFilename();
  },
});

/** Buka menu ⋯ pada baris `kode` (kolom kode persis) → tunjukkan pilihan aksinya (tidak diklik). */
export const babakMenuBaris = (n: Narasi, p: MasterDataPage, kode: string, harap: (string | RegExp)[]): Babak => ({
  judul: `Menu aksi baris ${kode}`,
  async jalan() {
    await p.goto({ search: kode });
    await p.tungguData();
    await n.sorot(p.baris(kode), 1_000);
    await n.langkah('Klik tombol ⋯ di baris → lihat pilihan aksi');
    const m = await p.bukaMenu(kode);
    await n.sorot(m, 2_200);
    const item = (await m.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    await p.page.keyboard.press('Escape');
    for (const h of harap) expect(item.some((x) => (typeof h === 'string' ? x === h : h.test(x))), `menu berisi ${h}`).toBe(true);
    await n.langkah(`✅ Pilihan: ${item.join(' · ')}`, 1_800);
    return item.join(' · ');
  },
});

/**
 * Nonaktifkan baris `kode` (konfirmasi bila ada) → status Nonaktif → `cekNonaktif` (dampak) →
 * Aktifkan lagi → Aktif → `cekAktif` (dampak).
 */
export const babakNonaktifAktif = (
  n: Narasi, p: MasterDataPage, kodeAtauFungsi: string | (() => string), cekNonaktif?: () => Promise<string>, cekAktif?: () => Promise<string>,
): Babak => ({
  judul: 'Nonaktifkan → aktifkan lagi',
  async jalan() {
    // kode boleh fungsi: untuk data yang kodenya baru diketahui setelah dibuat (kode otomatis)
    const kode = typeof kodeAtauFungsi === 'function' ? kodeAtauFungsi() : kodeAtauFungsi;
    const ket: string[] = [];
    for (const aktif of [false, true]) {
      await p.goto({ search: kode });
      await p.tungguData();
      await n.sorot(p.baris(kode), 1_000);
      const kata = aktif ? 'Aktifkan' : 'Nonaktifkan';
      await n.langkah(`Menu ⋯ → "${kata}" → konfirmasi`);
      await p.aksi(kode, kata);
      if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
        await n.sorot(p.konfirmasi, 1_800);
        await p.konfirmasiKlik(new RegExp('^(' + kata + '|Ya.*)$'));
      }
      await sorotToast(n, p);
      await p.goto({ search: kode });
      await p.tungguData();
      if (aktif) await expect(p.baris(kode)).not.toContainText(/Nonaktif|Tidak Aktif/);
      else await expect(p.baris(kode)).toContainText(/Nonaktif|Tidak Aktif/);
      await n.sorot(p.baris(kode), 1_500);
      await n.langkah(`✅ ${kode} sekarang ${aktif ? 'Aktif' : 'Nonaktif'}`, 1_500);
      if (!aktif && cekNonaktif) ket.push(await cekNonaktif());
      if (aktif && cekAktif) ket.push(await cekAktif());
    }
    return ket.join(' · ');
  },
});

/** Tunggu toast berhasil lalu sorot (untuk babak khusus modul). */
export async function sorotToast(n: Narasi, p: MasterDataPage, pola: RegExp = /berhasil/i) {
  const t = p.toast.filter({ hasText: pola }).first();
  await expect(t).toBeVisible({ timeout: 15_000 });
  await n.sorot(t, 1_400);
}

/** Sorot elemen bila ada, tanpa gagal bila tidak ada. */
export async function sorotBilaAda(n: Narasi, l: Locator, lama = 1_500) {
  if (await l.first().isVisible().catch(() => false)) await n.sorot(l, lama);
}

/**
 * Hapus massal lewat toolbar, dengan narasi: cari `kata` (harus `jumlah` baris) → "Pilih semua" → "Hapus (n)"
 * → konfirmasi → BATAL (data tetap) → ulangi → HAPUS → 0 data.
 */
export const babakHapusMassal = (n: Narasi, p: MasterDataPage, kata: string, jumlah: number): Babak => ({
  judul: `Hapus massal ${jumlah} data (batal dulu, lalu hapus)`,
  async jalan() {
    const pilih = async () => {
      await p.goto({ search: kata });
      await expect.poll(() => p.totalData(), { timeout: 20_000 }).toBe(jumlah);
      await n.sorot(p.tabel, 1_200);
      await n.langkah(`Centang "Pilih semua" → tombol "Hapus (${jumlah})"`);
      await p.tabel.getByRole('checkbox', { name: 'Pilih semua' }).check();
      await expect(p.btnHapusMassal).toHaveText(`Hapus (${jumlah})`);
      await n.sorot(p.btnHapusMassal, 1_000);
      await p.btnHapusMassal.click();
      await expect(p.konfirmasi).toBeVisible();
      await n.sorot(p.konfirmasi, 1_800);
    };
    await pilih();
    await n.langkah('Klik "Batal" dulu → data harus tetap ada');
    await p.konfirmasiKlik(/^(Batal|Kembali|Tidak)$/);
    await p.goto({ search: kata });
    await expect.poll(() => p.totalData()).toBe(jumlah);
    await n.langkah(`✅ Batal → ${jumlah} data masih ada`, 1_500);
    await pilih();
    await n.langkah('Sekarang klik "Hapus"');
    await p.konfirmasi.getByRole('button', { name: /^(Hapus|Ya.*)/ }).last().click();
    await sorotToast(n, p, /berhasil|dihapus/i);
    await p.goto({ search: kata });
    await expect.poll(() => p.totalData(), { timeout: 20_000 }).toBe(0);
    await n.sorot(p.ringkasan, 1_200);
    await n.langkah(`✅ ${jumlah} data terhapus sekaligus`, 1_800);
  },
});
