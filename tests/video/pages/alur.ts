import { expect, type Locator } from '@playwright/test';
import { Narasi, tunjukkanOpsi } from './narasi';
import { KapalPage } from '../../UI/pages/kapal.pages';
import type { MasterDataPage } from '../../UI/pages/master-data.pages';

/**
 * KERANGKA VIDEO ALUR POSITIF (dipakai semua modul) — 29 Nov 2026
 * Urutan tetap: kartu pembuka → 1 TAMBAH → 2 DAMPAK → 3 UBAH → 4 DAMPAK → 5 HAPUS → 6 DAMPAK → kartu penutup.
 * Setiap modul cukup mengisi fungsi tambah / ubah / hapus / dampak.
 */
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export type Tahap = 'tambah' | 'ubah' | 'hapus';

export interface AlurModul {
  judul: string; // mis. "Jenis Kapal"
  mulai: string; // path halaman modul, mis. "/vessel-types"
  dampakSingkat: string; // mis. "form Kapal"
  tambah(): Promise<void>;
  ubah(): Promise<void>;
  hapus(): Promise<void>;
  /** Tunjukkan dampak di modul lain; kembalikan baris ringkasan (mis. "Dampak tambah ke Kapal ✅"). */
  dampak(t: Tahap): Promise<string[]>;
  /** Label bagian bila bukan "Tambah/Ubah/Hapus" (mis. Tarif Dasar: Isi / Ubah / Rollback). */
  label?: Partial<Record<Tahap, string>>;
  /** Keterangan data di kartu pembuka (default: data uji dihapus di akhir). */
  catatan?: string;
}

const JUDUL_DAMPAK: Record<Tahap, string> = { tambah: 'DAMPAK KE MODUL LAIN', ubah: 'DAMPAK PERUBAHAN', hapus: 'DAMPAK PENGHAPUSAN' };

export async function rekamAlur(n: Narasi, m: AlurModul) {
  const hasil: string[] = [];
  await n.page.goto(m.mulai);
  const lb = { tambah: m.label?.tambah ?? 'Tambah', ubah: m.label?.ubah ?? 'Ubah', hapus: m.label?.hapus ?? 'Hapus' };
  await n.kartu(`Alur Positif · ${m.judul}`, [
    m.catatan ?? 'CMS ASDP (dev) · data uji QA, dihapus di akhir video',
    `1 ${lb.tambah}  →  2 Dampak (${m.dampakSingkat})  →  3 ${lb.ubah}  →  4 Dampak  →  5 ${lb.hapus}  →  6 Dampak`,
  ]);
  for (const [t, aksi] of [
    ['tambah', m.tambah],
    ['ubah', m.ubah],
    ['hapus', m.hapus],
  ] as const) {
    const label = m.label?.[t] ? m.label[t]!.toUpperCase() : `${lb[t].toUpperCase()} DATA`;
    await n.bagian(label, `Menu ${m.judul}`);
    await aksi.call(m);
    hasil.push(`${lb[t]} ✅`);
    await n.bagian(JUDUL_DAMPAK[t], `Cek ${m.dampakSingkat}`);
    hasil.push(...(await m.dampak(t)));
  }
  await n.kartu(`Selesai · ${m.judul}`, hasil, 5_000);
  return hasil;
}

/** Klik tombol simpan di form; kalau muncul konfirmasi → sorot & setujui; tunggu toast `pola` & sorot. */
export async function simpanForm(n: Narasi, p: MasterDataPage, tombol = 'Simpan', pola: RegExp = /berhasil/i) {
  await n.langkah(`Klik "${tombol}"`, 800);
  await p.form.getByRole('button', { name: tombol, exact: true }).click();
  if (await p.konfirmasi.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
    await n.sorot(p.konfirmasi, 1_800);
    await p.konfirmasi.getByRole('button', { name: /^(Simpan|Ya.*|Lanjutkan)$/ }).last().click();
  }
  return tungguToast(n, p, pola);
}

export async function tungguToast(n: Narasi, p: MasterDataPage, pola: RegExp = /berhasil/i) {
  const t = p.toast.filter({ hasText: pola }).first();
  await expect(t).toBeVisible({ timeout: 15_000 });
  // baca teks DULU (toast bisa hilang selama disorot) & beri batas waktu agar tidak menunggu tanpa akhir
  const teks = (await t.innerText({ timeout: 3_000 }).catch(() => String(pola))).replace(/\s+/g, ' ').trim();
  await n.sorot(t, 1_600);
  return teks;
}

/** Buka menu ⋯ pada `baris`, sorot menunya, lalu klik `item`. */
export async function menuBaris(n: Narasi, p: MasterDataPage, baris: Locator, item: string | RegExp) {
  await n.sorot(baris, 1_000);
  await n.langkah(`Menu ⋯ → "${typeof item === 'string' ? item : item.source.replace(/[\^$]/g, '')}"`, 600);
  await expect(async () => {
    if (!(await p.menu.isVisible())) await baris.first().getByRole('button', { name: 'Buka menu' }).click();
    await expect(p.menu).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await n.sorot(p.menu, 1_000);
  await p.menu.getByRole('menuitem', typeof item === 'string' ? { name: item, exact: true } : { name: item }).click();
}

/** Konfirmasi hapus: sorot dialog → klik tombol Hapus → tunggu toast. */
export async function konfirmasiHapus(n: Narasi, p: MasterDataPage, pola: RegExp = /berhasil|dihapus/i) {
  await expect(p.konfirmasi).toBeVisible();
  await n.sorot(p.konfirmasi, 2_000);
  await p.konfirmasi.getByRole('button', { name: /^(Hapus|Hapus Data|Ya.*)$/ }).last().click();
  return tungguToast(n, p, pola);
}

/**
 * Buka form Tambah Kapal (TIDAK disimpan), tunjukkan pilihan `label` saat diketik `nama`.
 * `harap` = seharusnya ada (true) / tidak ada (false). Mengembalikan baris ringkasan.
 */
export async function cekDiFormKapal(n: Narasi, label: string, nama: string, harap: boolean, tahap: Tahap) {
  const k = new KapalPage(n.page);
  await n.langkah('Buka menu Kapal → Tambah (form hanya dibuka, tidak disimpan)');
  await k.goto();
  await k.bukaTambah();
  await n.langkah(`Buka pilihan "${label}"${nama ? `, cari "${nama}"` : ''}`, 800);
  const cb = k.form.getByRole('combobox', { name: label, exact: true });
  const ada = await tunjukkanOpsi(n, k.popover, cb, nama, new RegExp(esc(nama), 'i'));
  await n.langkah(`✅ "${nama}" ${ada ? 'ADA' : 'TIDAK ADA'} di pilihan "${label}" form Kapal`, 2_000);
  await k.batalForm('Close');
  expect(ada, `form Kapal "${label}": "${nama}" ${harap ? 'harus ada' : 'tidak boleh ada'}`).toBe(harap);
  return `Dampak ${tahap} ke form Kapal ✅`;
}

/**
 * Buka "Ubah Data" kapal yang sudah ada (default DHARMAFERRY9) sampai langkah `sampai` (mis. '3/5', '5/5'),
 * cari teks `nama` di form, sorot barisnya, lalu TUTUP tanpa menyimpan. `harap` = seharusnya ada / tidak.
 */
export async function cekDiUbahKapal(n: Narasi, sampai: string, judulLangkah: string, nama: string, harap: boolean, tahap: Tahap, kapal = process.env.GK_KAPAL_KODE ?? 'DHARMAFERRY9') {
  const k = new KapalPage(n.page);
  await n.langkah(`Buka Kapal ${kapal} → Ubah Data → langkah ${sampai} "${judulLangkah}" (tidak disimpan)`);
  await k.goto({ search: kapal });
  await k.aksi(kapal, 'Ubah Data');
  await expect(k.form.getByRole('heading', { name: /^Ubah Kapal/ })).toBeVisible();
  const tujuan = Number(sampai.split('/')[0]);
  for (let i = 2; i <= tujuan; i++) {
    await k.form.getByRole('button', { name: 'Berikutnya', exact: true }).click();
    await expect(k.langkah()).toHaveText(`${i}/${sampai.split('/')[1]}`);
  }
  await n.jeda(800);
  const teks = k.form.getByText(new RegExp(esc(nama), 'i'));
  const ada = (await teks.count()) > 0;
  if (ada) {
    await n.langkah(`✅ "${nama}" ADA di langkah "${judulLangkah}" form Kapal`, 600);
    await n.sorot(teks.first().locator('xpath=ancestor::tr[1]').or(teks.first()).first(), 2_500);
  } else {
    await n.langkah(`✅ "${nama}" TIDAK ADA di langkah "${judulLangkah}" form Kapal`, 2_500);
  }
  await k.batalForm('Close');
  expect(ada, `form Kapal langkah ${sampai}: "${nama}" ${harap ? 'harus ada' : 'tidak boleh ada'}`).toBe(harap);
  return `Dampak ${tahap} ke form Kapal ✅`;
}

/**
 * (Dampak yang BELUM PASTI) Penjadwalan → jadwal tanggal jauh → "Atur Kendaraan & Kru" → buka pilihan `label`
 * (Kendaraan / Kru) dan cari `teks`. Form TIDAK disimpan. TIDAK menggagalkan test: hasil ✅ / ⚠️ dicatat apa adanya.
 */
export async function lihatDiPenjadwalan(n: Narasi, label: 'Kendaraan' | 'Kru', teks: string, tahap: Tahap, tgl = '2027-05-09', kodeJadwal = 'LMB-PGA-2100') {
  const p = n.page;
  await n.langkah(`Buka Penjadwalan ${tgl} → ${kodeJadwal} → "Atur Kendaraan & Kru" (tidak disimpan)`);
  await p.goto(`/scheduling?date=${tgl}`);
  const m = p.locator('main:not(:has(main))');
  await expect(m.getByText('Jadwal Dibuka', { exact: true })).toBeVisible({ timeout: 30_000 });
  await n.jeda(1_000);
  await m.locator('tbody tr').filter({ hasText: kodeJadwal }).first().getByRole('button', { name: new RegExp(`^Atur Kendaraan & Kru ${kodeJadwal}`) }).click();
  const dlg = p.locator('[data-slot="dialog-content"][data-state="open"]:visible, [data-slot="sheet-content"][data-state="open"]:visible').last();
  await expect(dlg).toBeVisible();
  await n.langkah(`Buka pilihan "${label}", cari "${teks}"`, 800);
  const ada = await tunjukkanOpsi(n, p.locator('[data-slot="popover-content"]'), dlg.getByRole('combobox', { name: label, exact: true }), teks, new RegExp(esc(teks), 'i'));
  await n.langkah(ada ? `✅ "${teks}" ADA di pilihan ${label} Penjadwalan` : `⚠️ "${teks}" TIDAK ADA di pilihan ${label} Penjadwalan`, 2_200);
  await dlg.getByRole('button', { name: 'Batal', exact: true }).click().catch(() => {});
  const k = p.getByRole('button', { name: /^Ya, batalkan$/i });
  if (await k.isVisible().catch(() => false)) await k.click();
  const harap = tahap !== 'hapus';
  return `Dampak ${tahap} ke Penjadwalan (pilihan ${label}) ${ada === harap ? '✅' : '⚠️ perlu dicek'}`;
}
