# Cakupan jenis test per modul (Positif · Negatif · Edge · Dampak) · 1 Des 2026

Dihitung dari label judul test di `tests/UI/*.spec.ts` (`[Positif]`, `[Negatif]`, `[Edge]`, `[Dampak]`, termasuk label di tengah judul).
Beberapa file digabung menjadi satu modul (mis. 11 file Keberangkatan, 2 file Konfigurasi Refund).
**Dampak** = perubahan di modul ini terbukti muncul/berubah di modul lain atau di web.

Legenda: ✅ ada · ❌ belum ada · ⛔ belum bisa (terhalang, alasan di kolom terakhir) · ➖ tidak relevan

## ✅ Lengkap (4 jenis ada)
| Modul | Pos | Neg | Edge | Dampak | Catatan |
|---|---|---|---|---|---|
| Pelabuhan | 22 | 9 | 4 | 7 | Kapal, Rute, web |
| Rute & Jadwal | 40 | 26 | 11 | 5 | Keberangkatan, web |
| Kapal | 19 | 13 | 8 | 6 | Jadwal, web |
| Golongan Kendaraan | 20 | 11 | 3 | 4 | form Kapal, web |
| Kelas Penumpang | 15 | 4 | 3 | 6 | form Kapal |
| Kategori Penumpang | 14 | 5 | 2 | 4 | web (mode Nonaktif bila rentang usia penuh) |
| Kategori Barang & Hewan | 15 | 3 | 5 | 7 | form Kapal, Keberangkatan |
| Perusahaan | 14 | 5 | 3 | 8 | form Kapal, Jumlah Kapal |
| Cabang | 15 | 5 | 4 | 5 | Jumlah Cabang, web |
| Jenis Kapal | 7 | 3 | 1 | 3 | form Kapal |
| Kru | 11 | 5 | 1 | 1 | Status Kepegawaian di form Kru |
| Tarif Dasar & Riwayat | 9 | 6 | 2 | 3 | master, harga web |
| Pajak / Komponen / Grup | 20 | 11 | 3 | 4 | Grup: dampak ⛔ (Price Plan "coming soon") |
| Aturan Harga | 15 | 8 | 2 | 2 | persetujuan ⛔ (akun approver) |
| SKPT | 12 | 5 | 2 | 2 | Transfer Kuota |
| Template Alokasi | 5 | 2 | 2 | 1 | keberangkatan tanpa override |
| Transfer Kuota | 11 | 7 | 3 | 1 | pengajuan ⛔ `ALLOW_PERMANEN`, persetujuan ⛔ approver |
| Notifikasi (2 file + aksi) | 28 | 17 | 5 | 12 | web lonceng ⛔ login web |
| Konten Website | 21 | 5 | 2 | 1 | FAQ → web (temuan KW-T04) |
| Customer Care | 14 | 6 | 1 | 1 | |

## ✅ Dilengkapi 1 Des 2026 (sebelumnya kurang)
| Modul | Ditambah | Hasil |
|---|---|---|
| Kendaraan | **KD-27 [Dampak]** kendaraan Aktif ditawarkan di pilihan Kendaraan Penjadwalan; Nonaktif tidak | ✅ lulus (temuan KD-T04 yang disiapkan tidak muncul) |
| Penjadwalan | **JD-36 [Edge]** Tandai Delay tepat 1 menit → tercatat; dibatalkan lagi | ✅ lulus |
| Pengguna | **PG-04 [Edge]** cari "DEV_ASDP" (huruf besar) → akun dev_asdp tetap ditemukan | ✅ lulus (PG-T03 tidak muncul) |
| Role & Izin Akses | **RL-12 [Edge]** nama role sama beda huruf besar/kecil → ditolak | ✅ lulus (RL-T02 tidak muncul) |
| Pajak / Grup / Promo | PJ-13, GR-13, PR-21 [Edge] (lihat commit fa8110a) | ✅ lulus; PR-21 → temuan baru **PR-T10** (diskon 0% diterima) |

## ⛔ Kurang — TERHALANG (bukan kekurangan test, menunggu prasyarat)
| Modul | Yang belum | Penghalang |
|---|---|---|
| Keberangkatan & Alokasi (11 file) | dampak ke **web Ferizy** (KA-X10..13) | integrasi reservasi web belum siap (`FERIZY_READY`). Dampak ke **Transfer Kuota** sudah ada di `alur-kapasitas` (FLOW-KAP-04/10) |
| Limit Transaksi | dampak ke pemesanan | butuh sandbox pemesanan + akun pelanggan uji |
| Konfigurasi Refund | dampak (potongan saat refund) | butuh booking QA yang lunas |
| Refund Force Majeure | edge & dampak | butuh booking yang bisa di-refund |
| Markup / Voucher / Promo | dampak ke harga web | simpan ditolak 403 (MK-T02, VC-T02, PR-T01) |
| Grup Jadwal | edge & dampak | bug GJ-11 (pilihan "Jadwal pergi" kosong) |
| Menu Restoran | dampak | bug MR-11 (pilihan Restoran kosong) |
| Penambahan Kuota | edge | bug KQ-T01 (halaman crash) |

## ➖ Tidak relevan
| File | Alasan |
|---|---|
| Otorisasi | test hak akses (role terbatas); "dampak"-nya = menu/halaman tertutup, sudah diuji |
| Sesi login / Keberangkatan sesi / bersamaan | test teknis sesi & simpan bersamaan, bukan modul bisnis |
| Alur kapasitas | file ini sendiri adalah test dampak lintas modul |
