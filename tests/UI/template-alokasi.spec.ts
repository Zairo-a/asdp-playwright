import { test, expect } from './pages/uji'; // expect memotret setiap pemeriksaan layar (galeri)
import { DATA, TemplateAlokasiPage, templateAPI, cekTemuan } from './pages/kapasitas.pages';

/**
 * TEMPLATE ALOKASI RUTE — halaman /capacity-templates (READ-ONLY, tidak pernah klik Simpan)
 * Desain baru (27 Nov 2026): template PER RUTE, isian % Mitra & Korporasi per kelas penumpang /
 * golongan kendaraan, Retail = 100% − Mitra − Korporasi. Keterangan di layar: "Berlaku langsung untuk
 * keberangkatan rute ini yang belum di-override (dibulatkan ke bawah)".
 * Catatan: temuan lama TA-T01 (memuat keberangkatan hari ini) & TA-T02 (bukan %) hilang dengan desain ini.
 * ID: TA-0x (fungsi), TA-T0x (temuan)
 */

const persenKeAngka = (s: string) => Number(s.replace('%', '').replace(/\./g, '').replace(',', '.').trim());

test.describe('Template Alokasi Rute — read-only', () => {
  test('[Positif] TA-01 state awal: Rute wajib, pesan "Pilih rute terlebih dahulu", tanpa pilihan Jadwal & tanpa tabel', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.bukaKosong();
    await expect(tpl.main).toContainText('Rute *');
    await expect(tpl.rute).toHaveText(/Pilih rute/);
    await expect(tpl.main).toContainText('Pilih rute terlebih dahulu');
    await expect(tpl.jadwal).toHaveCount(0);
    await expect(tpl.tabelTemplate).toHaveCount(0);
  });

  test('[Positif] TA-02 pilih rute → kolom = kelas rute (sesuai API), Retail = 100% − Mitra − Korporasi, link ke Jadwal Rute', async ({ page, request }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const api = (await templateAPI(request)).raw;
    expect(await tpl.kolom()).toEqual(api.pax.classes.map((c: any) => c.name));
    const mitra = api.pax.rows.find((r: any) => r.channel_group === 'mitra').cells.map((c: any) => c.pct);
    const korp = api.pax.rows.find((r: any) => r.channel_group === 'korporasi').cells.map((c: any) => c.pct);
    const retail = (await tpl.retail()).map(persenKeAngka);
    retail.forEach((v, i) => expect(v, `kolom ${i + 1}`).toBeCloseTo(100 - mitra[i] - korp[i], 2));
    await expect(tpl.linkJadwalRute).toContainText(api.route.code);
  });

  test('[Positif] TA-03 tab Kendaraan → kolom = golongan kendaraan rute (sesuai API); kembali ke Penumpang', async ({ page, request }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const api = (await templateAPI(request)).raw;
    await tpl.tabTpl('Kendaraan');
    // header kolom berisi nama + kode golongan, mis. "Sepeda\nI"
    const header = (await tpl.tabelTemplate.locator('thead th').allInnerTexts()).slice(1).map((x) => x.replace(/\s+/g, ' ').trim());
    expect(header.length).toBe(api.vehicle.golongan.length);
    api.vehicle.golongan.forEach((g: any, i: number) => expect(header[i]).toBe(`${g.name} ${g.code}`));
    await tpl.tabTpl('Penumpang');
    await expect(tpl.persen('Mitra', DATA.kelas)).toBeVisible();
  });

  test('[Negatif] TA-04 cari rute yang tidak ada → "Tidak ditemukan", tidak ada opsi', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.bukaKosong();
    await tpl.rute.click();
    await tpl.popover.getByPlaceholder('Cari rute').fill('ZZZXQ-TIDAK-ADA');
    await expect(tpl.popover.getByText('Tidak ditemukan')).toBeVisible();
    await expect(tpl.popover.getByRole('option')).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('[Edge] TA-05 isian di luar 0–100: "-1" → 0, "101" → 100, "abc" tidak masuk', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const m = tpl.persen('Mitra', DATA.kelas);
    const awal = await m.inputValue();
    await tpl.isiPersen('Mitra', DATA.kelas, '-1');
    expect(Number(await m.inputValue())).toBeGreaterThanOrEqual(0);
    await tpl.isiPersen('Mitra', DATA.kelas, '101');
    expect(Number(await m.inputValue())).toBeLessThanOrEqual(100);
    await tpl.isiPersen('Mitra', DATA.kelas, 'abc');
    expect(await m.inputValue()).not.toMatch(/abc/);
    await tpl.btnBatalTpl.click();
    await expect(m).toHaveValue(awal);
  });

  test('[Negatif] TA-06 Mitra 60% + Korporasi 50% → pesan "melebihi 100%", Simpan terkunci', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    await tpl.isiPersen('Mitra', DATA.kelas, '60');
    await tpl.isiPersen('Korporasi', DATA.kelas, '50');
    await expect(tpl.main).toContainText('Mitra + Korporasi melebihi 100% pada salah satu kolom.');
    await expect(tpl.btnSimpanTpl).toBeDisabled();
    await tpl.btnBatalTpl.click();
  });

  test('[Edge] TA-07 batas tepat: Mitra 60% + Korporasi 40% → Retail 0,00% & Simpan aktif; desimal 12,5 → Retail 87,50%', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const iKelas = (await tpl.kolom()).indexOf(DATA.kelas);
    await tpl.isiPersen('Mitra', DATA.kelas, '60');
    await tpl.isiPersen('Korporasi', DATA.kelas, '40');
    expect((await tpl.retail())[iKelas]).toBe('0,00%');
    await expect(tpl.btnSimpanTpl).toBeEnabled();
    await tpl.isiPersen('Korporasi', DATA.kelas, '0');
    await tpl.isiPersen('Mitra', DATA.kelas, '12,5');
    expect((await tpl.retail())[iKelas]).toBe('87,50%');
    await tpl.btnBatalTpl.click();
  });

  test('[Positif] TA-08 ubah nilai lalu Batal → nilai kembali & tidak ada permintaan simpan ke server', async ({ page, request }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    const awalAPI = await templateAPI(request);
    const tulis: string[] = [];
    page.on('request', (r) => { if (/template/.test(r.url()) && r.method() !== 'GET') tulis.push(`${r.method()} ${r.url()}`); });
    const awal = await tpl.persen('Mitra', DATA.kelas).inputValue();
    await tpl.isiPersen('Mitra', DATA.kelas, '7');
    await tpl.btnBatalTpl.click();
    await expect(tpl.persen('Mitra', DATA.kelas)).toHaveValue(awal);
    expect(tulis).toEqual([]);
    expect((await templateAPI(request)).pax).toEqual(awalAPI.pax);
  });

  /* --------------------------------- TEMUAN --------------------------------- */

  test('[Temuan] TA-T03 pilihan rute seharusnya tetap setelah reload (seperti halaman Keberangkatan)', async ({ page }) => {
    const tpl = new TemplateAlokasiPage(page);
    await tpl.buka(DATA.rute);
    await page.reload();
    await expect(tpl.rute).toBeVisible({ timeout: 30_000 });
    const rute = (await tpl.rute.innerText()).trim();
    await cekTemuan(page, {
      id: 'TA-T03',
      judul: 'Pilihan rute di Template Alokasi Rute hilang setelah reload',
      langkah: ['Buka menu Template Alokasi Rute', `Pilih Rute ${DATA.rute}`, 'Tekan F5 / reload halaman'],
      ekspektasi: `Rute "${DATA.rute}" tetap terpilih (tersimpan di URL, seperti halaman Keberangkatan & Alokasi)`,
      aktual: `Setelah reload: Rute "${rute}" — pilihan hilang, URL tanpa parameter (${page.url()})`,
      cek: async () => expect(rute).toContain(DATA.rute),
      fokus: tpl.rute,
    });
  });
});

