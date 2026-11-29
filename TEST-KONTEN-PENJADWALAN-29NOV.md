# Test baru: Konten Website & Penjadwalan · 29 Nov 2026

Belum di-commit. Struktur layar dipetakan dulu dari CMS dev secara baca saja: form dibuka lalu dibatalkan, dan tidak ada request yang mengubah data.

## File baru
| File | Isi | Jumlah test | Status |
|---|---|---|---|
| `tests/UI/pages/konten.pages.ts` | helper Blog, Banner, FAQ, Galeri, Popup, Halaman | — | — |
| `tests/UI/pages/penjadwalan.pages.ts` | helper Penjadwalan: kartu, baris, menu Aksi, filter, aksi massal | — | — |
| `tests/UI/konten-web.spec.ts` | baca saja: tampilan, filter, cari, validasi form, Export Halaman | 23 | ✅ **23/23 lulus** (dev, `--retries=0`, 2× run) |
| `tests/UI/penjadwalan.spec.ts` | baca saja: tampilan, tanggal, menu Aksi, filter, dialog aksi dibatalkan, Penjadwalan Grup | 16 | ✅ **16/16 lulus** |
| `tests/UI/konten-web-ubah.spec.ts` | aksi: konten uji "QA AUTO KONTEN" → tambah, ubah, publikasi/batal, hapus | 18 | ✅ **18/18 lulus** (17 PASS + 1 PASS_TEMUAN KW-T04) |
| `tests/UI/penjadwalan-ubah.spec.ts` | aksi: Hold→Release, Offline→Online, Nonaktif→Aktif, Delay→Batal pada LMB-PGA-2100 tanggal 9 Mei 2027 | 6 | ✅ **6/6 lulus** |
| `jalankan-konten-web.bat`, `jalankan-penjadwalan.bat` | .bat per modul | — | — |
| `jalankan-semua.bat` | kelompok 2 sekarang ikut `"UI.konten-web" "UI.penjadwalan"` | — | — |

## Keputusan keamanan
- **Halaman (/pages) = daftar menu sistem CMS**, bukan halaman web. Switch "Tampil" di sana menyembunyikan menu untuk semua pengguna, jadi Halaman **hanya dibaca**.
- **Penjadwalan**: aksi hanya dijalankan pada jadwal tanggal jauh yang **tidak punya transaksi**. Kalau ternyata ada transaksi, test dilewati. Tanggal 9 Mei 2027 dipilih supaya tidak bentrok dengan 2 Mei 2027 yang dipakai test kapasitas. Setiap aksi langsung dikembalikan, dan `afterAll` menjalankan pemulihan sekali lagi.
- **Tidak diuji** (permanen atau perlu keputusan): Buat Jadwal Extra, Reset Data, simpan "Atur Kendaraan & Kru", SPJ Tambahan, Kelola Foto galeri.

## Temuan baru (muncul di 2 run)
| ID | Temuan | Sifat |
|---|---|---|
| KW-T01 | Label pilihan Banner beda antara form ("Atas Beranda", "Karusel Promo", "Web") dan filter ("Beranda atas", "Carousel promo", "web") | [perlu konfirmasi] |
| JD-T01 | Dialog Set Hold & Tandai Delay langsung menampilkan pesan error ("Alasan wajib diisi", "harus lebih dari 0") padahal pengguna belum mengisi apa pun | [perlu konfirmasi] |
| KW-T04 | FAQ uji yang diterbitkan **tidak tampil** di Pusat Bantuan web (`/pusat-bantuan`, ditunggu ±1 menit) | [perlu konfirmasi] |

Hasil test aksi 29 Nov 16.00: KW-T02 (slug tidak valid), KW-T03 (slug ganda), dan KW-T05 (urutan FAQ negatif) **tidak muncul**. Artinya validasinya bekerja: ketiganya ditolak dengan benar.

**Perilaku yang perlu diketahui (bukan bug, tapi perlu dikonfirmasi ke PM):**
- FAQ & Banner baru **langsung berstatus Terbit** saat disimpan, tanpa tahap Draf. Artikel tanpa waktu publikasi tersimpan sebagai Draf.
- Aksi Publikasikan / Batalkan Publikasi **tidak menampilkan notifikasi**, tapi statusnya berubah. Test sekarang memeriksa perubahan status, bukan notifikasi.
Catatan KW-T04 (pengecekan baca-saja sebelumnya): saat dicek baca-saja, hanya 2 dari 6 FAQ Terbit yang tampil di `/pusat-bantuan`. Kemungkinan Pusat Bantuan memakai sebagian konten statis.

## Perubahan helper bersama (`pages/master-data.pages.ts`)
- Konfirmasi batal sekarang mengenali "Ya, batalkan" (huruf b kecil, dipakai halaman Konten) maupun "Ya, Batalkan".
- `cariData` sekarang menerima spasi yang ditulis `%20` atau `+` di URL (halaman Konten memakai `+`).

## Riwayat run test aksi (29 Nov)
1. Run 1, pukul 15.39: KW-31 gagal (menunggu notifikasi yang tidak pernah muncul). Penjadwalan terlewati karena regex persiapan rusak oleh karakter tersembunyi.
2. Perbaikan:
   - notifikasi dibuat opsional, hasil dicek dari status;
   - pembersih Konten hanya menyentuh baris berteks "QA AUTO KONTEN", karena kolom cari Banner tidak menyaring daftar;
   - mode file tidak lagi `serial`;
   - regex persiapan ditulis ulang.
3. Run 2: Penjadwalan **6/6**, Konten **18/18**.
4. Pindai baca-saja sesudah run:
   - jumlah konten kembali seperti semula (FAQ 7, Blog 4, Banner 6, Popup 4, Galeri 1);
   - sisa data "QA AUTO KONTEN" = 0;
   - jadwal LMB-PGA-2100 9 Mei 2027 normal, dengan Di hold 0.
   Antara run 1 dan run 2 sempat tertinggal 1 banner uji berstatus Terbit (±10 menit), dan sudah terhapus di awal run 2.
