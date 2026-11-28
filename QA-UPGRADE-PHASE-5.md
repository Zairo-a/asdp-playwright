# PHASE 5 — QUALITY & REGRESSION · CMS ASDP · 27 Nov 2026

> Lanjutan Phase 4 (disetujui). Belum di-commit. Tidak ada data yang dihapus/diubah selain oleh test (dengan pembersihan).

## 1. Regresi file yang diubah/ditambah di Phase 3–4
Run tunggal, `--retries=0`, login ulang dulu, 13,3 menit — 8 file, **65 test**:

| Status | Jumlah |
|---|---|
| PASS | 62 |
| PASS + TEMUAN | 3 (AUTH-T01, TR-T03, TR-T04 — bug/konfirmasi terbuka, bukan test rusak) |
| FLAKY | 0 |
| FAIL | 0 |
| BLOCKED / SKIP berantai | 0 |

Execution pass rate **100%** · Clean pass rate **95,4%** · test lama di file yang ditambah (KK-10..14, KK-T02/T03, LT-10..12/20..22, SK-01..18, TR-01..T04) **tetap lulus** → penambahan tidak merusak test valid.

**Stabilitas test baru Phase 3–4** (22 test): dijalankan 3–4 kali hari ini; kegagalan yang pernah muncul hanya ECONNRESET server dev (ditangani `fetchUlang`, tercatat `[JARINGAN]`) dan perbaikan test saat pengembangan. Run terakhir: 0 FLAKY.

## 2. Pemeriksaan per syarat Phase 5
| Syarat | Hasil | Bukti / catatan |
|---|---|---|
| Test stabil | ✅ untuk file yang diregresi | §1. Seluruh suite (858) belum punya **baseline run tunggal** → jalankan `jalankan-semua.bat` (malam) |
| Tidak ada ketergantungan tak disengaja | 🟡 | Test baru: ketergantungan **eksplisit** (`test.skip(!siap/…)`), data dibuat di `beforeAll` file itu sendiri. Suite lama: 34 file serial, **199 skip berantai** (satu gagal → banyak dilewati); kini tampil terpisah sebagai **SKIP_BERANTAI** di `kualitas-terbaru.md` |
| Tidak ada data asli rusak | ✅ | Pindai API 32 endpoint (baca saja) — tidak ada perubahan pada data non-QA; refund hanya menghapus id baru + berciri QA + snapshot valid |
| Tidak ada data permanen tanpa cleanup | 🟡 | Test baru: 0 sisa (akun/role QA AUTH 0, aturan refund QA 0, aturan limit QA 0, alokasi dipulihkan). Sisa lama di dev → §3 |
| Tidak ada PASS tanpa validasi | ✅ | Cek statis: 0 test tanpa assertion; 8 test EKSPLORASI kini dihitung terpisah (tidak masuk pass rate); test berisi bug kini **PASS + TEMUAN**, bukan PASS |
| Test blocked tercatat dengan alasan | ✅ / 🟡 | Semua `test.skip` punya alasan (0 tanpa alasan); reporter mencantumkan alasan BLOCKED. 3 `test.fixme` alasannya **usang** (PL-39/40: "menunggu modul Rute" — modul sudah ada; KA-X13) |
| Tidak ada `test.only` | ✅ | 0 |

## 3. Sisa data di CMS dev (pindai baca-saja 27 Nov 13.0x)
| Data | Jumlah | Asal | Tindakan |
|---|---|---|---|
| Kampanye notifikasi "QA …" | 35 | test notifikasi 24–26 Nov (kampanye **tidak bisa dihapus** dari CMS) | sudah diminta ke dev (`pesan-dev-pm-26nov.md` §B) |
| Template `NTF-QA95426A`, kategori `QAN95426A` | 1 + 1 | terkunci dipakai kampanye | sudah diminta ke dev |
| Aturan Harga `QA_AH_*` (Menunggu) | 3 | maker-checker | sudah diminta ke dev (tidak terbaca di pindai: endpoint daftar berbeda) |
| Kelas Penumpang `QAVIP`, `QA K#2 !` | 2 | **kemungkinan** sisa test lama Kelas Penumpang (uji kode bersimbol) | ❓ **perlu konfirmasi Angga** sebelum dihapus |
| Cabang `QA01`, `QA02`, `QACL2`, `QACLD1` + Outlet `QA01` | 4 + 1 | sudah ada di snapshot awal `hasil/awal-cabang-edit.json` (sebelum test cabang) → kemungkinan dibuat orang lain | ❓ jangan dihapus tanpa konfirmasi |
| Pengguna `qc_test` / `QA_TEST` | 1 | akun milik tim dev (ada di daftar asli) | bukan data automation — biarkan |

Catatan: endpoint daftar `vehicles` dan `capacity-transfers` (tanpa parameter) membalas **HTTP 500** saat dipindai — dicatat sebagai info, bukan temuan (format endpoint yang benar `capacity/transfers` membalas 200).

## 4. Perubahan status temuan (dari regresi)
| Temuan | Dulu | Sekarang | Arti |
|---|---|---|---|
| KK-T02 / KK-T03 (override alokasi hilang saat Simpan berikutnya) | tercatat | **tidak muncul** (test lulus bersih) | kemungkinan **sudah diperbaiki dev** → verifikasi manual 1× lalu tandai selesai di Notion |
| LT-T01 (batas limit 0 / −1 / huruf lolos) | tercatat sebagian | **tidak muncul** | input sekarang menolak → kemungkinan diperbaiki |
| AUTH-T01, TR-T03, TR-T04 | — / tercatat | masih muncul | tetap terbuka |

## 5. Rekomendasi (belum dikerjakan — menunggu persetujuan)
1. **Baseline penuh**: jalankan `jalankan-semua.bat` malam ini → `hasil/kualitas-semua-1/2/3-*.md` menjadi baseline resmi Phase 6.
2. **Perbarui alasan 3 `test.fixme`** (PL-39/40 bisa diimplementasikan sekarang; KA-X13 tetap menunggu halaman Ferizy).
3. **Konfirmasi sisa data** Kelas Penumpang `QAVIP` / `QA K#2 !` sebelum dihapus.
4. **Kurangi rantai serial** di file dengan skip berantai terbanyak (NA-12 → 14 test, GK-30 → 14, RJ-30/31 → 12) secara bertahap: data uji dibuat di `beforeAll` agar satu kegagalan tidak mematikan seluruh rantai.
5. **Retry global** (`retries: 1`) dibiarkan untuk suite lama karena kini FLAKY terlihat terpisah di metrik; test baru tetap `retries: 0`.
