# Laporan Bug — Modul Prioritas (Automation 24–25 Nov 2026)

> Siap tempel ke Notion. Satu blok = satu bug. Screenshot bukti ada di folder `hasil\bukti\` dengan nama `<ID>_<tanggal-jam>.png` (ambil yang terbaru).
> Lingkungan: CMS `dev.core-next.asdp.garudakreasi.com` · Web Ferizy `dev.asdpv2.garudakreasi.com` · akun DEV_ASDP (SUPERADMIN).
> Prioritas: 🔴 Kritis · 🟠 Tinggi · 🟡 Sedang · ⚪ Rendah. "[perlu konfirmasi]" = perlu dicek ke PM/dev apakah memang aturan bisnisnya begitu.

## Ringkasan

| Modul | Test otomatis | Hasil | Bug |
|---|---|---|---|
| Notification Management | 65 (20 baca + 17 ubah + 28 uji aksi) | ✅ 62 jalan, 3 cek web dilewati (diuji manual) | 9 |
| Diskon & Dynamic Price (Aturan Harga) | 26 (baca/validasi) | ✅ semua jalan | 2 |
| Penambahan Kuota | 5 (2 Blocked) | ⛔ halaman crash | 1 |
| Alokasi SKPT | 20 (14 baca + 6 ubah) | ✅ semua jalan | 2 |
| Transfer Kuota Antar Channel | 21 (16 baca + 5 ubah) | ✅ semua jalan | 1 |
| Customer Care | 20 (CMS + web) | ✅ semua jalan | 4 |
| Tarif Fase 2 (Pajak, Komponen & COA, Grup) | 34 (10 baca + 24 aksi) | ✅ semua jalan, data QA dihapus | 1 |
| Jenis Kapal | 13 (5 baca + 8 aksi) | ✅ | 0 |
| Limit Transaksi | 9 (3 baca + 6 aksi, aturan QA selalu nonaktif) | ✅ | 0 |
| Grup Jadwal | 5 | ⛔ Blocked (jadwal tidak tersedia) | 1 |
| Menu Restoran | 5 | ⛔ Blocked (restoran kosong) | 1 |
| Kendaraan | 15 (4 baca + 11 aksi) | ✅ | 3 |
| Kru | 18 (7 baca/validasi + 11 aksi: status kepegawaian & kru QA + akun login, dihapus lagi) | ✅ | 1 |
| Tarif Fase 3 (Markup, Voucher, Promo) | 25 (22 baca/validasi + 3 percobaan simpan) | ⛔ simpan diblokir 403 | 5 |
| Role & Izin Akses | 14 | ✅ (izin hanya diubah untuk role QA) | 1 |
| Pengguna | 10 | ✅ | 1 (digabung) |
| Konfigurasi Refund | 7 | ✅ (aturan QA nonaktif) | 0 |
| Refund & Force Majeure | 5 (baca/validasi) | 🟨 aksi akhir N/A — butuh booking QA | 0 |
| **Total** | **317+** | | **35** |

---

## 🖥️ CMS

### 🔴 KQ-T01 — Halaman Penambahan Kuota crash "This page couldn't load"
- **Modul:** FCAP · Penambahan Kuota (`/capacity-quota-increase`)
- **Langkah:**
  1. Login CMS
  2. Buka menu Penambahan Kuota
- **Ekspektasi:** Halaman tampil dengan daftar pengajuan penambahan kuota.
- **Aktual:** Halaman crash "This page couldn't load". Error di console: `Cannot destructure property 'free_pax' of 'e.physical_at_request' as it is undefined.` API daftar tetap 200. Ada 1 data (PK-2026-0001, status pending) yang tidak punya `physical_at_request`, dan satu data itu membuat seluruh halaman tidak bisa dibuka.
- **Dampak:** Semua test Penambahan Kuota lain **Blocked**.
- **Bukti:** `KQ-T01_*.png`

### 🟠 AH-T04 — Nominal persen di Aturan Harga tidak bisa desimal (koma dibuang)
- **Modul:** FRT · Diskon & Dynamic Price (`/tariff-price-rules`)
- **Langkah:**
  1. Aturan Harga → Tambah aturan → isi langkah 1
  2. Langkah 2: pilih komponen Tarif Dasar, Tipe Diskon, Satuan %
  3. Ketik Nominal "12,5" → Berikutnya
- **Ekspektasi:** Nominal tersimpan 12,5% (petunjuk di form: "Persentase boleh desimal (mis. 12,5)").
- **Aktual:** Koma dibuang, sehingga kolom berisi "125" dan ditolak dengan pesan "persen harus lebih dari 0 dan maksimal 99,99". Hanya format "12.5" (titik) yang bisa diketik.
- **Bukti:** `AH-T04_*.png`

### 🟠 NA-T07 — "Kirim sekarang" tertahan di status "Berjalan", tidak ada yang terkirim
- **Modul:** Notification Management · Kirim Notifikasi (`/notification-campaigns`)
- **Langkah:**
  1. Kirim Notifikasi → Tambah → template QA (kanal In-App)
  2. Penerima: Tertarget → unggah CSV berisi 1 kontak (akun uji web)
  3. Jadwal: Kirim sekarang → Konfirmasi Kirim
  4. Tunggu 3 menit → lihat status di daftar dan menu "Lihat log"
- **Ekspektasi:** Status Terkirim/Selesai, dan log mencatat 1 penerima "Terkirim".
- **Aktual:** Status tetap "Berjalan" (dicek sampai lebih dari 6 menit). Log kosong ("Belum ada pesan yang tercatat"), dengan sent 0 dan failed 0. Kampanye "test" milik DEV_ASDP (broadcast 22) juga tertahan di "Berjalan", jadi kemungkinan antrean/worker pengiriman di dev tidak berjalan.
- **Bukti:** `NA-T07_*.png`

### 🟠 NT-T01 — Draft Kirim Notifikasi tidak bisa dihapus / dibatalkan
- **Modul:** Notification Management · Kirim Notifikasi (`/notification-campaigns`)
- **Langkah:**
  1. Kirim Notifikasi → Tambah → isi nama & template → "Simpan draft"
  2. Di daftar, buka menu baris draft tersebut
- **Ekspektasi:** Ada aksi "Hapus" atau "Batalkan" untuk draft yang tidak jadi dikirim.
- **Aktual:** Menu hanya berisi "Lanjutkan" dan "Duplikat". API DELETE menjawab 405 "Method not allowed". Draft menumpuk selamanya, dan berisiko terkirim jika ada yang menekan "Lanjutkan → Konfirmasi Kirim" (draft broadcast ini menyasar 22 penerima).
- **Bukti:** `NT-T01_*.png`

### 🟡 NT-T02 — Template yang masih dipakai draft bisa dihapus
- **Modul:** Notification Management · Template / Kirim Notifikasi
- **Langkah:**
  1. Buat Template, lalu buat Kirim Notifikasi dengan template itu → "Simpan draft"
  2. Template → hapus template tersebut (berhasil)
  3. Kirim Notifikasi → lihat kolom Template pada draft
- **Ekspektasi:** Template yang dipakai draft/kampanye ditolak saat dihapus (seperti Kategori yang dipakai template).
- **Aktual:** Template terhapus dan kolom Template pada draft menjadi "—".
- **Bukti:** `NT-T02_*.png`

### 🟠 TR-T09 — Perubahan tarif terjadwal tidak pernah diterapkan (tertahan "Terjadwal")
- **Modul:** Tarif Dasar → Unggah (Import) → Riwayat Perubahan Tarif
- **Langkah:**
  1. Tarif Dasar LMB-PGA → Unduh Template → isi 1 sel kosong (Lansia · BISNIS · Water Taxi · ONLINE = 12345)
  2. Unggah (Import) → Berikutnya → Berlaku mulai hari ini jam +2 menit → isi catatan → Terapkan perubahan
  3. Tunggu 5 menit → cek Riwayat Perubahan Tarif
- **Ekspektasi:** Versi diterapkan pada jam berlakunya (status "Diterapkan") dan tarif berubah.
- **Aktual:** Versi #103 tetap "Terjadwal" dengan `is_overdue: true` dan `applied_at` kosong. Kemungkinan penjadwal/worker di dev tidak berjalan (sama seperti NA-T07 di notifikasi).

### 🟡 TR-T10 — Versi tarif "Terjadwal" tidak bisa dibatalkan
- **Langkah:** Riwayat Perubahan Tarif → versi #103 (Terjadwal) → menu / detail
- **Ekspektasi:** Ada aksi "Batalkan" selama perubahan belum berlaku.
- **Aktual:** Tidak ada tombol apa pun (API: `can_reject`, `can_approve`, `can_rollback` = false). Perubahan yang salah jadwal tidak bisa ditarik sebelum diterapkan.

### ⚪ AH-T05 — Menu "Setujui" / "Tolak" tetap tampil untuk pengaju sendiri
- **Modul:** Diskon & Dynamic Price (Aturan Harga)
- **Langkah:** Ajukan aturan baru dengan akun A → di daftar, buka menu ⋯ baris itu (masih akun A) → Tolak → isi alasan → Tolak
- **Ekspektasi:** Setujui/Tolak tidak ditampilkan (atau nonaktif) untuk pengaju sendiri, karena aturan maker-checker.
- **Aktual:** Menu tampil, lalu toast "Tidak ada aturan yang diproses …: tidak bisa memutuskan perubahan yang Anda ajukan sendiri".

### 🟡 NA-T11 — Kampanye dengan perkiraan 0 penerima tetap bisa sampai "Konfirmasi Kirim"
- **Modul:** Notification Management · Kirim Notifikasi, langkah 2 Penerima
- **Langkah:**
  1. Kirim Notifikasi → Tambah → pilih template → Berikutnya
  2. Penerima: Tertarget → segmen Retail + rute LMB-PGA, Keberangkatan "Semua keberangkatan" → "Perkiraan penerima: 0"
  3. Berikutnya → Berikutnya
- **Ekspektasi:** Tertahan di langkah 2 karena tidak ada penerima (seperti saat Tertarget tanpa pilihan apa pun).
- **Aktual:** Bisa lanjut ke Ringkasan "0 pengguna", dan tombol "Konfirmasi Kirim" aktif.
- **Bukti:** `NA-T11_*.png`

### 🟡 NA-T03 — Kontak CSV yang tidak terdaftar tetap dihitung sebagai penerima
- **Modul:** Notification Management · Kirim Notifikasi, langkah 2 Penerima
- **Langkah:**
  1. Kirim Notifikasi → Tambah → pilih template → Berikutnya
  2. Penerima: Tertarget → Unggah CSV berisi 1 email yang tidak terdaftar (mis. `qa.tidak.terdaftar@example.invalid`)
- **Ekspektasi:** Kontak ditandai tidak valid/tidak ditemukan, dan "Perkiraan penerima: 0".
- **Aktual:** Hasil unggah "1 kontak, valid 1, invalid 0" dan "Perkiraan penerima: 1". Admin bisa mengira pesannya sampai, padahal kontaknya bukan pelanggan.
- **Bukti:** `NA-T03_*.png`

### 🟡 AH-T03 — Cakupan "Per rute" bisa diajukan tanpa memilih rute [perlu konfirmasi]
- **Modul:** FRT · Aturan Harga, langkah 3
- **Langkah:**
  1. Tambah aturan → isi langkah 1–2
  2. Langkah 3: pilih "Per rute", Rute dibiarkan kosong → Berikutnya
- **Ekspektasi:** Diminta memilih minimal satu rute (mode "Per pelabuhan" wajib memilih pelabuhan).
- **Aktual:** Lolos ke Ringkasan dengan "Rute: Semua". Diskon/markup akan berlaku ke **semua rute**.
- **Bukti:** `AH-T03_*.png`

### 🟡 TF-T02 — Transfer kuota dari kelompok ke kelompok yang sama (Retail → Retail) tidak dicegah
- **Modul:** FKM · Transfer Kuota Antar Channel (`/capacity-transfers`)
- **Langkah:**
  1. Ajukan Transfer → pilih tanggal & jadwal (LMB-PGA)
  2. Item: Dari "Retail", Ke "Retail", Jumlah 1 → Periksa kebijakan
- **Ekspektasi:** Pilihan "Ke" tidak menawarkan kelompok yang sama, atau ditolak dengan pesan jelas.
- **Aktual:** "Retail" tetap bisa dipilih di "Ke", dan "Periksa kebijakan" tidak menampilkan hasil maupun pesan apa pun.
- **Bukti:** `TF-T02_*.png`

### 🟡 CC-T02 — Filter "Diproses oleh" di Hapus Akun salah hitung
- **Modul:** Customer Care · Hapus Akun & Data Pribadi (`/deletion-requests`)
- **Langkah:**
  1. Buka Hapus Akun & Data Pribadi → Filter
  2. Lihat grup "Diproses oleh"
- **Ekspektasi:** Permintaan yang sudah Selesai (diproses System) tidak dihitung sebagai "Belum diproses".
- **Aktual:** "Belum diproses 2", padahal kedua permintaan (DEL-2026-0001/0002) sudah Selesai.
- **Bukti:** `CC-T02_*.png`

### ⚪ CC-T01 — Hapus Akun & Data Pribadi: teks campur bahasa Inggris
- **Modul:** Customer Care · Hapus Akun & Data Pribadi (daftar & detail)
- **Langkah:**
  1. Buka daftar permintaan → lihat kolom Alasan / Diproses oleh
  2. Buka detail permintaan
- **Ekspektasi:** Semua teks berbahasa Indonesia ("Sistem", "Diganti nama anonim", "Dikosongkan", …).
- **Aktual:** Ada teks bahasa Inggris:
  - "Account deletion asked by the customer", "System" (sementara baris lain memakai "Sistem").
  - "Replaced with an anonymous name", "Blanked".
  - "Requested by the customer through Web", "Retention policies run on 5 entities", "1 saved passengers deleted".
- **Bukti:** `CC-T01_*.png`

### 🟡 RL-T01 — "Show Users" sebuah role menampilkan semua pengguna (filter role tidak diterapkan)
- **Modul:** Manajemen Akses Pengguna · Role
- **Langkah:** Role → SUPERADMIN (Jumlah Pengguna 10) → ⋯ → Show Users → tab Pengguna `?roles=…` terbuka
- **Ekspektasi:** Hanya 10 pengguna ber-role SUPERADMIN.
- **Aktual:** Menampilkan 35 data (semua pengguna). Untuk role tanpa pengguna, hasilnya kosong dengan benar.
- **Bukti:** `RL-T01_*.png`

### 🟡 PG-T01 / KR-T03 (bug induk) — "Sembunyikan" tidak mengubah status (Pengguna & Kru)
- **Modul:** Pengguna (`/users`), Kru (`/crews`)
- **Langkah:** ⋯ → Sembunyikan → konfirmasi (toast "Aksi berhasil dilakukan") → filter Tersembunyi → buka menu baris
- **Ekspektasi:** Menu berganti "Tampilkan" (seperti di Kendaraan), dan data hanya tampil di filter Tersembunyi.
- **Aktual:** Menu tetap "Sembunyikan", sehingga data tidak bisa dimunculkan kembali. Polanya sama di dua modul, jadi kemungkinan satu akar masalah.
- **Bukti:** `PG-T01_*.png`, `KR-T03_*.png`

### 🔴 MK-T02 / VC-T02 / PR-T01 — Simpan Markup, Voucher, dan Promo dari CMS selalu gagal "Forbidden" (403) [Blocked]
- **Modul:** Manajemen Tarif · Markup (`/markup`), Voucher (`/voucher`), Promo (`/promo`)
- **Langkah:** Tambah → pilih template / Custom → isi lengkap (periode H+60, rute LMB-PGA, sales channel TIKETUX, voucher Aktivasi OFF) → Simpan
- **Ekspektasi:** Data tersimpan.
- **Aktual:** Toast "Gagal menyimpan markup / menambahkan data voucher / membuat promo — Forbidden". Respons HTTP 403 berupa **halaman HTML Apache** ("You don't have permission to access this resource"), bukan JSON dari aplikasi.
- **Catatan untuk dev:** POST kosong ke endpoint yang sama dijawab 422 (validasi) dengan normal, dan payload yang sama berhasil bila dikirim langsung ke API. Jadi yang memblokir kemungkinan **WAF / mod_security di depan dev** terhadap permintaan dari browser. Akibatnya Ubah/Nonaktif/Hapus/Duplikasi ketiga modul belum bisa diuji.
- **Bukti:** `MK-T02_*.png`, `VC-T02_*.png`, `PR-T01_*.png`

### 🟡 MK-T01 — Nilai Mark Up 0 diterima
- **Langkah:** Markup → Tambah → Custom Markup → Nilai Mark Up = Rp 0 → Selanjutnya
- **Ekspektasi:** Ditolak (nilai harus > 0). **Aktual:** Lolos tanpa pesan. (Nilai minus dibuang otomatis dan persen dibatasi 100, keduanya sudah benar.)
- **Bukti:** `MK-T01_*.png`

### 🟡 VC-T01 — Kuota 0 dan Jumlah Cetak 0 pada voucher tidak ditolak
- **Langkah:** Voucher → Tambah → Custom Voucher → Kuota = 0, Jumlah Cetak = 0 → Selanjutnya
- **Ekspektasi:** Pesan "minimal 1". **Aktual:** Lolos tanpa pesan.
- **Bukti:** `VC-T01_*.png`

### 🟠 GJ-T01 — Grup Jadwal tidak bisa dibuat: pilihan "Jadwal pergi" selalu "Jadwal tidak tersedia" [Blocked]
- **Modul:** Operasional · Grup Jadwal (`/schedule-group`)
- **Langkah:** Grup Jadwal → Tambah → Layanan EKONOMI / BISNIS / VIP → Rute Pergi LEMBAR - PADANG BAI (LMB-PGA)
- **Ekspektasi:** Jadwal rute LMB-PGA (mis. LMB-PGA-1015, -1500) bisa dipilih.
- **Aktual:** Selalu "Jadwal tidak tersedia" untuk semua layanan dan rute. Karena "Jadwal pergi" wajib, grup tidak pernah bisa disimpan, sehingga Ubah/Aktif/Hapus grup belum bisa diuji.
- **Bukti:** `GJ-T01_*.png`

### 🟠 MR-T01 — Menu Restoran tidak bisa ditambah: pilihan "Nama Restoran" kosong [Blocked]
- **Modul:** Menu Restoran (`/restaurants`)
- **Langkah:** Menu Restoran → Tambah → klik "Nama Restoran"
- **Ekspektasi:** Daftar restoran bisa dipilih.
- **Aktual:** Tidak ada pilihan sama sekali, dan di sidebar tidak ada menu master Restoran. Menu tidak bisa ditambahkan, sehingga Ubah/Hapus menu belum bisa diuji.
- **Bukti:** `MR-T01_*.png`

### 🟡 KD-T01 — Tahun Pembuatan kendaraan menerima tahun tidak wajar
- **Modul:** Kendaraan → Tambah → Data Kendaraan
- **Langkah:** Tahun Pembuatan = 1800, lalu tahun ini + 5 → Selanjutnya
- **Ekspektasi:** Ditolak (rentang wajar, mis. 1950 – tahun ini). Huruf sudah ditolak ("harus 4 digit").
- **Aktual:** 1800 dan 2031 diterima tanpa pesan.
- **Bukti:** `KD-T01_*.png`

### 🟡 KR-T03 — "Sembunyikan" kru tidak mengubah status (lihat bug induk PG-T01/KR-T03)
- **Modul:** Kru (`/crews`)
- **Langkah:**
  1. Kru → ⋯ → Sembunyikan → konfirmasi (toast "Aksi berhasil dilakukan")
  2. Filter Status: Tersembunyi → buka menu ⋯ baris itu
- **Ekspektasi:** Menu berganti menjadi "Tampilkan" (seperti di Kendaraan).
- **Aktual:** Menu tetap "Sembunyikan". Tidak ada "Tampilkan", jadi kru tidak bisa dimunculkan kembali.
- **Bukti:** `KR-T03_*.png`

### ⚪ KD-T02 — Kendaraan yang "disembunyikan" masih tampil di daftar biasa [perlu konfirmasi]
- **Langkah:** Kendaraan → ⋯ → Sembunyikan → konfirmasi ("akan disembunyikan dari daftar kendaraan") → cari kode itu
- **Aktual:** Baris masih tampil di daftar biasa; hanya menu baris yang berganti menjadi "Tampilkan". Baris juga muncul di filter Tersembunyi.
- **Bukti:** `KD-T02_*.png`

### ⚪ KD-T03 — Kode kendaraan masih bisa diubah di form Edit [perlu konfirmasi]
- **Langkah:** Kendaraan → ⋯ → Edit Data → kolom Kode Kendaraan
- **Ekspektasi:** Kode (ID) terkunci, seperti di Kapal, Jenis Kapal, dan Komponen.
- **Aktual:** Kolom kode bisa diketik.
- **Bukti:** `KD-T03_*.png`

### 🟡 KM-T02 — Pajak yang sama bisa dipasang dua kali di satu komponen
- **Modul:** Manajemen Tarif · Komponen Tarif & COA
- **Langkah:**
  1. Komponen Tarif & COA → Tambah → Tambah pajak → pilih satu pajak (mis. PPN)
  2. Tambah pajak lagi → buka pilihan pajak
- **Ekspektasi:** Pajak yang sudah dipilih tidak ditawarkan lagi, seperti pilihan komponen di Grup Komponen, agar pajak tidak terhitung dua kali.
- **Aktual:** Pajak yang sama masih muncul dan bisa dipilih lagi.
- **Bukti:** `KM-T02_*.png`

### ⚪ NA-T08 — Jadwal "Relatif keberangkatan" bisa dipakai tanpa rute/keberangkatan [perlu konfirmasi]
- **Modul:** Notification Management · Kirim Notifikasi, langkah 3 Jadwal
- **Langkah:**
  1. Penerima: Tertarget, hanya unggah CSV (tanpa segmen/rute)
  2. Jadwal: Relatif keberangkatan H-1 → Berikutnya
- **Ekspektasi:** Ditolak, karena waktu kirim relatif butuh jadwal keberangkatan penerima.
- **Aktual:** Lanjut ke Ringkasan "H-1, 0 jam 0 menit sebelum berangkat" dengan penerima "Hari ini · qa-penerima.csv". Tidak jelas kapan notifikasi akan dikirim.
- **Bukti:** `NA-T08_*.png`

### ⚪ NA-T09 — Form Ubah kampanye masih berjudul "Buat Notifikasi"
- **Langkah:** Kirim Notifikasi → kampanye Terjadwal → ⋯ → Ubah
- **Ekspektasi:** Judul "Ubah Notifikasi · <nama>". **Aktual:** "Buat Notifikasi · <nama>". Perubahan tersimpan dengan benar (nama & jam berubah, tidak membuat kampanye baru).
- **Bukti:** `NA-T09_*.png`

### ⚪ NA-T06 — Kolom Delay di daftar Trigger masih "-" setelah delay diubah [kadang terjadi]
- **Modul:** Notification Management · Trigger Otomatis
- **Langkah:**
  1. Trigger Otomatis → Ubah trigger → Delay 15 menit → Simpan (toast berhasil)
  2. Lihat kolom Delay di daftar (dimuat ulang beberapa kali selama ±20 detik)
- **Ekspektasi:** Kolom Delay "15 menit".
- **Aktual:** Kolom Delay tetap "-", padahal server sudah menyimpan delay 15. Terjadi di 3 dari 4 run, jadi kemungkinan daftar masih memakai data lama (cache).
- **Bukti:** `NA-T06_*.png`

### ⚪ NT-T03 — Pratinjau template menampilkan tanggal tetap
- **Modul:** Notification Management · Template → Tambah → panel Pratinjau
- **Ekspektasi:** Tanggal di layar HP pratinjau = hari ini.
- **Aktual:** Selalu "Jumat, 6 November".
- **Bukti:** `NT-T03_*.png`

### ⚪ SK-T05 — Label status Kuota SKPT tidak konsisten
- **Modul:** FCAP · Kuota SKPT (`/capacity-skpt`)
- **Langkah:** Nonaktifkan satu aturan SKPT → lihat kolom Status dan pilihan Filter → Status.
- **Ekspektasi:** Label sama dengan filter dan master data lain: "Nonaktif".
- **Aktual:** Kolom Status menampilkan "Tidak Aktif", sementara filter memakai "Nonaktif".
- **Bukti:** `SK-T05_*.png`

### ⚪ SK-T01 — Kuota SKPT 0% tidak ditolak di form [perlu konfirmasi]
- **Modul:** FCAP · Kuota SKPT → Tambah
- **Langkah:** Kuota Penumpang Global = 0 % → Simpan.
- **Ekspektasi:** Nilai 0 ditolak (kuota SKPT 0% tidak berarti).
- **Aktual:** Tidak ada pesan pada kolom nilai; yang muncul hanya pesan untuk rute/tanggal yang kosong.
- **Bukti:** `SK-T01_*.png`

---

## 🌐 Web (Ferizy)

### 🟡 CC-T05 — Halaman Kontak masih berisi data contoh & berbeda dengan Pusat Bantuan
- **Halaman:** `/contact` (bandingkan dengan `/pusat-bantuan` → "Hubungi kami")
- **Langkah:**
  1. Web → Pusat Bantuan → bagian "Hubungi kami" (191, 0811 1021 191, cs@indonesiaferry.co.id, Jl. Jend. Ahmad Yani Kav. 52 A)
  2. Web → Kontak → "Informasi Kontak" & "Kunjungi kantor kami"
- **Ekspektasi:** Data kontak resmi ASDP, sama dengan Pusat Bantuan.
- **Aktual:** "0812 3456 7890", "halo@whitelabel.co.id", "Jl. Contoh No. 123, Kota Anda, Provinsi 00000".
- **Bukti:** `CC-T05_*.png`

### ⚪ CC-T06 — Form Kontak tidak menandai kolom wajib [perlu konfirmasi]
- **Halaman:** `/contact` → "Ada yang bisa kami bantu?"
- **Langkah:** Periksa kolom Nama Lengkap, Email, No. Telepon, Pesan (dicek **tanpa** menekan Kirim).
- **Ekspektasi:** Kolom wajib ditandai (required / tanda *) sebelum dikirim.
- **Aktual:** Keempat kolom tidak bertanda wajib. Format email "abc" sudah benar ditolak oleh form.
- **Bukti:** `CC-T06_*.png`

---

## 📱 Mobile
Tidak ada test mobile di modul prioritas ini; aplikasi mobile dites manual.

---

## Catatan untuk PM / dev (bukan bug, perlu keputusan)
1. **Aturan Harga tidak bisa dihapus.** Menu hanya berisi Ubah / Setujui / Tolak / Nonaktifkan, dan setiap aturan baru diajukan sebagai change set yang harus disetujui. Karena itu uji tulis (ajukan → setujui → cek harga di web) **belum dijalankan**, menunggu keputusan apakah boleh meninggalkan data QA permanen.
2. **Data uji yang tertinggal di dev:**
   - Draft notifikasi "QA Kampanye NTF-QA20031" (tidak terkirim, tidak bisa dihapus; lihat NT-T01). Mohon dev hapus dari database.
   - Kampanye QA dari uji aksi Notifikasi (25 Nov): baris "QA Draft …", "QA Draft … (salinan)", "QA Jadwal …" (Dibatalkan), dan "QA Kirim …" (Dibatalkan setelah tertahan "Berjalan", lihat NA-T07). Semuanya hanya ditujukan ke 1 akun uji web, dan tidak ada yang terkirim. Setiap run `jalankan-notifikasi.bat` menambah ±4 baris karena kampanye tidak bisa dihapus.
   - Template "NTF-QA95426A" dan kategori "QAN95426A" (sudah Nonaktif) terkunci: tidak bisa dihapus maupun dinonaktifkan karena tercatat dipakai kampanye. Mohon dev hapus.
   - Pengajuan transfer QA berstatus "Dibatalkan" (memang tidak bisa dihapus).
3. **PK-2026-0001** ("QA TEST – uji penambahan kuota, akan dibatalkan", pending, dibuat 24 Nov 13:27 oleh DEV_ASDP) adalah data yang memicu crash KQ-T01.
4. **Data master berubah saat run 24 Nov sore:** kategori penumpang "Dewasa" tidak lagi muncul di form SKPT (Spesifik) dan diganti "tess710". Kasusnya sama dengan TR-T08 di matriks Tarif. Perlu dicek siapa yang mengubah kategori Dewasa di Master Kategori Penumpang.
5. **Cek lonceng notifikasi di web Ferizy & pengiriman sampai ke pelanggan diuji MANUAL oleh QA (keputusan 25 Nov).** Web punya lonceng notifikasi untuk pelanggan (kanal In-App), tetapi login pelanggan kini dijaga Cloudflare Turnstile, jadi automation tidak bisa login sendiri. Test NA-40 sampai NA-42 sudah disiapkan dan aktif setelah QA login manual lewat `simpan-login-web.bat`. Pengiriman di dev sendiri juga sedang tertahan (NA-T07).
6. **Yang sudah benar (lulus):**
   - Tarif Fase 2: validasi Pajak (tarif 0–100, kode ganda, versi tarif paling cepat besok); versi tarif terjadwal bisa diubah & dibatalkan; pajak nonaktif hilang dari pilihan Komponen; validasi Komponen (format kode, % ≤ 100, nilai ≥ 0, kode ganda); komponen nonaktif hilang dari Grup & Aturan Harga; komponen dipakai grup & pajak dipakai komponen tidak bisa dihapus; Grup menolak komponen persen sebelum Tarif Dasar, menolak grup tanpa komponen & kode ganda; urutan hitung bisa digeser.
   - Uji aksi Notifikasi: Export Excel kategori, Nonaktifkan/Aktifkan, hapus massal (kategori & trigger), Pratinjau, Riwayat versi (v1 tersimpan), Tambah varian kanal (varian ganda ditolak), varian nonaktif hilang dari Kirim Notifikasi, Ubah/Aktifkan/Lihat log trigger.
   - Kirim Notifikasi: Ubah kampanye terjadwal (nama & jam tersimpan); jadwal Berulang Mingguan ("Tiap Senin, 08:15"); Relatif keberangkatan menolak 0/0/0 & minus; Batas per pengguna hanya 1–10; segmen tanpa rute ditolak; perkiraan penerima = API. Simpan draft → Lanjutkan → Duplikat; kampanye terjadwal Jeda → Lanjutkan pengiriman → Batalkan (status & menu berganti dengan benar, ada toast); tanggal lampau ditolak; tidak bisa lanjut dengan 0 penerima.
   - Validasi Kategori / Template / Trigger notifikasi, termasuk delay 0–10080 menit.
   - Kategori yang masih dipakai template tidak bisa dihapus.
   - Template / kategori nonaktif hilang dari pilihan.
   - Kalender menolak tanggal akhir sebelum tanggal awal.
   - Persen SKPT > 100 ditolak.
   - "Periksa kebijakan" Transfer menolak jumlah melebihi sisa.
   - Transfer butuh 2 level approval, dan sisa kuota tidak berubah sebelum disetujui.
   - Link Pusat Bantuan tidak ada yang rusak.
   - Detail hapus akun yang tidak ada menampilkan "Permintaan tidak ditemukan".

## Data uji tertinggal & butuh tindakan (update 25 Nov sore)
- **Voucher (25 Nov):** saat menyelidiki 403, percobaan kirim ulang lewat API sempat membuat 22 voucher QA (`QAVC261125…`, 1 `V261125HFEX`, nonaktif, berangkat Jan–Feb 2027). **Semuanya sudah dihapus** di hari yang sama; daftar voucher kembali 0.
- **Kru:** setiap data kru WAJIB membuat akun login aplikasi (Username, Role, Password). Akun ini TIDAK tampil di menu Pengguna CMS. Automation membuat kru QA + akun (disetujui) lalu menghapusnya lagi.
- **3 aturan harga QA berstatus Menunggu:** `QA_AH_X1`, `QA_AH_14620`, `QA_AH_12648` (diskon 1% Tarif Dasar LMB-PGA, berlaku 24–25 Jan 2027). Akun automation tidak bisa menolaknya (maker-checker). **Tolak dengan akun lain, atau minta dev hapus. JANGAN disetujui.**
- **Versi tarif #103 "Terjadwal"** (import QA, LMB-PGA, Lansia · BISNIS · Water Taxi · ONLINE: kosong → Rp 12.345). Tidak bisa dibatalkan (TR-T10). Begitu diterapkan, **Rollback versi #103** di Riwayat Perubahan Tarif. Atau minta dev hapus versi itu sebelum diterapkan.
- Kampanye notifikasi QA (Draft/Dibatalkan) dan pengajuan transfer QA (Dibatalkan): test pembuatnya sekarang opsional (`ALLOW_PERMANEN=1`).
- **Uji Setujui/Tolak (Aturan Harga, Transfer)** butuh akun CMS kedua (checker) di `.env`.
- **Kebijakan Retensi:** setiap entitas hanya boleh 1 kebijakan dan kelimanya data asli. Karena itu yang diuji hanya: entitas ganda ditolak (CC-16), Export (CC-17), dan Ubah tanpa simpan (CC-18). Nonaktifkan/Hapus tidak diuji.
