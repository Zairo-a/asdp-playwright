# PHASE 3 — AUTOMATION IMPLEMENTATION (iterasi 1) · CMS ASDP · 27 Nov 2026

> Lanjutan `QA-UPGRADE-PHASE-2.md` (disetujui). Iterasi ini mengerjakan prioritas tertinggi: **metrik jujur (FW-01/02)**, **otorisasi (AUTH)**, dan **boundary Konfigurasi Refund (REF-B)**.
> Belum di-commit. `laporan-reporter.ts` (perubahan sesi lain) **tidak disentuh**.

## 1. Yang dibuat / diubah
| File | Jenis | Isi |
|---|---|---|
| `kualitas-reporter.ts` | baru | Reporter metrik terpisah: PASS · PASS_TEMUAN · FLAKY · FAIL · BLOCKED · SKIP_BERANTAI · EKSPLORASI; temuan & bukti dari **semua percobaan**; execution pass rate vs clean pass rate; defect unik → `hasil/kualitas-terbaru.md/.json` |
| `playwright.config.ts` | ubah (1 baris) | daftarkan `kualitas-reporter.ts` |
| `tests/UI/pages/akun-qa.pages.ts` | baru (helper) | buat role QA, atur izin grup (dengan penjaga ringkasan role QA saja), buat akun QA, ubah status, login di context **tanpa sesi automation**, baca menu sidebar, tunggu hasil login, pembersihan via API (+ ulang khusus ECONNRESET) |
| `tests/UI/otorisasi-ubah.spec.ts` | baru | AUTH-01, 02, 03, 05, 07, 09, USR-S02 |
| `tests/UI/refund-config-batas-ubah.spec.ts` | baru | REF-B01a/b, REF-B02, REF-B04 |
| `jalankan-otorisasi.bat` | baru | .bat modul (login ulang → test → laporan + metrik) |
| `jalankan-semua.bat` | ubah | `"UI.otorisasi"` masuk kelompok 2; salin `kualitas-terbaru.md` per kelompok |
| `.gitignore` | ubah (1 baris) | `hasil/kualitas-*.md` tidak ikut Git |

## 2. Hasil run (CMS dev, `--retries=0`, 2 kali berturut-turut)
| Run | PASS | PASS_TEMUAN | FAIL | Catatan |
|---|---|---|---|---|
| 1 | 9 | 1 | 1 | FAIL = pembersihan akhir kena **ECONNRESET** server dev (bukan bug fitur) → ditangani: pembersihan diulang khusus gangguan jaringan; sisa data dicek manual = 0 |
| 2 | **10** | **1** | **0** | 11/11 lulus; data QA bersih (3 akun + 2 role QA AUTH, 2 aturan refund QA dihapus) |

### Bukti per test case
| TC | Hasil | Bukti |
|---|---|---|
| AUTH-01 role tanpa izin | ✅ hanya menu Dashboard & Overview · ⚠️ **temuan AUTH-T01**: login tetap berhasil (TC-FCM-02-10: seharusnya ditolak) `[perlu konfirmasi]` | `hasil/bukti/AUTH-T01_*.png` |
| AUTH-02 izin Konten Website | ✅ menu = Blog/Artikel, Banner Promo, FAQ, Galeri, Popup (+ Dashboard, Overview), tidak ada menu lain | — |
| AUTH-03 URL langsung tanpa izin | ✅ 7 halaman P1 (`/users`, `/roles`, `/permissions`, `/refund-configs`, `/refunds`, `/capacity-limits`, `/tariff-price-rules`) menampilkan "Anda tidak memiliki izin…" | log |
| AUTH-05 API tanpa izin | ✅ 5 endpoint GET → **403**; POST hapus akun → **403**, akun target tetap ada | log |
| AUTH-07 akun Nonaktif | ✅ login ditolak; pesan "Username atau password tidak benar" (pesan generik — aman, tidak membocorkan status akun) | log |
| USR-S02 Nonaktif → Aktif | ✅ bisa login lagi | — |
| AUTH-09 hapus role yang dipakai | ✅ ditolak ("Gagal melakukan aksi…"), role tetap ada | log |
| REF-B01a 0% | ✅ tersimpan "0% · kembali 100%", tetap Nonaktif | — |
| REF-B01b 100% | ✅ tersimpan "100% · kembali 0%" | — |
| REF-B02 −1 / 101 | ✅ ditolak "Persentase potongan 0 sampai 100", tidak ada aturan baru | log |
| REF-B04 batas 0 jam | ✅ bisa lanjut ke langkah 2 | — |

## 3. Kepatuhan prinsip Phase 3
| Prinsip | Penerapan |
|---|---|
| Assertion kuat / hindari false PASS | Pelanggaran akses = **FAIL keras** (bukan temuan hijau). `expect.soft` dipakai agar semua endpoint dinilai sekaligus, tetap menggagalkan test |
| Hindari false FAIL | Context login memakai **storageState kosong eksplisit** (tanpa itu context mewarisi sesi automation — ditemukan saat eksplorasi); tunggu kondisi, bukan jeda tetap (kecuali polling 250 ms saat menunggu hasil login) |
| Reusable helper, tanpa duplikasi | `akun-qa.pages.ts` dipakai ulang; memakai `MasterLain`, `cekTemuan` yang ada |
| Data aman & cleanup | Data berawalan QA; refund: hapus hanya id **baru** + **berciri QA** + snapshot harus valid (pengaman ini ditambah setelah snapshot kosong terdeteksi — tidak ada data terhapus); afterAll memverifikasi sisa = 0 |
| Retry tidak menyembunyikan bug | Spec baru `retries: 0`; pengulangan hanya untuk request pembersihan saat ECONNRESET (gangguan jaringan), dicatat `[JARINGAN]` |
| Screenshot & log saat gagal | bawaan config (`screenshot: only-on-failure`, `trace: retain-on-failure`) + lampiran halaman yang terbuka di AUTH-03 |

## 4. Temuan baru
| ID | Judul | Status |
|---|---|---|
| AUTH-T01 | Akun dengan role tanpa izin apa pun tetap bisa login ke CMS (hanya melihat Dashboard & Overview) | `[perlu konfirmasi]` ke PM — TC-FCM-02-10 menyebut login harus gagal |

Catatan keamanan: `test-results/**/error-context.md` dapat memuat cookie sesi (`auth_token`) di call log — folder ini sudah di `.gitignore`; jangan dibagikan.

## 5. Belum dikerjakan di iterasi ini (lanjut iterasi berikutnya bila disetujui)
| Item | Alasan / rencana |
|---|---|
| **FW-04 baseline run penuh** | Butuh ±2,5 jam CMS tanpa dipakai orang lain → paling aman lewat `jalankan-semua.bat` malam ini; reporter baru otomatis menghasilkan `kualitas-semua-1/2/3-*.md` |
| FW-03 laporan saat `--reporter` CLI | `.bat` sudah memakai reporter config; perlu keputusan apakah `laporan-reporter.ts` (sesi lain) boleh disentuh |
| FW-05 kurangi `waitForTimeout` | bertahap di modul yang disentuh |
| AUTH-04/06/08/10/11 | menunggu jawaban PM (granularitas izin, pencabutan izin, akun tersembunyi) |
| Boundary LIM-B01/B03, SKP-B01/B03/B04, TRF-B02/B05, ALO-B01 | iterasi 2 Phase 3 |
| State transition REF-S01/S02, APR-S01/S02 | iterasi 2 (REF-S butuh jawaban PM) |

## 6. Iterasi 2 (27 Nov) — boundary modul P1 lain
| TC Phase 2 | Test baru | File (ditambahkan, test lama tidak diubah) | Hasil |
|---|---|---|---|
| ALO-B01 Mitra + Korporasi = tepat kuota | **KK-15** | `keberangkatan-korporasi-ubah.spec.ts` | ✅ tersimpan, Retail 0; override dipulihkan |
| ALO-B02 Mitra + Korporasi = kuota + 1 | **KK-16** | idem | ✅ tidak tersimpan melebihi kuota |
| LIM-B01 batas = 1 (min valid) | **LT-13** | `limit-transaksi-ubah.spec.ts` | ✅ tersimpan, Nonaktif |
| LIM-B03 batas atas | **LT-14** | idem | ✅ 1000000 ditolak "Maks Pending maksimal bernilai 999999"; 999999 tersimpan — **batas maks ditemukan dari aplikasi**, kini BVA penuh |
| SKP-B01/B03 101% & 1% | **SK-19** | `skpt.spec.ts` (tidak menyimpan) | ✅ 101 ditolak, 1 tidak ditolak |
| TRF-B05 import tarif negatif | **TR-08** | `tarif-dasar.spec.ts` (hanya diperiksa, lalu Batal) | ✅ baris masuk tab Error "Tarif harus berupa angka 0 atau lebih.", tidak bisa diajukan |
| TRF-B02 tarif negatif di matriks | — | sudah ada **TR-10** (tanda minus dibuang) | ✅ (tidak perlu test baru) |
| APR-S01/S02 transisi pengajuan | — | — | ⛔ **BLOCKED**: pengajuan Aturan Harga/Transfer membuat data permanen (gerbang `AH_CHECKER` / `ALLOW_PERMANEN`) + butuh akun checker |

Perubahan pendukung:
- `tests/UI/pages/jaringan.ts` (baru): `fetchUlang` — ulang **hanya** untuk ECONNRESET/socket hang up (maks 3×, tercatat `[JARINGAN]`); dipakai `akun-qa.pages.ts` & `limit.pages.ts` (`limitAPI`, `bersihkanLimitQA`). Status HTTP apa pun tetap dikembalikan apa adanya.
- `kualitas-reporter.ts`: skip tanpa alasan (otomatis karena test sebelumnya di grup serial gagal) → **SKIP_BERANTAI**, bukan BLOCKED.

**Run gabungan semua test Phase 3 (`--retries=0`): 17/17 lulus** — PASS 16 · PASS_TEMUAN 1 (AUTH-T01) · FAIL 0 · 4,2 menit. 1 gangguan jaringan ditangani `[JARINGAN]`; data QA bersih (3 akun + 2 role QA AUTH, 2 aturan refund; aturan limit QA terhapus oleh afterAll yang sudah ada).

Masih tersisa dari desain Phase 2: AUTH-04/06/08/10/11, REF-B03/B05, REF-S01/S02, SKP-B04, ALO-B03/B04, TRF-B01/B04 — semuanya memuat `[perlu konfirmasi]` (menunggu jawaban PM, Phase 2 §F); APR-S01/S02/S03 BLOCKED; FW-03/FW-05 & baseline run penuh (FW-04) belum.

## 7. Cara menjalankan
- Modul: klik dua kali `jalankan-otorisasi.bat`.
- Semua: `jalankan-semua.bat` (otorisasi & batas refund ikut kelompok 2).
- Metrik: buka `hasil/kualitas-terbaru.md` (atau `kualitas-semua-N-*.md` setelah run penuh).
