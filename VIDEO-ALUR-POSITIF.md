# Video alur positif — Master Data · 29 Nov 2026

Setiap video berisi: **Tambah → dampak ke modul lain → Ubah → dampak → Hapus → dampak**, dengan keterangan langkah di layar dan sorotan kotak merah.
- **Lokasi video:** `hasil/video/<modul>-alur-positif.webm` (tidak ikut Git; putar di Chrome atau VLC).
- **Rekam ulang:** klik `bat/Lainnya/jalankan-video.bat` (semua modul), atau jalankan `bat/Lainnya/jalankan-video.bat <modul>` dari Command Prompt.
- **Data uji:** semuanya dihapus lagi. Pindai sesudah run: sisa data 0 di semua modul.

| # | Modul | Dampak yang ditunjukkan | Hasil |
|---|---|---|---|
| 1 | Pelabuhan | Kapal (Pelabuhan pangkalan), Jadwal Rute (Pelabuhan asal), **web Ferizy** halaman Pelabuhan | ✅ semua (PL-T24 tidak muncul lagi: pelabuhan baru tampil di web) |
| 2 | Jenis Kapal | form Kapal (pilihan Jenis kapal) | ✅ |
| 3 | Golongan Kendaraan | form Kapal langkah 4 "Kapasitas Kendaraan" | ✅ |
| 4 | Perusahaan | form Kapal (pilihan Perusahaan) | ✅ |
| 5 | Kelas Penumpang | form Kapal langkah 3 "Kapasitas Penumpang" | ✅ |
| 6 | Kategori Barang & Hewan | form Kapal langkah 5 "Barang & Hewan" | ✅ |
| 7 | Cabang | Perusahaan: kolom "Jumlah Cabang" +1, lalu kembali | ✅ |
| 8 | Kendaraan | Penjadwalan → Atur Kendaraan & Kru (pilihan Kendaraan) | ✅ |
| 9 | Kru | Penjadwalan (pilihan Kru) ✅ · menu Pengguna ⚠️ | ⚠️ akun login kru **tidak** muncul di menu Pengguna. Perlu dikonfirmasi apakah akun aplikasi kru memang terpisah |
| 10 | Kapal | Jadwal Rute (Kapal default), Penjadwalan (pilihan Kendaraan) | ✅ |
| 11 | Rute & Jadwal | Keberangkatan & Alokasi (pilihan rute, keberangkatan 2 Mei 2027 + kapal); ubah kapasitas 70% → kuota keberangkatan berubah | ✅ |

**Belum dibuat:** Kategori Penumpang. Seluruh rentang usia 0–∞ sudah dipakai kategori aktif (Bayi 0–1, Anak 2–5, Dewasa 6–59, Lansia 60+), sedangkan aplikasi menolak rentang yang tumpang-tindih. Akibatnya kategori aktif baru **tidak bisa** ditambahkan. Perlu keputusan: misalnya menguji kategori Nonaktif saja, atau sementara mengubah batas usia Lansia (data asli, jadi harus dengan izin).

## Tarif (29 Nov)
| # | Modul | Dampak yang ditunjukkan | Hasil |
|---|---|---|---|
| 12 | Pajak | pilihan pajak di form Komponen Tarif | ✅ |
| 13 | Komponen Tarif & COA | pilihan komponen di Grup Komponen + langkah 2 Aturan Harga | ✅ |
| 14 | Grup Komponen | pemakainya Price Plan (masih "coming soon"), jadi yang ditunjukkan hanya urutan hitung | ✅ (dampak ➖) |
| 15 | Tarif Dasar | Riwayat Perubahan Tarif + harga web | ❌ **dikunci**, lihat kejadian di bawah |

### ⚠️ Kejadian Tarif Dasar (29 Nov 2026)
Alur video: isi sel kosong (versi **#112**, Rp 12.345) → ubah (versi **#113**, Rp 13.000) → rollback #113 **berhasil**, tetapi rollback itu membuat versi baru **#114** (sel kembali Rp 12.345) → rollback #112 **ditolak**: "Versi tarif yang lebih baru mengubah tarif yang sama… Rollback versi yang lebih baru terlebih dahulu."
- **Keadaan sekarang (dev):** sel **"Lansia · BISNIS · Water Taxi · ONLINE"** rute **LMB-PGA** berisi **Rp 12.345**. Sebelumnya sel ini kosong.
- **Tidak bisa dikosongkan lewat layar:** matriks menolak sel dikosongkan, rollback #112 diblokir, dan rollback #114 malah membuat sel jadi Rp 13.000.
- **Temuan baru (usulan TR-T11):** dua perubahan berturut-turut pada sel yang sama tidak bisa dibatalkan sampai kembali ke keadaan awal, karena setiap rollback membuat versi baru yang memblokir rollback versi sebelumnya.
- **Tindakan:** spec video Tarif Dasar **dikunci** (`test.skip`) agar tidak terulang.
- **Keputusan Angga (29 Nov 2026):** sel **dibiarkan** berisi Rp 12.345, dan tidak diminta ke dev.
- **Catatan untuk test lain:** TR-40 (isi sel kosong) mensyaratkan sel ini KOSONG, jadi test itu sekarang akan **berhenti sendiri** di pengecekan awal dan tidak menimpa apa pun. Kalau Tarif Dasar mau diuji lagi, pakai sel kosong lain lewat variabel `TR_SEL`.

## Kapasitas (29 Nov)
Semua memakai keberangkatan uji **LMB-PGA-2100 · 2 Mei 2027** (kecuali SKPT & Template), pola yang sudah teruji, dan **dikembalikan** di akhir video (dicek ulang di bagian "Dampak penghapusan").

| # | Modul | Alur | Dampak yang ditunjukkan | Hasil |
|---|---|---|---|---|
| 16 | Alokasi Penumpang | Mitra 2 + Korporasi 3 → Mitra 4 → kembalikan ke jadwal | sisa bebas di **Transfer Kuota** (form tidak diajukan) | ✅ |
| 17 | Alokasi Kendaraan | Mitra golongan I: 1 → 2 → kembalikan | Retail golongan berkurang + label override | ✅ |
| 18 | Target Barang & Hewan | target 10 → 15 → kembalikan | sisa target + label override | ✅ |
| 19 | Template Alokasi Rute | Mitra REGULER +1% → +2% → nilai awal | keberangkatan **tanpa override** LMB-PGA-1800 ikut berubah (floor kuota × %) | ✅ |
| 20 | Kuota SKPT | tambah 10% → 20% → hapus (H+24–H+25) | kelompok SKPT di **Transfer Kuota**: 19 → 38 kursi → "–" | ✅ (temuan lama SK-T03 tidak muncul lagi) |
| 21 | Limit Transaksi | tambah (nonaktif) → ubah 5/hari → hapus | — aturan sengaja nonaktif agar tidak membatasi pemesanan | ✅ (dampak ➖) |

**Belum:** Transfer Kuota (pengajuan tidak bisa dihapus → butuh `ALLOW_PERMANEN`; persetujuan butuh akun approver), Penambahan Kuota.

## File
| File | Isi |
|---|---|
| `playwright.config.ts` | project baru `video` (rekam selalu, gerakan diperlambat, retries 0) |
| `tests/video/pages/narasi.ts` | keterangan langkah, sorotan, kartu pembuka/penutup, simpan video |
| `tests/video/pages/alur.ts` | kerangka alur bersama + cek dampak (form Kapal, Ubah kapal per langkah, Penjadwalan) |
| `tests/video/*-alur-ubah.spec.ts` | 21 skenario video + 1 dikunci (Tarif Dasar) (butuh `ALLOW_WRITE=1`) |
| `bat/Lainnya/jalankan-video.bat` | login ulang → rekam → buka folder video |
