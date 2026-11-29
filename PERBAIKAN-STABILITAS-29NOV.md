# Perbaikan stabilitas & kerapian · 28–29 Nov 2026

Tindak lanjut `QA-UPGRADE-PHASE-6.md` §7–§10, nomor 2, 3, 6, dan 8. Belum di-commit.

## No. 8: ID temuan ganda (7 ID) dirapikan
| ID lama | Modul | ID baru |
|---|---|---|
| KB-T01..T04 | Keberangkatan, Barang & Hewan | **KBR-T01..T04** |
| KK-T01..T03 | Keberangkatan, Alokasi Korporasi | **KKR-T01..T03** |
| PR-T01 | Perusahaan | **PR-T09** |

Yang tidak berubah: KB-T0x tetap untuk Kategori Barang, KK-T0x untuk Kelas Penumpang, dan PR-T01 untuk Promo (403 WAF, sudah tercatat di Notion). Rujukan di `AUDIT-COVERAGE.md` ikut disesuaikan. Hasil pengecekan: tidak ada lagi ID temuan yang dipakai di dua modul.
**Tindakan manual:** sesuaikan ID di Notion atau spreadsheet bila temuan Keberangkatan Barang, Keberangkatan Korporasi, atau Perusahaan sudah tercatat di sana.

## No. 6: PL-39 / PL-40
Ternyata kedua test ini **sudah ada** di `rute-ubah.spec.ts` dan memakai pelabuhan serta rute uji milik QA. Yang tersisa di `pelabuhan-ubah.spec.ts` hanya placeholder `test.fixme` lama. Placeholder itu sudah dihapus dan diganti komentar penunjuk, supaya tidak terhitung BLOCKED dua kali.

## No. 3: Test flaky
**Penyebab utama:** fungsi bersama `cariData`, `filterAktivasi`, dan `setLimit` di `pages/master-data.pages.ts` hanya menunggu tulisan "Menampilkan … data". Padahal tulisan itu sudah tampil sebelum filter atau pencarian dijalankan, sehingga test kadang membaca **baris lama**.
**Perbaikan:** fungsi baru `denganDataBaru()` menunggu respons daftar yang baru dari server sebelum tabel dibaca. Semua halaman master (14 kelas page) otomatis ikut memakainya.
**Tambahan:** RJ-14 sekarang menunggu langkah 2/3 tampil sebelum mengisi form.

## No. 2: Rantai skip berantai
Helper baru `pages/pemulihan.ts`. Kalau test pembuat data gagal, test pertama sesudahnya:
1. mengecek apakah data uji sebenarnya sudah tersimpan;
2. kalau belum, mencoba membuat ulang **satu kali**.

Test pembuatnya **tetap FAIL**, jadi bug tidak disembunyikan. Setiap pemulihan dicatat sebagai `[PEMULIHAN]` di log dan sebagai anotasi.
| File | Rantai | Test yang sebelumnya ikut dilewati |
|---|---|---|
| golongan-ubah | GK-30 | 14 |
| notifikasi-aksi-ubah | NA-12 | 14 |
| rute-ubah | RJ-30 dan RJ-31 | 12 + 12 |

## Verifikasi (dev, `--retries=0`)
| Run | Hasil |
|---|---|
| 8 test flaky (GK-06, KP-12, KP-31, KK-03, KK-10, RJ-14, PR-20, AH-20) × 3 putaran | **24/24 lulus**, 0 flaky |
| Regresi 14 spec read-only yang memakai fungsi yang diubah | 310 lulus, 3 BLOCKED (memang terblokir), 0 flaky, 13 gagal karena **koneksi putus** (`ERR_CONNECTION_REFUSED`), semuanya di rute.spec |
| Ulang rute.spec | **57/57 lulus** (51 PASS + 6 PASS_TEMUAN) |

| 3 file `-ubah` yang diberi pemulihan rantai (golongan-ubah, rute-ubah, notifikasi-aksi-ubah), 29 Nov 14:34 | **66 lulus** (59 PASS + 7 PASS_TEMUAN), 0 FAIL, 0 flaky, **0 SKIP_BERANTAI**, 13 BLOCKED (11 butuh `ALLOW_PERMANEN`, 2 butuh login web `web-auth.json`) |

Di run 3 file `-ubah`, pemulihan rantai **tidak terpicu**, karena semua test pembuat data lulus. Artinya pemulihan tidak mengubah hasil run normal.
Percobaan pertama pukul 14:21 dihentikan karena server dev menolak koneksi (`ECONNREFUSED`) saat login ulang. Sejak itu .bat/perintah dibuat berhenti bila login gagal.

**Sisa data uji di CMS (pindai baca-saja sesudah run):** golongan QAG 0 · pelabuhan "QA AUTO" 0 · rute "QA AUTO RUTE" 0 · trigger notifikasi QA 0. Yang masih ada hanya template `NTF-QA95426A` dan kategori `QAN95426A` (nonaktif). Keduanya sisa lama, terkunci kampanye, dan sudah diminta ke dev.

**Belum diverifikasi dengan run:**
- 5 test flaky lain yang ada di file `-ubah` atau keberangkatan: CB-34, PL-M1, KV, KA-K10, dan duplikasi Rute. Test ini ikut memakai fungsi yang sudah diperbaiki, tapi belum dijalankan ulang.
