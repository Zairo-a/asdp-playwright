import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config();

// Test yang mengubah data hanya jalan kalau ALLOW_WRITE=1
const bolehUbahData = process.env.ALLOW_WRITE === '1';
const abaikanUbah = bolehUbahData ? [] : ['**/*-ubah.spec.ts'];

export default defineConfig({
  testDir: './tests',
  workers: 1,
  retries: 1,
  timeout: 120_000,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['./rekap-reporter.ts'],
    ['./galeri-reporter.ts'],   // harus SEBELUM kualitas-reporter (mengisi kolom screenshot)
    ['./laporan-reporter.ts'],
    ['./kualitas-reporter.ts'],
  ],
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'api',
      testIgnore: [...abaikanUbah, 'ui/**', 'video/**'],
      use: {
        baseURL: 'https://dev.api.asdp.garudakreasi.com/api/',
      },
    },
    {
      name: 'ui',
      testMatch: 'ui/**/*.spec.ts',
      testIgnore: abaikanUbah,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://dev.core-next.asdp.garudakreasi.com',
        storageState: 'auth.json',
        timezoneId: 'Asia/Jakarta',
        viewport: { width: 1366, height: 768 },
        // (3 Des 2026) hanya test GAGAL yang difoto; galeri-reporter.ts menyalinnya (plus bukti temuan) ke hasil/bukti/run-<id>/
        screenshot: 'only-on-failure',
      },
    },
    {
      // VIDEO ALUR POSITIF per modul (tambah → dampak → ubah → dampak → hapus → dampak), 29 Nov 2026.
      // Selalu merekam video, gerakan diperlambat agar enak ditonton; hasil disalin ke hasil/video/<modul>-alur-positif.webm
      // Jalankan: set ALLOW_WRITE=1 lalu npx playwright test --project=video <modul>
      name: 'video',
      testMatch: 'video/**/*.spec.ts',
      testIgnore: abaikanUbah,
      retries: 0,
      timeout: 15 * 60_000,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://dev.core-next.asdp.garudakreasi.com',
        storageState: 'auth.json',
        timezoneId: 'Asia/Jakarta',
        viewport: { width: 1366, height: 768 },
        video: { mode: 'on', size: { width: 1366, height: 768 } },
        launchOptions: { slowMo: 250 },
        screenshot: 'only-on-failure',
      },
    },
  ],
}); 