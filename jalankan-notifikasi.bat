@echo off
REM ============================================================
REM  Jalankan test NOTIFIKASI (Kategori, Template, Kirim Notifikasi, Trigger Otomatis)
REM   Isi: daftar, validasi form, temuan draft. Ubah: kategori ^& template QA, trigger QA, lalu dihapus.
REM   UJI AKSI (notifikasi-aksi-ubah): Export, hapus massal, pratinjau, riwayat versi, varian kanal, aktif/nonaktif,
REM   lihat log, draft/lanjutkan/duplikat, kirim terjadwal -^> ubah/jeda/lanjutkan/batalkan, berulang, relatif, batas,
REM   segmen/rute (tidak dikirim), KIRIM SEKARANG In-App
REM   HANYA ke akun uji web (ASDP_WEB_IDENTIFIER), lalu cek lonceng notifikasi di web Ferizy.
REM   Kampanye QA tidak bisa dihapus -^> tiap run meninggalkan +-4 baris kampanye QA (disetujui).
REM   Cek web butuh web-auth.json: jalankan simpan-login-web.bat dulu (login manual, ada Turnstile).
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM  2) Test read-only, lalu test ubah data QA (dengan pembersihan otomatis)
REM  3) Buka laporan
REM  JANGAN login CMS di Chrome selama test berjalan (1 akun = 1 sesi).
REM ============================================================
cd /d "%~dp0"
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
if not exist "web-auth.json" (
  echo [!] web-auth.json belum ada: test cek lonceng web Ferizy akan DILEWATI.
  echo     Jalankan simpan-login-web.bat dulu bila ingin cek web.
)
echo [2/3] Menjalankan test NOTIFIKASI...
call npx playwright test --project=ui "UI.notifikasi"

echo.
echo [3/3] Selesai. Membuka laporan...
if exist "hasil\laporan-terbaru.html" (
  start "" "hasil\laporan-terbaru.html"
) else (
  call npx playwright show-report
)
pause
