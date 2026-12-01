@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kategori-penumpang  (TEST API)  -- dibuat 1 Des 2026
REM  Test API Kategori Penumpang: langsung ke server tanpa membuka layar.
REM   Baca ^& bentuk balasan, keamanan (tanpa token / token palsu), siklus data uji QK (Nonaktif),
REM   validasi server, edge, dampak ke pilihan penumpang web Ferizy (api/asmat/form_options).
REM   Kategori asli (Dewasa/Lansia/Anak/Bayi) hanya dibaca. Data uji QK dihapus lagi.
REM  Test layar menu ini: jalankan-kategori-penumpang.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KATEGORI PENUMPANG...
call npx playwright test --project=api "API.kategori-penumpang"

echo.
echo [2/2] Selesai. Membuka laporan...
if exist "hasil\laporan-terbaru.html" (
  start "" "hasil\laporan-terbaru.html"
) else (
  call npx playwright show-report
)
pause
