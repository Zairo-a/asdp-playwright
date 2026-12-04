@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > aturan-harga
REM  Jalankan test DISKON ^& DYNAMIC PRICE (Aturan Harga)
REM   Isi: tab ^& filter daftar, validasi wizard 4 langkah sampai Ringkasan (TIDAK pernah "Simpan ^& ajukan"). Temuan: desimal %, Per rute tanpa rute.
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM  2) Test read-only, lalu test ubah data QA (dengan pembersihan otomatis)
REM  3) Buka laporan
REM  JANGAN login CMS di Chrome selama test berjalan (1 akun = 1 sesi).
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/3] Login ulang untuk menyegarkan sesi (auth.json)...
call npx playwright test --project=ui keberangkatan-login-ubah -g "KL-02" --reporter=line
if errorlevel 1 (
  echo [!] Login ulang gagal. Cek QA_CMS_USER / QA_CMS_PASS di .env, atau koneksi ke server dev.
  pause
  exit /b 1
)

echo.
echo [2/3] Menjalankan test ATURAN HARGA...
call npx playwright test --project=ui "UI.aturan-harga"
set HASIL_UI=%errorlevel%

echo.
echo [video] Rekam video alur positif (bila ada test layar gagal, video diberi tanda peringatan)...
call "%~dp0..\_rekam-video.bat" aturan-harga %HASIL_UI%

echo.
echo [3/3] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-aturan-harga-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
