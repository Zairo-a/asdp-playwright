# AUDIT AUTOMATION COVERAGE — CMS ASDP · 27 Nov 2026

> Branch `automation/uji-aksi-p1` · commit `03980b9` · audit hanya membaca (read-only).
> Tidak ada source code yang diubah, tidak ada test yang dibuat atau dijalankan, dan `laporan-reporter.ts` tidak dibuka.

## 0. Sumber & cara audit
| Sumber | Dipakai untuk |
|---|---|
| `hasil/audit-aksi.md` (25 Nov) | daftar halaman CMS & semua tombol aksi per halaman (hasil crawl sidebar) |
| `hasil/audit-test-case-26nov.md`, `PLAN.md`, `PLAN-SESI-BARU.md` | konteks, temuan, gerbang skip |
| `tests/UI/*.spec.ts` (69 file, 840 judul test statis; 858 terdaftar) | memetakan fitur → ID test (dibaca dari judul test) |
| `hasil/rekap-2026-11-26_19-50 / 21-01 / 21-40` + `rekap-2026-11-27_09-23 / 09-32` | bukti status run terakhir per test (status terbaru menang) |
| `playwright-report/index.html` (27/11 09:45) | dicek: 15 test Template Alokasi & KA-X10..13 berstatus **skipped** |
| Sheet `[ARSxTBK] Test Case Detail` (dibaca saja) | 513 TC manual, **230 TC berplatform CMS** dipetakan satu per satu ke automation |

**Definisi status cakupan**
- ✅ **Valid** — ada test yang menjalankan aksi itu sungguhan dan memverifikasi hasilnya, dengan bukti run tersimpan LULUS. Test `[Temuan]` yang berhasil mendeteksi bug juga dihitung valid (test-nya bekerja; bug-nya ada).
- 🟨 **Partial** — ada test, tetapi: hanya sebagian langkah/ekspektasi, hanya sisi CMS (sisi web/channel tidak), dikunci gerbang (`ALLOW_PERMANEN`, dll.) sehingga tidak ikut run rutin, atau **tidak ada bukti run lulus tersimpan**.
- ❌ **Belum** — fitur ada dan bisa diuji sekarang, tetapi belum ada test.
- ⛔ **Blocked** — tidak bisa diuji sekarang: prasyarat tidak ada (reservasi/pembayaran, akun checker), bug aplikasi menghalangi (crash, WAF 403), fitur/menu tidak ada di dev, atau sengaja dilarang (aksi merusak data asli).

"Fitur" di audit ini = satu baris aksi/kelompok aksi di tabel detail §6 (mis. "Tambah + validasi", "Hapus massal"). Angka tergantung tingkat rincian ini — angka ini **bukan** jumlah test.

## 1. Ringkasan angka
| Hal | Nilai |
|---|---|
| **Total modul** | **44** baris modul: 33 sudah ada automation · 10 belum ada automation sama sekali · 1 tanpa aksi (Dashboard & Overview, N/A) |
| **Total halaman** | **59** halaman/tab (47 di modul ber-automation, termasuk 2 halaman web Pusat Bantuan/Kontak) · 10 belum · 2 N/A |
| **Total fitur/aksi ditemukan** | **343** |
| ✅ Valid | **195** (57%) |
| 🟨 Partial | **25** (7%) |
| ❌ Belum automated | **70** (20%) — 58 di antaranya di 10 modul tanpa automation |
| ⛔ Blocked | **53** (15%) |
| **Skenario sudah automated** (✅ + 🟨) | **220 / 343 fitur (64%)** · 858 test UI terdaftar (+295 test API/lama di luar audit ini) |
| **Skenario belum automated** (❌ + ⛔) | **123 / 343 fitur (36%)** — 70 bisa dikerjakan sekarang, 53 menunggu prasyarat |
| TC manual platform CMS | **230**: ✅ 72 · 🟨 34 · ❌ 24 · ⛔ 100 → **setara manual (✅) baru 31%**; tanpa yang Blocked: 72/130 = **55%** |

**Kesimpulan:** coverage automation **belum setara** QA manual. Yang sudah kuat: master data, Kapal, Keberangkatan & Alokasi, SKPT, Tarif Fase 2, Customer Care. Yang lemah: akses berbasis role, alur approval (maker-checker), Fase 3 tarif, konten web, Penjadwalan, dan semua yang menyentuh reservasi/pembayaran. **Tidak ada modul yang diklaim 100%** di luar baris yang tiap aksinya punya ID test dan bukti run (lihat §6).

### 1a. Ringkasan per FRD (TC manual platform CMS)
| FRD | TC CMS | ✅ | 🟨 | ❌ | ⛔ |
|---|---|---|---|---|---|
| FCA | 16 | 1 | 3 | 3 | 9 |
| FCAP | 54 | 26 | 13 | 4 | 11 |
| FCAP-AL | 9 | 5 | 1 | 1 | 2 |
| FCC | 21 | 15 | 0 | 1 | 5 |
| FCM | 14 | 0 | 1 | 1 | 12 |
| FKM | 11 | 5 | 1 | 0 | 5 |
| FNM | 6 | 4 | 2 | 0 | 0 |
| FNM-AL | 2 | 0 | 1 | 1 | 0 |
| FRB | 9 | 0 | 0 | 0 | 9 |
| FRB-AL | 2 | 0 | 0 | 0 | 2 |
| FRC | 10 | 2 | 3 | 0 | 5 |
| FREF | 10 | 2 | 1 | 3 | 4 |
| FRM | 10 | 0 | 0 | 0 | 10 |
| FRP | 4 | 0 | 0 | 0 | 4 |
| FRT | 19 | 4 | 5 | 2 | 8 |
| FUAM | 31 | 7 | 2 | 8 | 14 |
| FUAM-AL | 2 | 1 | 1 | 0 | 0 |
| **Total** | **230** | **72** | **34** | **24** | **100** |

Catatan: 100 TC Blocked sebagian besar sama dengan status manual (reservasi/pembayaran, menu tidak ada di dev, SSO/MFA, reporting). Automation tidak bisa menutupnya sebelum dev menyiapkan prasyarat.

## 2. Temuan audit tentang BUKTI (penting sebelum klaim angka)
1. **Template Alokasi Rute belum punya bukti lulus tersimpan.** PLAN-SESI-BARU menulis "Template 11/11 lulus", tetapi rekap CSV terakhir yang memuat Template (26/11 malam) berisi test versi lama yang GAGAL, dan `playwright-report` terakhir (27/11 09:45) menandai ke-15 test Template + KA-X10..13 **skipped**. `.last-run.json` = passed, tapi tanpa daftar test. → Status dibuat 🟨 sampai ada rekap run yang tersimpan.
2. **RJ-67 masih GAGAL di rekap tersimpan terakhir** (`rekap-2026-11-27_09-32-16.csv`). Karena `rute-ubah.spec.ts` berjalan serial, **16 test setelahnya ikut DILEWATI**: RJ-58/59/60 (duplikasi, sembunyikan, hapus rute), RJ-47/48, RJ-33..36/38, PL-39/40, RJ-T05/T06/T10, RJ-74. Perbaikan `bukaMenu` ada di commit 03980b9 tetapi belum ada rekap lulus tersimpan. **Cek juga sisa data QA rute** — langkah Hapus rute (RJ-38) dilewati di run itu.
3. **Gerbang skip menyembunyikan aksi dari run rutin:** `ALLOW_PERMANEN` (7 test Notifikasi + 5 Transfer Kuota), `AH_CHECKER` (6 Aturan Harga), `FERIZY_READY` (4 dampak web Keberangkatan), `web-auth.json` (3 lonceng web). Aksi-aksi ini terakhir terbukti saat eksplorasi 24–25 Nov, bukan di run penuh.
4. **Kategori Penumpang**: 8 dari 9 test `-ubah` dilewati ("Blocked data": Lansia 60–∞) → Tambah/Ubah/Nonaktif/Hapus satuan **tidak teruji** sejak 25 Nov; hanya KG-M1 yang jalan.
5. Rekap gabungan run penuh + ulang: 858 test → lulus 762 · lulus setelah ulang 17 · dilewati 66 · gagal 13 (termasuk nama test lama Template yang sudah tidak ada di kode). Angka ini **bukan** run bersih tunggal.
6. Status `[Temuan]` yang lulus dihitung ✅ di sini karena test-nya bekerja; di laporan PM, tetap pisahkan sebagai bug terbuka (RJ-T27, TA-T03, dst.).
7. Beberapa fitur hanya ditandai dari `audit-aksi.md` (mis. Export Jadwal Rute) karena tidak ditemukan ID test yang jelas di judul → perlu dicek ulang saat Tahap B.

## 3. Modul dengan coverage rendah
Urut dari risiko bisnis tertinggi (Valid % = fitur ✅ / semua fitur modul):

| Modul | Prio | Valid % | Penyebab utama | Bisa diperbaiki sekarang? |
|---|---|---|---|---|
| Reservasi (CMS), Pembayaran | P1 | 0% | belum ada spec; aksi inti butuh sandbox | **Ya, sebagian**: read-only (tampilan, filter, validasi tanpa submit) |
| Template Alokasi Rute | P1 | 17% | test baru tanpa bukti run | **Ya**: cukup jalankan & simpan rekap |
| Aturan Harga | P1 | 22% | maker-checker (butuh akun checker) | Tidak — tunggu akun checker kedua |
| Markup, Voucher, Promo | P1 | 27% | simpan diblokir WAF 403 | Tidak — tunggu dev; Export bisa ditambah |
| Transfer Kuota | P1 | 29% | Ajukan/Batalkan di gerbang ALLOW_PERMANEN; Setujui/Tolak butuh checker | Sebagian (keputusan user soal data permanen) |
| Konfigurasi Refund | P1 | 62% | Edge 0%/100% belum; approval ❓ | **Ya** |
| Role & Izin, Pengguna | P1 | 67% | **belum ada uji "user role terbatas"** (FCM-02-10, FUAM-02-05) | **Ya** — risiko akses tanpa izin |
| Jadwal Rute | P1 | 65% | 6 aksi Partial karena rantai serial putus di RJ-67 | **Ya**: run ulang setelah fix |
| Kategori Penumpang | P2 | 44% | data master Lansia 60–∞ memblokir siklus | Ya, bila test memakai rentang lain / kategori Nonaktif |
| Penambahan Kuota | P2 | 25% | halaman crash KQ-T01 | Tidak — tunggu dev |
| Grup Jadwal, Menu Restoran | P3 | 29–33% | GJ-T01, MR-T01 | Tidak — tunggu dev |
| Penjadwalan, Penjadwalan Grup | P2/P3 | 0% | belum ada spec | Ya, dengan jadwal QA / tanggal jauh |
| Konten web (Halaman, Blog, Banner, FAQ, Galeri, Popup) | P3 | 0% | belum ada spec | Ya — konten QA lalu batal publikasi & hapus |

## 4. Rekomendasi urutan perbaikan
Prinsip: **buktikan dulu yang sudah ada → tutup celah P1 yang bisa diuji sekarang → baru modul baru.** Setiap langkah tetap minta izin user sebelum menjalankan/mengubah apa pun.

1. **Buktikan hijau (≤ 30 menit, tanpa kode baru).** Run tersimpan untuk `jalankan-rute.bat` (rute-ubah lengkap tanpa skip serial) dan Template Alokasi; cek sisa data QA rute. Ini mengubah ±12 fitur 🟨 → ✅ bila lulus.
2. **Akses berbasis role (P1, risiko akses tanpa izin).** User QA dengan role terbatas: menu yang tidak diizinkan tidak tampil + URL langsung ditolak; role tanpa akses; hapus role yang masih dipakai user; login akun Nonaktif ditolak. Menutup FCM-02-10, FUAM-02-04/05/06, FCAP-31-02, FRT-05-04, FCC-09-16, FNM-AL-02-02 (8 TC ❌).
3. **Celah kecil P1 yang bisa langsung diuji:** Konfigurasi Refund 0%/100% (FREF-01-03), Pengguna Hapus→Batal & reset password/suspensi bila ada (FUAM-01-05/06), Export Markup/Voucher/Promo, Aturan Harga tumpang tindih sampai Ringkasan (FRT-02-03), pelampung = kuota (FCAP-03-02), kuota gratis per pelabuhan & 0 (FCAP-20-01/03, AL-01-02), tarif import nilai negatif (FRT-01-03).
4. **Keputusan user untuk gerbang:** apakah `ALLOW_PERMANEN` boleh dijalankan berkala (Notifikasi & Transfer) — kalau ya, 10 fitur 🟨 → ✅.
5. **Kategori Penumpang:** ubah data uji siklus agar tidak bentrok dengan Lansia 60–∞ (mis. kategori QA Nonaktif sejak awal) → 5 fitur ⛔ → ✅.
6. **Reservasi & Pembayaran read-only** (tampilan, filter, validasi tanpa submit) — tanpa membuat booking.
7. **Penjadwalan / Penjadwalan Grup** — read-only + aksi pada jadwal QA / tanggal jauh.
8. **Konten web** (6 menu, 43 fitur) — CRUD + publikasi konten QA lalu batalkan & hapus; menutup FCA-07-01..03.
9. **Menunggu dev/PM (catat sebagai Blocked, jangan dipaksa):** akun checker kedua (Aturan Harga, Transfer, approval kapasitas), WAF 403 Fase 3, crash KQ-T01, GJ-T01/MR-T01, sandbox reservasi & pembayaran, integrasi web (`FERIZY_READY`), RJ-T23.

Perkiraan dampak bila langkah 1–5 selesai dan lulus: ✅ fitur naik dari 195 menjadi ±230–235 (±67–69%), TC manual CMS ✅ dari 72 menjadi ±95 (±41%; ±73% dari TC yang tidak Blocked). Angka ini perkiraan, bukan klaim.

## 5. Ringkasan per modul
| # | Modul | Prio | Hal. | Fitur | ✅ | 🟨 | ❌ | ⛔ | Valid % |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Notifikasi | P2 | 4 | 31 | 22 | 7 | 0 | 2 | 71% |
| 2 | Kapal | P1 | 1 | 9 | 9 | 0 | 0 | 0 | 100% |
| 3 | Jadwal Rute | P1 | 2 | 20 | 13 | 6 | 0 | 1 | 65% |
| 4 | Kategori Penumpang | P2 | 1 | 9 | 4 | 0 | 0 | 5 | 44% |
| 5 | Kategori Barang & Hewan | P2 | 1 | 8 | 6 | 1 | 0 | 1 | 75% |
| 6 | Kelas Penumpang | P2 | 1 | 7 | 7 | 0 | 0 | 0 | 100% |
| 7 | Golongan Kendaraan | P2 | 1 | 4 | 4 | 0 | 0 | 0 | 100% |
| 8 | Cabang | P2 | 1 | 4 | 4 | 0 | 0 | 0 | 100% |
| 9 | Perusahaan | P2 | 1 | 5 | 5 | 0 | 0 | 0 | 100% |
| 10 | Pelabuhan (Outlet) | P2 | 1 | 7 | 6 | 1 | 0 | 0 | 86% |
| 11 | Tarif Fase 2 — Pajak, Komponen & COA, Grup Komponen | P1 | 3 | 14 | 13 | 1 | 0 | 0 | 93% |
| 12 | Tarif Dasar & Riwayat Perubahan Tarif | P1 | 2 | 9 | 8 | 0 | 0 | 1 | 89% |
| 13 | Aturan Harga | P1 | 1 | 9 | 2 | 0 | 1 | 6 | 22% |
| 14 | Markup, Voucher, Promo (Tarif Fase 3) | P1 | 3 | 11 | 3 | 0 | 1 | 7 | 27% |
| 15 | Jenis Kapal | P2 | 1 | 5 | 5 | 0 | 0 | 0 | 100% |
| 16 | Limit Transaksi | P1 | 1 | 6 | 4 | 0 | 0 | 2 | 67% |
| 17 | Kendaraan | P2 | 1 | 9 | 9 | 0 | 0 | 0 | 100% |
| 18 | Kru | P2 | 1 | 8 | 8 | 0 | 0 | 0 | 100% |
| 19 | Grup Jadwal | P3 | 1 | 7 | 2 | 0 | 1 | 4 | 29% |
| 20 | Menu Restoran | P3 | 1 | 6 | 2 | 0 | 1 | 3 | 33% |
| 21 | Role & Izin Akses | P1 | 2 | 12 | 8 | 0 | 3 | 1 | 67% |
| 22 | Pengguna | P1 | 1 | 9 | 6 | 1 | 2 | 0 | 67% |
| 23 | Konfigurasi Refund | P1 | 1 | 8 | 5 | 0 | 2 | 1 | 62% |
| 24 | Refund | P1 | 1 | 3 | 2 | 0 | 0 | 1 | 67% |
| 25 | Force Majeure | P1 | 1 | 2 | 1 | 0 | 0 | 1 | 50% |
| 26 | Kuota SKPT | P1 | 1 | 8 | 8 | 0 | 0 | 0 | 100% |
| 27 | Keberangkatan & Alokasi | P1 | 2 | 12 | 11 | 0 | 0 | 1 | 92% |
| 28 | Template Alokasi Rute | P1 | 1 | 6 | 1 | 5 | 0 | 0 | 17% |
| 29 | Transfer Kuota | P1 | 2 | 7 | 2 | 3 | 0 | 2 | 29% |
| 30 | Penambahan Kuota | P2 | 1 | 4 | 1 | 0 | 0 | 3 | 25% |
| 31 | Hapus Akun & Data Pribadi | P2 | 2 | 8 | 6 | 0 | 1 | 1 | 75% |
| 32 | Kebijakan Retensi PDP | P2 | 1 | 6 | 5 | 0 | 0 | 1 | 83% |
| 33 | Pusat Bantuan & Kontak (web) | P3 | 2 | 4 | 3 | 0 | 0 | 1 | 75% |
| 34 | Penjadwalan | P2 | 1 | 10 | 0 | 0 | 10 | 0 | 0% |
| 35 | Penjadwalan Grup | P3 | 1 | 2 | 0 | 0 | 2 | 0 | 0% |
| 36 | Reservasi (CMS) | P1 | 1 | 6 | 0 | 0 | 2 | 4 | 0% |
| 37 | Pembayaran (channel) | P1 | 1 | 5 | 0 | 0 | 1 | 4 | 0% |
| 38 | Halaman | P3 | 1 | 7 | 0 | 0 | 7 | 0 | 0% |
| 39 | Blog / Artikel | P3 | 1 | 7 | 0 | 0 | 7 | 0 | 0% |
| 40 | Banner Promo | P3 | 1 | 7 | 0 | 0 | 7 | 0 | 0% |
| 41 | FAQ | P3 | 1 | 7 | 0 | 0 | 7 | 0 | 0% |
| 42 | Galeri | P3 | 1 | 8 | 0 | 0 | 8 | 0 | 0% |
| 43 | Popup | P3 | 1 | 7 | 0 | 0 | 7 | 0 | 0% |
| 44 | Dashboard & Overview | N/A | 2 | 0 | 0 | 0 | 0 | 0 | N/A |
| | **Total** | | **59** | **343** | **195** | **25** | **70** | **53** | **57%** |

## 6. Detail fitur → test per modul

### 1. Notifikasi (P2)
Halaman: Kategori, Template, Trigger Otomatis, Kirim Notifikasi · Spec: `notifikasi*.spec.ts, notifikasi-aksi-ubah.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Kategori: daftar, cari, filter | ✅ Valid | NT-01..03 |  |
| Kategori: Tambah + validasi | ✅ Valid | NT-30..32, NT-04..07 |  |
| Kategori: Ubah | ✅ Valid | NT-33 |  |
| Kategori: Nonaktifkan/Aktifkan | ✅ Valid | NA-02, NT-45 |  |
| Kategori: Hapus (& ditolak bila dipakai) | ✅ Valid | NT-46, NT-43 |  |
| Kategori: Hapus massal | ✅ Valid | NA-03 |  |
| Kategori: Export | ✅ Valid | NA-01 |  |
| Template: Tambah + validasi placeholder/SMS | ✅ Valid | NT-35, NT-37, NT-10..15 |  |
| Template: Ubah (kode terkunci) | ✅ Valid | NA-11, NT-38 |  |
| Template: Pratinjau | ✅ Valid | NA-10, NT-13 | NT-T03 |
| Template: Riwayat versi | ✅ Valid | NA-11 |  |
| Template: Tambah varian kanal | ✅ Valid | NA-12, NA-13 |  |
| Template: Nonaktifkan → hilang dari pilihan | ✅ Valid | NA-14, NT-44 |  |
| Template: Hapus template yang dipakai kampanye | 🟨 Partial | NA-50 | gerbang ALLOW_PERMANEN → dilewati di run rutin |
| Trigger: Tambah + validasi | ✅ Valid | NT-42, NA-20, NT-21..23 |  |
| Trigger: Ubah delay | ✅ Valid | NA-21 | temuan NA-T06 |
| Trigger: Aktif/Nonaktif | ✅ Valid | NA-22 |  |
| Trigger: Lihat log | ✅ Valid | NA-23 |  |
| Trigger: Hapus massal | ✅ Valid | NA-24 |  |
| Kirim: wizard 4 langkah + validasi | ✅ Valid | NT-20, NT-40, NT-41 |  |
| Kirim: Simpan draft | 🟨 Partial | NA-30 | ALLOW_PERMANEN (kampanye tak bisa dihapus) |
| Kirim: Lanjutkan / Duplikat draft | 🟨 Partial | NA-30, NA-31 | ALLOW_PERMANEN |
| Kirim: Hapus draft | ⛔ Blocked | NT-T01 | fitur tidak ada (temuan) |
| Kirim: Terjadwal → Jeda → Lanjutkan → Batalkan | 🟨 Partial | NA-32 | ALLOW_PERMANEN |
| Kirim: Kirim sekarang | 🟨 Partial | NA-33 | ALLOW_PERMANEN; temuan NA-T07 |
| Kirim: Ubah kampanye | 🟨 Partial | NA-36 | ALLOW_PERMANEN |
| Kirim: jadwal Berulang | 🟨 Partial | NA-37 | ALLOW_PERMANEN |
| Kirim: jadwal Relatif | ✅ Valid | NA-38 | temuan NA-T08 |
| Kirim: Batas per pengguna | ✅ Valid | NA-39 |  |
| Kirim: penerima CSV / segmen / rute | ✅ Valid | NA-34, NA-3A | temuan NA-T03, NA-T11 |
| Dampak: notifikasi masuk lonceng web | ⛔ Blocked | NA-40..42 | web-auth.json belum ada (Turnstile) — diuji manual user |

### 2. Kapal (P1)
Halaman: Kapal · Spec: `kapal*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, sort, Tampilan kolom, paginasi | ✅ Valid | KP-01..14 |  |
| Tambah 5 langkah + validasi tiap langkah | ✅ Valid | KP-40, KP-15..31 | KP-T02/T03/T05 |
| Ubah Data | ✅ Valid | KP-43, KP-29 | KP-T06 |
| Batal ubah | ✅ Valid | KP-44, KP-23 |  |
| Nonaktifkan/Aktifkan | ✅ Valid | KP-45 |  |
| Hapus Data | ✅ Valid | KP-46 |  |
| Hapus massal (Batal & Hapus) | ✅ Valid | KP-47, KP-13 |  |
| Export | ✅ Valid | KP-11 |  |
| Dampak: form Jadwal & web Ferizy | ✅ Valid | KP-32, KP-41, KP-49 |  |

### 3. Jadwal Rute (P1)
Halaman: Jadwal Rute (daftar), Detail Rute & Jadwal · Spec: `rute*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar rute & jadwal: cari, sort, filter, paginasi | ✅ Valid | RJ-01..09, RJ-24, RJ-25 |  |
| Tambah rute + validasi | ✅ Valid | RJ-30, RJ-10..16 |  |
| Tambah jadwal + validasi | ✅ Valid | RJ-31, RJ-17..22 |  |
| Edit Rute (kapasitas, batas 1%) | ✅ Valid | RJ-39, RJ-40, RJ-23, RJ-43..45 |  |
| Edit Rute: kode bentrok ditolak | 🟨 Partial | RJ-48 | DILEWATI di run 27/11 09:32 (rantai serial putus di RJ-67) |
| Edit Jadwal (hari, tanggal akhir) | ✅ Valid | RJ-41, RJ-42 |  |
| Edit Jadwal: kode jadwal kosong | ✅ Valid | RJ-51 | mendeteksi bug RJ-T27 |
| Duplikasi rute | 🟨 Partial | RJ-28, RJ-29, RJ-58 | form diuji; simpan (RJ-58) DILEWATI 27/11 |
| Duplikasi jadwal | ✅ Valid | RJ-46 | RJ-T14 |
| Sembunyikan/Tampilkan jadwal & rute | 🟨 Partial | RJ-67, RJ-59 | RJ-67 GAGAL di rekap 27/11 09:32; perbaikan belum punya rekap tersimpan |
| Nonaktifkan jadwal | ✅ Valid | RJ-61 |  |
| Nonaktifkan rute (+Batal) | 🟨 Partial | RJ-34, RJ-47 | DILEWATI 27/11 (serial) |
| Hapus jadwal / rute / ditolak bila punya jadwal | 🟨 Partial | RJ-33, RJ-35, RJ-38, RJ-60 | DILEWATI 27/11 (serial) |
| Hapus massal jadwal | 🟨 Partial | RJ-36 | DILEWATI 27/11 (serial) |
| Export | ✅ Valid | audit-aksi ✅ |  |
| Atur Tarif | ✅ Valid | RJ-27 |  |
| Alokasi kendaraan (Normal/Reserve/Restrict, Salin dari) | ✅ Valid | RJ-54, RJ-55, RJ-62, RJ-63, RJ-65, RJ-66 | RJ-T11 |
| Dampak: keberangkatan terbentuk | ✅ Valid | RJ-32, RJ-37 |  |
| Dampak: web Ferizy (jadwal baru/nonaktif/ganti kapal) | ⛔ Blocked | RJ-71b, RJ-72, RJ-74 | Blocked bug RJ-T23 (rute baru tak dikenal web) |
| Dampak: web = CMS untuk rute asli | ✅ Valid | RJ-70, RJ-73, RJ-75 | RJ-T20/T21 |

### 4. Kategori Penumpang (P2)
Halaman: Kategori Penumpang · Spec: `kategori-penumpang*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, filter, sort, Export | ✅ Valid | KG-01..0x |  |
| Validasi form (kosong, umur, Batal) | ✅ Valid | KG-10..15 |  |
| Tambah | ⛔ Blocked | KG-30 | Blocked data: Lansia 60–∞ → semua rentang baru tumpang tindih |
| Ubah | ⛔ Blocked | KG-33 | ikut KG-30 (dilewati) |
| Nonaktifkan/Aktifkan + dampak | ⛔ Blocked | KG-34, KG-35 | ikut KG-30 |
| Hapus Data | ⛔ Blocked | KG-36 | ikut KG-30 |
| Hapus massal | ✅ Valid | KG-M1 |  |
| Dampak: pilihan di form lain | ✅ Valid | KG-20 |  |
| Dampak: sinkron ke web | ⛔ Blocked | KG-31/34 | temuan KG-T21/T23 + ikut KG-30 |

### 5. Kategori Barang & Hewan (P2)
Halaman: Kategori Barang & Hewan · Spec: `kategori-barang*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, filter, Export | ✅ Valid | KB-01..0x |  |
| Validasi & aturan Curah/Hewan | ✅ Valid | KB-10..13, KB-36 |  |
| Tambah / Ubah / Nonaktif / Hapus | ✅ Valid | KB-3x |  |
| Hapus ditolak bila dipakai kapal | ✅ Valid | KB-35 |  |
| Hapus massal | ✅ Valid | KB-M1 |  |
| Dampak: Kapal langkah 5 | ✅ Valid | KB-3x |  |
| Dampak: Keberangkatan | 🟨 Partial | KB-2x | 1 test DILEWATI: keberangkatan uji tanpa kategori barang |
| Dampak: web (opsi barang) | ⛔ Blocked | KB-T05 | fitur belum ada di web |

### 6. Kelas Penumpang (P2)
Halaman: Kelas Penumpang · Spec: `kelas-penumpang*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, filter, Export, validasi | ✅ Valid | KK-01..15 |  |
| Tambah | ✅ Valid | KK-30, KK-37 |  |
| Ubah | ✅ Valid | KK-33 |  |
| Nonaktifkan/Aktifkan | ✅ Valid | KK-34, KK-35 |  |
| Hapus (ditolak bila dipakai) | ✅ Valid | KK-36, KK-38 | KK-T07 |
| Hapus massal | ✅ Valid | KK-M1 |  |
| Dampak: Kapal & Alokasi | ✅ Valid | KK-20, KK-21, KK-31 |  |

### 7. Golongan Kendaraan (P2)
Halaman: Golongan Kendaraan · Spec: `golongan*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, sort, Export, validasi SUP | ✅ Valid | GK-01..14 |  |
| Tambah / Ubah / Nonaktif / Hapus | ✅ Valid | GK-30..41 |  |
| Hapus massal | ✅ Valid | GK-M1 |  |
| Dampak: form Kapal & web | ✅ Valid | GK-41, GK-50, GK-51a/b/c |  |

### 8. Cabang (P2)
Halaman: Cabang · Spec: `cabang*.spec.ts (+ API branch-*)`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, filter, Export, validasi | ✅ Valid | CB-01..1x |  |
| Tambah / Ubah / Nonaktif / Hapus | ✅ Valid | CB-3x | CB-T07/T09 |
| Hapus massal | ✅ Valid | CB-M1 |  |
| Dampak: pilihan pelabuhan & jumlah cabang | ✅ Valid | CB-21 |  |

### 9. Perusahaan (P2)
Halaman: Perusahaan · Spec: `perusahaan*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, filter, sort, paginasi, Export | ✅ Valid | PR-01..08 |  |
| Validasi form | ✅ Valid | PR-10..15 | PR-T02 |
| Tambah / Ubah / Nonaktif / Aktif / Hapus | ✅ Valid | PR-30..38 |  |
| Hapus massal | ✅ Valid | PR-M1 |  |
| Dampak: form Kapal & jumlah kapal/cabang | ✅ Valid | PR-20..22, PR-31, PR-36 |  |

### 10. Pelabuhan (Outlet) (P2)
Halaman: Pelabuhan · Spec: `pelabuhan*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, filter, Tampilan, Export | ✅ Valid | PL-0x, PL-10..12 |  |
| Tambah + validasi + dermaga | ✅ Valid | PL-15..21 |  |
| Ubah Data | ✅ Valid | PL-22 |  |
| Nonaktifkan/Aktifkan + dampak | ✅ Valid | PL-45..48 |  |
| Hapus ditolak bila dipakai rute | 🟨 Partial | PL-40, PL-39 | versi di rute-ubah DILEWATI 27/11; 2 test pelabuhan-ubah DILEWATI tanpa alasan |
| Hapus massal | ✅ Valid | PL-M1, PL-14 |  |
| Dampak: web Ferizy | ✅ Valid | PL-41..44 |  |

### 11. Tarif Fase 2 — Pajak, Komponen & COA, Grup Komponen (P1)
Halaman: Pajak, Komponen Tarif & COA, Grup Komponen · Spec: `tarif-komponen*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Pajak: daftar, cari, menu | ✅ Valid | PJ-01..04 |  |
| Pajak: Tambah + validasi | ✅ Valid | PJ-10..12, PJ-20 |  |
| Pajak: Ubah | ✅ Valid | PJ-21 |  |
| Pajak: Versi tarif baru / ubah / batalkan | ✅ Valid | PJ-22..25 |  |
| Pajak: Nonaktif → hilang dari Komponen | ✅ Valid | PJ-30 |  |
| Pajak: Hapus (ditolak bila dipakai) | ✅ Valid | PJ-31, KM-23 |  |
| Komponen: Tambah + validasi | ✅ Valid | KM-01..03, KM-10..12, KM-20 | KM-T02 |
| Komponen: Ubah | ✅ Valid | KM-21 |  |
| Komponen: Nonaktif + dampak Grup/Aturan Harga | ✅ Valid | KM-30 |  |
| Komponen: Hapus (ditolak bila dipakai) & massal | ✅ Valid | KM-32, KM-23 |  |
| Grup: Tambah + aturan urutan | ✅ Valid | GR-01..03, GR-10..12, GR-20 |  |
| Grup: Ubah urutan / hapus baris | ✅ Valid | GR-21, GR-22 |  |
| Grup: Nonaktif/Aktif, Hapus | ✅ Valid | GR-23..24 |  |
| Edge nilai (batas %, nilai sangat besar) | 🟨 Partial | KM-11 | hanya 1 test Edge di 3 halaman |

### 12. Tarif Dasar & Riwayat Perubahan Tarif (P1)
Halaman: Tarif Dasar (tab di rute), Riwayat Perubahan Tarif · Spec: `tarif-dasar*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Tampilan matriks & segmen | ✅ Valid | TR-01..03, TR-21 | TR-T01/T02/T04/T08 |
| Validasi input sel | ✅ Valid | TR-10, TR-11, TR-44, TR-45 | TR-T03 |
| Simpan | ✅ Valid | TR-40 |  |
| Riwayat: daftar, filter, detail versi | ✅ Valid | TR-30, TR-31, TR-41 |  |
| Rollback | ✅ Valid | TR-43 |  |
| Unduh Template | ✅ Valid | TR-04 |  |
| Unggah: file salah / tanpa perubahan | ✅ Valid | TR-05..07 |  |
| Unggah: Ajukan import dengan perubahan | ⛔ Blocked | — | TR-T09/T10: versi Terjadwal tidak pernah diterapkan & tak bisa dibatalkan |
| Dampak: harga di web Ferizy | ✅ Valid | TR-42, TR-22 |  |

### 13. Aturan Harga (P1)
Halaman: Aturan Harga · Spec: `aturan-harga*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, tab, filter, cari, menu | ✅ Valid | AH-01..08 |  |
| Wizard 4 langkah + validasi | ✅ Valid | AH-10..32 | AH-T03/T04 |
| Simpan & ajukan | ⛔ Blocked | AH-40 | dikunci AH_CHECKER (maker-checker) |
| Ubah saat Menunggu | ⛔ Blocked | AH-41 | AH_CHECKER |
| Tolak (tanpa/dengan alasan) | ⛔ Blocked | AH-42, AH-43 | butuh akun checker kedua |
| Setujui | ⛔ Blocked | — | butuh akun checker kedua |
| Nonaktifkan | ⛔ Blocked | AH-45 | AH_CHECKER |
| Dampak: Riwayat Perubahan Tarif | ⛔ Blocked | AH-44 | AH_CHECKER |
| Dampak: harga web berubah | ❌ Belum | — | belum ada test (invariant harga web = CMS) |

### 14. Markup, Voucher, Promo (Tarif Fase 3) (P1)
Halaman: Markup, Voucher, Promo · Spec: `tarif-promo*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & tab (3 halaman) | ✅ Valid | MK-01, VC-01, PR-01 |  |
| Form/template, 12 jenis promo dibuka | ✅ Valid | MK-02, VC-02, PR-1x |  |
| Validasi langkah 1–2 | ✅ Valid | MK-10, MK-11, VC-10, VC-11, PR-20 |  |
| Simpan (Tambah) | ⛔ Blocked | MK-20, VC-20, PR-30 | 403 WAF (MK-T02, VC-T02, PR-T01) — test hanya mencatat temuan |
| Ubah | ⛔ Blocked | — | tergantung Simpan |
| Aktif/Nonaktif | ⛔ Blocked | — | tergantung Simpan |
| Duplikasi | ⛔ Blocked | — | tergantung Simpan |
| Hapus | ⛔ Blocked | — | tergantung Simpan |
| Export | ❌ Belum | — | tidak ditemukan di judul test |
| Campaign voucher | ⛔ Blocked | — | tergantung Simpan |
| Dampak: harga di web | ⛔ Blocked | — | tergantung Simpan |

### 15. Jenis Kapal (P2)
Halaman: Jenis Kapal · Spec: `jenis-kapal*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, Export, menu | ✅ Valid | JK-01..05 |  |
| Tambah + validasi | ✅ Valid | JK-10..12, JK-20 |  |
| Ubah | ✅ Valid | JK-21 |  |
| Nonaktif/Aktif + dampak Kapal | ✅ Valid | JK-30, JK-31 |  |
| Hapus & massal | ✅ Valid | JK-22 |  |

### 16. Limit Transaksi (P1)
Halaman: Limit Transaksi · Spec: `limit-transaksi*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & pilihan form | ✅ Valid | LT-01..03 |  |
| Tambah aturan + validasi | ✅ Valid | LT-10..12, LT-20 |  |
| Ubah | ✅ Valid | LT-21 |  |
| Hapus (+Batal) | ✅ Valid | LT-22 |  |
| Mengaktifkan aturan | ⛔ Blocked | — | sengaja tidak (membatasi booking sungguhan) |
| Dampak: transaksi dibatasi | ⛔ Blocked | — | butuh reservasi |

### 17. Kendaraan (P2)
Halaman: Kendaraan (Data & Layout) · Spec: `kendaraan*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, filter, tab Layout, Export | ✅ Valid | KD-01..04 |  |
| Tambah 3 langkah + validasi | ✅ Valid | KD-10..12, KD-20 | KD-T01 |
| Lihat Detail | ✅ Valid | KD-21 |  |
| Edit | ✅ Valid | KD-22 | KD-T03 |
| Duplikasi | ✅ Valid | KD-23 |  |
| Sembunyikan/Tampilkan | ✅ Valid | KD-24 | KD-T02 |
| Aktif/Nonaktif | ✅ Valid | KD-25 |  |
| Hapus & massal | ✅ Valid | KD-26 |  |
| Tipe Kendaraan | ✅ Valid | KD-30..31 |  |

### 18. Kru (P2)
Halaman: Kru · Spec: `kru*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, menu, Export | ✅ Valid | KR-01, KR-02 |  |
| Tambah 3 langkah (+akun login) + validasi | ✅ Valid | KR-10..12, KR-30..32 |  |
| Edit | ✅ Valid | KR-04, KR-33 |  |
| Duplikasi | ✅ Valid | KR-34 |  |
| Lihat SIM | ✅ Valid | KR-03 |  |
| Sembunyikan / Nonaktif | ✅ Valid | KR-35 | KR-T03 |
| Hapus massal + akun login ikut terhapus | ✅ Valid | KR-36 |  |
| Status Kepegawaian tambah/ubah/hapus | ✅ Valid | KR-20..23 |  |

### 19. Grup Jadwal (P3)
Halaman: Grup Jadwal · Spec: `grup-jadwal-ubah.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & pilihan form | ✅ Valid | GJ-01, GJ-02 |  |
| Validasi simpan | ✅ Valid | GJ-10, GJ-20 |  |
| Tambah | ⛔ Blocked | GJ-11 | GJ-T01 jadwal pergi selalu kosong |
| Ubah | ⛔ Blocked | — | tergantung Tambah |
| Aktif/Nonaktif | ⛔ Blocked | — | tergantung Tambah |
| Hapus | ⛔ Blocked | — | tergantung Tambah |
| Export | ❌ Belum | — | tidak ditemukan di judul test |

### 20. Menu Restoran (P3)
Halaman: Menu Restoran · Spec: `menu-restoran-ubah.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar | ✅ Valid | MR-01 |  |
| Validasi (kosong, harga negatif) | ✅ Valid | MR-10, MR-12, MR-20 |  |
| Tambah | ⛔ Blocked | MR-11 | MR-T01 pilihan restoran kosong |
| Ubah | ⛔ Blocked | — | tergantung Tambah |
| Hapus | ⛔ Blocked | — | tergantung Tambah |
| Export | ❌ Belum | — | tidak ditemukan di judul test |

### 21. Role & Izin Akses (P1)
Halaman: Role, Izin Akses · Spec: `role-izin*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Role: daftar, menu, Export | ✅ Valid | RL-01..03 |  |
| Role: Tambah + validasi | ✅ Valid | RL-10, RL-11, RL-20 | RL-T01 |
| Role: Edit | ✅ Valid | RL-21 |  |
| Role: Duplikasi | ✅ Valid | RL-23 |  |
| Role: Permissions / Show Users | ✅ Valid | IZ-10, RL-02 |  |
| Role: Hapus & massal | ✅ Valid | RL-24 |  |
| Izin: daftar, filter platform, cari | ✅ Valid | IZ-01, IZ-02 |  |
| Izin: centang & Simpan (role QA) | ✅ Valid | IZ-11 |  |
| Izin role asli | ⛔ Blocked | — | sengaja tidak diubah |
| Dampak: user role terbatas hanya melihat menu yang diizinkan / URL langsung ditolak | ❌ Belum | — | celah terbesar P1 (FCM-02-10, FUAM-02-05) |
| Edge: role tanpa akses apa pun | ❌ Belum | — | FUAM-02-04 |
| Hapus role yang masih dipakai user | ❌ Belum | — | FUAM-02-06 |

### 22. Pengguna (P1)
Halaman: Pengguna · Spec: `pengguna-ubah.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, Export | ✅ Valid | PG-01, PG-02 |  |
| Tambah 2 langkah + validasi | ✅ Valid | PG-03, PG-10, PG-11, PG-20 |  |
| Edit | ✅ Valid | PG-21 |  |
| Duplikasi | ✅ Valid | PG-22 |  |
| Sembunyikan | ✅ Valid | PG-23 | PG-T01 |
| Aktif/Nonaktif | 🟨 Partial | PG-20 | akun QA dibuat Nonaktif; alur Aktifkan→Nonaktifkan tidak terlihat di judul |
| Hapus & massal | ✅ Valid | PG-24 |  |
| Reset password / suspensi / pindah unit | ❌ Belum | — | FUAM-01-06 |
| Dampak: login dengan akun baru / akun nonaktif ditolak | ❌ Belum | — | belum ada |

### 23. Konfigurasi Refund (P1)
Halaman: Konfigurasi Refund · Spec: `refund-config-ubah.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, Export, filter | ✅ Valid | RC-01, RC-23 |  |
| Tambah 3 langkah + validasi | ✅ Valid | RC-02, RC-10, RC-20 |  |
| Ubah | ✅ Valid | RC-21 |  |
| Jadikan aktif/nonaktif | ✅ Valid | RC-22 |  |
| Hapus | ✅ Valid | RC-23 |  |
| Edge: potongan 0% & 100% | ❌ Belum | — | FREF-01-03 |
| Perubahan lewat persetujuan | ❌ Belum | — | FREF-01-05/06 ❓ fitur approval belum dicek ada/tidak |
| Dampak: nilai refund ke pelanggan | ⛔ Blocked | — | butuh booking lunas |

### 24. Refund (P1)
Halaman: Refund · Spec: `refund-fm.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, kartu ringkasan, cari | ✅ Valid | RF-01, RF-02 |  |
| Wizard Ajukan Refund: validasi | ✅ Valid | RF-10 |  |
| Ajukan Refund sampai selesai | ⛔ Blocked | — | butuh booking lunas (reservasi+pembayaran dev) |

### 25. Force Majeure (P1)
Halaman: Force Majeure · Spec: `refund-fm.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Tab Tandai & Riwayat | ✅ Valid | FM-01, FM-02 |  |
| Tandai tiket | ⛔ Blocked | — | butuh booking; memicu refund otomatis |

### 26. Kuota SKPT (P1)
Halaman: Kuota SKPT · Spec: `skpt*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, filter, menu | ✅ Valid | SK-01..05 |  |
| Validasi form (kosong, 0%, 150%, tanggal) | ✅ Valid | SK-10..18, SK-12 |  |
| Tambah | ✅ Valid | SK-30 |  |
| Tambah duplikat ditolak | ✅ Valid | SK-32 |  |
| Ubah | ✅ Valid | SK-33 |  |
| Nonaktifkan | ✅ Valid | SK-34 |  |
| Hapus | ✅ Valid | SK-35 |  |
| Dampak: sisa kursi SKPT di Transfer | ✅ Valid | SK-31 |  |

### 27. Keberangkatan & Alokasi (P1)
Halaman: Keberangkatan (daftar), Detail keberangkatan · Spec: `keberangkatan-*.spec.ts (10 file)`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & filter | ✅ Valid | keberangkatan-filter (20) |  |
| Detail & rumus kapasitas | ✅ Valid | keberangkatan-detail (20), KA-K04 |  |
| Nonaktif/Aktif, Set Offline/Online, aksi massal | ✅ Valid | KA-U01..04 |  |
| Ubah kapasitas % (batas 1% & 100%) | ✅ Valid | KA-U05..07 |  |
| Alokasi Mitra/Korporasi penumpang (simpan, batas, melebihi) | ✅ Valid | KA-U08..12, KK-10..13 | KKR-T02 |
| Alokasi kendaraan (Normal/Reserve/Restrict, SUP) | ✅ Valid | KV-01..15 | KV-T01..T03 |
| Ganti kapal (override) | ✅ Valid | KA-K01..14 | KA-K05/K11 |
| Barang & hewan | ✅ Valid | keberangkatan-barang (12) |  |
| Korporasi kendaraan | ✅ Valid | KK-14 | KKR-T03 |
| Simpan bersamaan 2 sesi | ✅ Valid | KC-01 | KC-T01/T02 |
| Sesi login | ✅ Valid | keberangkatan-sesi/login |  |
| Dampak: web Ferizy (muncul/Offline/Nonaktif/kapasitas) | ⛔ Blocked | KA-X10..13 | FERIZY_READY belum diset (menunggu integrasi reservasi) |

### 28. Template Alokasi Rute (P1)
Halaman: Template Alokasi Rute · Spec: `template-alokasi*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Tampilan per rute, tab Penumpang/Kendaraan | 🟨 Partial | TA-01..03 | test baru 27/11; laporan tersimpan terakhir menandai DILEWATI |
| Validasi isian % (0–100, >100%, batas tepat) | 🟨 Partial | TA-04..07 | idem — belum ada rekap lulus tersimpan |
| Batal | 🟨 Partial | TA-08 | idem |
| Simpan | 🟨 Partial | TA-10 | idem |
| Dampak: keberangkatan non-override ikut berubah | 🟨 Partial | TA-11 | idem |
| Pilihan rute tetap setelah reload | ✅ Valid | TA-T03 | temuan terbuka TA-T03 (dicatat oleh test) |

### 29. Transfer Kuota (P1)
Halaman: Transfer Kuota (daftar), Detail transfer · Spec: `transfer-kuota*.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, kotak status, cari, detail | ✅ Valid | TF-01..06 |  |
| Form Ajukan + validasi + item | ✅ Valid | TF-10..19 | TF-T02 |
| Ajukan | 🟨 Partial | TF-30, TF-31 | gerbang ALLOW_PERMANEN → DILEWATI di run rutin sejak 25/11 |
| Batalkan | 🟨 Partial | TF-34 | ALLOW_PERMANEN |
| Dampak sebelum disetujui / pengajuan ganda | 🟨 Partial | TF-32, TF-33 | ALLOW_PERMANEN |
| Setujui | ⛔ Blocked | — | butuh akun checker kedua |
| Tolak | ⛔ Blocked | — | butuh akun checker kedua |

### 30. Penambahan Kuota (P2)
Halaman: Penambahan Kuota · Spec: `penambahan-kuota.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| API daftar & menu sidebar | ✅ Valid | KQ-02, KQ-05 |  |
| Halaman tampil | ⛔ Blocked | KQ-T01, KQ-03 | halaman crash (KQ-T01) |
| Ajukan + validasi | ⛔ Blocked | KQ-04 | crash |
| Setujui / Tolak | ⛔ Blocked | — | crash + butuh checker |

### 31. Hapus Akun & Data Pribadi (P2)
Halaman: Hapus Akun & Data Pribadi, Detail permintaan · Spec: `customer-care.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, anonimisasi | ✅ Valid | CC-01..03 |  |
| Menu baris & Lihat detail | ✅ Valid | CC-04, CC-05 |  |
| Detail no. tidak ada | ✅ Valid | CC-06 |  |
| Salin no. permintaan | ✅ Valid | CC-08 |  |
| Filter Diproses oleh / bahasa | ✅ Valid | CC-T01, CC-T02 | mendeteksi temuan |
| Dampak: entitas = Kebijakan Retensi | ✅ Valid | CC-07 |  |
| Proses Penghapusan | ⛔ Blocked | — | sengaja tidak (menghapus akun pelanggan sungguhan) |
| Role tanpa izin membuka menu | ❌ Belum | — | FCC-09-16 |

### 32. Kebijakan Retensi PDP (P2)
Halaman: Kebijakan Retensi PDP · Spec: `customer-care.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & konsistensi aturan | ✅ Valid | CC-10, CC-11 |  |
| Cari | ✅ Valid | CC-12 |  |
| Tambah: kosong / minus / entitas ganda | ✅ Valid | CC-13..16 |  |
| Export | ✅ Valid | CC-17 |  |
| Ubah Data (buka, tanpa simpan) | ✅ Valid | CC-18 |  |
| Ubah & simpan / Nonaktifkan / Hapus / massal | ⛔ Blocked | — | semua entitas asli & unik → tidak bisa buat entri QA (keputusan user) |

### 33. Pusat Bantuan & Kontak (web) (P3)
Halaman: Pusat Bantuan (web), Kontak (web) · Spec: `customer-care.spec.ts`

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Pusat Bantuan tampil & semua link | ✅ Valid | CC-20, CC-21 |  |
| Cari bantuan | ✅ Valid | CC-22 |  |
| Form Kontak validasi | ✅ Valid | CC-23 | CC-T05 |
| Kirim form Kontak | ⛔ Blocked | — | sengaja tidak dikirim |

### 34. Penjadwalan (P2)
Halaman: Penjadwalan · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & filter | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Atur Kendaraan & Kru | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Set Nonaktif | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Set Offline | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Set Hold | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Tandai Delay | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Buat Jadwal Extra | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Log Activity | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Reset Data | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |
| Export | ❌ Belum | — | risiko tinggi: hanya jadwal QA / tanggal jauh |

### 35. Penjadwalan Grup (P3)
Halaman: Penjadwalan Grup · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & pilih jadwal | ❌ Belum | — |  |
| SPJ Tambahan | ❌ Belum | — | risiko tinggi |

### 36. Reservasi (CMS) (P1)
Halaman: Reservasi · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Tampilan & filter (read-only) | ❌ Belum | — | bisa diuji tanpa membuat booking |
| Validasi form tanpa submit | ❌ Belum | — |  |
| Reservasi | ⛔ Blocked | — | butuh izin + sandbox pembayaran |
| Blok Kursi | ⛔ Blocked | — | butuh izin |
| Waiting List | ⛔ Blocked | — | butuh izin |
| Bayar Sekarang/Nanti | ⛔ Blocked | — | sandbox pembayaran |

### 37. Pembayaran (channel) (P1)
Halaman: Pembayaran · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar, cari, Export | ❌ Belum | — | read-only aman |
| Tambah | ⛔ Blocked | — | channel dipakai web → butuh izin |
| Edit Data | ⛔ Blocked | — | butuh izin |
| Set Channel | ⛔ Blocked | — | butuh izin |
| Hapus & massal | ⛔ Blocked | — | butuh izin |

### 38. Halaman (P3)
Halaman: Halaman · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 39. Blog / Artikel (P3)
Halaman: Blog / Artikel · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 40. Banner Promo (P3)
Halaman: Banner Promo · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 41. FAQ (P3)
Halaman: FAQ · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 42. Galeri (P3)
Halaman: Galeri · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Kelola Foto | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 43. Popup (P3)
Halaman: Popup · **Belum ada spec**

| Fitur / aksi | Status | Test | Catatan |
|---|---|---|---|
| Daftar & cari | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Tambah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Ubah | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Publikasikan / Batalkan Publikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Duplikasi | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Sembunyikan | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |
| Hapus | ❌ Belum | — | konten QA → langsung batalkan publikasi & hapus |

### 44. Dashboard & Overview (N/A)
Halaman: Dashboard, Overview · **Belum ada spec**

Tidak ada aksi (N/A).

## 7. Pemetaan TC manual (platform CMS) → automation

Status manual = kolom L sheet saat dibaca 27 Nov. Status cakupan = apakah automation menutup TC itu.

| TC manual | Skenario | Status manual | Automation | Status cakupan | Catatan |
|---|---|---|---|---|---|
| FRC-02-01 | Jadwal & kapal di katalog sesuai master jadwal CMS | Fail | RJ-70, KP-32, KP-49; RJ-71b/72/74 | 🟨 Partial | kapal/jadwal asli ✅; jadwal baru Blocked RJ-T23 |
| FRC-02-02 | Tarif di katalog sesuai Tariff Management | Pass | TR-42, TR-22 | ✅ Valid |  |
| FRC-02-03 | Sisa kuota di katalog sesuai Kuota Management | Fail | RJ-70 (RJ-T21), KA-X13 | 🟨 Partial | KA-X13 dilewati (FERIZY_READY) |
| FRC-02-04 | Perubahan tarif di CMS langsung tercermin | Fail | TR-42 | ✅ Valid |  |
| FRC-02-05 | Keberangkatan Offline / Nonaktif di CMS | Pass | KA-U01/U02 (CMS), KA-X11/X12 (web) | 🟨 Partial | sisi web dilewati (FERIZY_READY) |
| FRC-03-01 | Atur katalog tampil di touchpoint tertentu | Blocked | — | ⛔ Blocked | menu distribusi katalog/touchpoint tidak ada di CMS |
| FRC-03-02 | Tambah touchpoint baru | Blocked | — | ⛔ Blocked | menu distribusi katalog/touchpoint tidak ada di CMS |
| FRC-03-03 | Tiadakan touchpoint | Blocked | — | ⛔ Blocked | menu distribusi katalog/touchpoint tidak ada di CMS |
| FRC-03-04 | Simpan distribusi tanpa touchpoint | Blocked | — | ⛔ Blocked | menu distribusi katalog/touchpoint tidak ada di CMS |
| FRC-03-05 | Katalog dinonaktifkan di semua touchpoint | Blocked | — | ⛔ Blocked | menu distribusi katalog/touchpoint tidak ada di CMS |
| FCM-02-09 | Login petugas CMS dengan hak akses UAM | Pass | KL-02 | 🟨 Partial | login superadmin saja, hak akses UAM tidak diuji |
| FCM-02-10 | Login petugas CMS tanpa hak akses UAM | Pending | — | ❌ Belum | login petugas tanpa hak akses |
| FCM-06-01 | Lihat & cari akun pengguna jasa B2B/B2C | Blocked | — | ⛔ Blocked | menu akun pelanggan B2B/B2C tidak ditemukan di audit menu |
| FCM-06-02 | Kelompokkan akun ke grup | Blocked | — | ⛔ Blocked | menu akun pelanggan B2B/B2C tidak ditemukan di audit menu |
| FCM-06-03 | Atur privilege akun | Blocked | — | ⛔ Blocked | menu akun pelanggan B2B/B2C tidak ditemukan di audit menu |
| FCM-06-04 | Simpan tanpa field wajib | Blocked | — | ⛔ Blocked | menu akun pelanggan B2B/B2C tidak ditemukan di audit menu |
| FCM-06-05 | Ubah privilege akun yang sedang login | Blocked | — | ⛔ Blocked | menu akun pelanggan B2B/B2C tidak ditemukan di audit menu |
| FCM-07-01 | Atur akses sesuai jenis mitra | Blocked | — | ⛔ Blocked | akses per jenis mitra: menu tidak ditemukan |
| FCM-07-03 | Cabut akses saat mitra sedang login | Blocked | — | ⛔ Blocked | idem |
| FCM-10-01 | Nonaktifkan akun customer | Blocked | — | ⛔ Blocked | aktif/nonaktif akun customer: menu tidak ditemukan |
| FCM-10-02 | Aktifkan kembali akun | Blocked | — | ⛔ Blocked | aktif/nonaktif akun customer: menu tidak ditemukan |
| FCM-10-03 | Berlaku untuk semua jenis akun | Blocked | — | ⛔ Blocked | aktif/nonaktif akun customer: menu tidak ditemukan |
| FCM-10-04 | Batal di dialog konfirmasi | Blocked | — | ⛔ Blocked | aktif/nonaktif akun customer: menu tidak ditemukan |
| FCM-10-05 | Nonaktifkan akun yang sedang login | Blocked | — | ⛔ Blocked | aktif/nonaktif akun customer: menu tidak ditemukan |
| FRB-02-03 | Kuota kembali setelah cancel | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-03-04 | Kuota retail vs korporat dipisah | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-06-01 | Kuota ditahan saat booking dibuat | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-08-02 | Aksi di-disable lewat parameter | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-12-01 | Jadwal sebelum batas J-n tidak bisa dipilih | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-12-02 | Ubah J-n di CMS | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-18-01 | Form logistik aktif di lintasan | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-18-02 | Form logistik nonaktif | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-19-01 | Tambah manifest saat ON | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-AL-20-01 | Tarif berubah sebelum halaman bayar | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRB-AL-31-02 | Pengecualian per outlet / customer | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRP-06-01 | Status tiket mengikuti siklus | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRP-06-02 | Status Refund & Expired | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRP-07-01 | Status pembayaran sesuai PG | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FRP-07-02 | Status void / refunded / auto-cancel | Blocked | — | ⛔ Blocked | butuh reservasi/pembayaran |
| FREF-01-01 | Tambah konfigurasi refund per profiling | Blocked | RC-20 | ✅ Valid |  |
| FREF-01-02 | Field wajib kosong | Blocked | RC-10 | ✅ Valid |  |
| FREF-01-03 | Persentase potongan 0% dan 100% | Blocked | — | ❌ Belum | potongan 0% & 100% belum diuji |
| FREF-01-04 | Nonaktifkan konfigurasi | Blocked | RC-22 | 🟨 Partial | sisi CMS saja; efek di Web/Mobile tidak |
| FREF-01-05 | Perubahan parameter refund lewat persetujuan | Blocked | — | ❌ Belum | ❓ cek apakah ada alur persetujuan |
| FREF-01-06 | Perubahan parameter tidak disetujui | Blocked | — | ❌ Belum | ❓ idem |
| FREF-02-01 | Petugas ubah tiket jadi Force Majeure | Blocked | FM-01/02 (tampilan) | ⛔ Blocked | butuh booking |
| FREF-08-01 | Status jadi Refund di semua report | Blocked | — | ⛔ Blocked | butuh refund sungguhan |
| FREF-09-01 | Kuota kembali saat refund diajukan | Blocked | — | ⛔ Blocked | butuh booking |
| FREF-09-02 | Kuota kembali saat reschedule/reroute | Blocked | — | ⛔ Blocked | butuh booking |
| FCAP-02-01 | Simpan kuota per kelas di master kapal | Pass | KP-40, KP-43 | ✅ Valid |  |
| FCAP-02-02 | Kuota kelas negatif / huruf | Pass | KP-31, KP-21 | ✅ Valid | kuota negatif: tanda minus dibuang |
| FCAP-02-03 | Jumlah kuota kelas > kapasitas penumpang | Pass | KP-24 | ✅ Valid |  |
| FCAP-03-01 | Kuota penumpang melebihi jumlah pelampung | Pass | KP-24 | ✅ Valid |  |
| FCAP-03-02 | Kuota sama dengan pelampung | Pass | — | ❌ Belum | kuota = pelampung (batas tepat) tidak ada |
| FCAP-03-03 | Kuota lebih kecil dari pelampung | Pass | KP-40 | 🟨 Partial | tersirat di Tambah kapal; tidak ada asersi "tanpa peringatan" |
| FCAP-04-01 | Tambah kelas baru | Pass | KK-30, KK-31 | ✅ Valid |  |
| FCAP-04-02 | Kurangi kuota kelas di kapal | Pass | KP-43 | 🟨 Partial | ubah kuota kapal; pengurangan per kelas tidak diasersi khusus |
| FCAP-04-03 | Nama kelas duplikat | Pass | KK-32 (kode) | 🟨 Partial | nama duplikat → temuan KK-T01 [perlu konfirmasi] |
| FCAP-05-01 | Tambah kapal dengan data lengkap | Pass | KP-40 | ✅ Valid |  |
| FCAP-05-02 | Field wajib kosong / kode duplikat | Pass | KP-15, KP-42 | ✅ Valid |  |
| FCAP-05-03 | Kode kapal 20 karakter, IMO kosong | Pass | KP-18 | 🟨 Partial | kode dibatasi 20; IMO kosong tidak diuji |
| FCAP-06-01 | Total SUP kapal dan SUP per golongan | Pass | KP-25, KV-01 | ✅ Valid |  |
| FCAP-06-02 | SUP golongan mengikuti master Golongan | Pass | KP-30, GK-41 | ✅ Valid |  |
| FCAP-06-03 | Kuota golongan melebihi kuota SUP operasional | Fail | KV-13, KV-T01 | ✅ Valid | mendeteksi bug (sama dgn Fail manual) |
| FCAP-07-01 | Tambah kuota saat semua sudah check-in | Blocked | KQ-T01 | ⛔ Blocked | crash |
| FCAP-07-02 | Masih ada tiket belum check-in | Blocked | KQ-T01 | ⛔ Blocked | crash |
| FCAP-07-03 | Approval ditolak | Blocked | KQ-T01 | ⛔ Blocked | crash |
| FCAP-08-01 | % kapasitas di rute | Pass | RJ-39 | ✅ Valid |  |
| FCAP-08-02 | Override % per keberangkatan | Pass | KA-U05 | ✅ Valid |  |
| FCAP-08-03 | Batas 1% dan 100% | Pass | RJ-40, KA-U06, KA-U07, RJ-15 | ✅ Valid |  |
| FCAP-10-02 | Perubahan kapasitas di CMS | Pass | KA-U05 | 🟨 Partial | sisi channel reservasi (KA-X13) dilewati |
| FCAP-11-01 | Kapal mode Seat | Blocked | KP-28 | 🟨 Partial | form Seat; penjualan per kursi butuh reservasi |
| FCAP-11-02 | Kapal mode Pax | Pass | KA-K10 | ✅ Valid |  |
| FCAP-11-03 | Ganti kapal Pax ↔ Seat di keberangkatan | Pass | KA-K10 | ✅ Valid |  |
| FCAP-14-01 | Status tiket berubah → kapasitas tersinkron | Blocked | — | ⛔ Blocked | butuh booking/check-in |
| FCAP-15-01 | Kuota tiket mengikuti kapal & % jadwal | Pass | RJ-37, KA-K04 | ✅ Valid |  |
| FCAP-15-02 | Jadwal nonaktif | Pass | RJ-61 | ✅ Valid |  |
| FCAP-15-03 | Override keberangkatan tidak mengubah jadwal | Pass | TA-11 | 🟨 Partial | test baru; belum ada rekap lulus |
| FCAP-16-01 | Kapasitas fisik = min(SKKP − ABK, pelampung) | Pass | KA-K04 | ✅ Valid |  |
| FCAP-16-02 | SKKP kedaluwarsa | Pass | KP-T04, KP-T05 | 🟨 Partial | dicatat sebagai temuan [perlu konfirmasi] |
| FCAP-16-03 | Pelampung < SKKP − ABK | Pass | KA-K04 | 🟨 Partial | rumus min() diuji umum, kasus pelampung < SKKP−ABK tidak khusus |
| FCAP-20-01 | Kuota gratis berbeda per pelabuhan | Pass | — | ❌ Belum | kuota gratis berbeda per pelabuhan |
| FCAP-20-02 | Kuota gratis negatif | Pass | PL-18 | ✅ Valid |  |
| FCAP-20-03 | Kuota gratis 0 | Pass | — | ❌ Belum | kuota gratis 0 |
| FCAP-21-01 | Mode pembatas transaksi (Enforced) | Blocked | keberangkatan-barang | 🟨 Partial | tampilan mode; pembatasan transaksi butuh reservasi |
| FCAP-21-02 | Mode informasi (Informational) | Blocked | keberangkatan-barang (KB-02) | 🟨 Partial | idem |
| FCAP-21-03 | Kuota kosong | Pass | KP-27 | ✅ Valid |  |
| FCAP-22-01 | Dashboard per rute/keberangkatan/channel | Blocked | — | ⛔ Blocked | dashboard sisa kuota tidak tersedia |
| FCAP-22-02 | Filter tanpa data | Blocked | — | ⛔ Blocked | idem |
| FCAP-23-01 | Reserve unit/persen dengan reclaim | Pass | RJ-65, KV-06 | 🟨 Partial | reclaim berdasarkan waktu tidak diuji |
| FCAP-23-02 | Restrict tanpa nilai / persen > 100 | Pass | RJ-54, RJ-63 | ✅ Valid |  |
| FCAP-23-03 | Reserve melebihi kuota | Pass | RJ-55, RJ-T11 | ✅ Valid |  |
| FCAP-24-01 | Alokasi Retail/Mitra/Korporasi per kelas | Pass | KA-U08, KK-10, KK-12 | ✅ Valid |  |
| FCAP-24-02 | Melebihi kuota kelas | Pass | KA-U10, KK-13 | ✅ Valid |  |
| FCAP-24-03 | Tepat kuota kelas | Pass | KA-U09, KK-11 | ✅ Valid |  |
| FCAP-29-03 | Alokasi Mitra > kuota setelah ganti kapal | Pass | KA-K14 | ✅ Valid |  |
| FCAP-31-01 | Role berwenang mengubah alokasi | Pass | semua test (akun superadmin) | 🟨 Partial | role berwenang lain tidak diuji |
| FCAP-31-02 | Role tidak berwenang | Blocked | — | ❌ Belum | role tidak berwenang |
| FCAP-32-01 | Perubahan melebihi batas butuh approval | Blocked | — | ⛔ Blocked | approval perubahan kapasitas: butuh checker |
| FCAP-32-02 | Approval ditolak | Blocked | — | ⛔ Blocked | idem |
| FCAP-32-03 | Tepat di batas | Blocked | — | ⛔ Blocked | idem |
| FCAP-33-01 | Kuota mencapai ambang | Blocked | — | ⛔ Blocked | butuh booking |
| FCAP-33-02 | Overbooked | Blocked | — | ⛔ Blocked | butuh booking |
| FCAP-AL-01-01 | Kapasitas harian pelabuhan 24 jam | Blocked | — | ⛔ Blocked | pelabuhan 24 jam (manual Blocked) |
| FCAP-AL-01-02 | Kapasitas harian kosong | Pass | — | ❌ Belum | kapasitas harian kosong |
| FCAP-AL-02-01 | Mode per kapal | Pass | KA-K10 | ✅ Valid |  |
| FCAP-AL-02-02 | Ganti kapal | Pass | KA-K10, KA-K12 | ✅ Valid |  |
| FCAP-AL-03-01 | Normal sebagai pool semua golongan | Pass | KV-02 | ✅ Valid |  |
| FCAP-AL-04-01 | Restrict hanya untuk golongannya | Blocked | KV-15, KV-T02 | 🟨 Partial | pembatasan saat booking butuh reservasi |
| FCAP-AL-05-03 | Reclaim setelah waktu reclaim | Blocked | — | ⛔ Blocked | reclaim berbasis waktu + booking |
| FCAP-AL-06-01 | Retail berisi sisa | Pass | KA-D04, KV-03 | ✅ Valid |  |
| FCAP-AL-06-02 | Mitra + Korporasi > kuota | Pass | KK-13, TA-06 | ✅ Valid |  |
| FCC-09-05 | Daftar permintaan hapus akun tampil | Pass | CC-01 | ✅ Valid |  |
| FCC-09-06 | Nama akun dianonimkan setelah permintaan Selesai | Pass | CC-02 | ✅ Valid |  |
| FCC-09-07 | Cari no. permintaan | Pass | CC-03 | ✅ Valid |  |
| FCC-09-08 | Detail permintaan: jejak audit & log per entitas | Pass | CC-05 | ✅ Valid |  |
| FCC-09-09 | Buka detail no. permintaan yang tidak ada | Pass | CC-06 | ✅ Valid |  |
| FCC-09-10 | Salin no. permintaan | Pass | CC-08 | ✅ Valid |  |
| FCC-09-11 | Filter "Diproses oleh" | Fail | CC-T02 | ✅ Valid | temuan = Fail manual |
| FCC-09-12 | Teks halaman daftar & detail berbahasa Indonesia | Fail | CC-T01 | ✅ Valid | temuan = Fail manual |
| FCC-09-13 | Admin memproses penghapusan | Belum Diuji | — | ⛔ Blocked | sengaja tidak (Proses Penghapusan akun asli) |
| FCC-09-15 | Hapus akun yang punya refund berjalan | Blocked | — | ⛔ Blocked | butuh refund berjalan |
| FCC-09-16 | Role tanpa izin membuka menu Hapus Akun | Belum Diuji | — | ❌ Belum | role tanpa izin |
| FCC-09-17 | Data transaksi lama setelah akun dianonimkan | Belum Diuji | — | ⛔ Blocked | butuh transaksi lama |
| FCC-10-01 | Daftar kebijakan tampil & aturannya konsisten | Pass | CC-10, CC-11 | ✅ Valid |  |
| FCC-10-02 | Cari entitas | Pass | CC-12 | ✅ Valid |  |
| FCC-10-03 | Simpan form tambah kosong | Pass | CC-13 | ✅ Valid |  |
| FCC-10-04 | Masa simpan diisi minus / huruf | Pass | CC-14 | ✅ Valid |  |
| FCC-10-05 | Tambah kebijakan untuk entitas yang sudah ada | Pass | CC-16 | ✅ Valid |  |
| FCC-10-06 | Export Ke Excel | Pass | CC-17 | ✅ Valid |  |
| FCC-10-07 | Buka form Ubah Data | Pass | CC-18 | ✅ Valid |  |
| FCC-10-08 | Ubah masa simpan & nonaktifkan kebijakan lalu kembalikan | Belum Diuji | — | ⛔ Blocked | menunggu keputusan user (kebijakan asli) |
| FCC-10-09 | Retensi berjalan setelah masa simpan habis | Belum Diuji | — | ⛔ Blocked | butuh scheduler retensi berjalan |
| FRT-01-01 | Buat tarif dasar dengan komponen, pajak, surcharge, COA | Pass | PJ-20, KM-20, GR-20, TR-40 | ✅ Valid |  |
| FRT-01-02 | Unduh template & unggah (import) tarif | Blocked | TR-04, TR-07 | 🟨 Partial | Ajukan import Blocked TR-T09 |
| FRT-01-03 | Import file salah format / nilai negatif | Blocked | TR-05, TR-06 | 🟨 Partial | file berisi nilai negatif belum diuji |
| FRT-01-04 | Tarif 0 dan nilai sangat besar | Pass | TR-11, TR-T03 | ✅ Valid |  |
| FRT-01-05 | Segmen belum lengkap | Pass | TR-03, TR-45 | ✅ Valid |  |
| FRT-02-01 | Tarif khusus mitra / contractual pricing | Blocked | — | ⛔ Blocked | markup/tarif mitra: simpan 403 WAF |
| FRT-02-02 | Tiered pricing SKPT | Blocked | — | ⛔ Blocked | tier SKPT dihitung saat reservasi |
| FRT-02-03 | Price plan tumpang tindih | Pass | — | ❌ Belum | aturan harga tumpang tindih (manual Pass) — belum ada test |
| FRT-02-04 | Tepat di batas tier | Blocked | — | ⛔ Blocked | butuh reservasi |
| FRT-03-01 | Diskon persen / nominal | Blocked | AH-21, AH-32 (wizard) | ⛔ Blocked | ajukan dikunci checker; promo 403 WAF |
| FRT-03-03 | Diskon 100% / melebihi harga | Pass | MK-11, AH-1x | 🟨 Partial | validasi nilai; efek ke harga tidak |
| FRT-05-01 | Usulan tarif lewat persetujuan berjenjang | Blocked | AH-40 | ⛔ Blocked | checker |
| FRT-05-02 | Usulan ditolak / perlu revisi | Blocked | AH-42, AH-43 | ⛔ Blocked | checker |
| FRT-05-03 | Rollback ke versi sebelumnya | Pass | TR-43 | ✅ Valid |  |
| FRT-05-04 | User tanpa hak akses ubah tarif | Blocked | — | ❌ Belum | user tanpa hak ubah tarif |
| FRT-05-05 | Notifikasi & sosialisasi perubahan tarif | Blocked | NA-20 (trigger "Tarif berubah") | 🟨 Partial | trigger dibuat, tidak dipicu sungguhan |
| FRT-05-06 | Tarif berlaku mulai tanggal tertentu | Blocked | PJ-22..25 | 🟨 Partial | versi berlaku tanggal depan untuk pajak; tarif import Blocked TR-T09 |
| FRT-07-01 | Dashboard tarif aktif & promo | Blocked | — | ⛔ Blocked | dashboard monitoring tarif tidak tersedia |
| FRT-07-02 | Filter tanpa data | Blocked | — | ⛔ Blocked | idem |
| FKM-01-01 | Kuota terhubung dengan capacity, tarif, booking | Blocked | — | ⛔ Blocked | butuh booking |
| FKM-04-01 | Alokasi per kapal, bisnis, touchpoint, jenis, hard/soft block, SKPT | Pass | KA-D03, SK-30 | ✅ Valid |  |
| FKM-04-02 | Total alokasi melebihi kapasitas | Pass | KA-U10, KK-13 | ✅ Valid |  |
| FKM-05-01 | Petugas tambah kuota dengan approval | Fail | KQ-T01 | ⛔ Blocked | crash |
| FKM-05-02 | Belum semua check-in | Fail | KQ-T01 | ⛔ Blocked | crash |
| FKM-07-01 | Aturan kuota per lintasan/kapal/channel/periode | Fail | SK-30..35 | ✅ Valid |  |
| FKM-07-02 | Penyalahgunaan terdeteksi saat monitoring | Blocked | — | ⛔ Blocked | monitoring penyalahgunaan butuh transaksi |
| FKM-07-03 | Periode tumpang tindih | Pass | SK-32 | ✅ Valid |  |
| FKM-08-01 | Transfer dengan approval & audit log | Pass | TF-30, TF-31 | 🟨 Partial | gerbang ALLOW_PERMANEN; approval butuh checker |
| FKM-08-02 | Transfer melebihi sisa channel asal | Pass | TF-13 | ✅ Valid |  |
| FKM-08-03 | Transfer ditolak approver | Blocked | — | ⛔ Blocked | checker |
| FCA-01-01 | Buat item katalog & atribut/syarat | Blocked | — | ⛔ Blocked | menu katalog tidak ada di CMS |
| FCA-01-02 | Publish katalog | Blocked | — | ⛔ Blocked | menu katalog tidak ada di CMS |
| FCA-01-03 | Search katalog tidak tersedia | Blocked | — | ⛔ Blocked | menu katalog tidak ada di CMS |
| FCA-01-05 | Riwayat perubahan & konfigurasi bahasa | Blocked | — | ⛔ Blocked | menu katalog tidak ada di CMS |
| FCA-01-06 | Field wajib kosong saat membuat item | Blocked | — | ⛔ Blocked | menu katalog tidak ada di CMS |
| FCA-02-01 | Input jadwal keberangkatan baru | Pass | RJ-31 | ✅ Valid |  |
| FCA-02-02 | Jadwal sudah ada | Fail | RJ-T05, RJ-T14 | 🟨 Partial | RJ-T05 DILEWATI 27/11 (serial) |
| FCA-02-03 | Penyesuaian jadwal oleh PIC | Blocked | RJ-41 | 🟨 Partial | lewat Jadwal Rute; menu Penjadwalan belum |
| FCA-02-04 | Kapal per jenis mitra & zona waktu pelabuhan | Pass | PL-42, KP-32 | 🟨 Partial | zona waktu ✅; kapal per jenis mitra tidak |
| FCA-04-02 | Ubah durasi timeout | Blocked | — | ⛔ Blocked | konfigurasi timeout tidak ditemukan |
| FCA-05-01 | Radius ON per pelabuhan/touchpoint/pengguna | Blocked | — | ⛔ Blocked | geofencing tidak ditemukan |
| FCA-05-02 | Radius OFF | Blocked | — | ⛔ Blocked | idem |
| FCA-05-03 | Radius 0 / negatif | Blocked | — | ⛔ Blocked | idem |
| FCA-07-01 | Buat artikel dengan editor WYSIWYG | Fail | — | ❌ Belum | menu Blog/Artikel ada, belum automation |
| FCA-07-02 | Publish tanpa judul | Pass | — | ❌ Belum | idem |
| FCA-07-03 | Section disembunyikan | Blocked | — | ❌ Belum | idem (Sembunyikan + cek web) |
| FUAM-01-01 | Tambah akun user dengan data valid | Pass | PG-20 | ✅ Valid |  |
| FUAM-01-02 | Tambah akun field wajib kosong / format salah | Pass | PG-03, PG-10 | ✅ Valid |  |
| FUAM-01-03 | Ubah data akun | Pass | PG-21 | ✅ Valid |  |
| FUAM-01-04 | Hapus akun → OK | Pass | PG-24 | ✅ Valid |  |
| FUAM-01-05 | Hapus akun → Cancel | Pass | — | ❌ Belum | Hapus → Cancel di Pengguna tidak terlihat |
| FUAM-01-06 | Aktivasi, reset password, suspensi, pindah unit kerja | Pass | PG-23 | 🟨 Partial | sembunyi/aktif; reset password, suspensi, pindah unit belum |
| FUAM-01-07 | Pembuatan user butuh approval | Blocked | — | ⛔ Blocked | approval pembuatan user |
| FUAM-01-08 | Username/email duplikat | Pass | PG-11 | ✅ Valid |  |
| FUAM-01-09 | Hapus akun yang sedang login | Blocked | — | ❌ Belum | hapus akun yang sedang login |
| FUAM-01-10 | Kelola user profile | Blocked | — | ⛔ Blocked | user profile (manual Blocked) |
| FUAM-02-01 | Tambah role dengan toggle "All Menu" | Fail | IZ-11 | 🟨 Partial | centang grup; toggle "All Menu" tidak |
| FUAM-02-02 | Tambah role dengan akses dipilih satu per satu | Pass | IZ-11 | ✅ Valid |  |
| FUAM-02-03 | Role name kosong / duplikat | Pass | RL-10, RL-11 | ✅ Valid |  |
| FUAM-02-04 | Role tanpa akses apa pun | Pass | — | ❌ Belum | role tanpa akses |
| FUAM-02-05 | Permission berlaku pada user | Blocked | — | ❌ Belum | permission berlaku pada user (login role terbatas) |
| FUAM-02-06 | Hapus role yang dipakai user | Pass | — | ❌ Belum | hapus role yang dipakai user |
| FUAM-02-07 | Atur susunan menu (Arrange Menu) | Pass | — | ❌ Belum | Arrange Menu (❓ cek ada di CMS) |
| FUAM-02-08 | Tambah action dengan field kosong | Pass | — | ❌ Belum | Tambah action (❓ cek ada di CMS) |
| FUAM-02-09 | Tambah action valid | Pass | — | ❌ Belum | idem |
| FUAM-03-01 | Tambah Authentication Channel | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-03-02 | Authentication Channel field kosong | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-03-03 | Login SSO antar modul back office | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-03-04 | Channel dinonaktifkan | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-04-01 | MFA saat login | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-04-02 | Kode MFA salah | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-04-03 | Kebijakan password | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-04-04 | Pembatasan waktu/device & session timeout | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-05-01 | Approve request | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-05-02 | Reject request | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-05-03 | Multi-level approval | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-05-04 | Delegasi akses sementara berakhir | Blocked | — | ⛔ Blocked | SSO/MFA/approval (manual Blocked) |
| FUAM-AL-01-01 | Login petugas non SSO | Blocked | KL-02 | 🟨 Partial | login non-SSO superadmin saja |
| FUAM-AL-01-02 | Password salah | Blocked | KL-01 | ✅ Valid |  |
| FNM-01-01 | Buat template dengan placeholder | Pass | NT-35, NT-13 | ✅ Valid |  |
| FNM-01-02 | Placeholder tidak dikenal | Pass | NT-12 | ✅ Valid |  |
| FNM-01-03 | Konten melebihi batas channel (SMS) | Pass | NT-15 | ✅ Valid |  |
| FNM-04-01 | Jadwal absolute/relative/recurring | Pass | NA-38 ✅; NA-32, NA-37 | 🟨 Partial | absolute & recurring di gerbang ALLOW_PERMANEN |
| FNM-04-02 | Pause lalu resume | Blocked | NA-32 | 🟨 Partial | ALLOW_PERMANEN |
| FNM-04-03 | Rate limit tercapai | Pass | NA-39 | ✅ Valid |  |
| FNM-AL-02-01 | Admin kirim notifikasi manual | Pass | NA-33 | 🟨 Partial | ALLOW_PERMANEN; NA-T07 |
| FNM-AL-02-02 | Petugas tanpa wewenang | Blocked | — | ❌ Belum | petugas tanpa wewenang |
| FRM-01-01 | Buka laporan operasional & kapasitas | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-01-02 | User tanpa akses reporting | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-01-03 | Kredensial salah | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-01-04 | Filter tanpa data / rentang sangat besar | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-02-01 | Laporan finansial sesuai transaksi | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-02-02 | Tiket refund di laporan | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-02-03 | Pembulatan & total | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-03-01 | Masking data pengguna | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-03-02 | Ekspor laporan ber-masking | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |
| FRM-03-03 | User tanpa hak ubah konfigurasi | Blocked | — | ⛔ Blocked | menu Reporting tidak tersedia di dev |

## 8. Batasan audit
- Pemetaan berdasarkan **judul test** dan dokumentasi, bukan membaca seluruh isi tiap test; test dengan judul samar ditandai 🟨 atau diberi catatan.
- Tidak ada test yang dijalankan; status bukti diambil dari rekap CSV & laporan yang sudah tersimpan.
- Daftar halaman memakai crawl 25 Nov (`hasil/audit-aksi.md`); menu yang muncul sesudahnya belum tercakup.
- PLAN menyebut ±46 menu aktif dan 488 TC; hitungan audit ini 44 baris modul / 59 halaman dan 513 TC di sheet (sheet sudah bertambah).
- Test proyek `api` (295) dan file lama (`example`, `smoke`, `jadwal*`, dll.) tidak dinilai.
