# AUDIT PRIVASI FOLDER `hasil/` — 27 Nov 2026

> Audit **read-only** sebelum push Git. Tidak ada screenshot yang dihapus/diubah, `.gitignore` tidak diubah, tidak ada commit/push.
> Data pribadi di laporan ini **disamarkan** (tidak ada nama/nomor/email ditulis utuh).
> Lingkungan dev **tidak** dianggap otomatis aman: data di dev bisa berisi akun & data asli.

## 1. Ringkasan

| Kategori | PNG | File teks (HTML/CSV/MD) | Keterangan |
|---|---|---|---|
| 🔴 **Tidak boleh dipublikasikan** | **3** | **2** | Daftar akun pengguna CMS asli (nama staf, username, NRP, role, 1 nomor HP) |
| 🟠 **Perlu disamarkan** | **38** | **12** | Data pelanggan yang sudah dianonimkan (pseudonim) & latar daftar cabang berisi email kontak (kabur sebagian) |
| 🟡 **Perlu dicek manual** | **36** | — | Jenis layar berpotensi memuat data orang, belum disampel penuh |
| 🟢 **Aman** | **650** | **271** | Master data, kapasitas, tarif, rute, form validasi, halaman web publik, data QA sintetis |
| **Total** | **727** | **285** | 683 `bukti/` + 42 `bukti-tc/` + 2 `bukti-tc-lama-0950/` |

**Tidak ditemukan** di seluruh file teks maupun sampel screenshot: password terisi, token/JWT/Bearer, cookie/session ID, NIK 16 digit, kode booking, data kartu/pembayaran. Form login di screenshot (KS-T02, KL) selalu kosong.

**Temuan umum (semua ±620 screenshot CMS):** pojok kiri bawah sidebar menampilkan akun automation **`DEV_ASDP` / SUPERADMIN**. Bukan data pribadi, tetapi mengungkap nama akun superadmin dev → samarkan bila dipublikasikan di luar tim.

## 2. Status di Git — PENTING
| Lokasi | Kondisi |
|---|---|
| Branch lokal `automation/uji-aksi-p1` (belum di-push) | Seluruh `hasil/` sudah ter-commit (1.012 file), **termasuk 3 PNG 🔴 RL-T01 dan 2 HTML 🔴** (pertama masuk di commit `01a86cf`) |
| **`origin/main` (sudah di GitHub)** | Sudah berisi **625 file `hasil/` (412 PNG)** dari commit `9b29d55` (24 Nov). File 🔴 **tidak** ada di sana. Yang sudah ada: CB-T01/T02/T04 (🟠, 3 file), CB-T06 (4), CB-T09 (1), KS-T01 (8) (🟡) |
| Visibilitas repo GitHub | **Private** (dikonfirmasi Angga, 27 Nov). File di `origin/main` hanya terlihat oleh kolaborator repo, bukan publik. |

➡️ Menambahkan `hasil/` ke `.gitignore` **tidak cukup**: file yang sudah ter-commit tetap ada di riwayat branch. Bila branch ini di-push apa adanya, 3 PNG + 2 HTML 🔴 ikut terunggah.

## 3. Detail per kategori

### 🔴 Tidak boleh dipublikasikan (3 PNG + 2 HTML)
| File | Isi (disamarkan) | Alasan |
|---|---|---|
| `bukti/RL-T01_20261126-065251.png`, `_135630.png`, `_201556.png` (isi identik) | Halaman Pengguna **tanpa filter**: 10 akun CMS asli — nama staf (mis. "F*****", "P******"), username, NRP, role (banyak SUPERADMIN), outlet, alamat, 1 nomor HP berawalan 0813*** | Data pribadi pegawai/pengguna nyata + peta akun superadmin |
| `laporan-2026-11-26_21-01-20.html`, `laporan-semua-2-tarif-akses.html` | Laporan yang **menanam** screenshot RL-T01 sebagai base64 | Mewarisi isi RL-T01 |

### 🟠 Perlu disamarkan (38 PNG + 12 HTML)
| File | Jumlah | Isi | Alasan |
|---|---|---|---|
| `bukti/CC-T01_*` | 12 | Detail permintaan hapus akun DEL-2026-000x: pseudonim "Pelanggan #xxxxxx", nama file dokumen unggahan pelanggan, jumlah sesi dicabut, jejak audit | Data sudah dianonimkan, tetapi pseudonim + no. permintaan masih bisa dikaitkan ke orang nyata (UU PDP: data pseudonim tetap data pribadi) |
| `bukti/CC-T02_*` | 9 | Daftar permintaan hapus akun (pseudonim, alasan, pemroses, tanggal) | Sama |
| `bukti-tc/TC-FCC-09-01*` + `bukti-tc-lama-0950/TC-FCC-09-01*` | 8 + 2 | Detail/daftar permintaan hapus akun | Sama |
| `bukti/CB-T01_*`, `CB-T02_*`, `CB-T04_*` | 1 + 3 + 3 | Dialog form di atas daftar Cabang; latar dikaburkan tetapi **domain email kontak cabang (sebagian alamat pribadi gmail) masih terbaca sebagian** | Email kontak bisa milik perorangan |
| 12 HTML lain dengan foto tertanam (`laporan-2026-11-26_14-54-35` … `laporan-2026-11-27_09-32-16`, `laporan-semua-1/3`, `laporan-terbaru`) | 12 | Menanam screenshot temuan, termasuk CC/CB di atas | Mewarisi isi screenshot; ukuran besar |

### 🟡 Perlu dicek manual (36 PNG)
| File | Jumlah | Kenapa dicek |
|---|---|---|
| `bukti/CB-T06_*`, `CB-T09_*` | 9 + 3 | Daftar cabang/pelabuhan (CMS & web) — bisa memuat telepon/email kontak cabang |
| `bukti/KD-T0*` | 15 | Daftar/form Kendaraan — bisa memuat nomor polisi/pemilik kendaraan nyata |
| `bukti/KS-T01_*` | 9 | Dialog sesi berakhir di atas halaman keberangkatan — cek tidak ada data penumpang |

### 🟢 Aman (650 PNG + 271 file teks)
- **Master data & konfigurasi**: RJ (122), KA (89), KV (44), KK (39), PL (38), KB (34), NT (27), KP (25), NA (20), TR (16), TA (14), AH (13), SK (12), KG (11), KC (10), MK (10), VC (10), TF (7), PR (6), KQ (6), GK (5), GJ (4), KM (4), MR (3), KS-T02 (9, form login kosong).
- **Data QA sintetis**: PG-T01 (4) & KR-T03 (4) — baris QA saja (nama "QA USER …", telepon/KTP/SIM dummy 0812000000xx / 0000…).
- **Web publik**: CC-T04/T05/T06 (22) & layar web lain — hanya kontak resmi perusahaan yang memang publik dan data contoh (placeholder).
- **bukti-tc** selain TC-FCC-09-01 (32): template notifikasi QA, alokasi, SKPT, transfer.
- **File teks**: 142 CSV, 122 HTML tanpa foto tertanam, 5 MD, `log-terbaru.txt`, `awal-cabang-edit.json` (hanya kode + hash). Email/telepon yang muncul hanya alamat CS resmi, nomor call center resmi, dan data contoh halaman Kontak; reporter sudah menyamarkan email/telepon di laporan.

## 4. Metode & batasan
1. Inventaris seluruh 1.012 file `hasil/` per jenis, folder, dan ID temuan (113 ID unik di `bukti/`), dicocokkan dengan judul temuan di rekap.
2. **File teks dipindai penuh** dengan pola: email, telepon 08/62, JWT `eyJ…`, `Bearer`, `password=`, cookie/session, NIK 16 digit, kode booking, nama staf dari RL-T01, foto base64 tertanam.
3. **Screenshot dinilai per jenis layar** + **sampel 20 gambar** diprioritaskan pada modul berisiko (Pengguna, Kru, Role, Hapus Akun, Notifikasi, Cabang, Perusahaan, login, web). File dengan ukuran identik dianggap isi sama (RL-T01).
4. **Batasan**: tidak semua 727 gambar dibuka satu per satu. Kategori 🟢 berdasarkan jenis layar & sampel; kategori 🟡 wajib dicek manual sebelum dipublikasikan.

## 5. Rekomendasi

**`hasil/` TIDAK layak masuk repository Git** — kecualikan, simpan bukti di Drive "Hasil Test" (akses terbatas) seperti sekarang.

Alasan: (1) memuat data pribadi pegawai nyata (RL-T01) dan data pseudonim pelanggan; (2) bertambah ±50–90 MB per hari run; (3) laporan dengan foto tertanam menyalin isi screenshot ke file HTML; (4) bukti sudah punya tempat resmi (Drive + spreadsheet).

Urutan yang disarankan (**belum dilakukan, butuh persetujuan**):
1. **Jangan push** branch `automation/uji-aksi-p1` dalam kondisi sekarang.
2. Repo **Private** (dikonfirmasi) → file `hasil/` di `origin/main` tidak terbuka untuk publik; tetap cek siapa saja kolaboratornya dan jangan ubah repo menjadi Public selama `hasil/` masih ada di riwayat.
3. Tambah `hasil/` (kecuali dokumen `.md` yang memang laporan tertulis, bila diinginkan) ke `.gitignore` **dan** keluarkan dari indeks (`git rm -r --cached hasil`).
4. Karena file 🔴 sudah ada di riwayat commit lokal (`01a86cf` dst.), **bersihkan riwayat branch sebelum push** (mis. `git filter-repo --path hasil --invert-paths` atau buat ulang commit tanpa `hasil/`). Riwayat `origin/main` tidak mendesak dibersihkan karena repo Private dan tidak berisi file 🔴, tetapi wajib dibersihkan sebelum repo dibuka ke pihak lain.
5. Ubah test **RL-T01** agar selalu memfilter ke role/akun QA sebelum screenshot (seperti PG-T01/KR-T03), supaya daftar akun asli tidak terfoto lagi.
6. Perubahan reporter yang menanam foto base64 (working tree `laporan-reporter.ts`) membuat setiap laporan HTML ikut membawa data screenshot → jangan commit laporan HTML hasil reporter itu.
7. Samarkan 🟠 (CC, CB) dan cek manual 🟡 sebelum dibagikan ke pihak luar tim.
