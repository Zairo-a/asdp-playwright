@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > penambahan-kuota  (TEST API)  -- dibuat 2 Des 2026
REM  Test API lama Penambahan Kuota (cms/capacity/quota-increase): bentuk balasan, filter,
REM   cek kuota (sisa, habis terjual, seat_capacity), bukti, tanpa token. Hanya membaca.
REM   + tests\API\penambahan-kuota.spec.ts (2 Des 2026): kewajaran data, filter, validasi aksi, 401,
REM     lampiran, pilihan jadwal (KQA-08, 3 Des). TIDAK membuat pengajuan dan TIDAK menyetujui/menolak pengajuan sungguhan.
REM  Test layar menu ini: jalankan-penambahan-kuota.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API PENAMBAHAN KUOTA...
call npx playwright test --project=api capacity-kuota capacity-cek-kuota capacity-bukti "API.penambahan-kuota"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-penambahan-kuota-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
