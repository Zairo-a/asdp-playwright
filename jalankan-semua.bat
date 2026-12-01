@echo off
REM ============================================================
REM  Jalankan SEMUA test CMS (UI) - 3 kelompok, login ulang sebelum tiap kelompok
REM   Kelompok 1: master data ^& katalog  (Pelabuhan, Rute, Golongan, Kapal, Kelas, Kategori, Perusahaan, Cabang,
REM               Jenis Kapal, Kendaraan, Kru, Limit Transaksi, Grup Jadwal, Menu Restoran)
REM               + test API (branch-*.spec.ts + tests\API\*.spec.ts) dengan laporan sendiri
REM   Kelompok 2: tarif, kuota, notifikasi, layanan pelanggan, akses ^& refund
REM               (Tarif Dasar, Template Alokasi, Komponen/Grup/Pajak, Markup/Voucher/Promo, Aturan Harga, Notifikasi,
REM                SKPT, Transfer, Penambahan Kuota, Customer Care, Role ^& Izin, Pengguna, Konfigurasi Refund, Refund ^& FM)
REM   Kelompok 3: keberangkatan ^& alokasi (termasuk test sesi yang SENGAJA mengakhiri sesi -^> dijalankan paling akhir)
REM  Test yang membuat data PERMANEN (kampanye notifikasi, transfer) DILEWATI - set ALLOW_PERMANEN=1 bila ingin ikut.
REM  Perkiraan durasi: 1,5 - 2,5 jam. Setiap kelompok menghasilkan laporan sendiri di folder hasil\.
REM  SELAMA BERJALAN: jangan login CMS dengan akun automation di browser lain, jangan jalankan .bat lain.
REM ============================================================
cd /d "%~dp0"
set ALLOW_WRITE=1
set MULAI=%DATE% %TIME%

call :login 1 || goto :gagal
echo.
echo [Kelompok 1/3] Master data ^& katalog...
call npx playwright test --project=ui pelabuhan rute golongan "UI.kapal" "UI.kelas-penumpang" "UI.kategori-penumpang" "UI.kategori-barang" "UI.perusahaan" "UI.cabang" "UI.jenis-kapal" "UI.kendaraan" "UI.kru" "UI.limit-transaksi" "UI.grup-jadwal" "UI.menu-restoran"
copy /y "hasil\laporan-terbaru.html" "hasil\laporan-semua-1-masterdata.html" >nul 2>&1
copy /y "hasil\kualitas-terbaru.md" "hasil\kualitas-semua-1-masterdata.md" >nul 2>&1
echo.
echo [Kelompok 1/3] Test API (Cabang + folder tests\API)...
call npx playwright test --project=api branch- "API."
copy /y "hasil\laporan-terbaru.html" "hasil\laporan-semua-1b-api-cabang.html" >nul 2>&1
copy /y "hasil\kualitas-terbaru.md" "hasil\kualitas-semua-1b-api-cabang.md" >nul 2>&1

call :login 2 || goto :gagal
echo.
echo [Kelompok 2/3] Tarif, kuota, notifikasi, layanan, akses ^& refund...
call npx playwright test --project=ui "UI.tarif" "UI.template-alokasi" "UI.aturan-harga" "UI.notifikasi" "UI.skpt" "UI.transfer-kuota" "UI.penambahan-kuota" "UI.customer-care" "UI.role-izin" "UI.pengguna" "UI.refund" "UI.otorisasi" "UI.konten-web" "UI.penjadwalan"
copy /y "hasil\laporan-terbaru.html" "hasil\laporan-semua-2-tarif-akses.html" >nul 2>&1
copy /y "hasil\kualitas-terbaru.md" "hasil\kualitas-semua-2-tarif-akses.md" >nul 2>&1

call :login 3 || goto :gagal
echo.
echo [Kelompok 3/3] Keberangkatan ^& alokasi (test sesi paling akhir)...
call npx playwright test --project=ui "UI.alur" "UI.keberangkatan"
copy /y "hasil\laporan-terbaru.html" "hasil\laporan-semua-3-keberangkatan.html" >nul 2>&1
copy /y "hasil\kualitas-terbaru.md" "hasil\kualitas-semua-3-keberangkatan.md" >nul 2>&1

echo.
echo Selesai. Mulai %MULAI% - selesai %DATE% %TIME%
echo Laporan: hasil\laporan-semua-1-masterdata.html, hasil\laporan-semua-1b-api-cabang.html, hasil\laporan-semua-2-tarif-akses.html, hasil\laporan-semua-3-keberangkatan.html
start "" "hasil\laporan-semua-1-masterdata.html"
start "" "hasil\laporan-semua-1b-api-cabang.html"
start "" "hasil\laporan-semua-2-tarif-akses.html"
start "" "hasil\laporan-semua-3-keberangkatan.html"
pause
exit /b 0

:login
echo.
echo [Login %1] Login ulang untuk menyegarkan sesi (auth.json)...
call npx playwright test --project=ui keberangkatan-login-ubah -g "KL-02" --reporter=line
exit /b %errorlevel%

:gagal
echo [!] Login ulang gagal. Cek QA_CMS_USER / QA_CMS_PASS di .env, atau koneksi ke server dev.
pause
exit /b 1
