/**
 * Simpan sesi login WEB FERIZY (pelanggan) ke web-auth.json.
 * Login web dijaga Cloudflare Turnstile → harus dilakukan MANUSIA, tidak diotomatisasi.
 * Cara pakai: dobel-klik simpan-login-web.bat → browser terbuka → login sendiri (akun uji web) →
 *   skrip mendeteksi login berhasil lalu menyimpan sesi dan menutup browser.
 * Isi web-auth.json = cookie sesi (rahasia; sudah di .gitignore). Tidak ada password yang disimpan.
 */
const { chromium } = require('@playwright/test');
const WEB = process.env.FERIZY_URL || 'https://dev.asdpv2.garudakreasi.com';
(async () => {
  const browser = await chromium.launch({ headless: false });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  await page.goto(WEB + '/signin?next=%2F');
  console.log('\n>>> Silakan LOGIN di jendela browser yang terbuka (akun uji web). Menunggu maks. 10 menit...\n');
  const batas = Date.now() + 10 * 60_000;
  let ok = false;
  while (Date.now() < batas) {
    await new Promise((r) => setTimeout(r, 3000));
    if (!browser.isConnected()) break;
    const me = await ctx.request.get(WEB + '/api/auth/me').then((r) => r.json()).catch(() => null);
    if (me && me.member) { ok = true; break; }
  }
  if (ok) {
    await ctx.storageState({ path: 'web-auth.json' });
    console.log('>>> Login web terdeteksi. Sesi disimpan ke web-auth.json.');
  } else {
    console.log('>>> Login tidak terdeteksi (waktu habis / browser ditutup). web-auth.json TIDAK diperbarui.');
    process.exitCode = 1;
  }
  await browser.close().catch(() => {});
})();
