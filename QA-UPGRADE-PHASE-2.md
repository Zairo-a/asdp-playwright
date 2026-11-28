# PHASE 2 — PROFESSIONAL TEST DESIGN · CMS ASDP · 27 Nov 2026

> Lanjutan `QA-UPGRADE-PHASE-1.md` (disetujui). Fokus gap prioritas 1–4 pada modul **P1 yang bisa diuji sekarang**.
> Tidak ada kode diubah. Requirement hanya diambil dari sheet `[ARSxTBK] Test Case Detail` (kolom Sumber/FRD) dan perilaku CMS yang **sudah teramati**; yang tidak tertulis ditandai `[perlu konfirmasi]` — **tidak dikarang**.

## 0. Ruang lingkup & teknik
| Area | Modul | Teknik desain |
|---|---|---|
| A. Otorisasi | Role, Izin Akses, Pengguna, login CMS | **Decision table** (izin menu × izin aksi × status akun), **state transition** (status akun) |
| B. Boundary & partisi | Konfigurasi Refund, Limit Transaksi, Kuota SKPT, Tarif Dasar, Keberangkatan & Alokasi | **Equivalence partitioning** + **BVA** (min−1, min, max, max+1, desimal, non-angka) |
| C. Transisi status | Pengguna, Konfigurasi Refund, Aturan Harga, Transfer Kuota | **State transition** |
| D. Item kualitas framework (bukan TC) | Reporter, retry, baseline | dari Phase 1 Q1/Q2/Q10 |

Di luar lingkup fase ini (tetap **BLOCKED**, tidak dirancang ulang): E2E reservasi–pembayaran–refund, approve/tolak oleh checker, Fase 3 tarif (WAF), Penambahan Kuota (crash), SSO/MFA.

**Legenda** · Prioritas: P1 kritis / P2 penting / P3 tambahan · Risiko: Tinggi / Sedang / Rendah · Status automation: **Ada** (ID test) / **Sebagian** / **Belum** / **Blocked** (alasan).

## A. Otorisasi berbasis role (Risiko bisnis: akses tanpa izin)

### A.1 Decision table
| Aturan | Izin menu | Izin aksi (tambah/ubah/hapus) | Akun aktif | Hasil yang diharapkan | TC |
|---|---|---|---|---|---|
| R1 | – | – | Ya | Tidak bisa masuk CMS / tidak ada menu | AUTH-01 |
| R2 | Ya | Tidak | Ya | Menu tampil, data terbaca, tombol aksi tidak tersedia / ditolak | AUTH-02, AUTH-04 |
| R3 | Ya | Ya | Ya | Menu & aksi berjalan | AUTH-02 |
| R4 | Tidak (menu lain) | – | Ya | Menu tidak tampil; URL langsung ditolak; API ditolak | AUTH-03, AUTH-05 |
| R5 | apa pun | apa pun | **Tidak** | Login ditolak | AUTH-07 |

### A.2 Test case
Prekondisi umum: role & akun **QA** dibuat oleh test lewat CMS (password acak per run, tidak dicetak), dihapus lagi di `afterAll`. Akun automation `.env` hanya untuk menyiapkan/membersihkan.

| ID | Skenario | Prekondisi | Data | Langkah | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-01 | Login akun dengan role tanpa izin apa pun | Role QA tanpa izin; akun QA aktif | role `QA_ROLE_KOSONG` | 1. Login akun QA | Gagal masuk CMS **atau** tidak ada menu yang bisa dibuka | P1 | Tinggi | FCM-02-10, FUAM-02-04 | Belum |
| AUTH-02 | Menu sesuai izin | Role QA dengan izin 1 grup (mis. Kapal) | – | 1. Login akun QA 2. Lihat sidebar | Hanya menu yang diizinkan tampil | P1 | Tinggi | FUAM-02-05, FCM-02-09 | Belum (izin tersimpan sudah diuji IZ-11) |
| AUTH-03 | Akses URL langsung ke menu tanpa izin | = AUTH-02 | `/users`, `/refund-configs`, `/roles`, `/permissions` | 1. Buka URL langsung | Ditolak / dialihkan; data tidak tampil | P1 | Tinggi | FUAM-02-05 | Belum |
| AUTH-04 | Izin lihat tanpa izin ubah/hapus | Role QA: lihat saja pada 1 menu | – | 1. Buka menu 2. Cari tombol Tambah/Ubah/Hapus | Tombol aksi tidak tersedia, atau aksi ditolak dengan pesan | P1 | Tinggi | FUAM-02-05 `[perlu konfirmasi: granularitas izin aksi]` | Belum |
| AUTH-05 | Panggilan API tanpa izin (bypass UI) | Sesi akun QA (R4) | `POST …/action {delete}` ke data QA | 1. Kirim request dengan sesi akun QA | Server menolak (401/403); data QA tetap ada | P1 | Tinggi | FUAM-02-05 | Belum |
| AUTH-06 | Izin dicabut saat sesi berjalan | Akun QA login (R3) | – | 1. Admin cabut izin 2. Akun QA muat ulang halaman | Akses berikutnya ditolak | P2 | Sedang | FUAM-02-05 `[perlu konfirmasi: langsung atau setelah login ulang]` | Belum |
| AUTH-07 | Akun Nonaktif login | Akun QA dinonaktifkan | – | 1. Login | Ditolak dengan pesan | P1 | Tinggi | FUAM-01-06 | Belum (status Nonaktif tersimpan diuji PG-23) |
| AUTH-08 | Akun Tersembunyi login | Akun QA disembunyikan, status Aktif | – | 1. Login | `[perlu konfirmasi]` perilaku yang benar | P3 | Rendah | – | Belum |
| AUTH-09 | Hapus role yang masih dipakai akun | Role QA dipakai akun QA | – | 1. Hapus role | Ditolak / peringatan; role tetap ada | P2 | Sedang | FUAM-02-06 | Belum |
| AUTH-10 | Akun menghapus dirinya sendiri | Akun QA dengan izin Pengguna, login | – | 1. Hapus akun sendiri | Ditolak, atau sesi diakhiri | P2 | Sedang | FUAM-01-09 | Belum |
| AUTH-11 | Logout lalu tombol Back | Akun QA login | – | 1. Logout 2. Back browser | Halaman CMS tidak tampil tanpa login | P2 | Sedang | `[perlu konfirmasi]` (praktik umum keamanan sesi) | Belum |
| AUTH-12 | Login password salah | – | password salah | 1. Login | Ditolak + pesan | P1 | Sedang | FUAM-AL-01-02 | **Ada** KL-01 |
| AUTH-13 | Satu akun satu sesi | Akun login di 2 tempat | – | 1. Login kedua | Sesi lama berakhir | P2 | Sedang | perilaku CMS teramati | **Sebagian** KL-03 (eksplorasi, belum assertion) |

## B. Boundary & equivalence partitioning

### B.1 Konfigurasi Refund — persentase potongan (FREF-01-03: "0 & 100 diterima; 101 ditolak")
| Partisi | Nilai uji | Ekspektasi |
|---|---|---|
| Tidak valid bawah | −1 | Ditolak |
| Batas bawah | **0** | Diterima |
| Valid | 1, 50 | Diterima |
| Batas atas | **100** | Diterima |
| Tidak valid atas | **101** | Ditolak |
| Desimal | 12,5 | `[perlu konfirmasi]` |
| Bukan angka / kosong | abc, kosong | Ditolak / wajib diisi |

| ID | Skenario | Prekondisi | Data | Langkah | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|---|---|
| REF-B01 | Persentase 0% & 100% diterima | – | aturan QA Nonaktif | 1. Tambah aturan 0% → simpan 2. Ubah ke 100% → simpan | Keduanya tersimpan; tetap Nonaktif; dihapus lagi | P1 | Sedang | FREF-01-03 | Belum |
| REF-B02 | Persentase −1 / 101 / kosong ditolak | – | −1, 101, kosong | 1. Isi 2. Berikutnya/Simpan | Ditolak, tidak tersimpan | P1 | Sedang | FREF-01-02/03 | **Sebagian** RC-10 (kosong, 101) |
| REF-B03 | Persentase desimal | – | 12,5 | 1. Isi 2. Simpan | Sesuai aturan `[perlu konfirmasi]`; nilai tersimpan = nilai yang diisi | P3 | Rendah | – | Belum |
| REF-B04 | Batas waktu jam | – | −1, 0, 1 | 1. Isi batas waktu | −1 ditolak; 0 `[perlu konfirmasi]`; 1 diterima | P2 | Sedang | FREF-01-01 (field batas waktu) | **Sebagian** RC-10 (kosong, −1) |
| REF-B05 | Aturan ganda (profil sama persis) | Aturan QA ada | profil sama | 1. Tambah aturan identik | `[perlu konfirmasi]` ditolak / prioritas jelas | P2 | Sedang | – | Belum |

### B.2 Limit Transaksi (perilaku teramati: "Minimal satu batas harus diisi")
| ID | Skenario | Data | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|
| LIM-B01 | Batas = 1 (min valid) | maks 1 per Hari | Diterima (aturan tetap Nonaktif) | P2 | Sedang | perilaku teramati (0 ditolak) | Belum |
| LIM-B02 | Batas 0 / −1 / huruf | 0, −1, "a" | Ditolak | P2 | Sedang | perilaku teramati | **Ada** LT-11 |
| LIM-B03 | Batas sangat besar | 999.999.999 | Diterima atau ditolak dengan pesan, **tanpa error server** | P3 | Rendah | – | Belum |
| LIM-B04 | Kode: panjang maksimum & karakter | 1 karakter, sangat panjang, simbol | Sesuai pesan format; tidak error server | P3 | Rendah | perilaku teramati (format kode) | **Sebagian** LT-11 |

### B.3 Kuota SKPT — persen kuota
| ID | Skenario | Data | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|
| SKP-B01 | 100% diterima, 101% ditolak | 100, 101 | 100 diterima; 101 "Persen tidak boleh lebih dari 100" | P2 | Sedang | perilaku teramati | **Sebagian** SK-11 (100, 150) — tambah 101 |
| SKP-B02 | 0% | 0 | `[perlu konfirmasi]` (pertanyaan PM no. 2) | P2 | Sedang | FKM-07 | **Ada** SK-12 (dicatat temuan) |
| SKP-B03 | 1% (min valid) | 1 | Diterima | P3 | Rendah | – | Belum |
| SKP-B04 | Tanggal akhir = tanggal mulai | H+20 s/d H+20 | Diterima (1 hari) `[perlu konfirmasi]` | P3 | Rendah | – | Belum (SK-16: akhir < mulai terkunci) |

### B.4 Tarif Dasar — nilai sel
| ID | Skenario | Data | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|
| TRF-B01 | Tarif 0 | 0 | Sesuai aturan (gratis diizinkan/ditolak) `[perlu konfirmasi]` | P1 | Sedang | FRT-01-04 | **Ada** (TR-03, dicatat) |
| TRF-B02 | Tarif negatif | −1 | Ditolak | P1 | Tinggi | FRT-01-03 | Belum (lewat matriks) |
| TRF-B03 | Desimal | 12,5 | Ditolak (rupiah bulat) `[perlu konfirmasi]` | P2 | Sedang | temuan TR-T03 | **Ada** TR-T03 |
| TRF-B04 | Nilai sangat besar | 999.999.999 / 1.000.000.000 | Tanpa error; batas maks `[perlu konfirmasi]` | P2 | Sedang | FRT-01-04 | **Sebagian** (999.999.999) |
| TRF-B05 | Import file dengan nilai negatif | template berisi −1 | Ditolak dengan daftar baris yang salah | P1 | Tinggi | FRT-01-03 | Belum (TR-05..07: tolak .txt/.xlsx palsu) |

### B.5 Keberangkatan & Alokasi
| ID | Skenario | Data | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|---|
| ALO-B01 | Mitra + Korporasi = kuota (tepat batas) | jumlah = kuota | Diterima; Retail = 0 | P1 | Tinggi | FCAP-AL-06 | Belum |
| ALO-B02 | Mitra + Korporasi = kuota + 1 | kuota + 1 | Ditolak | P1 | Tinggi | FCAP-AL-06-02 | **Ada** KK-13 |
| ALO-B03 | Kapasitas operasional 0% / 101% | 0, 101 | Ditolak `[perlu konfirmasi 0%]` | P2 | Sedang | FCAP-08 | **Sebagian** (1% & 100% di KA-U06/07) |
| ALO-B04 | Pelampung = kuota | sama dengan kuota | `[perlu konfirmasi]` | P2 | Sedang | FCAP-03-02 | Belum |

## C. State transition

### C.1 Akun Pengguna
```
           Nonaktifkan                Sembunyikan
 [Aktif] ──────────────► [Nonaktif]   [Tampil] ───────► [Tersembunyi]
    ▲    ◄──────────────               ▲   ◄───────────
         Aktifkan                          Tampilkan
 Hapus dari status mana pun → [Terhapus] (akhir)
```
| ID | Transisi | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|
| USR-S01 | Aktif → Nonaktif → login | Login ditolak (= AUTH-07) | P1 | Tinggi | FUAM-01-06 | Belum |
| USR-S02 | Nonaktif → Aktif → login | Login berhasil | P1 | Sedang | FUAM-01-06 | Belum |
| USR-S03 | Tampil → Tersembunyi | Hilang dari daftar biasa, muncul di filter Tersembunyi; status tidak berubah | P3 | Rendah | perilaku teramati | **Ada** PG-23 (+ temuan PG-T01) |
| USR-S04 | Transisi tidak valid: Hapus → Batal | Data tetap | P2 | Sedang | FUAM-01-05 | Belum |

### C.2 Konfigurasi Refund
`Nonaktif ⇄ Aktif`, `* → Terhapus` · Ada: RC-22 (Nonaktif→Aktif→Nonaktif), RC-23 (Hapus). Tambahan:
| ID | Transisi | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|
| REF-S01 | Ubah aturan saat Aktif | `[perlu konfirmasi]` diizinkan / harus dinonaktifkan dulu / lewat persetujuan (FREF-01-05) | P2 | Sedang | FREF-01-05 | Belum |
| REF-S02 | Hapus aturan saat Aktif | `[perlu konfirmasi]` | P2 | Sedang | – | Belum |

### C.3 Pengajuan (Aturan Harga, Transfer Kuota)
`Menunggu → Disetujui / Ditolak / Dibatalkan` · Ada: AH-40..43 (ajukan, ubah saat menunggu ditolak, tolak tanpa alasan), TF-30..34 (ajukan → batalkan). **Disetujui/Ditolak oleh checker: Blocked** (akun checker kedua).

| ID | Transisi | Ekspektasi | Prio | Risiko | Sumber | Status |
|---|---|---|---|---|---|---|
| APR-S01 | Pengaju menyetujui sendiri | Ditolak (maker-checker) | P1 | Tinggi | FUAM-05 | **Sebagian** (teramati; belum assertion eksplisit) |
| APR-S02 | Dibatalkan → coba Setujui | Tidak ada aksi Setujui | P2 | Sedang | FUAM-05 | Belum |
| APR-S03 | Disetujui → efek diterapkan & audit log | Efek bisnis + log | P1 | Tinggi | FUAM-05-01 | **Blocked** (akun checker) |

## D. Item kualitas framework (dari Phase 1 — bukan test case, dikerjakan di Phase 3)
| ID | Item | Kenapa | Prio |
|---|---|---|---|
| FW-01 | Status laporan dipisah: **PASS**, **PASS + TEMUAN** (bug terbuka), **FAIL**, **BLOCKED** (gerbang/prasyarat), **SKIP berantai** | Q1: 180 test berisi bug terhitung PASS | P1 |
| FW-02 | Temuan & bukti diambil dari **semua percobaan**, bukan hanya terakhir; flaky ditandai terpisah | Q2: 217 bukti yatim | P1 |
| FW-03 | Laporan selalu ditulis walau reporter CLI diganti (atau `.bat` menolak `--reporter=line` untuk run resmi) | Q10 | P2 |
| FW-04 | Satu **baseline run bersih** tersimpan sebelum perubahan test | Phase 1 §4 no. 3 | P1 |
| FW-05 | Ganti `waitForTimeout` dengan tunggu kondisi di modul yang disentuh | Q4 | P2 |

## E. Ringkasan desain
| Area | Total TC | Belum ada (baru) | Sudah ada / sebagian | Blocked | Berisi `[perlu konfirmasi]` |
|---|---|---|---|---|---|
| A. Otorisasi | 13 | 11 | 2 | 0 | 4 |
| B. Boundary | 22 | 11 | 11 | 0 | 10 |
| C. Transisi status | 9 | 6 | 2 | 1 | 2 |
| **Total** | **44** | **28** | **15** | **1** | **16** |

\+ 5 item kualitas framework (FW-01..05).

## F. Pertanyaan untuk PM sebelum Phase 3 (agar ekspektasi tidak dikarang)
1. Granularitas izin: apakah izin **aksi** (tambah/ubah/hapus) bisa dipisah dari izin **lihat**? (AUTH-04)
2. Pencabutan izin berlaku langsung atau setelah login ulang? (AUTH-06)
3. Akun **Tersembunyi** boleh login? (AUTH-08)
4. Persentase refund boleh **desimal**? Batas waktu **0 jam** boleh? Aturan refund **ganda** boleh? (REF-B03/B04/B05)
5. Aturan refund **Aktif** boleh diubah/dihapus langsung, atau wajib lewat persetujuan (FREF-01-05)? (REF-S01/S02)
6. Tarif **0** dan **desimal** sah? Batas maksimum tarif? (TRF-B01/B03/B04)
7. Kapasitas operasional **0%** sah? **Pelampung = kuota** sah? (ALO-B03/B04)
8. SKPT **0%** dan tanggal mulai = akhir sah? (SKP-B02/B04)

## G. Usulan Phase 3 (menunggu persetujuan)
Urutan: **FW-04 baseline → FW-01/02 metrik jujur → AUTH-01..07, 09, 10 → REF-B01/B02/B04, TRF-B02/B05, ALO-B01 → sisanya**. Memakai page object yang ada (`MasterLain`, `limit.pages.ts`, `kapasitas.pages.ts`), helper bersama untuk "buat role+akun QA → login → bersihkan", tanpa rewrite framework. TC `[perlu konfirmasi]` diotomatisasi sebagai **pencatat perilaku** (bukan PASS/FAIL) sampai PM menjawab.
