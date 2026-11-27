# Pesan untuk Dev & PM — status automation CMS (26 Nov 2026)

Halo Mas/Mbak, berikut hal-hal yang **menghambat automation CMS** dan butuh bantuan / keputusan. Detail langkah + screenshot ada di laporan bug Notion (ID di dalam kurung).

## A. Perlu diperbaiki Dev (menghambat pengujian)
| # | Masalah | Dampak ke pengujian | ID |
|---|---|---|---|
| 1 | **Simpan Markup, Voucher, Promo dari CMS selalu 403 Forbidden.** Respons berupa halaman HTML Apache, bukan dari aplikasi. POST kosong ke endpoint yang sama → 422 normal; payload yang sama berhasil bila dikirim langsung ke API → kemungkinan **WAF / mod_security** memblokir permintaan dari browser. | Ubah/Nonaktif/Duplikasi/Hapus 3 modul belum bisa diuji | MK-T02, VC-T02, PR-T01 |
| 2 | **Halaman Penambahan Kuota crash** ("This page couldn't load"), dipicu data PK-2026-0001. | Seluruh modul belum bisa diuji | KQ-T01 |
| 3 | **Antrean pengiriman notifikasi tidak jalan** — "Kirim sekarang" tertahan "Berjalan", 0 terkirim (juga kampanye "test" milik DEV_ASDP). | Pengiriman & lonceng web belum bisa dibuktikan | NA-T07 |
| 4 | **Penjadwal tarif tidak jalan** — versi tarif terjadwal (#103) melewati jam berlaku tapi tetap "Terjadwal". | Import tarif tidak bisa diuji sampai diterapkan | TR-T09 |
| 5 | **Grup Jadwal**: pilihan "Jadwal pergi" selalu "Jadwal tidak tersedia". | Grup tidak bisa dibuat | GJ-T01 |
| 6 | **Menu Restoran**: pilihan "Nama Restoran" kosong (tidak ada master restoran). | Menu tidak bisa dibuat | MR-T01 |

**Tambahan 27 Nov**
- **Baru — Ubah Jadwal:** kode jadwal bisa dikosongkan lalu form lanjut ke langkah 2/5 tanpa pesan "wajib diisi" (form Tambah menolak). (RJ-T27)
- **Sudah beres, terima kasih:** Template Alokasi Rute versi baru (per rute, isian %) — temuan TA-T01 (memuat keberangkatan hari ini) & TA-T02 (bukan %) tidak muncul lagi. Sisa kecil: pilihan rute hilang setelah reload (TA-T03).
- **Pertanyaan:** sel tarif "Dewasa · QA VIP · RoPax Express · OFFLINE" rute LMB-PGA bernilai **Rp 0** (bukan kosong) — memang disengaja?

## B. Mohon dihapus Dev (data uji QA yang tidak bisa dihapus dari CMS)
- **3 aturan harga berstatus Menunggu:** `QA_AH_X1`, `QA_AH_14620`, `QA_AH_12648` (diskon 1%, LMB-PGA, berlaku 24–25 Jan 2027). **Jangan disetujui.** Akun automation tidak bisa menolaknya (maker-checker).
- **Versi tarif #103** (import QA, LMB-PGA, Lansia · BISNIS · Water Taxi · ONLINE: kosong → Rp 12.345) — tidak bisa dibatalkan dari CMS (TR-T10). Hapus sebelum diterapkan, atau rollback setelah diterapkan.
- **Kampanye notifikasi QA** ("QA Kampanye NTF-QA20031", "QA Draft …", "QA Jadwal …", "QA Kirim …", "QA Eksplor Jadwal X1") — semuanya Draft/Dibatalkan, hanya ke 1 akun uji.
- **Template notifikasi `NTF-QA95426A` & kategori `QAN95426A`** — terkunci karena tercatat dipakai kampanye.

## C. Mohon disediakan
- **Akun CMS kedua (checker)** untuk automation, agar alur **Setujui/Tolak** di Aturan Harga & Transfer Kuota bisa diuji (maker-checker: pengaju tidak bisa memutus pengajuannya sendiri).
- **Booking QA lunas** di dev (atau izin membuat lewat modul Reservasi) agar Ajukan Refund & Force Majeure bisa diuji sampai akhir.

## D. Pertanyaan untuk PM (ekspektasi belum pasti — tolong konfirmasi perilaku yang benar)
1. Aturan Harga cakupan **"Per rute" tanpa memilih rute** → apakah memang berarti semua rute? (AH-T03)
2. Kuota SKPT **ganda** (rute, jadwal, periode & prioritas sama) boleh? (SK-T04) — *koreksi 26 Nov sore: pertanyaan "Kuota SKPT 0%" (SK-T01) dicabut; setelah diuji ulang dengan form lengkap, 0% memang ditolak.*
3. **Kendaraan "Sembunyikan"**: apakah harus hilang dari daftar biasa? (KD-T02) — catatan: di Pengguna & Kru, Sembunyikan bahkan tidak mengubah status (PG-T01/KR-T03).
4. **Kode kendaraan** boleh diubah setelah dibuat? (KD-T03)
5. Notifikasi jadwal **"Relatif keberangkatan" dengan penerima daftar CSV saja** (tanpa rute) — kapan dikirim? (NA-T08)
6. **Form Kontak web** — kolom wajib & format email harus divalidasi di form? (CC-T06)
7. Tombol **"Export Ke Excel"** di beberapa master mengunduh **CSV** — memang begitu?
8. **Target barang/hewan 0** di keberangkatan tidak tersimpan sebagai 0 — perilaku yang benar?
9. Saat **sesi habis**, pengguna harus diberi tahu perubahannya belum tersimpan, dan setelah login ulang kembali ke halaman semula? (KS-T01/T02)
10. **Harga di web** menampilkan tarif kategori/kelas yang mana (tarif baru yang lebih murah tidak terlihat)?

## E. Ringkasan progres (Prioritas 1 — 13 modul)
- ✅ aksi lengkap 8: Pajak, Komponen Tarif & COA, Grup Komponen, Limit Transaksi, Role, Izin Akses, Pengguna, Konfigurasi Refund
- 🟨 baca & validasi 2: Refund, Force Majeure (butuh booking QA)
- ⛔ terblokir 3: Markup, Voucher, Promo (WAF 403)
- Total bug tercatat: 35 (detail di laporan Notion).
