# Jendela jadwal pekan ini dengan tab Kelas, Guru, Ruang, Kalender. Tanpa pustaka tambahan.
import json
import tkinter as tk
from tkinter import ttk, messagebox
from urllib.request import urlopen

LINK = "https://jadwal.smknbansari.sch.id/api/pekan-ini.json"


STATUS = {"normal": "Masuk", "libur": "Libur", "diluarSemester": "Di luar semester"}


def guru(s):
    return ", ".join(g["nama"] for g in s["guru"])


def ruang(s):
    return s["ruang"]["kode"] if s["ruang"] else "-"


# Untuk tiap tab: judul kolom sesudah Hari dan Jam, serta cara mengambil isinya dari satu sesi
TAB = {
    "kelas": (["Mapel", "Guru", "Ruang"], lambda s: [s["mapel"]["nama"], guru(s), ruang(s)]),
    "guru": (["Kelas", "Mapel", "Ruang"], lambda s: [s["kelas"], s["mapel"]["nama"], ruang(s)]),
    "ruang": (["Kelas", "Mapel", "Guru"], lambda s: [s["kelas"], s["mapel"]["nama"], guru(s)]),
}


def buat_tabel(induk, judul):
    tabel = ttk.Treeview(induk, columns=judul, show="headings")
    for j in judul:
        tabel.heading(j, text=j)
        tabel.column(j, width=220 if j in ("Mapel", "Guru", "Keterangan") else 110)
    tabel.pack(fill="both", expand=True, padx=8, pady=8)
    return tabel


def isi_tabel(tabel, baris):
    tabel.delete(*tabel.get_children())
    for b in baris:
        tabel.insert("", "end", values=b)


def tab_jadwal(buku, data, jenis):
    judul, isi = TAB[jenis]
    bingkai = ttk.Frame(buku)
    buku.add(bingkai, text=jenis.title())
    daftar = data[jenis]
    pilih = ttk.Combobox(bingkai, state="readonly", width=60,
                         values=[x["kode"] + (" - " + x["nama"] if "nama" in x else "") for x in daftar])
    pilih.pack(anchor="w", padx=8, pady=(8, 0))
    tabel = buat_tabel(bingkai, ["Hari", "Jam"] + judul)

    def tampil(_=None):
        baris = []
        for h in daftar[pilih.current()]["hari"]:
            for s in h["sesi"]:
                baris.append([h["hari"], s["mulai"] + "-" + s["selesai"]] + isi(s))
            if not h["sesi"]:
                baris.append([h["hari"], "-", h.get("keterangan", "Tidak ada jadwal")])
        isi_tabel(tabel, baris)

    pilih.bind("<<ComboboxSelected>>", tampil)
    pilih.current(0)
    tampil()


jendela = tk.Tk()
jendela.title("Jadwal Pekan Ini")
jendela.geometry("1150x520")

try:
    data = json.load(urlopen(LINK))
except Exception as galat:
    messagebox.showerror("Gagal memuat jadwal", str(galat))
    raise SystemExit

ttk.Label(jendela, text=f"{data['sekolah']} · pekan {data['pekan']['senin']} sampai {data['pekan']['sampai']}").pack(anchor="w", padx=8, pady=6)
buku = ttk.Notebook(jendela)
buku.pack(fill="both", expand=True)
for jenis in TAB:
    tab_jadwal(buku, data, jenis)

bingkai = ttk.Frame(buku)
buku.add(bingkai, text="Kalender")
isi_tabel(buat_tabel(bingkai, ["Hari", "Tanggal", "Status", "Keterangan"]), [
    [h["hari"], h["tanggal"], STATUS.get(h["status"], h["status"]),
     " · ".join(filter(None, [h["keterangan"], (h["kegiatan"] or {}).get("nama")] + [a["nama"] for a in h["agenda"]]))]
    for h in data["kalender"]
])

jendela.mainloop()
