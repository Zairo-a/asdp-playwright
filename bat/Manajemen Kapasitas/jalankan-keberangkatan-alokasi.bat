@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > keberangkatan-alokasi
REM  Jalankan SEMUA test UI Keberangkatan & Alokasi: daftar, detail, status, kapasitas operasional, alokasi penumpang/kendaraan, target barang, ganti kapal, sesi, dampak web
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM     (butuh QA_CMS_USER dan QA_CMS_PASS di .env)
REM  2) Jalankan semua test keberangkatan (termasuk ubah data + restore)
REM  3) Buka laporan
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/3] Login ulang untuk menyegarkan sesi (auth.json)...
call npx playwright test --project=ui keberangkatan-login-ubah -g "KL-02" --reporter=line
if errorlevel 1 (
  echo [!] Login ulang gagal. Cek QA_CMS_USER / QA_CMS_PASS di .env, atau koneksi ke server dev.
)

if not exist auth.json (
  echo [!] auth.json belum ada dan login otomatis tidak berhasil. Login manual dulu:
  echo     npx playwright codegen --save-storage=auth.json https://dev.core-next.asdp.garudakreasi.com
  pause
  exit /b 1
)

echo.
echo [2/3] Menjalankan semua test Keberangkatan ^& Alokasi...
call npx playwright test --project=ui keberangkatan
set HASIL_UI=%errorlevel%

echo.
echo [video] Rekam video alur positif (bila ada test layar gagal, video diberi tanda peringatan)...
call "%~dp0..\_rekam-video.bat" "(alokasi-kendaraan|alokasi-penumpang|target-barang)" %HASIL_UI%

echo.
echo [3/3] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-keberangkatan-alokasi-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause