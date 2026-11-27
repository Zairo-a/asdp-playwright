# PLAN SESI BARU — Automation CMS ASDP · dibuat 26 Nov 2026

> Cara pakai: buka sesi baru, ketik **"Baca PLAN-SESI-BARU.md dan PLAN.md, lalu lanjutkan sesuai rencana."**
> Detail teknis (URL, akun, aturan data QA, catatan tiap modul, temuan) tetap ada di `PLAN.md`. File ini = urutan kerja sampai 30 Nov.

## 0. Aturan main (wajib)
- Jawab & jelaskan dalam **Bahasa Indonesia**, sederhana + analogi (user QA pemula, Angga).
- **Konfirmasi dulu** sebelum mengubah file / menjalankan test / mengubah data. Membaca boleh langsung.
- **Hanya satu sesi yang menjalankan test CMS pada satu waktu** (1 akun = 1 sesi aktif). Jangan login CMS di Chrome selama test jalan.
- Data uji berawalan **QA**, selalu dihapus lagi; yang tidak bisa dihapus → tanya user dulu, catat di PLAN.md §7.
- Standar tiap modul: Positif + Negatif + Edge + Dampak + uji aksi tiap tombol; hasil = Langkah / Ekspektasi / Aktual + screenshot; `.bat` per modul.
- Prioritas: **risiko bisnis dulu** (kapal tidak layak dijual, kuota oversell, harga salah, uang refund, akses tanpa izin).
- Testing manual user selalu didahulukan; automation maks ±2 jam/hari waktu user, tanpa lembur/akhir pekan.

## 1. Posisi saat ini (26 Nov pagi)
- ±30 menu CMS sudah punya automation (±1.270 test). Daftar & aksi per menu: `hasil/audit-aksi.md`.
- Baru 25–26 Nov: Pajak/Komponen Tarif/Grup Komponen (54), Promo/Voucher/Markup (16), Role & Izin (22), Pengguna (16), Konfigurasi Refund (11), Refund & Force Majeure (5), Limit Transaksi (13), Jenis Kapal (21), Kendaraan (23), Kru (24), Grup Jadwal (6), Menu Restoran (6). `jalankan-semua.bat` sudah ada.
- ⚠️ Run tersimpan terakhir (25 Nov 15:33): **457 test dilewati semua** → ~~kemungkinan login ulang gagal~~ **koreksi 26 Nov: itu hasil `npx playwright test --list` yang ikut menulis laporan, login KL-02 normal.** Reporter sudah diberi pengaman (tidak menulis laporan bila tidak ada test yang dijalankan). Modul baru tetap **belum terbukti hijau** (belum pernah dijalankan dengan rekap tersimpan).
- Belum ada automation: Penjadwalan, Penjadwalan Grup, Reservasi, Pembayaran, Halaman, Blog, Banner, FAQ, Galeri, Popup. Dashboard/Overview & menu coming-soon = N/A.
- Git: hanya "first commit"; banyak perubahan belum di-commit.

## 2. Target 30 Nov (Senin)
| Tujuan | Target |
|---|---|
| G1 Cakupan | Prioritas 1 = 100% **hijau**; total menu aktif ≥ 40/46; sisanya N/A dengan alasan |
| G2 Kualitas | ≥ 95% test lulus atau tercatat sebagai temuan; flaky ≤ 3; tidak ada test dilewati karena login |
| G3 Temuan | Semua temuan ada severity + dampak bisnis; laporan Fail dipisah Web / Mobile / CMS |
| G4 Data bersih | 0 sisa data QA (kecuali yang sudah dilaporkan) |

## 3. Urutan kerja

### Tahap A — Buktikan hijau (Kam 26) ★ paling penting
1. ~~Cek kenapa run 25 Nov 15:33 melewati semua test~~ ✅ selesai 26 Nov: penyebabnya `--list`, bukan login (lihat `hasil/audit-test-case-26nov.md`).
2. Minta izin user → jalankan modul baru satu per satu (`jalankan-<modul>.bat`), mulai dari Prioritas 1: tarif-komponen, tarif-promo, role-izin, pengguna, refund-config, refund-fm, limit-transaksi.
3. **Triase 3 kotak** tiap test gagal: 🐞 bug aplikasi → temuan · 🔧 test rusak → perbaiki hari itu · ❓ perlu konfirmasi → daftar pertanyaan PM/dev.
4. Sore: user klik `jalankan-semua.bat` (run malam).

### Tahap B — Tebalkan modul berisiko tinggi (Jum 27)
Tunjukkan daftar TC tambahan ke user dulu, baru tulis kode.
1. **Promo / Voucher / Markup**: dampak ke harga di web Ferizy (promo QA aktif → harga web berubah; nonaktif/kedaluwarsa → kembali normal); batas tanggal, kuota voucher habis, nilai 0/negatif/>100%.
2. **Refund & Force Majeure / Konfigurasi Refund**: semua validasi & konfigurasi yang bisa diuji tanpa transaksi; alur refund sungguhan = Blocked (menunggu reservasi+pembayaran dev).
3. **Role & Izin / Pengguna**: user QA dengan role terbatas → hanya menu yang diizinkan tampil, URL langsung ke menu lain ditolak (sekaligus TC manual FCM-02-09/02-10).
4. Tambah **Edge** di modul yang masih 0: Komponen Tarif, Role, Pengguna, Limit Transaksi.
5. **Test aturan inti (invariant)**: harga web = harga CMS; data Nonaktif tidak tampil di web; sisa kuota tidak negatif & alokasi ≤ kapasitas.
- Checkpoint Jum 16.30: Prioritas 1 hijau ≥ 80%? Kalau tidak → user lapor Mas Fhandy, Senin hanya stabilisasi.

### Tahap C — Sisa menu (Sen 30 pagi, hanya kalau Tahap A–B aman)
- **Konten web** (Halaman, Blog, Banner, FAQ, Galeri, Popup): CRUD + publikasi konten QA → langsung batalkan publikasi & hapus.
- **Penjadwalan / Penjadwalan Grup**: hanya read-only + aksi pada jadwal QA / tanggal jauh. Jangan ubah jadwal asli.
- **Reservasi / Pembayaran**: read-only saja (tampilan, filter, validasi form tanpa submit). Jangan buat booking/pembayaran tanpa izin eksplisit.
- Modul > 3 jam → jadikan read-only, sisanya "lanjutan setelah 30 Nov".

### Tahap D — Penutupan (Sen 30 mulai 13.00, tanpa modul baru)
1. Run semua → triase → perbaiki flaky.
2. **Matriks cakupan**: perbarui `hasil/audit-aksi.md` (atau buat `hasil/matriks-cakupan.html`) dengan ✅/❌/⬜/N/A + **persentase** untuk rapat PM.
3. **Laporan Fail per platform** (Web / Mobile / CMS) dari sheet + temuan automation; tanya user dulu format (Google Doc/PDF/Word) & apakah "Pass With Note" ikut.
4. Bersihkan data QA, perbarui PLAN.md, commit git (dengan izin user).

## 4. Ritme harian
| Waktu | Kegiatan |
|---|---|
| 08.00 | User buka laporan run malam (`dokgo bug`) |
| 08.10 | Triase 3 kotak bersama |
| 08.30 | Claude: perbaiki test rusak, siapkan daftar TC hari ini → user setujui sekaligus |
| 12.00 | Run siang (modul yang baru dikerjakan) |
| 16.30 | User klik `jalankan-semua.bat`; Claude perbarui **Papan Angka** di bawah |

## 5. Papan Angka (diperbarui tiap sore)
```
TANGGAL      : 27 Nov (pagi) — hasil jalankan-semua.bat 26 Nov malam + triase
Run penuh    : 753 lulus · 24 gagal · 81 dilewati (3 kelompok, 19.50 / 21.01 / 21.40)
Triase 24    : 13 lulus saat diulang (server lambat setelah run panjang) · 10 🔧 Template Alokasi didesain ulang
               (per rute, isian %, "berlaku langsung ke keberangkatan non-override") → test ditulis ulang TA-01..08, TA-10/11, TA-T03;
               KA-X01/02 dipindah ke TA-11/TA-06 · RJ-51 → 🐞 temuan baru RJ-T27 (kode jadwal boleh kosong di Ubah Jadwal)
               · TR-03 🔧 sel bernilai Rp 0 kini dihitung terisi (sel "Dewasa · QA VIP · RoPax Express · OFFLINE" = 0 ❓ asal-usul)
               · RJ-67 🔧 klik "Buka menu" diberi ulang otomatis
Setelah fix  : Template 11/11 lulus, rute-ubah lulus, TR-03 lulus; template LMB-PGA kembali = awal (dicek API); data QA bersih
Temuan lama TA-T01/TA-T02 hilang (desain baru) → kabari dev sudah beres

TANGGAL      : 26 Nov (sore)
Cakupan menu : ±30/46 aktif   | Prioritas 1 ada test: 13/13 | P1 hijau: 8 ✅ · 2 🟨 (Refund, FM) · 3 ⛔ (Markup, Voucher, Promo — WAF 403)
Test total   : 1.153 (UI 858 · API 295) | Tahap A 26/11: 175/181 lulus (97%), 6 dilewati sengaja, 0 gagal | Flaky 0
Temuan       : 15 temuan lama muncul ulang, 0 baru · 4 test lemah 🔧 sudah diperbaiki (SK-T01 ternyata false positive → dicabut)
Data QA sisa : draft notifikasi "QA Kampanye NTF-QA20031", versi tarif #103, aturan harga QA_AH_* (menunggu dev); kapal QA FRC (PLAN.md §7)
Target besok : Tahap B (lihat hasil/audit-test-case-26nov.md); usul cek ulang TC [Negatif] lain yang hanya mengisi 1 kolom
Status       : 🟢 G2 tercapai untuk modul yang dijalankan; jalankan-semua.bat belum pernah dijalankan
```
Detail: `hasil/audit-test-case-26nov.md` §5.

## 6. Pertanyaan terbuka untuk PM/dev (kumpulkan, tanyakan sekaligus)
- ETA sandbox reservasi & pembayaran (memblokir Refund, FRB, FRP, FREF).
- Mekanisme/delay sinkron CMS → web (jadwal baru, tarif, sisa kuota berbeda).
- Akun checker kedua untuk Setujui/Tolak (Aturan Harga, Transfer Kuota).
- Cara hapus draft notifikasi & versi tarif "Terjadwal" yang tertinggal.
- Semua TC berlabel "[perlu konfirmasi]" (durasi OTP, timeout sesi, batas SMS, dll.).
- (26 Nov) Konfigurasi Refund di dev kosong total (0 aturan) — memang belum diisi? Alur refund butuh aturan.
- (26 Nov) Kapal QA (QAFERRY01 dkk.) ikut tampil di daftar Kendaraan sebagai "Travel / Shuttle" — memang satu tabel atau bug?
