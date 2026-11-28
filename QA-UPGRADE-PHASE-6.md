# PHASE 6 — LAPORAN QA AUTOMATION CMS ASDP · 27 Nov 2026

> Penutup program *Professional QA Automation Upgrade* (Phase 1–5 disetujui). Belum di-commit.
> **Catatan keandalan:** angka eksekusi = **status terbaru per test** dari gabungan run 26–27 Nov (run penuh 26/11 malam + run ulang 27/11 pagi + regresi Phase 5), dicocokkan dengan 876 test yang ada di kode sekarang. Ini **bukan** satu run bersih tunggal — baseline resmi menunggu `jalankan-semua.bat` (lihat §9).

## 1. Empat metrik — dihitung terpisah, jangan disamakan

| Metrik | Definisi | Nilai | Sumber |
|---|---|---|---|
| **Automation Coverage** | fitur/aksi CMS yang punya test otomatis ÷ semua fitur CMS yang ditemukan | **≈ 66%** (±226/343: valid ±201 + sebagian 25) · naik dari 64% (audit 27 Nov pagi) | `AUDIT-COVERAGE.md` + tambahan Phase 3–4 (§3) |
| **Execution Pass Rate** | test yang lulus ÷ test yang dijalankan & menilai | **99,9%** (802/803) · **Clean pass rate 88,2%** (708/803: lulus tanpa temuan & tanpa ulang) | rekap 26–27 Nov + `kualitas-terbaru.json` |
| **Requirement Coverage** | TC manual (sheet) platform CMS yang setara-penuh diotomatisasi ÷ TC CMS | **≈ 34%** (±78/230) · tanpa TC Blocked: **±59%** (78/132) | `AUDIT-COVERAGE.md` §1a + TC yang ditutup Phase 3–4 |
| **Defect Statistics** | ID temuan unik yang masih muncul di run terbaru | **77 ID** di **79 test** (+ 35 bug prioritas di Notion) | rekap + `kualitas-terbaru.json`, `hasil/laporan-notion-prioritas.md` |

Kenapa berbeda jauh: pass rate tinggi **tidak** berarti aplikasi sehat — 79 test lulus sambil mencatat bug (PASS + TEMUAN), dan 34% requirement CMS saja yang sudah setara automation (sisanya Blocked oleh prasyarat dev).

## 2. Jumlah test case & test otomatis
| Item | Jumlah |
|---|---|
| TC manual di sheet `[ARSxTBK] Test Case Detail` | **513** (230 berplatform CMS) |
| Test UI otomatis (Playwright, `tests/UI`) | **876** (69 file awal + 4 file baru Phase 3–4 + tambahan di 4 file) |
| — baru dibuat di program ini (Phase 3–4) | **22** (AUTH ×7, REF-B ×4, KK-15/16, LT-13/14, SK-19, TR-08, FLOW-KAP ×5) |
| Test API lama (`tests/*.spec.ts`) | 208 (di luar laporan ini) |
| `.bat` modul | 22 + `jalankan-semua.bat` |

## 3. Coverage per modul (Automation Coverage)
Basis: `AUDIT-COVERAGE.md` §5 (27 Nov pagi). Perubahan Phase 3–4 ditandai ▲.

| Kelompok | Modul | Valid % | Catatan |
|---|---|---|---|
| Master data | Kapal, Kelas Penumpang, Golongan, Cabang, Perusahaan, Jenis Kapal, Kendaraan, Kru | **100%** | lengkap aksi + dampak |
| Master data | Pelabuhan 86%, Kategori Barang 75%, Kategori Penumpang 44% | sebagian | Kategori Penumpang terblokir data "Lansia 60+" |
| Kapasitas | Keberangkatan & Alokasi 92% ▲ (KK-15/16, FLOW-KAP), Kuota SKPT 100% ▲ (SK-19), Limit Transaksi 67% ▲ (LT-13/14 BVA penuh) | tinggi | |
| Kapasitas | Template Alokasi 17%, Transfer Kuota 29%, Penambahan Kuota 25% | rendah | bukti run / approver / crash KQ-T01 |
| Tarif | Fase 2 (Pajak, Komponen, Grup) 93%, Tarif Dasar 89% ▲ (TR-08 import negatif) | tinggi | |
| Tarif | Aturan Harga 22%, Markup/Voucher/Promo 27% | rendah | akun checker / WAF 403 |
| Akses | **Role & Izin 67% → ±92% ▲**, **Pengguna 67% → ±78% ▲** | ▲ | otorisasi role terbatas (AUTH-01..09) |
| Refund | Konfigurasi Refund **62% → ±87% ▲** (0%/100%/−1/101/0 jam), Refund 67%, Force Majeure 50% | | ajukan refund butuh booking QA |
| Layanan | Notifikasi 71%, Hapus Akun 75%, Retensi PDP 83%, Pusat Bantuan 75% | | |
| Belum ada | Penjadwalan, Penjadwalan Grup, Reservasi, Pembayaran, 6 menu Konten web | **0%** | lihat §6 |

## 4. Hasil eksekusi (status terbaru per test)
| Status | Jumlah | Keterangan |
|---|---|---|
| PASS | 708 | lulus, tanpa temuan |
| PASS + TEMUAN | 79 | lulus sambil mencatat bug/konfirmasi (bukan bukti fitur benar) |
| FLAKY | 15 | lulus setelah diulang — lihat §7 |
| FAIL | 1 | RJ-67 (menu baris tidak terbuka) — perbaikan sudah di commit 03980b9, **belum ada run lulus tersimpan** |
| SKIP berantai | 26 | dilewati karena test sebelumnya di rantai serial gagal |
| BLOCKED | 35 | data permanen 12 · web Ferizy/login web 9 · akun checker 6 · data/prasyarat 6 · crash KQ-T01 2 |
| Belum pernah dijalankan | 12 | judul baru/diubah setelah run penuh terakhir |
| **Total** | **876** | |

## 5. Requirement coverage per FRD (TC CMS)
Basis `AUDIT-COVERAGE.md` §1a; ▲ = berubah karena Phase 3–4.

| FRD | TC CMS | ✅ | Perubahan |
|---|---|---|---|
| FUAM (akses) | 31 | 7 → **11 ▲** | FUAM-02-04 (AUTH-01), 02-05 (AUTH-02/03/05), 02-06 (AUTH-09), FCM-02-10 (AUTH-01, temuan AUTH-T01) |
| FREF (refund) | 10 | 2 → **3 ▲** | FREF-01-03 (REF-B01/B02) |
| FRT (tarif) | 19 | 4 → **5 ▲** | FRT-01-03 (TR-08) |
| FCAP / FCAP-AL / FKM | 74 | 36 | dikuatkan (KK-15/16, FLOW-KAP) tanpa TC baru |
| Lainnya | 96 | 23 | — |
| **Total** | **230** | **72 → ±78** | ❌ 24 → ±20 · ⛔ 100 → ±98 |

## 6. Test yang belum tersedia
| Area | Status | Penghalang |
|---|---|---|
| Reservasi → Pembayaran → Refund → kuota kembali (E2E) | ⛔ | sandbox reservasi/pembayaran & booking QA (dev) |
| Tarif → Reservasi (Ringkasan Tarif) | 🔒 | butuh izin: memilih kursi mungkin menahan kursi |
| Setujui/Tolak (Aturan Harga, Transfer, Penambahan Kuota) | ⛔ | akun checker/approver kedua |
| Markup/Voucher/Promo simpan & aksi | ⛔ | WAF 403 |
| Penjadwalan, Penjadwalan Grup, Konten web (6 menu) | ❌ | belum dibuat (bisa dengan data QA) |
| AUTH-04/06/08/10/11, REF-B03/B05, REF-S01/S02, SKP-B04, ALO-B03/B04, TRF-B01/B04 | ❓ | menunggu 8 jawaban PM (`QA-UPGRADE-PHASE-2.md` §F) |
| PL-39/PL-40 | ❌ | `test.fixme` alasan usang — bisa dibuat sekarang |

## 7. Flaky test (lulus setelah diulang, run 26–27 Nov) — 15
AH-20 · CB-34 · GK-06 · KP-12 · KP-31 · 1 test Kapal override keberangkatan · 3 test Alokasi Kendaraan (KV) · KK-03 · KK-10 · PL-M1 · PR-20 · RJ-14 · 1 test duplikasi Rute.
Pola: hampir semua pada menu baris / filter / tabel yang lambat dimuat setelah run panjang (server dev). Tindak lanjut: ganti jeda tetap dengan tunggu kondisi pada test-test ini (FW-05); kategori FLAKY kini tampil terpisah di `kualitas-terbaru.md`.

## 8. Defect
**77 ID temuan aktif** (urut modul):
- **Akses**: AUTH-T01 `[perlu konfirmasi]`, PG-T01, RL-T01, KR-T03
- **Master**: CB-T02/T03/T04/T06/T07/T09, PR-T01*, PR-T02, PL-T01, PL-T10, PL-T23, KP-T02/T03/T04/T05/T06/T08, KD-T01/T02/T03, GK-T02, GK-T20, KG-T01, KG-T03, KK-T01*/T02*/T03*/T06/T07, KB-T01*/T02*/T05
- **Jadwal**: RJ-T02/T12/T13/T17/T20/T23, GJ-T01, MR-T01
- **Kapasitas**: KA-T01/T02/T03/T04/T06, KV-T01/T02/T03/T04, KS-T01/T02, KQ-T01, SK-T05, TF-T02
- **Tarif**: TR-T03/T04/T06, AH-T03/T04, KM-T02, MK-T01/T02, VC-T01/T02
- **Notifikasi**: NA-T03/T06/T08/T11, NT-T03
- **Layanan pelanggan**: CC-T01/T02/T05/T06

Per platform: **Web** (CB-T06, GK-T20, KB-T05, PL-T23, RJ-T20, RJ-T23, TR-T06, CC-T05, CC-T06) · sisanya **CMS**. Prioritas & severity: `hasil/laporan-notion-prioritas.md` (35 bug).

⚠️ **Kualitas data defect**: 7 ID dipakai ganda untuk temuan berbeda (KB-T01/T02/T04, KK-T01/T02/T03, PR-T01 — ditandai *) → jumlah defect sebenarnya **sedikit lebih besar** dari 77. Contoh: KK-T02 "override alokasi hilang" (keberangkatan) **tidak muncul lagi** di regresi 27 Nov (kemungkinan sudah diperbaiki), sedangkan KK-T02 milik Kelas Penumpang masih muncul. Perlu ganti ID agar unik.

## 9. Bukti screenshot
| Lokasi | Isi |
|---|---|
| `hasil/bukti/` | 690 screenshot temuan (`<ID>_<waktu>.png`, garis merah pada bagian bermasalah) — **tidak ikut Git** (privasi, `AUDIT-PRIVASI-HASIL.md`) |
| `hasil/bukti-tc/` | 42 screenshot bernama TC ID sheet |
| Google Drive "Hasil Test" | folder per TC (`TC-…/CMS`), link "Buka folder" di kolom M sheet |
| `hasil/kualitas-terbaru.md` / `laporan-terbaru.html` | daftar temuan + path bukti per run |

## 10. Rekomendasi QA
1. **Baseline resmi**: jalankan `jalankan-semua.bat` malam ini (tidak memakai CMS bersamaan) → `kualitas-semua-1/2/3-*.md` menggantikan angka gabungan di laporan ini.
2. **Jawab 8 pertanyaan PM** (Phase 2 §F) → 16 TC `[perlu konfirmasi]` bisa jadi PASS/FAIL tegas; termasuk **AUTH-T01** (role tanpa izin tetap bisa login).
3. **Minta ke dev** (sudah di `hasil/pesan-dev-pm-26nov.md`): akun checker, booking QA/sandbox, perbaikan WAF 403 & crash KQ-T01, penghapusan data QA permanen.
4. **Rapikan ID temuan ganda** (7 ID) sebelum laporan bug berikutnya.
5. **Stabilitas**: perbaiki 15 test flaky (tunggu kondisi), pecah 3 rantai serial terpanjang (NA, GK, RJ).
6. **Coverage berikutnya**: PL-39/40 (sekarang), lalu Konten web (6 menu, risiko rendah), lalu Penjadwalan (data QA, tanggal jauh).
7. **Commit** hasil Phase 1–6 setelah disetujui (belum di-commit; `laporan-reporter.ts` milik sesi lain tidak ikut).
