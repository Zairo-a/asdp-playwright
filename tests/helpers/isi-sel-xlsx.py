"""
Isi SATU sel tarif di file template Tarif Dasar (.xlsx) tanpa library tambahan (hanya zipfile + regex).
Dipakai test import Tarif Dasar (TR-08). Jalankan:  python -I isi-sel-xlsx.py <masuk.xlsx> <keluar.xlsx> <sheet> <subject> <service> <kolom> <nilai>
  sheet   : nama sheet, mis. "Pejalan kaki"
  subject : teks [kode] di kolom C, mis. "[LNS]"
  service : teks [kode] di kolom D, mis. "[28]"
  kolom   : teks [kode] judul kolom, mis. "[5|2]" (Water Taxi - ONLINE)
  nilai   : angka tarif
Mencetak alamat sel yang diubah (mis. "N12"). Gagal (exit 1) bila baris/kolom tidak ditemukan atau sel tidak kosong.
"""
import re
import sys
import zipfile
from xml.sax.saxutils import unescape


def main():
    masuk, keluar, sheet, subject, service, kolom, nilai = sys.argv[1:8]
    z = zipfile.ZipFile(masuk)
    wb = z.read('xl/workbook.xml').decode()
    rels = z.read('xl/_rels/workbook.xml.rels').decode()
    m = re.search(r'<sheet name="%s" sheetId="\d+" r:id="(rId\d+)"' % re.escape(sheet), wb)
    if not m:
        sys.exit('sheet tidak ditemukan: ' + sheet)
    target = re.search(r'Id="%s"[^>]*Target="([^"]+)"' % m.group(1), rels) or re.search(r'Target="([^"]+)"[^>]*Id="%s"' % m.group(1), rels)
    path = 'xl/' + target.group(1).lstrip('/').replace('xl/', '')
    strs = [unescape(re.sub(r'<[^>]+>', '', s)) for s in re.findall(r'<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode(), re.S)]
    xml = z.read(path).decode()

    def teks(c):
        v = re.search(r'<v>([^<]*)</v>', c)
        if not v:
            return ''
        return strs[int(v.group(1))] if 't="s"' in c else v.group(1)

    rows = re.findall(r'(<row r="(\d+)"[^>]*>(.*?)</row>)', xml, re.S)
    head = {re.search(r'r="([A-Z]+)\d+"', c).group(1): teks(c) for c in re.findall(r'<c [^>]*?(?:/>|>.*?</c>)', rows[0][2], re.S)}
    col = next((k for k, v in head.items() if v.startswith(kolom)), None)
    if not col:
        sys.exit('kolom tidak ditemukan: ' + kolom)
    for _, r, isi in rows[1:]:
        cells = {re.search(r'r="([A-Z]+)\d+"', c).group(1): c for c in re.findall(r'<c [^>]*?(?:/>|>.*?</c>)', isi, re.S)}
        if teks(cells.get('C', '')).startswith(subject) and teks(cells.get('D', '')).startswith(service):
            ref = col + r
            lama = cells.get(col)
            if lama is None or teks(lama) != '':
                sys.exit('sel %s tidak kosong / tidak ada' % ref)
            gaya = re.search(r's="(\d+)"', lama)
            baru = '<c r="%s"%s><v>%s</v></c>' % (ref, ' s="%s"' % gaya.group(1) if gaya else '', nilai)
            xml = xml.replace(lama, baru, 1)
            with zipfile.ZipFile(keluar, 'w', zipfile.ZIP_DEFLATED) as out:
                for item in z.infolist():
                    out.writestr(item, xml if item.filename == path else z.read(item.filename))
            print(ref)
            return
    sys.exit('baris tidak ditemukan: %s / %s' % (subject, service))


main()
