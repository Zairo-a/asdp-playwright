# PLAN — Upgrade automation: profesional & setara testing manual · 28 Nov 2026

> Lanjutan program `QA-UPGRADE-PHASE-1..6.md` (otorisasi, boundary, alur lintas modul, metrik kualitas — sudah selesai).
> Rencana ini **belum dikerjakan**. Setiap fase dimulai setelah Angga setuju; aturan lama tetap berlaku:
> data uji berawalan QA & dihapus lagi, 1 akun = 1 sesi CMS, tidak mengubah status sheet yang diisi user, kredensial hanya di `.env`.

## ⚡ VERSI CEPAT — 3 hari, selesai Senin 30 Nov (dipakai; versi lengkap di bawah jadi cadangan)
Fokus: hanya yang langsung menaikkan "setara manual" & mengurangi kerja manual Angga. Yang lain ditunda setelah 30 Nov.

| Hari | Kerjakan | Hasil yang bisa dilihat |
|---|---|---|
| **Sab 28 Nov** | (1) Tag `@TC-…` di test yang sudah ada (mulai dari 6 modul + master data) · (2) skrip matriks TC ↔ test dari sheet → daftar TC CMS yang AUTO / belum / BLOCKED · (3) skrip usulan sinkron hasil run → sheet + screenshot ke Drive (tulis setelah Angga setuju) | 1 tabel: TC mana sudah otomatis, mana belum |
| **Min 29 Nov** | Tutup celah CMS yang paling cepat: 6 menu baru sidebar (baca-saja + validasi), Kategori Penumpang (data uji diganti), sisa ❌ kecil (PL-39/40, Export Fase 3, FUAM-01-05/06, FCAP-03-02/20-01/20-03) · perbaiki hanya test yang flaky di run 26 Nov | ±25–35 TC CMS pindah ke AUTO |
| **Sen 30 Nov** | Run penuh (`jalankan-semua.bat`, malam sebelumnya) → triase → sinkron ke sheet & Drive (disetujui) → laporan bug per platform + angka akhir | sheet & Drive terisi otomatis, laporan siap PM |

**Ditunda setelah 30 Nov:** pemeriksa kode/lint & rapikan 160 jeda, pecah rantai serial, Konten web & Penjadwalan, web Ferizy, visual/aksesibilitas/API, jadwal otomatis.
**Bisa dipercepat:** penulisan test beberapa modul dikerjakan paralel di sesi terpisah; yang tidak bisa paralel hanya **menjalankan** test (1 akun = 1 sesi CMS).

---
## Versi lengkap (cadangan, ±3 minggu)

## 0. Apa arti "setara testing manual"
Automation dianggap setara manual bila **setiap TC di sheet `[ARSxTBK] Test Case Detail` (513 TC)** memenuhi:
1. **Punya pemilik yang jelas**: `AUTO` (ada test otomatis), `MANUAL` (sengaja manual + alasan), atau `BLOCKED` (prasyarat + siapa yang harus menyiapkan).
2. TC `AUTO` menjalankan **langkah & ekspektasi yang sama** dengan kolom H/J (bukan sekadar "halaman terbuka"), dengan data yang tertulis di kolom I.
3. Hasilnya tercatat seperti tester manual: **Langkah / Ekspektasi / Aktual + screenshot**, status Pass/Fail, catatan kenapa Fail — **otomatis** masuk ke sheet & folder Drive TC.
4. Dijalankan **rutin** (bukan sekali), stabil (tidak flaky), dan datanya bersih setelah run.

## 1. Kondisi sekarang (sumber: `QA-UPGRADE-PHASE-6.md`, `AUDIT-COVERAGE.md`, run 26–27 Nov)
| Hal | Sekarang | Masalah |
|---|---|---|
| Requirement coverage (TC CMS setara penuh) | ±78 / 230 (34%); tanpa Blocked ±59% | 283 TC Web/Mobile/Semua channel belum dipetakan sama sekali |
| Automation coverage (fitur CMS) | ±66% (226/343) | 10 modul belum ada test + 6 menu baru di sidebar (Touchpoint, Akun Pelanggan, Segmen Pelanggan, Daftar Reservasi, Daftar Manifest, Parameter Layanan Pesanan) |
| Pass rate | 99,9%; **clean** 88,2% | 79 test "lulus sambil mencatat bug", 15 flaky |
| Hubungan test ↔ TC sheet | hanya lewat judul/ catatan manual, `buktiTC` di 6 modul | tidak bisa dihitung otomatis; update sheet & Drive masih manual |
| Kualitas kode | tanpa `tsconfig`/TypeScript terpasang, tanpa lint, tanpa `npm scripts` | error tipe baru ketahuan saat run; **160 `waitForTimeout`** (jeda tetap → flaky); **38 file serial** (1 gagal → belasan dilewati) |
| Eksekusi | `.bat` diklik manual; run penuh ±2,5 jam | belum ada jadwal rutin, belum ada smoke cepat |
| ID temuan | 7 ID dipakai ganda (KB-T01/T02/T04, KK-T01/T02/T03, PR-T01) | jumlah bug tidak akurat |

## 2. Prinsip
- **Sumber kebenaran = sheet TC.** Test mengikuti TC, bukan sebaliknya; TC baru dari automation (mis. FCC-09-05..11-05) ditambahkan ke sheet dulu.
- **Jangan mengarang ekspektasi.** Yang belum jelas tetap `[perlu konfirmasi]` → test "pencatat perilaku" sampai PM menjawab.
- **Bukti dulu, klaim kemudian.** Angka coverage hanya dari run tersimpan.
- **Kerjakan yang bisa sekarang, catat yang Blocked** — tidak memaksa melewati penghalang (WAF, checker, sandbox).

---

## Fase A — Fondasi profesional (±2 hari) · tidak menambah TC, membuat semua fase berikutnya lebih cepat & stabil
| # | Pekerjaan | Hasil |
|---|---|---|
| A1 | Pasang `typescript` + `tsconfig.json` + `@typescript-eslint` & `eslint-plugin-playwright`; `npm run cek` (tsc + lint) wajib lulus sebelum commit | kesalahan kode ketahuan sebelum run |
| A2 | `npm scripts`: `smoke`, `regresi`, `modul -- <nama>`, `cek`, `sinkron-sheet` (menggantikan perintah panjang di .bat; .bat tetap ada, memanggil script) | perintah seragam |
| A3 | **Tag Playwright** per test: `@TC-FKM-08-02` (link ke sheet), `@smoke`, `@ubah`, `@permanen`, `@checker`, `@web` — gerbang env (`ALLOW_PERMANEN`, `AH_CHECKER`) diganti filter tag | run bisa dipilih per TC/suite |
| A4 | **Langkah seperti manual**: bungkus aksi dengan `test.step('1. Buka menu …')` + anotasi `ekspektasi` → laporan HTML terbaca Langkah/Ekspektasi/Aktual per TC | laporan setara catatan tester |
| A5 | **Fixture data QA**: pabrik data via API (`buatKapalQA`, `buatRoleQA`, …) + register pembersihan otomatis + sapu sisa data QA tiap akhir run (hanya prefix QA, hanya entitas yang dibuat automation) | test independen, tidak perlu rantai serial |
| A6 | **Stabilitas**: ganti 160 `waitForTimeout` dengan tunggu kondisi (respons API / elemen); pecah rantai serial terpanjang (NA, GK, RJ, KD, KR) memakai fixture A5; perbaiki 15 test flaky; karantina otomatis test yang flaky 2 run berturut | clean pass ≥ 95%, flaky ≤ 1% |
| A7 | Rapikan 7 ID temuan ganda; daftar ID temuan jadi satu file (`temuan.json`: ID, judul, modul, platform, severity, status) | defect count akurat |

## Fase B — Traceability & sinkron otomatis ke sheet + Drive (±1–2 hari)
| # | Pekerjaan | Hasil |
|---|---|---|
| B1 | Skrip **RTM** (Requirement Traceability Matrix): baca 513 TC dari sheet + tag `@TC-…` di kode → tabel TC × test × status terakhir × pemilik (AUTO/MANUAL/BLOCKED) | coverage dihitung mesin, bukan perkiraan |
| B2 | Kolom baru di sheet (minta izin dulu): **Pemilik Uji** (AUTO/MANUAL/BLOCKED), **Test Automation** (ID test), **Terakhir Dijalankan** | semua orang tahu status tiap TC |
| B3 | Skrip **sinkron hasil run → sheet**: membuat *usulan* (TC, status lama → baru, catatan Fail singkat, screenshot) → Angga setujui → baru menulis kolom L/N (tidak menimpa status isian user) + unggah screenshot ke `TC-…/CMS` di Drive | tidak ada lagi salin-tempel manual |
| B4 | `buktiTC` diperluas ke semua test bertag `@TC-…` (screenshot di momen hasil, otomatis bernama TC ID) | setiap TC AUTO punya bukti |

## Fase C — Tutup celah TC CMS yang bisa diuji sekarang (±4–5 hari)
Urut risiko bisnis; tiap modul tetap: **Positif · Negatif · Edge (BVA) · Dampak · Uji aksi tiap tombol**.
| # | Area | Isi | TC sheet yang ditutup (perkiraan) |
|---|---|---|---|
| C1 | Bukti hijau | run tersimpan rute-ubah & Template Alokasi (baru) | ±12 fitur 🟨→✅ |
| C2 | Sisa otorisasi | AUTH-04/06/08/10/11 setelah PM menjawab; matriks **semua menu × role QA** (lihat/ubah/hapus) | FUAM, FCM |
| C3 | Kategori Penumpang | data uji yang tidak bentrok "Lansia 60–∞" → siklus Tambah/Ubah/Nonaktif/Hapus jalan lagi | 5 fitur ⛔→✅ |
| C4 | Gerbang data permanen | keputusan Angga: Notifikasi & Transfer `@permanen` boleh jalan mingguan? | 10 fitur 🟨→✅ |
| C5 | **Menu baru sidebar** (6) | eksplorasi baca-saja → daftar TC → test: Touchpoint, Akun Pelanggan, Segmen Pelanggan, Daftar Reservasi, Daftar Manifest, Parameter Layanan Pesanan | TC baru (tambah ke sheet) |
| C6 | Reservasi & Pembayaran (CMS) **baca-saja** | tampilan, filter, validasi form tanpa submit, tanpa membuat booking | sebagian FRB/FRP |
| C7 | Penjadwalan & Penjadwalan Grup | baca-saja + aksi pada jadwal QA / tanggal jauh (Hold, Offline, Delay, Jadwal Extra) lalu dikembalikan | FCAP terkait |
| C8 | Konten web (6 menu) | CRUD + Publikasikan konten QA → cek tampil di web → batalkan & hapus | FCA-07-01..03 + TC baru |
| C9 | Sisa ❌ kecil | PL-39/40, Export Markup/Voucher/Promo, FUAM-01-05/06, FCAP-03-02, FCAP-20-01/03 | ±10 TC |

## Fase D — Platform Web & Mobile (283 TC non-CMS) (±1 minggu, bertahap)
| # | Pekerjaan | Catatan |
|---|---|---|
| D1 | Petakan 283 TC Web/Mobile/Semua channel ke AUTO-bisa / MANUAL / BLOCKED (RTM B1) | dasar keputusan |
| D2 | Project Playwright **`web`** (Ferizy) memakai sesi `web-auth.json` (login Turnstile tetap manual, tidak diotomatisasi): cari jadwal, harga per kategori/kelas, sisa kuota, Pusat Bantuan, profil — **baca-saja** | menutup TC web yang tidak butuh pembayaran |
| D3 | **Uji lintas sistem CMS → Web**: ubah di CMS (data QA) → cek tampil di web (jadwal, tarif, kuota, konten, notifikasi lonceng) | menggantikan cek manual "apakah sudah muncul di web" |
| D4 | Viewport mobile web (375px) untuk halaman web utama | responsif |
| D5 | **Aplikasi mobile native**: keputusan Angga — tetap MANUAL dengan checklist terstruktur, atau Appium (butuh build APK/IPA & perangkat/emulator) | biasanya manual dulu |
| D6 | E2E Reservasi → Pembayaran → Refund → kuota kembali | ⛔ sampai sandbox reservasi/pembayaran & booking QA siap |

## Fase E — Kedalaman pengujian seperti tester berpengalaman (±1 minggu, paralel dengan D)
| # | Jenis | Cara |
|---|---|---|
| E1 | **Tabel BVA/EP per form** (data-driven) | satu tabel nilai per kolom (kosong, min−1, min, max, max+1, desimal, huruf, spasi, karakter khusus, sangat panjang) → satu test meng-loop; menggantikan negatif yang hanya mengisi 1 kolom |
| E2 | **Visual regression** halaman kunci | `toHaveScreenshot` (CMS & web) untuk menangkap tampilan rusak/berubah — seperti mata tester |
| E3 | **Bahasa & konsistensi teks** | kamus istilah (mis. "Nonaktif" vs "Tidak Aktif", teks Inggris) dicek otomatis di semua halaman |
| E4 | **Aksesibilitas dasar** | `@axe-core/playwright` di halaman utama (label input, kontras) |
| E5 | **Keamanan aplikasi dasar** | otorisasi API per role (AUTH-05 diperluas), sesi habis, input skrip/HTML di form (data QA, sudah ada pola CB-T06) |
| E6 | **API contract** endpoint CMS yang dipakai UI | status code, bentuk respons, pesan error — cepat & menangkap bug backend sebelum UI |
| E7 | **Lintas browser** untuk web Ferizy | Chromium + Firefox + WebKit (CMS cukup Chromium) |
| E8 | Eksplorasi terstruktur tetap **manual** | charter per modul tiap rilis — automation tidak menggantikan ini |

## Fase F — Eksekusi & laporan rutin (±1 hari setup)
| # | Pekerjaan | Hasil |
|---|---|---|
| F1 | **Smoke** (±10 menit, `@smoke`) dijalankan tiap ada deploy dev; **regresi penuh** tiap malam | perubahan dev cepat ketahuan (seperti Template Alokasi 26 Nov) |
| F2 | Jadwal otomatis: Windows Task Scheduler di laptop (butuh izin Angga) atau runner CI yang bisa menjangkau server dev | tidak perlu klik .bat |
| F3 | Satu **laporan harian**: 4 metrik (coverage, requirement coverage, clean pass rate, defect) + perubahan dari kemarin + bug baru per platform (Web/Mobile/CMS) | siap dikirim ke PM |
| F4 | Sinkron temuan → Notion (status bug: baru / masih ada / sudah beres, otomatis dari run) | tidak ada bug "hilang" tanpa tercatat |

---

## 3. Target & cara mengukur
| Metrik | Sekarang | Target |
|---|---|---|
| TC sheet dengan pemilik jelas (AUTO/MANUAL/BLOCKED) | tidak terukur | **513/513 (100%)** |
| Requirement coverage CMS (tanpa Blocked) | ±59% | **≥ 90%** |
| Requirement coverage Web (tanpa Blocked) | 0% terukur | **≥ 60%** |
| Clean pass rate | 88,2% | **≥ 95%** |
| Flaky | 15 test | **≤ 1%** |
| Sheet & Drive diperbarui | manual | **otomatis (setelah disetujui)** |
| Data QA sisa setelah run | dicek manual | **0, dicek otomatis** |
| Waktu smoke / regresi | – / ±2,5 jam | **≤ 10 menit / ≤ 2 jam** |

## 4. Menunggu dev / PM (tidak bisa ditutup automation)
akun checker kedua · sandbox reservasi & pembayaran + booking QA · WAF 403 (Markup/Voucher/Promo) · crash Penambahan Kuota (KQ-T01) · GJ-T01 / MR-T01 · 8 pertanyaan PM (`QA-UPGRADE-PHASE-2.md` §F) · RJ-T23 (data CMS tidak tampil di web) · build aplikasi mobile bila memilih Appium.

## 5. Keputusan yang dibutuhkan dari Angga sebelum mulai
1. Urutan fase: **A → B → C → (D & E paralel) → F** (disarankan) atau langsung C?
2. Boleh menambah **3 kolom** di sheet (Pemilik Uji, Test Automation, Terakhir Dijalankan)?
3. Test `@permanen` (kampanye notifikasi, transfer) boleh dijalankan **mingguan**?
4. Aplikasi **mobile native**: manual dengan checklist, atau Appium?
5. Jadwal otomatis: Task Scheduler di laptop ini (laptop harus menyala) atau CI?

## 6. Perkiraan jadwal
| Minggu | Fase |
|---|---|
| 28 Nov – 2 Des | A (fondasi) + B (traceability & sinkron sheet) |
| 3 – 9 Des | C (celah CMS + 6 menu baru + Konten web + Penjadwalan) |
| 10 – 16 Des | D (web) + E (kedalaman) + F (jadwal & laporan) |
Perkiraan ini bisa bergeser bila dev memperbaiki penghalang (§4) atau menambah menu baru.
