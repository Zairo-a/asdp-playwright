@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Notifikasi > kirim-notifikasi
REM  Jalankan test KIRIM NOTIFIKASI -- 1 menu CMS = 1 .bat (dibuat 1 Des 2026)
REM   Kirim Notifikasi: wizard, penerima, jadwal, batas. Kampanye yang tidak bisa dihapus hanya jalan bila ALLOW_PERMANEN=1.
REM   Prasyarat ikut jalan: kategori & template uji.
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM  2) Jalankan test
REM  3) Buka laporan + metrik kualitas (hasil\kualitas-terbaru.md)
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
echo [2/3] Menjalankan test KIRIM NOTIFIKASI...
call npx playwright test --project=ui "UI.notifikasi" -g "NT-03 |NT-20 |NT-T01|NT-T02|NT-30 |NT-35 |NT-4[01] |NT-44 |NT-46 |NA-01 |NA-10 |NA-3|NA-4|NA-50 "
set HASIL_UI=%errorlevel%

echo.
echo [video] Rekam video alur positif (bila ada test layar gagal, video diberi tanda peringatan)...
call "%~dp0..\_rekam-video.bat" notif-kirim %HASIL_UI%

echo.
echo [3/3] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kirim-notifikasi-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
if exist "hasil\kualitas-terbaru.md" start "" "hasil\kualitas-terbaru.md"
pause
