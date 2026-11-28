# PHASE 1 — QUALITY ASSESSMENT · Automation CMS ASDP · 27 Nov 2026

> Audit **read-only**: tidak ada kode diubah, tidak ada test/.bat dijalankan, CMS tidak dibuka.
> Branch `automation/uji-aksi-p1` @ `fd2224e`.

## 0. Sumber & metode
| Sumber | Dipakai untuk |
|---|---|
| Analisis statis 69 file `tests/UI/*.spec.ts` (840 test) | jenis test dari tag judul ([Positif]/[Negatif]/[Edge]/[Dampak]/[Temuan]), indikator kekuatan assertion, skip, wait tetap |
| `AUDIT-COVERAGE.md` (27 Nov, sesi lain — hanya dibaca) | coverage fitur per modul (343 fitur) & TC manual CMS (230) |
| `AUDIT-LAPORAN.md`, `hasil/audit-aksi.md` | kualitas laporan & daftar aksi per halaman |
| `playwright.config.ts`, `.bat` | retry, gerbang data, urutan run |

**Batasan:** klasifikasi jenis test bergantung pada tag di judul; tidak ada run baru (angka lulus/gagal diambil dari audit 27 Nov). 208 test API lama (`tests/*.spec.ts`, di luar UI) tidak dinilai.

## 1. Ringkasan
| Metrik | Nilai |
|---|---|
| Test UI terdaftar | **840** (69 file) |
| Komposisi | Positif **425 (51%)** · Negatif **188 (22%)** · Edge/Boundary **84 (10%)** · Dampak/Integritas **87 (10%)** · Temuan (bug check) **81** |
| Coverage fitur (dari AUDIT-COVERAGE) | **220/343 fitur (64%)** sudah ada test; valid penuh 195 (57%); 70 belum dibuat; 53 Blocked |
| Requirement coverage (TC manual CMS) | **72/230 (31%)** setara penuh; tanpa Blocked **72/130 (55%)** |
| Modul tanpa automation | **10** (Penjadwalan, Penjadwalan Grup, Reservasi, Pembayaran, 6 menu Konten web) |

**Kesimpulan:** fondasi sudah baik untuk **master data, kapasitas/alokasi, tarif fase 2, SKPT, notifikasi**: positif + negatif + dampak ada, data QA dibersihkan. Kualitas belum setara Senior QA pada **otorisasi (tidak ada sama sekali), end-to-end transaksi (tidak ada), boundary yang sistematis, dan kejujuran metrik** (test berisi bug tetap dihitung PASS).

## 2. Penilaian 13 dimensi
Skala: 🟢 Kuat · 🟡 Sedang · 🟠 Lemah · 🔴 Tidak ada

| # | Dimensi | Nilai | Bukti | Gap utama | Risiko gap |
|---|---|---|---|---|---|
| 1 | Functional coverage | 🟡 | 64% fitur, 33/44 modul | 10 modul 0%; Aturan Harga 22%, Fase 3 27%, Transfer 29%, Template Alokasi 17% (belum ada bukti run) | **Tinggi** (P1 Reservasi/Pembayaran) |
| 2 | Positive testing | 🟢 | 425 test, tiap aksi CRUD utama | — | Rendah |
| 3 | Negative testing | 🟡 | 188 test (rasio 0,44 per positif); wajib isi, format, duplikat | Tipis di Role/Pengguna/Refund/Transfer | Sedang |
| 4 | Boundary (BVA) | 🟠 | 84 Edge, ad-hoc (0, minus, "abc", sangat besar) | Tidak sistematis min/min-1/max/max+1; belum: refund 0%/100%, kuota 0, pelampung = kuota, panjang field maks di banyak form | Sedang |
| 5 | Validation | 🟢 | pesan wajib/format dicek di hampir semua form master | Validasi sisi server (bypass UI) hampir tidak diuji | Sedang |
| 6 | CRUD | 🟢/🟡 | 24 halaman lengkap + hapus massal | Kategori Penumpang (8/9 test diskip "Blocked data"), Aturan Harga & Transfer (approve/tolak), Fase 3 (WAF), Konten web 0 | Sedang |
| 7 | **Authorization** | 🔴 | Hanya login benar/salah (KL-01/02) & 1 sesi per akun. **Tidak ada test login sebagai role terbatas** | Menu/URL/aksi tanpa izin, role tanpa akses, akun nonaktif login, maker-checker oleh orang yang sama | **Tinggi** (akses tanpa izin) |
| 8 | Data integrity | 🟡 | 87 test Dampak (master → rute/alokasi, kapasitas → kuota), uji edit bersamaan KC-T01/02, cek via API | Tarif → harga transaksi, refund → saldo, retensi → data terhapus | Tinggi |
| 9 | Integration | 🟡 | 16 spec cek web Ferizy; 208 test API lama | Gerbang `FERIZY_READY` (dampak web keberangkatan), notifikasi sampai ke pengguna (worker mati NA-T07) | Sedang |
| 10 | **End-to-end** | 🔴 | Tidak ada alur Tarif → Reservasi → Pembayaran → Refund | Butuh sandbox reservasi/pembayaran & booking QA | **Tinggi** |
| 11 | Regression | 🟡 | `jalankan-semua.bat` 858 test, 3 kelompok | Belum ada **1 run bersih tunggal** sebagai baseline; 199 skip berantai; retry global | Sedang |
| 12 | UI validation | 🟠 | label/teks bahasa (CC-T01, RJ-T13), layout popover (KA-T06) | Tidak ada visual regression, tidak ada uji aksesibilitas | Rendah |
| 13 | Error handling | 🟡 | 500 (KB-T02), 403 WAF, crash KQ-T01, sesi habis (KS-T01/02), pesan teknis (KA-U12, RJ-T10) | Uji server down/timeout terkontrol, pesan error konsisten lintas modul | Sedang |

## 3. Temuan kualitas automation (risiko false PASS / false FAIL)
| ID | Temuan | Dampak | Risiko |
|---|---|---|---|
| Q1 | **180 test memakai `cekTemuan`**: bila bug terdeteksi, test tetap **PASS** (temuan hanya dicatat). | Pass rate terlihat lebih tinggi dari kualitas aplikasi → **false PASS di metrik** | **Tinggi** |
| Q2 | `retries: 1` global; flaky dilaporkan "LULUS SETELAH ULANG"; temuan dari percobaan pertama hilang dari laporan (217 screenshot yatim) | Bug intermiten tersembunyi | **Tinggi** |
| Q3 | **199 skip berantai** ("X gagal") di 34 file serial: satu gagal mematikan banyak test (contoh RJ-67 → 16 test diskip) | Coverage hilang diam-diam, cleanup bisa terlewat | Sedang |
| Q4 | **159 `waitForTimeout`** (jeda tetap) | Lambat & rawan flaky (false FAIL) | Sedang |
| Q5 | Gerbang di luar run rutin: `ALLOW_PERMANEN` (22), `AH_CHECKER`, `FERIZY_READY`, "Blocked data" | Aksi penting tidak masuk regresi; harus dilaporkan BLOCKED, bukan dihitung | Sedang |
| Q6 | 3 `test.fixme` dengan alasan usang (PL-39/40: "menunggu modul Rute" — modul itu sudah ada; KA-X13) | Test layak dibuat tapi terparkir | Rendah |
| Q7 | 8 test EKSPLORASI hanya mencetak isi, tanpa menilai | Jangan dihitung sebagai coverage | Rendah |
| Q8 | Cek statis: **tidak ditemukan test tanpa assertion** (7 terdeteksi — semuanya fixme atau assertion di helper); 1 assertion sengaja ditelan (RL-T01, umpan ke `cekTemuan`) | Positif | — |
| Q9 | Data permanen tertinggal di dev (kampanye, aturan harga QA_AH_*, versi tarif #103) | Dev data terkotori; perlu dev hapus | Sedang |
| Q10 | Masalah laporan (lihat `AUDIT-LAPORAN.md`): angka rekap ≠ HTML, temuan ≠ GAGAL, `--reporter=line` tidak menulis laporan | Metrik tidak bisa dipercaya penuh | Tinggi |

## 4. Daftar gap berprioritas (risk-based)
| Prioritas | Gap | Risiko bisnis | Bisa dikerjakan sekarang? |
|---|---|---|---|
| 1 | **Otorisasi berbasis role** (menu, URL langsung, aksi, akun nonaktif) | Akses tanpa izin ke tarif/refund/pengguna | Ya — butuh akun QA role terbatas (bisa dibuat lewat modul Pengguna, lalu dihapus) |
| 2 | **Metrik jujur** (Q1, Q2, Q10): pisahkan PASS vs PASS-dengan-temuan vs BLOCKED; retry tidak menutupi temuan | Keputusan rilis salah | Ya (reporter & konfigurasi) |
| 3 | **Baseline regresi**: 1 run bersih tersimpan (Rute lengkap, Template Alokasi) | Klaim hijau tanpa bukti | Ya |
| 4 | **Boundary sistematis** pada field angka & teks P1 (refund %, kuota, tarif, limit, panjang maks) | Nilai ekstrem lolos | Ya |
| 5 | Kurangi skip berantai & `waitForTimeout` pada modul P1 | False FAIL/coverage hilang | Ya, bertahap |
| 6 | Reservasi & Pembayaran **read-only** (tampilan, filter, validasi tanpa submit) | P1 tanpa test | Ya, sebagian |
| 7 | **E2E Tarif → Reservasi → Pembayaran → Refund** | Kerugian uang/tiket | ⛔ Butuh sandbox & booking QA |
| 8 | Approve/Tolak maker-checker (Aturan Harga, Transfer, Penambahan Kuota) | Perubahan harga/kuota tanpa kontrol | ⛔ Butuh akun checker kedua |
| 9 | Fase 3 (Markup/Voucher/Promo), Penambahan Kuota, Grup Jadwal, Menu Restoran | — | ⛔ Bug dev (WAF, crash, data) |
| 10 | Penjadwalan & Konten web (0%) | Operasional / tampilan publik | Ya, dengan data QA |

## 5. Yang sudah baik & dipertahankan
- Pola page object + `MasterDataPage`/`MasterLain`, cleanup via API (`afterAll`), data berawalan QA, gerbang `ALLOW_WRITE`.
- Bukti temuan langkah/ekspektasi/aktual + screenshot (`cekTemuan`).
- Uji dampak lintas modul & cek ganda via API untuk kapasitas/alokasi.

## 6. Usulan PHASE 2 (menunggu persetujuan)
Fokus pada gap prioritas 1–4 untuk modul **P1 yang bisa diuji sekarang** (Role/Izin/Pengguna, Konfigurasi Refund, Limit Transaksi, Tarif Dasar, Keberangkatan & Alokasi, Kuota SKPT): susun TC dengan ID unik, prekondisi, data, langkah, ekspektasi, prioritas, risiko, dan status automation — memakai partisi ekuivalen, BVA, decision table (izin role × aksi), dan state transition (status pengajuan). Requirement diambil dari spreadsheet TC & FRD yang ada; yang tidak jelas ditandai `[perlu konfirmasi]`, tidak dikarang.
