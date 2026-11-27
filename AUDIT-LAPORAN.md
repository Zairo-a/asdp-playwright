# AUDIT SISTEM LAPORAN & SUMBER DATA AUTOMATION — 27 Nov 2026

> Branch `automation/uji-aksi-p1` · audit **read-only** (tidak ada source code diubah, tidak ada test/.bat dijalankan, CMS tidak dibuka, tidak ada commit).

## 0. Versi yang diaudit
| File | Versi |
|---|---|
| `laporan-reporter.ts` | **commit `03980b9`** (dibaca via `git show 03980b9:laporan-reporter.ts`). Perubahan working tree (foto ditanam base64, belum di-commit) **tidak** dipakai sebagai baseline dan tidak disentuh. |
| `rekap-reporter.ts`, `playwright.config.ts`, `tests/UI/pages/kapasitas.pages.ts` (`cekTemuan`), `tests/UI/pages/bukti-tc.ts` | working tree = commit `03980b9` (dicek `git diff --quiet`) |
| Playwright | 1.64.1 |

## 1. Alur data laporan
```
test → cekTemuan()  → anotasi "temuan" + "bukti" + screenshot hasil/bukti/<ID>_<waktu>.png
     → buktiTC()    → screenshot hasil/bukti-tc/TC-xxx(_N).png   (tanpa anotasi)
     → console.log  → ditangkap reporter (onStdOut)
Reporter (playwright.config.ts): list · html (playwright-report/) · rekap-reporter · laporan-reporter
  rekap-reporter   → rekap-<stempel>.csv, rekap-terbaru.csv/.md, log-terbaru.txt
  laporan-reporter → laporan-<stempel>.html, laporan-terbaru.html
.bat → jalankan test → buka laporan-terbaru.html (jalankan-semua menyalin ke laporan-semua-N.html)
Manual → spreadsheet (status & catatan), Drive (screenshot), hasil/laporan-notion-prioritas.md
```

## 2. Temuan

### 🔴 Tinggi
1. **217 dari 683 screenshot di `hasil/bukti/` tidak dirujuk laporan mana pun** (466 dirujuk, 0 rujukan dengan file hilang).
   Penyebab: reporter membaca `TestCase.annotations` = anotasi **percobaan terakhir** saja. Temuan + bukti dari percobaan pertama yang gagal lalu lulus saat diulang hilang dari laporan, file screenshot tetap tertinggal. Temuan bisa "lenyap" tepat di test yang flaky.
2. **`--reporter=line` (atau reporter lain lewat CLI) menimpa semua reporter config** → `laporan-terbaru`/`rekap-terbaru` tidak ditulis dan tetap berisi run lama tanpa peringatan. Terjadi nyata 26/11 ±10.15 (rekap-terbaru tetap 09:51). Risiko: membaca laporan "terbaru" yang usang.
3. **Folder `hasil/` tidak di-`.gitignore`**: 1.012 file ikut git, termasuk 683 screenshot (~88 MB). Repo membengkak tiap run, dan screenshot CMS bisa memuat data pribadi (nama/email/telepon) — penyamaran teks reporter tidak berlaku untuk gambar. **Perlu keputusan sebelum push.**

### 🟠 Sedang
4. **Test dengan temuan tetap `LULUS`** di CSV & tabel HTML; kartu "Lulus" di HTML ikut menghitungnya. Saat mengisi spreadsheet, kolom Catatan wajib dibaca.
5. **Angka rekap vs laporan bisa berbeda**: HTML memisahkan "Gangguan koneksi" dari "Gagal", rekap tidak; rekap memisahkan "waktu habis", HTML tidak → jumlah GAGAL `.md` ≠ `.html` untuk run yang sama.
6. **Label rekap "Lulus setelah ulang (koneksi tidak stabil)" menyesatkan**: flaky juga bisa karena test membaca terlalu cepat (contoh CC-12, 26/11).
7. **Penyamaran data tidak merata**: rekap tidak menyamarkan teks temuan (HTML menyamarkan); judul test & alasan dilewati tidak disamarkan di keduanya; pola telepon hanya awalan 0/62.
8. **Cetakan (`console.log`) digabung dari semua percobaan, anotasi hanya percobaan terakhir** → cetakan bisa berisi `[TEMUAN]` yang tidak ada di daftar temuan.
9. **Screenshot `buktiTC` tidak tercatat di laporan** dan penomoran `_2`, `_3` berlanjut lintas run → tidak jelas dari run mana.

### 🟡 Rendah
10. **`jalankan-semua.bat`**: `rekap-terbaru.md`, `log-terbaru.txt`, dan `playwright-report/` (trace) kelompok 1–2 tertimpa kelompok berikutnya; yang tersisa hanya `rekap-*.csv` bercap waktu & `laporan-semua-N.html`.
11. **Anotasi `info`, `hasil`, `peringatan` diabaikan** kedua reporter (mis. "Server gagal memuat detail, percobaan 2") → hanya terlihat di report bawaan Playwright.
12. **Titik rapuh lain**: jenis test (PEMERIKSAAN/DUGAAN/EKSPLORASI) ditebak dari judul via regex; nama bukti presisi detik (bisa saling timpa); proyek `api` mengabaikan `ui/**` (huruf kecil) sedangkan folder `UI` — aman hanya karena selalu `--project=ui`.

## 3. Sumber data di luar automation (manual)
| Data | Sumber | Risiko |
|---|---|---|
| Status TC spreadsheet | diterjemahkan manual dari rekap + catatan | lihat temuan 4 (LULUS + temuan = Fail) |
| Screenshot di Drive | diunggah manual dari `bukti-tc/` & `bukti/` | tidak ada tautan otomatis run → file → TC |
| Daftar bug Notion | `hasil/laporan-notion-prioritas.md` disusun manual | bisa tertinggal dari temuan terbaru |

## 4. Catatan audit
- Penghitungan bukti: daftar file `hasil/bukti/` dibandingkan dengan semua rujukan `bukti/*.png` di `hasil/laporan-*.html`.
- File sementara `/tmp/ref.txt` (daftar nama file) sempat tertulis di luar folder project; tidak memengaruhi project.
- Belum ada perbaikan yang dilakukan; semua temuan di atas menunggu keputusan.
