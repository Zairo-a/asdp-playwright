# Audit Aksi per Modul CMS — 25 Nov 2026

**Cara audit:** setiap halaman CMS dari sidebar (di luar halaman "coming soon") dibuka satu per satu. Semua tombol toolbar dan isi menu ⋯ dari beberapa baris pertama dicatat, **tanpa ada aksi yang diklik**. Hasilnya lalu dicocokkan dengan kode test di `tests/`.

**Keterangan:** ✅ aksi dijalankan sungguhan & hasilnya diverifikasi · 🟨 sebagian (hanya dicek tampil / hanya jalur Batal) · ❌ belum diuji · 🚫 sengaja tidak diuji (berbahaya / dilarang) · ⛔ tidak bisa diuji (bug)

> Filter, Tampilan (kolom), cari, dan pagination dianggap fitur tampilan, bukan aksi. Fitur ini sudah diuji di hampir semua modul yang punya automation.

---

## A. Modul yang SUDAH punya automation

| Modul (halaman) | Aksi yang tersedia | Sudah diuji | Belum / catatan |
|---|---|---|---|
| Notifikasi — Kategori, Template, Trigger, Kirim (4) | Tambah, Ubah, Nonaktifkan/Aktifkan, Hapus, Hapus massal, Export, Pratinjau, Riwayat versi, Tambah varian, Lihat log, Simpan draft, Lanjutkan, Duplikat, Kirim, Ubah kampanye, Jeda, Lanjutkan pengiriman, Batalkan; jadwal Sekarang/Waktu tertentu/Relatif/Berulang; Batas per pengguna; penerima CSV/segmen/rute/keberangkatan | ✅ semua | Pengiriman sampai & lonceng web: diuji manual oleh QA · trigger terpicu sungguhan: butuh izin |
| Kapal (`/vessels`) | Tambah, Ubah Data, Nonaktifkan/Aktifkan, Hapus Data, Hapus massal, Export | ✅ semua | — |
| Jadwal Rute (`/routes`) | Tambah, Edit Rute & Jadwal, Duplikasi, Sembunyikan/Tampilkan, Nonaktifkan, Hapus Data, Hapus massal, Export, Atur Tarif | ✅ semua (Atur Tarif = RJ-27) | — |
| Kategori Penumpang (`/passenger-categories`) | Tambah, Ubah, Nonaktifkan/Aktifkan, Hapus, Hapus massal, Export | ✅ semua (massal = KG-M1) | — |
| Kategori Barang & Hewan (`/cargo-categories`) | sama | ✅ semua (KB-M1) | — |
| Kelas Penumpang (`/services`) | sama (label "Edit Data") | ✅ semua (KK-M1) | — |
| Golongan Kendaraan (`/vehicle-classes`) | sama | ✅ semua (GK-M1) | — |
| Cabang (`/branches`) | sama | ✅ semua (CB-M1) | — |
| Perusahaan (`/companies`) | sama | ✅ semua (PR-M1) | — |
| Outlet / Pelabuhan (`/outlets`) | sama | ✅ semua (PL-M1) | — |
| Pajak, Komponen Tarif & COA, Grup Komponen (Tarif Fase 2) | Tambah, Ubah, Nonaktifkan/Aktifkan, Hapus, Hapus massal, Versi tarif baru / Ubah / Batalkan, urutan hitung | ✅ semua (`tarif-komponen*.spec.ts`, data QA dihapus) | — |
| Jenis Kapal (`/vessel-types`) | Tambah, Ubah, Nonaktifkan/Aktifkan, Hapus, Hapus massal, Export | ✅ semua | — |
| Limit Transaksi (`/capacity-limits`) | Tambah aturan, Ubah (klik kode), Hapus aturan | ✅ semua (aturan QA selalu nonaktif) | 🚫 Mengaktifkan aturan (membatasi booking sungguhan) |
| Kendaraan (`/vehicles`) | Tambah (3 langkah), Lihat Detail, Edit, Duplikasi, Sembunyikan/Tampilkan, Aktif/Nonaktif, Hapus, massal, Export, Tipe Kendaraan | ✅ semua | — |
| Kru (`/crews`) | Tambah (3 langkah + akun login), Edit, Duplikasi, Lihat SIM, Sembunyikan, Nonaktif, Hapus, Export, Status Kepegawaian | ✅ semua (kru QA + akun login dibuat lalu dihapus; Status Kepegawaian tambah/ubah/hapus) | Sembunyikan tidak mengubah status (KR-T03) |
| Grup Jadwal (`/schedule-group`) | Tambah, Ubah, Aktif/Nonaktif, Hapus, Export | 🟨 validasi | ⛔ Jadwal pergi selalu kosong (GJ-T01) |
| Menu Restoran (`/restaurants`) | Tambah, Ubah, Hapus, Export | 🟨 validasi | ⛔ Pilihan restoran kosong (MR-T01) |
| Markup, Voucher, Promo (Tarif Fase 3) | Tambah (template/custom, 3 langkah), Ubah, Aktif/Nonaktif, Duplikasi, Hapus, Export, Campaign voucher, 12 jenis promo | 🟨 template & validasi; 12 jenis promo dibuka | ⛔ Simpan diblokir 403 server/WAF (MK-T02, VC-T02, PR-T01) → aksi lain belum bisa diuji |
| Role (`/roles`) | Tambah, Edit Role, Duplikasi, Permissions, Show Users, Hapus Role, massal, Export | ✅ semua (role QA) | — |
| Izin Akses (`/permissions`) | Centang izin per role, Simpan Perubahan, filter platform, cari | ✅ hanya role QA (ringkasan perubahan dicek: role QA saja) | 🚫 izin role asli |
| Pengguna (`/users`) | Tambah (2 langkah), Edit, Duplikasi, Sembunyikan, Aktif/Nonaktif, Hapus, massal, Export | ✅ semua (akun GUEST QA) | — |
| Konfigurasi Refund (`/refund-configs`) | Tambah aturan (3 langkah), Ubah, Jadikan aktif/nonaktif, Hapus, Export | ✅ semua (aturan QA nonaktif, aktif sekejap) | — |
| Refund (`/refunds`) | Ajukan Refund (4 langkah), cari, filter | 🟨 tampilan & validasi wizard | N/A: ajukan butuh booking lunas (belum ada booking QA) |
| Force Majeure (`/force-majeure`) | Tandai tiket, Riwayat | 🟨 tampilan & validasi | N/A: menandai = refund otomatis tiket pelanggan |
| Kuota SKPT (`/capacity-skpt`) | Tambah, Ubah, Nonaktifkan, Hapus | ✅ semua | — |
| Keberangkatan & Alokasi (`/capacity-departures`) | Simpan kuota/alokasi, Aktif/Nonaktif, Set Offline, detail | ✅ | — |
| Template Alokasi Rute (`/capacity-templates`) | Simpan | ✅ | — |
| Tarif Dasar + Riwayat Perubahan Tarif | Simpan, Rollback, Unduh Template, Unggah (Import), Buka detail versi | ✅ Simpan, Rollback, Unduh Template (TR-04), Unggah: tolak .txt / .xlsx palsu, periksa template tanpa perubahan (TR-05..07) | ⛔ Ajukan import sungguhan: versi jadi "Terjadwal" & tidak pernah diterapkan di dev (TR-T09), tidak bisa dibatalkan (TR-T10) — versi #103 tertinggal |
| Transfer Kuota (`/capacity-transfers`) | Ajukan, Batalkan, **Setujui, Tolak** | ✅ Ajukan & Batalkan | ⛔ Setujui, Tolak: butuh akun checker kedua · spec opsional `ALLOW_PERMANEN=1` (pengajuan tidak bisa dihapus) |
| Aturan Harga (`/tariff-price-rules`) | Tambah aturan (ajukan), Ubah, **Setujui, Tolak**, Nonaktifkan | 🟨 wizard sampai Ringkasan, tidak diajukan | ✅ Ajukan (AH-40), Ubah saat menunggu ditolak (AH-41), Tolak tanpa alasan ditolak (AH-42) · ⛔ Tolak/Setujui/Nonaktifkan: maker-checker → butuh akun checker kedua (spec dikunci `AH_CHECKER=1`) |
| Penambahan Kuota (`/capacity-quota-increase`) | Ajukan, Setujui/Tolak | ⛔ | Halaman crash (KQ-T01) |
| Hapus Akun & Data Pribadi (`/deletion-requests`) | Lihat detail, Salin no. permintaan, **Proses Penghapusan** | ✅ Lihat detail, Salin no. permintaan (CC-08) | 🚫 Proses Penghapusan (menghapus akun pelanggan sungguhan) |
| Kebijakan Retensi PDP (`/retention-policies`) | Tambah, Ubah Data, Nonaktifkan, Hapus Data, Hapus massal, Export | ✅ Tambah entitas ganda ditolak (CC-16), Export (CC-17), Ubah tanpa simpan (CC-18) | 🚫 Nonaktifkan/Hapus: tiap entitas hanya 1 kebijakan & semuanya asli → tidak bisa dibuat entri QA |

## B. Modul yang BELUM punya automation sama sekali

| Grup | Modul (halaman) | Aksi yang tersedia | Risiko aksi |
|---|---|---|---|
| Operasional | Penjadwalan (`/scheduling`) | Atur Kendaraan & Kru, Set Nonaktif, Set Offline, Set Hold, Tandai Delay, Buat Jadwal Extra, Log Activity, Reset Data, Export | **Tinggi**: jadwal sungguhan → hanya jadwal QA / tanggal jauh |
| Operasional | Penjadwalan Grup (`/scheduling-group`) | Pilih jadwal, SPJ Tambahan | Tinggi |
| Penjualan | Reservasi (`/reservation`) | Reservasi, Blok Kursi, Waiting List, Bayar Sekarang/Nanti | **Tinggi**: membuat booking & pembayaran |
| Penjualan | Pembayaran (`/payment`) | Tambah, Edit Data, Set Channel, Hapus, massal, Export | **Tinggi**: channel bayar dipakai web |
| Konten web | Halaman, Blog/Artikel, Banner Promo, FAQ, Galeri, Popup | Tambah, Ubah, Publikasikan/Batalkan Publikasi, Duplikasi, Sembunyikan, Kelola Foto, Hapus | Sedang: yang dipublikasikan tampil di web Ferizy → konten QA, langsung dibatalkan & dihapus |
| — | Dashboard, Overview | tidak ada aksi | — |

---

## Ringkasan

- **Sudah lengkap aksinya:** Notifikasi (4), Kapal, Jadwal Rute, Kuota SKPT, Keberangkatan & Alokasi, Template Alokasi, 7 master data (Kategori Penumpang, Kategori Barang, Kelas, Golongan, Cabang, Perusahaan, Pelabuhan), Hapus Akun (selain Proses Penghapusan).
- **Dilengkapi 25 Nov:** Hapus massal di 7 master data (jalur Batal & Hapus), Unggah (Import) Tarif Dasar (negatif & periksa), Salin no. permintaan. Atur Tarif & Unduh Template ternyata sudah diuji (RJ-27, TR-04).
- **Sisa 🟨:** Ajukan import tarif dengan perubahan sungguhan.
- **Kurang karena menunggu keputusanmu:** Aturan Harga (Ajukan/Setujui/Tolak/Nonaktifkan), Transfer Kuota (Setujui/Tolak), Kebijakan Retensi (Ubah/Nonaktifkan/Hapus).
- **Belum ada automation:** sekitar 25 halaman, termasuk Tarif Fase 2–3 yang memang sudah ada di rencana.
