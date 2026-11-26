# PLAN — Uji 6 modul sesuai spreadsheet + bukti screenshot + update status · dibuat 26 Nov 2026

> Cara pakai: buka sesi baru, ketik **"Baca PLAN-UJI-SHEET-6-MODUL.md dan PLAN.md, lalu kerjakan."**
> Modul: **Notifikasi, Aturan Harga, Penambahan Kuota, Kuota SKPT, Transfer Kuota, Customer Care** (semua dibuat 24 Nov).

## 0. Aturan main (wajib)
- Bahasa Indonesia, sederhana (user QA pemula, Angga).
- **Konfirmasi dulu** sebelum: mengubah file test, menjalankan test, upload ke Drive, mengubah sheet. Membaca boleh langsung.
- **Hanya satu sesi yang menjalankan test CMS** pada satu waktu (1 akun = 1 sesi). Sebelum run, pastikan sesi lain tidak sedang run & CMS tidak dibuka di Chrome. Selalu mulai dengan login ulang KL-02.
- Data uji berawalan **QA** dan dihapus lagi. Jangan klik: "Proses Penghapusan" (Customer Care), "Simpan draft"/"Konfirmasi Kirim" notifikasi ke pengguna sungguhan, Setujui/Tolak tanpa akun checker.
- Sheet: **jangan menimpa status Pass/Fail/Pass With Note yang diisi user.** Catatan **ditambahkan** di belakang (jangan hapus catatan lama), awali dengan `Automation 26/11:`.

## 1. Lokasi data
- Sheet `[ARSxTBK] Test Case Detail` id `1iQukCZSf2570dNSRio5_6j5c9zAPTXMAi8j4S19mJZE`, tab `Test Case Detail`.
  Kolom: A TC ID · D Skenario · E Tipe · F Platform · H Langkah · J Ekspektasi · **L Status** · M Folder Bukti · **N Catatan**.
- Drive bukti: folder `Hasil Test` (id `14y66AYQ0payXT3O5aU5UaixSG4SZkbeo`) › FRD › `KODE - Fungsi` › **folder `TC-...`** › **subfolder `CMS`** (atau `Web`/`Mobile` sesuai platform).
  Contoh yang sudah ada: `TC-FKM-08-02` › `CMS` › `TC-FKM-08-02.png`.
  Cari folder TC dengan Drive `search_files` → `title contains 'TC-XXX'`. Kalau subfolder `CMS` belum ada → buat.
- **Nama screenshot = TC ID**: `TC-FNM-01-01.png`; kalau lebih dari satu: `TC-FNM-01-01_2.png`, `_3`, dst.
- Automation: spec di `tests/UI/` + `.bat` per modul; bukti lokal di `hasil/bukti/`.

## 2. Pemetaan modul → TC di sheet
> ⚠️ 26 Nov: Customer Care di sheet sekarang **31 TC** (FCC-09-01..17, FCC-10-01..09, FCC-11-01..05) → nomor baris di bawah sudah **bergeser**. Selalu cari baris berdasarkan **TC ID**, bukan nomor baris.

| Modul | Spec automation | TC di sheet | Status sekarang (26 Nov) |
|---|---|---|---|
| **Notifikasi** | `notifikasi*.spec.ts`, `notifikasi-aksi-ubah.spec.ts` | FNM-01-01..03, FNM-02-01..02, FNM-03-01..02, FNM-04-01..03, FNM-AL-02-01..02 (baris 478–489) | 01-01/02 Pass; banyak **Blocked karena "menu Coming Soon"** → **sudah basi**, menu Template & Kirim Notifikasi sudah ada → uji ulang |
| **Aturan Harga** | `aturan-harga*.spec.ts` | FRT-03-04 dynamic pricing (baris 392); **cek relevansi** FRT-05-01/05-02 (alur ajukan → setujui/tolak) | 03-04 Belum Diuji; 05-01/02 Blocked |
| **Penambahan Kuota** | `penambahan-kuota.spec.ts` | FKM-05-01..02 (412–413), FCAP-07-01..03 (297–299) | Semua Blocked (butuh kuota habis + check-in; halaman crash KQ-T01) |
| **Kuota SKPT** | `skpt*.spec.ts` | FKM-07-01..03 (416–418), FKM-04-01 (409, alokasi termasuk SKPT), FRT-02-02/02-04 tier SKPT (386, 388) | FKM-07-03 & 04-01 Pass; FKM-07-01/02 Blocked; FRT-02-02/04 Blocked (reservasi) |
| **Transfer Kuota** | `transfer-kuota*.spec.ts` | FKM-08-01..03 (419–421) | 08-02 Pass; 08-01/03 Blocked (butuh akun approver) |
| **Customer Care** | `customer-care.spec.ts` | FCC-09-01..04 (375–378) — platform **Web, Mobile** (hapus akun oleh pengguna) | 01/02/04 Pass (oleh user); 03 Blocked (reservasi) |

Catatan pemetaan:
- Customer Care automation hanya **sisi CMS** (daftar permintaan hapus akun, Retensi PDP). TC FCC-09 diuji user di Web/Mobile → **jangan ubah status user**; cukup tambah catatan & bukti CMS (permintaan muncul di CMS) bila relevan.
- Kalau ada TC yang ternyata tidak cocok dengan modul mana pun → tanya user, jangan dipaksakan.

## 3. Langkah kerja

### Langkah 1 — Petakan TC ↔ test automation (read-only)
1. Ambil baris di atas dari sheet (kolom A–N).
2. Untuk tiap TC, cari test automation yang menjalankan langkah & ekspektasi yang sama (grep judul test, mis. `NA-21`, `SK-`, `TF-`, `AH-`, `KQ-`, `CC-`).
3. Buat tabel: **TC ID · test automation yang menutupinya · bisa diuji sekarang? (ya / Blocked + alasan)**.
4. TC yang belum ada test-nya tapi bisa diuji di CMS → usulkan test kecil baru.
5. **Tunjukkan tabel ke user → tunggu persetujuan.**

### Langkah 2 — Screenshot bernama TC ID (perlu izin ubah kode)
1. Tambah helper kecil, mis. `buktiTC(page, 'TC-FNM-01-01')` di `tests/UI/pages/` → simpan ke `hasil/bukti-tc/TC-FNM-01-01.png` (otomatis `_2`, `_3` kalau sudah ada). Ambil screenshot di **momen hasil** (toast, tabel berubah, pesan validasi), bukan di awal.
2. Sisipkan pemanggilan `buktiTC` di test yang dipetakan pada Langkah 1 (tanpa mengubah logika test).
3. Tunjukkan diff ke user sebelum lanjut.

### Langkah 3 — Jalankan test (perlu izin)
1. Login ulang KL-02.
2. Jalankan per modul: `jalankan-notifikasi.bat`, `jalankan-aturan-harga.bat`, `jalankan-penambahan-kuota.bat`, `jalankan-skpt.bat`, `jalankan-transfer-kuota.bat`, `jalankan-customer-care.bat` (atau `npx playwright test --project=ui "UI.<modul>"` dengan `ALLOW_WRITE=1`).
3. Baca `hasil/laporan-terbaru.html` / `hasil/rekap-terbaru.md`. Test gagal → **triase 3 kotak**:
   🐞 bug aplikasi → **Fail** · 🔧 test rusak → perbaiki & ulangi (bukan Fail) · ❓ aturan belum jelas → tetap status lama + catatan "perlu konfirmasi".
4. Pastikan data QA sudah bersih.

### Langkah 4 — Usulan status (tunjukkan dulu, jangan langsung tulis)
Buat tabel usulan untuk user:

| TC ID | Status lama | Status baru | Catatan yang akan ditambahkan | Screenshot |
|---|---|---|---|---|

Aturan status:
- **Pass**: semua langkah & ekspektasi TC terpenuhi di automation.
- **Fail**: ada ekspektasi tidak terpenuhi karena bug aplikasi. Catatan **hanya apa yang membuatnya fail**, singkat & jelas, mis. `Automation 26/11: FAIL — kolom Delay tetap "-" setelah delay diubah 15 menit (ekspektasi "15 menit").`
- **Tetap Blocked**: kalau syaratnya masih belum bisa dipenuhi (reservasi/pembayaran, akun approver, kuota habis + check-in). Jangan dipaksa Pass/Fail; tambahkan catatan alasan terbaru.
- Status yang diisi user (Pass/Fail/Pass With Note) **tidak ditimpa**; kalau hasil automation berbeda → beri tahu user.

**Tunggu persetujuan user.**

### Langkah 5 — Upload bukti & update sheet (setelah disetujui)
1. Upload tiap `hasil/bukti-tc/TC-*.png` ke folder Drive `TC-...` › `CMS` (buat subfolder kalau belum ada). Nama file = nama lokal (TC ID).
2. Update kolom **L** (status) dan **tambahkan** ke kolom **N** (catatan) hanya untuk baris yang disetujui. Jangan sentuh kolom lain (M sudah berisi link folder).
3. Cek ulang: baca lagi baris yang diubah, cocokkan dengan tabel usulan.

### Langkah 6 — Laporan ke user
- Ringkasan per modul: jumlah Pass / Fail / tetap Blocked, daftar Fail + alasannya, link folder bukti.
- Daftar Blocked yang butuh bantuan PM/dev (akun approver/checker, sandbox reservasi & pembayaran, crash Penambahan Kuota KQ-T01).
- Temuan Fail juga dicatat untuk **laporan Fail per platform** (CMS) di akhir.

## 4. Temuan yang sudah diketahui (cek saat memetakan Fail)
- NA-T06: kolom Delay di Trigger Otomatis tetap "-" setelah delay diubah.
- NA-T03: kontak CSV yang tidak terdaftar tetap dihitung sebagai penerima.
- NT-T01: draft notifikasi tidak bisa dihapus.
- AH-T04: persen desimal "12,5" terbaca 125 di Aturan Harga.
- KQ-T01: halaman Penambahan Kuota crash (baris PK-2026-0001).
- TF-T02 & temuan Transfer lain: lihat `hasil/laporan-notion-prioritas.md`.
- CC-T05: placeholder data di form Kontak web.

## 5. Selesai jika
- Semua TC di tabel §2 punya status yang jelas (Pass / Fail / Blocked + alasan terbaru).
- Setiap TC yang diuji punya screenshot bernama TC ID di folder Drive-nya.
- Setiap Fail punya catatan penyebab.
- Data QA bersih, user sudah menerima ringkasan.
