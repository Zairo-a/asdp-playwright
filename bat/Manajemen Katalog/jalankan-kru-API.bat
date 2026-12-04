@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > Kru  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Kru: langsung ke server tanpa membuka layar.
REM   Daftar, cari, filter status (Aktif/Nonaktif/Tersembunyi/Sampah) ^& masa SIM, detail, export,
REM   keamanan (tanpa token / token palsu), status kepegawaian (tambah/kosong/kembar/hapus),
REM   validasi simpan (kosong, password lemah, email/KTP/telepon/gaji, rujukan salah),
REM   siklus kru uji QAKRA... + akun aplikasi kru (role DRIVER, password acak tidak dicetak):
REM   tambah, NRP/username kembar, ubah, sembunyikan/tampilkan, nonaktif/aktif, hapus.
REM   CATATAN: kru yang dihapus masuk SAMPAH dan tidak bisa dihapus permanen lewat API
REM   (tiap run menambah +/- 8 baris QA di Sampah). Jalankan seperlunya saja.
REM  Test layar menu ini: jalankan-kru.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KRU...
call npx playwright test --project=api "API.kru"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kru-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
