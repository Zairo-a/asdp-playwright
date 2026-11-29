import { test } from '@playwright/test';

/**
 * PEMULIHAN RANTAI (28 Nov 2026)
 * Di file serial, satu test "pembuat data" (mis. GK-30 Tambah golongan) yang gagal dulu membuat
 * belasan test sesudahnya ikut dilewati (SKIP_BERANTAI), padahal sering datanya SUDAH tersimpan
 * (yang gagal hanya pengecekan toast/tabel), atau cukup dibuat ulang sekali.
 * Fungsi `pastikan…` di tiap spec: cek dulu apakah data uji ada → kalau belum, coba buat ulang 1×.
 * Test pembuatnya tetap tercatat FAIL (bug tidak disembunyikan); hanya test sesudahnya yang bisa lanjut.
 * Setiap pemulihan dicatat sebagai anotasi "pemulihan" + baris log [PEMULIHAN].
 */
export function catatPemulihan(idPembuat: string, berhasil: boolean, rincian = '') {
  const d = `${idPembuat} gagal → ${berhasil ? 'data uji dipulihkan, rantai lanjut' : 'data uji tidak bisa dipulihkan'}${rincian ? ' · ' + rincian : ''}`;
  test.info().annotations.push({ type: 'pemulihan', description: d });
  console.log(`[PEMULIHAN] ${d}`);
}
