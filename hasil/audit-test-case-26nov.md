# Laporan Audit Daftar Test Case — Automation CMS ASDP · 26 Nov 2026

## Context
Sesi baru, tahap 1 = **audit daftar test case** (tanpa ubah kode/konfigurasi, tanpa menjalankan test yang mengubah data).
Sumber yang dibaca: `PLAN.md`, `PLAN-SESI-BARU.md`, `PLAN-UJI-SHEET-6-MODUL.md`, `hasil/audit-aksi.md`, `hasil/pesan-dev-pm-26nov.md`, `hasil/rekap-*.csv`, `rekap-reporter.ts`, `playwright.config.ts`, `jalankan-semua.bat`, memori standar.
Catatan: **CLAUDE.md dan progress.md tidak ada** di projek; peran keduanya dipegang `PLAN.md` + `PLAN-SESI-BARU.md`.
Satu-satunya perintah yang dijalankan: `npx playwright test --list` (hanya mendaftar, tidak membuka CMS, tidak mengubah data).

## 1. Angka utama
| Hal | Nilai |
|---|---|
| Total test terdaftar | **1.153** di 99 file (UI 858 · API/lama 295) — bukan ±1.270 seperti di PLAN-SESI-BARU |
| Label UI | Positif 435 · Negatif 186 · Edge 69 · Dampak 78 · **Temuan 84** · gabungan/lain 6 |
| Modul UI ber-automation | 40 kelompok spec (±30 menu) |
| Modul **tanpa satu pun run tersimpan yang benar-benar jalan** | 14: tarif-komponen, tarif-promo, role-izin, pengguna, refund-config, refund-fm, limit-transaksi, jenis-kapal, kendaraan, kru, grup-jadwal, menu-restoran, transfer-kuota, (kategori/master sejak 24 Nov ikut run 25 Nov yang **457 dilewati**) |
| "Run" 25 Nov 15:33 (457 dilewati) & 26 Nov 08:59 (136 dilewati) | **Bukan run sungguhan** — hasil `npx playwright test --list` yang ikut menulis laporan (durasi 0 dtk, tanpa file `-ubah`). Login KL-02 **tidak rusak** (auth.json diperbarui 26/11 10:48). Diperbaiki 26/11: reporter tidak menulis laporan bila tidak ada test yang dijalankan. **`jalankan-semua.bat` belum pernah tercatat dijalankan.** |
| Run hijau terakhir | Customer Care 26/11 (23/24, CC-12 gagal), Aturan Harga 26/11 (26 lulus, 6 dilewati), SKPT 26/11 (20/20) |

## 2. Matriks cakupan per modul (UI)
Keterangan: angka = jumlah test; **0 = celah standar**.

| Modul | Tot | Pos | Neg | Edge | Dampak | Temuan | Celah utama |
|---|---|---|---|---|---|---|---|
| Rute & Jadwal | 91 | 40 | 25 | 8 | 5 | 13 | — |
| Notifikasi (4 halaman) | 66 | 28 | 17 | 5 | 12 | 4 | — |
| Kapal | 48 | 19 | 13 | 4 | 5 | 7 | — |
| Pelabuhan | 47 | 23 | 10 | 4 | 7 | 3 | — |
| Golongan | 41 | 20 | 11 | 2 | 4 | 4 | — |
| Komponen/Grup/Pajak Tarif | 34 | 20 | 10 | **0** | 4 | 0 | Edge 0 (P1) |
| Aturan Harga | 32 | 15 | 10 | 3 | 2 | 2 | Setujui/Tolak ⛔ checker |
| Kelas Penumpang | 31 | 15 | 4 | 3 | 5 | 4 | — |
| Kategori Barang | 30 | 14 | 3 | 4 | 6 | 3 | — |
| Cabang | 29 | 15 | 5 | 2 | 4 | 3 | — |
| Kategori Penumpang | 27 | 14 | 5 | **0** | 4 | 4 | Edge 0 (siklus KG-30..38 auto-skip "Blocked data") |
| Perusahaan | 27 | 13 | 5 | 2 | 7 | 0 | — |
| Promo/Voucher/Markup | 25 | 20 | 3 | 2 | **0** | 0 | Dampak harga web 0 (⛔ WAF 403) |
| Customer Care | 24 | 14 | 5 | 1 | 1 | 3 | — |
| Tarif Dasar | 23 | 9 | 5 | 2 | 3 | 4 | — |
| Transfer Kuota | 21 | 11 | 6 | 3 | 1 | 0 | Setujui/Tolak ⛔ checker |
| SKPT | 20 | 12 | 5 | 1 | 2 | 0 | — |
| Keberangkatan (10 spec) | 123 | 65 | 19 | 17 | **0** | 21 | Dampak ke web 0 (oversell/kuota web) |
| Kru | 18 | 12 | 5 | 1 | **0** | 0 | Dampak 0 |
| Kendaraan | 15 | 12 | 2 | 1 | **0** | 0 | Dampak 0 |
| Role & Izin | 14 | 10 | 2 | **0** | 2 | 0 | Edge 0; **tidak ada uji "user role terbatas tidak bisa buka menu lain"** |
| Template Alokasi | 13 | 5 | 2 | 2 | 0 | 4 | — |
| Jenis Kapal | 13 | 7 | 2 | 1 | 3 | 0 | — |
| Pengguna | 10 | 7 | 3 | **0** | **0** | 0 | Edge & Dampak 0 (P1); tidak ada spec read-only |
| Limit Transaksi | 9 | 6 | 3 | **0** | **0** | 0 | Edge & Dampak 0 (P1) |
| Konfigurasi Refund | 7 | 6 | 1 | **0** | **0** | 0 | Edge & Dampak 0 (P1, uang) |
| Refund & Force Majeure | 5 | 3 | 2 | **0** | **0** | 0 | aksi akhir N/A (butuh booking) |
| Penambahan Kuota | 5 | 2 | 1 | 0 | 1 | 0 | ⛔ crash KQ-T01 |
| Grup Jadwal / Menu Restoran | 5 / 5 | — | — | — | 0 | — | ⛔ GJ-T01 / MR-T01 |
| **Belum ada automation** | — | | | | | | Penjadwalan, Penjadwalan Grup, Reservasi, Pembayaran, 6 menu Konten Web |

## 3. Temuan audit (kualitas daftar TC)
Urut dari yang paling berdampak:

1. **Belum terbukti hijau (risiko terbesar).** 14 modul baru tidak punya satu pun run tersimpan yang benar-benar jalan (kemungkinan dulu dijalankan dengan `--reporter=line`, jadi tanpa rekap). Klaim "✅ aksi lengkap" di PAPAN ANGKA belum punya bukti run. *(Koreksi 26/11: dugaan awal "login KL-02 gagal" salah — dua laporan "semua dilewati" berasal dari `--list`.)*
2. **84 test `[Temuan]` + test lain berstatus LULUS padahal mencatat bug** (pola `cekTemuan` menelan kegagalan). Contoh: SK-12 "Penumpang 0% seharusnya ditolak" → LULUS dengan temuan SK-T01. Laporan terlihat hijau padahal ada bug (kesalahan #3 di memori evaluasi).
3. **Oracle test salah/lemah**: SK-12 — pesan aktual "Pilih minimal satu rute / Tanggal wajib" artinya rute & tanggal tidak diisi, jadi validasi 0% **tidak pernah benar-benar diuji**; temuan SK-T01 berpotensi *false positive*. Pola serupa perlu dicek di TC negatif lain yang hanya mengisi satu field.
4. **ID test & ID temuan bentrok antar modul** (membingungkan laporan Notion/PM):
   - `KB-01..04, KB-10..14, KB-T01, KB-T02` dipakai Kategori Barang **dan** Keberangkatan-Barang.
   - `KK-01..05, KK-10..14, KK-T01..T03` dipakai Kelas Penumpang **dan** Keberangkatan-Korporasi.
   - `PR-01, PR-20, PR-30` (+ temuan `PR-T01` promo vs `PR-T02` perusahaan) dipakai Perusahaan **dan** Promo.
   - `PL-39, PL-40` ada di pelabuhan-ubah **dan** rute-ubah.
5. **Label kategori tidak standar**: 6 test berlabel gabungan (`Positif/Dampak`, `Negatif/Edge`, `Positif/Edge`), 1 label dinamis (`${lolos ? 'Edge':'Negatif'}`), 1 `[Eksplorasi]` (KL-03) → matriks % bisa salah hitung.
6. **Celah standar di modul Prioritas 1**: Edge = 0 di Komponen Tarif, Role/Izin, Pengguna, Limit Transaksi, Konfigurasi Refund, Refund/FM; Dampak = 0 di Pengguna, Limit, Konfigurasi Refund, Promo (sesuai Tahap B4 yang belum dikerjakan).
7. **Uji aturan inti bisnis (invariant) belum ada**: harga web = harga CMS (di luar TR-42), data Nonaktif tidak tampil di web (lintas modul), sisa kuota ≥ 0 & alokasi ≤ kapasitas, akses role terbatas ditolak (FCM-02-09/10). Ini Tahap B5 & B3.
8. **Ketergantungan data bersama/hardcode** → tidak deterministik: mis. SK-17 "pilihan Rute = 4 rute aktif", KG-30..38 auto-skip karena master Lansia diubah, keberangkatan memakai data LMB-PGA asli.
9. **Test dilewati bersyarat** cukup banyak (rute-ubah 43, notifikasi-aksi 40, tarif-komponen-ubah 20 titik `skip`) — sebagian sah (gate `ALLOW_PERMANEN`, `AH_CHECKER`), tapi alasan skip tidak semuanya muncul sebagai "Blocked + alasan" di laporan.
10. **`jalankan-semua.bat` tidak mencakup 295 test proyek `api`** (branch-* 117, capacity-*, login) dan file lama/contoh (`example.spec.ts`, `smoke`, `profile`, `outlet`, `dropoff`, `jadwal*`) belum jelas masih dipakai atau sampah.
11. **Gagal yang belum ditriase**: CC-12 (cari "Booking" di Retensi, 26/11) dan TR-42 (ENOENT trace — 🔧 masalah alat, bukan aplikasi).
12. Lain-lain: `playwright.config backup.txt` & shortcut `.lnk` di root; git banyak perubahan belum di-commit (hanya `hasil/belajar-flow-cms.html` untracked saat ini — kondisi baik).

## 4. Usulan langkah berikutnya (menunggu persetujuan — belum dikerjakan)
Urutan disarankan, tiap langkah tetap minta izin:
1. **Simpan laporan ini** ke `hasil/audit-test-case-26nov.md` (satu-satunya perubahan file).
2. **Tahap A – buktikan hijau**: cek penyebab login KL-02 gagal (baca saja), lalu dengan izin jalankan 14 modul belum-terbukti satu per satu (P1 dulu) → triase 3 kotak.
3. **Rapikan daftar TC (perlu izin ubah kode, tanpa ubah logika)**: ganti prefiks ID bentrok (usul: Keberangkatan-Barang `KBR-`, Keberangkatan-Korporasi `KKO-`, Promo `PM-`), satukan label ke 4 kategori + Temuan, perbaiki oracle SK-12.
4. **Status temuan terpisah dari lulus**: usul reporter menghitung "LULUS dengan temuan" sebagai kotak tersendiri (🐞) di rekap & laporan.
5. **Tambah TC celah P1** (Edge/Dampak/invariant/role terbatas) — daftar TC ditunjukkan dulu sebelum menulis kode (Tahap B).

## 5. Hasil Tahap A — "buktikan hijau" (26 Nov 13:45–14:15)
Tiap run: login ulang KL-02 → modul → rekap & laporan tersimpan di `hasil/rekap-2026-11-26_*.csv` → cek sisa data QA lewat API (baca saja).

| Modul | Lulus / Total | Dilewati | Gagal | Temuan (semua lama) | Data QA | Status |
|---|---|---|---|---|---|---|
| Pajak, Komponen Tarif, Grup Komponen | 34/34 | 0 | 0 | KM-T02 | bersih | ✅ |
| Markup, Voucher, Promo | 24/25 | 1 (VC-01 🔧) | 0 | MK-T01, MK-T02, VC-T01, VC-T02, PR-T01 | bersih | ⛔ simpan 403 WAF |
| Role & Izin | 14/14 | 0 | 0 | RL-T01 | bersih | ✅ |
| Pengguna | 10/10 | 0 | 0 | PG-T01 | bersih | ✅ |
| Konfigurasi Refund | 7/7 | 0 | 0 | — | bersih | ✅ |
| Refund & Force Majeure | 5/5 | 0 | 0 | — | tidak membuat data | 🟨 aksi akhir N/A |
| Limit Transaksi | 9/9 | 0 | 0 | — | bersih | ✅ |
| Jenis Kapal, Kendaraan, Kru, Grup Jadwal, Menu Restoran, Transfer Kuota | 72/77 | 5 (gerbang `ALLOW_PERMANEN`) | 0 | KD-T01/T02/T03, KR-T03, GJ-T01, MR-T01, TF-T02 | bersih | ✅ · Grup Jadwal & Menu Restoran ⛔ |
| **Total** | **175/181** | **6** | **0** | 15 temuan tercatat ulang, 0 baru | — | — |

**Koreksi angka §1:** semua 14 modul "belum terbukti hijau" kini punya bukti run 26 Nov. Prioritas 1: 8 ✅ · 2 🟨 (Refund, Force Majeure) · 3 ⛔ (Markup, Voucher, Promo).

**Test lemah 🔧 — ✅ DIPERBAIKI 26 Nov 14:29** (run ulang 57/57 + RF-10 1/1 lulus, data QA bersih):
- SK-12 → dipindah ke `skpt-ubah.spec.ts`, form diisi lengkap: **0% ditolak, tidak tersimpan → temuan SK-T01 ternyata false positive, dicabut** (juga dari pertanyaan PM D2 bagian 0%).
- PG-22 → Alamat, Role GUEST, Outlet ADONARA terbukti tersalin; username kosong.
- RF-10 → jadwal dipilih, kode palsu memberi pesan "Kode booking atau nomor tiket tidak ditemukan pada jadwal terpilih". (Percobaan pertama lulus palsu karena mencocokkan teks tabel di belakang dialog — sudah dipersempit ke dialog.)
- VC-01 → memakai campaign mana saja yang ada; tidak lagi dilewati.

Rincian masalah awal:
- SK-12 — rute & tanggal tidak diisi, validasi 0% tidak pernah teruji.
- PG-22 — "form terisi" tidak dicek (NRP & Nama kosong, test tetap lulus).
- RF-10 — "kode booking tidak ditemukan" tidak dijalankan (kolom masih terkunci).
- VC-01 — bergantung campaign contoh "VOUCHER NEW USER WL" yang sudah tidak ada → dilewati.

**Pengamatan baru (perlu konfirmasi, belum dicatat sebagai temuan):**
- Tabel **Konfigurasi Refund di dev kosong total** (0 aturan asli) → alur refund nanti tidak punya aturan hitung.
- **4 kapal QA lama** (QAFERRY01, QAROPAXEXP01, QABUSAIR01, QAWTAXI01) ikut tampil di daftar **Kendaraan** ("Travel / Shuttle") → mirip pola CB-T09 (data satu master bocor ke master lain).

## Verifikasi
Audit ini read-only; angka dapat dicek ulang dengan `npx playwright test --list` (ALLOW_WRITE=1) dan membuka `hasil/rekap-2026-11-*.csv`.
