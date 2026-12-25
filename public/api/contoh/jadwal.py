# Jendela jadwal pekan ini dengan tab Semua, Kelas, Guru, Ruang, Kalender. Tanpa pustaka tambahan.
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


# Isi kotak di tab Semua
KOTAK = {
    "kelas": lambda s: [s["mapel"]["kode"], "+".join(g["kode"] for g in s["guru"]), ruang(s)],
    "guru": lambda s: [s["kelas"], s["mapel"]["kode"], ruang(s)],
    "ruang": lambda s: [s["kelas"], s["mapel"]["kode"], "+".join(g["kode"] for g in s["guru"])],
}
WARNA = ["#fde2e2", "#fdebd3", "#fff5c2", "#e6f4d7", "#d9f2e6", "#d6eef8", "#dfe6fb", "#ece2fa", "#f9e0f1", "#e8e8e8"]
LEBAR, TINGGI, NAMA = 44, 46, 80  # ukuran satu jam, satu baris, dan kolom nama (piksel)


def tab_semua(buku, data):
    """Satu tabel besar: semua kelas, guru, atau ruang sepekan penuh."""
    bingkai = ttk.Frame(buku)
    buku.add(bingkai, text="Semua")
    pilih = ttk.Combobox(bingkai, state="readonly", values=["Semua kelas", "Semua guru", "Semua ruang"])
    pilih.pack(anchor="w", padx=8, pady=8)
    wadah = ttk.Frame(bingkai)
    wadah.pack(fill="both", expand=True)
    kanvas = tk.Canvas(wadah, background="white")
    geser_y = ttk.Scrollbar(wadah, orient="vertical", command=kanvas.yview)
    geser_x = ttk.Scrollbar(wadah, orient="horizontal", command=kanvas.xview)
    kanvas.configure(yscrollcommand=geser_y.set, xscrollcommand=geser_x.set)
    geser_y.pack(side="right", fill="y")
    geser_x.pack(side="bottom", fill="x")
    kanvas.pack(fill="both", expand=True)

    # kolom tiap hari = jam pelajaran hari itu (tanpa istirahat); nomor = urutan jam pelajaran
    hari = []
    for h in data["kalender"]:
        kolom, nomor = [], 0
        for j in h["jam"]:
            if j["tipe"] != "istirahat":
                nomor += j["tipe"] == "kbm"
                kolom.append((j["ke"], nomor if j["tipe"] == "kbm" else 0))
        hari.append((h["hari"], kolom or [("-", 0)]))

    def kotak(x, y, lebar, tinggi, teks="", warna="white"):
        kanvas.create_rectangle(x, y, x + lebar, y + tinggi, fill=warna, outline="#c8d4e6")
        kanvas.create_text(x + lebar / 2, y + tinggi / 2, text=teks, font=("Arial", 8), justify="center")

    def tampil(_=None):
        jenis = ["kelas", "guru", "ruang"][pilih.current()]
        kanvas.delete("all")
        kotak(0, 0, NAMA, 40, jenis.title(), "#eef3fa")
        x = NAMA
        for nama, kolom in hari:
            kotak(x, 0, LEBAR * len(kolom), 20, nama, "#eef3fa")
            for ke, _n in kolom:
                kotak(x, 20, LEBAR, 20, ke, "#eef3fa")
                x += LEBAR
        y = 40
        for item in data[jenis]:
            kotak(0, y, NAMA, TINGGI, item["kode"], "#eef3fa")
            x = NAMA
            for h, (_nama, kolom) in zip(item["hari"], hari):
                if not h["sesi"]:
                    ket = "" if h["status"] == "normal" else (h.get("alasan") or {}).get("kode") or h.get("keterangan", "")
                    kotak(x, y, LEBAR * len(kolom), TINGGI, ket)
                    x += LEBAR * len(kolom)
                    continue
                # jam berurutan dengan isi yang sama digabung menjadi satu kotak
                gabung = []
                for _ke, nomor in kolom:
                    isi = "\n".join("\n".join(KOTAK[jenis](s)) for s in h["sesi"] if s["kbm"]["dari"] <= nomor <= s["kbm"]["sampai"])
                    if gabung and gabung[-1][0] == isi:
                        gabung[-1][1] += 1
                    else:
                        gabung.append([isi, 1])
                for isi, lebar in gabung:
                    warna = "white"
                    if isi:
                        kunci = isi.split("\n")[0 if jenis == "kelas" else 1]
                        warna = WARNA[sum(map(ord, kunci)) % len(WARNA)]
                    kotak(x, y, LEBAR * lebar, TINGGI, isi, warna)
                    x += LEBAR * lebar
            y += TINGGI
        kanvas.configure(scrollregion=(0, 0, x, y))
        kanvas.xview_moveto(0)
        kanvas.yview_moveto(0)

    pilih.bind("<<ComboboxSelected>>", tampil)
    pilih.current(0)
    tampil()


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
tab_semua(buku, data)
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
