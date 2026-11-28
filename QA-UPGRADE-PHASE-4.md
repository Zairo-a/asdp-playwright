# PHASE 4 — BUSINESS FLOW TESTING (lintas modul) · CMS ASDP · 27 Nov 2026

> Lanjutan Phase 3 (disetujui). Belum di-commit. Requirement dari sheet TC (FCAP, FCAP-AL, FKM, FRT, FREF) & alur aktual CMS dev.

## 1. Peta rantai bisnis & status pengujian
Legenda: ✅ teruji (ID test) · 🆕 test baru Phase 4 · ⛔ terblokir (alasan) · 🔒 butuh izin

| # | Mata rantai | Yang dibuktikan | Test | Status |
|---|---|---|---|---|
| 1 | **Master data → Kapal** | pelabuhan/perusahaan/jenis kapal/kelas/golongan/kategori barang Aktif muncul di form Kapal; Nonaktif hilang; dipakai → hapus ditolak | PL-45..48, PR-31..36, JK-30/31, KK-31..35, KP-30, KB-31..34 | ✅ |
| 2 | **Kapal → Jadwal Rute** | kapal Aktif muncul di "Kapal default" jadwal; Nonaktif hilang | KP-41, KP-45 | ✅ |
| 3 | Master Pelabuhan → Rute | pelabuhan Nonaktif tidak muncul di pilihan rute baru | PL-39 (`test.fixme`, alasan usang) | ❌ gap (lihat §4) |
| 4 | **Jadwal → Keberangkatan → Web** | jadwal baru/nonaktif/ganti kapal tampil di web; tiket tersedia = kuota | RJ-70..73 | ✅ |
| 5 | **Kapal (fisik) → Kapasitas Operasional → Kuota** | kuota = min(SKKP − ABK, pelampung) × % | 🆕 **FLOW-KAP-03** (+ RJ-39, KA-U05..07) | ✅ 425 × 80% = 340 |
| 6 | **Keberangkatan (daftar) → Alokasi (detail)** | kuota di daftar = jumlah kuota kelas | 🆕 **FLOW-KAP-01** | ✅ 340 = 340 |
| 7 | **Alokasi → Kuota kelas** | Retail + Mitra + Korporasi = kuota kelas | 🆕 **FLOW-KAP-02** (+ KK-10..16) | ✅ |
| 8 | **Template Alokasi → Keberangkatan** | keberangkatan tanpa override ikut template; override diutamakan | TA-11 | ✅ |
| 9 | **Alokasi → Transfer Kuota** | sisa bebas di form Transfer = alokasi keberangkatan; berubah saat alokasi diubah; pulih saat dikembalikan | 🆕 **FLOW-KAP-04** (baca), 🆕 **FLOW-KAP-10** (ubah → pulihkan) | ✅ 340/0/0 → 335/2/3 → 340/0/0 |
| 10 | SKPT → Transfer Kuota | kelompok SKPT punya sisa kursi | SK-31 | ✅ |
| 11 | Transfer diajukan → kuota belum berubah | sebelum disetujui sisa Retail tetap | TF-32 | ✅ (gerbang `ALLOW_PERMANEN`) |
| 12 | Transfer disetujui → kuota berpindah | A −n, B +n, audit log | — | ⛔ akun approver kedua |
| 13 | **Komponen/Pajak → Grup → Aturan Harga** | komponen/pajak QA muncul di pilihan berikutnya; dipakai → hapus ditolak | PJ-30/31, KM-30/32 | ✅ |
| 14 | **Tarif → Web (harga jual)** | harga kartu web = tarif ONLINE matriks; tarif baru tampil di web | TR-22, TR-42 | ✅ (+ temuan TR-T06 `[perlu konfirmasi]`) |
| 15 | **Tarif → Reservasi (CMS)** | "Ringkasan Tarif" di Reservasi = tarif matriks | — | 🔒 lihat §3 |
| 16 | Reservasi → Pembayaran | booking & bayar | — | ⛔ sandbox reservasi/pembayaran belum siap; Bayar = transaksi sungguhan |
| 17 | Pembayaran → Refund | ajukan refund dari booking lunas, potongan sesuai Konfigurasi Refund | RF-10, REF-B01/B02 (konfigurasi saja) | ⛔ butuh booking QA lunas |
| 18 | Refund → Kuota kembali | kuota jadwal bertambah saat refund (FREF-09-01) | — | ⛔ tergantung #16–17 |

**Kesimpulan:** rantai **Master → Kapal → Jadwal → Keberangkatan → Kapasitas → Alokasi → Transfer** dan **Komponen → Tarif → Web** sekarang teruji ujung-ke-ujung pada data nyata dev, dengan angka yang konsisten antar modul. Rantai **Reservasi → Pembayaran → Refund → Kuota kembali** tetap terblokir prasyarat dev.

## 2. Test baru Phase 4
| File | Test | Sifat | Hasil (dev, `--retries=0`) |
|---|---|---|---|
| `tests/UI/alur-kapasitas.spec.ts` | FLOW-KAP-01..04 | **baca saja** | ✅ 4/4 |
| `tests/UI/alur-kapasitas-ubah.spec.ts` | FLOW-KAP-10 | ubah alokasi → cek Transfer → **pulihkan** di `finally` + verifikasi sisa bebas kembali | ✅ 1/1 |
| `jalankan-alur.bat` | .bat modul | — | — |
| `jalankan-semua.bat` | `"UI.alur"` masuk kelompok 3 (sebelum test sesi) | — | — |

Data keberangkatan uji: LMB-PGA-2100 · 2 Mei 2027 · kelas REGULER (`DATA` di `kapasitas.pages.ts`). Transfer **tidak pernah diajukan** (form hanya dibuka lalu ditutup).

Catatan desain: di form Transfer, kelompok tanpa alokasi tampil "–" → diperlakukan 0 (konvensi tampilan, bukan bug). FLOW-T01 (aturan pembulatan kuota) disiapkan sebagai `cekTemuan [perlu konfirmasi]`; pada data uji 425 × 80% hasilnya bulat (340) sehingga belum terbukti ke arah mana dibulatkan.

## 3. Butuh keputusan Angga — Tarif → Reservasi (🔒)
Halaman **Reservasi** CMS (eksplorasi baca-saja 27 Nov): pilih Asal/Tujuan/tanggal → jadwal → **kursi** → "Ringkasan Tarif" → Bayar Sekarang/Nanti (25 metode bayar). Tarif baru terlihat **setelah memilih kursi**.
- Risiko: memilih kursi mungkin **menahan kursi** di server (ada fitur "Blok Kursi" & "Waiting List"); tombol Bayar membuat transaksi.
- Usulan aman bila diizinkan: pilih jadwal tanggal jauh (keberangkatan uji 2027) → pilih 1 kursi → baca "Ringkasan Tarif" → bandingkan dengan tarif matriks → **Reset** tanpa Bayar → cek kuota/kursi kembali seperti semula. Bila kursi ternyata tertahan setelah Reset → hentikan & laporkan.

## 4. Gap yang bisa ditutup berikutnya
| Gap | Rencana |
|---|---|
| PL-39/PL-40 (`test.fixme` dengan alasan usang "menunggu modul Rute") | buat pelabuhan QA → cek tidak ada di pilihan rute saat Nonaktif; pelabuhan dipakai rute QA → hapus ditolak (rute-ubah sudah punya data QA rute) |
| Tarif → Reservasi | §3 (izin) |
| Rantai #12, #16–18 | menunggu akun approver & sandbox reservasi/pembayaran (sudah di `hasil/pesan-dev-pm-26nov.md` §C) |

## 5. Data & keamanan
- Tidak ada data permanen dibuat. FLOW-KAP-10 memulihkan override alokasi dan memverifikasi sisa bebas kembali ke nilai awal (340/0/0).
- Halaman Reservasi hanya dibaca (tanpa memilih kursi / tanpa Bayar); spec eksplorasi sementara sudah dihapus.
