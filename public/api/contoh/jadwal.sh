# 1. Simpan seluruh jadwal pekan ini ke berkas jadwal.json
curl -s -o jadwal.json https://jadwal.smknbansari.sch.id/api/pekan-ini.json

# 2. Tampilkan langsung di layar
curl -s https://jadwal.smknbansari.sch.id/api/pekan-ini.json

# 3. Jadwal satu guru (perlu program jq; ganti NUR dengan kode guru)
curl -s https://jadwal.smknbansari.sch.id/api/pekan-ini.json | jq '.guru[] | select(.kode=="NUR")'
