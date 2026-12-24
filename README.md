# AGHA NL Digital Store — Full Source (Self-Host)

Klon lengkap situs **aghanlshop.my.id** — tampilan, teks, gambar, produk, dan semua fitur.
Tinggal jalankan di hosting/server kamu sendiri.

---

## 1. Cara Menjalankan

Butuh **Node.js 18 atau lebih baru** (disarankan 20/22).

```bash
npm install
npm start
```

Buka: `http://localhost:3000`

Ganti port:

```bash
PORT=8080 npm start
```

---

## 2. Login Admin

- URL: `/admin`
- Username: `admin`
- Password: `admin123`

**Segera ganti password** setelah login pertama:
Admin Panel → **Pengaturan** → bagian **Akun Admin** → isi password baru → Simpan.

---

## 3. Fitur yang sudah jalan

| Halaman | Fungsi |
|---|---|
| `/` | Beranda: banner, marquee, filter kategori, pencarian produk, kartu produk, ulasan pembeli, keranjang, modal beli (pilih durasi → konfirmasi → checkout), tema terang/gelap |
| `/register` `/login` | Daftar & masuk akun (username + nomor WhatsApp + password) |
| `/dashboard` | Profil, ganti foto, saldo, status reseller, riwayat pesanan |
| `/?buy=ID_PRODUK` | Buka modal pembelian produk langsung |
| Checkout | Harga reseller otomatis, voucher diskon, qty, bayar QRIS **atau** bayar pakai saldo |
| `/pay/:ref` | Halaman pembayaran: ringkasan order, gambar QRIS, instruksi, tombol "Saya Sudah Bayar" |
| `/invoice` | Lacak pesanan pakai kode (`FX-XXXX-XXXX`) → status, total, key, masa aktif |
| `/activate-key` | Cek key & masa aktif |
| `/reseller` | Halaman Reseller VIP (Rp 50.000, diskon 20% otomatis) |
| `/informasi` | Cara Beli, FAQ, Syarat & Ketentuan |
| `/admin` | Panel admin: Ringkasan, Produk (tambah/edit/hapus + durasi + upload gambar), Pesanan (ubah status, key), Pengguna (saldo, reseller, admin), Voucher, Ulasan, Pengaturan situs, Kategori, ganti password |
| API | `/api/products`, `/api/voucher/check`, `/create-order`, `/wallet/buy`, `/api/auth/login`, `/api/auth/register`, `/api/notifications`, `/profile/photo` |

Notifikasi pembelian, pencarian, keranjang, dan tema terang/gelap juga sudah aktif.

---

## 4. Alur Pembayaran (QRIS manual)

Karena tidak memakai payment gateway otomatis, konfirmasi pembayaran dilakukan admin:

1. Pembeli checkout → status **Menunggu Pembayaran** → diarahkan ke `/pay/:ref`.
2. Pembeli scan QRIS, lalu tekan **Saya Sudah Bayar** → status jadi **Menunggu Konfirmasi**.
3. Admin buka **Admin Panel → Pesanan** → ubah status ke **Berhasil** → **Simpan**.
   → Sistem otomatis membuatkan **KEY** untuk pembeli.
4. Pembeli cek di `/invoice` pakai kode pesanan → key & masa aktif muncul.

**Gambar QRIS** diatur di Admin Panel → **Pengaturan** → upload gambar QRIS.
Isi juga **Catatan QRIS** dan **Info Bank / E-Wallet** kalau perlu.

Kalau nanti mau otomatis penuh, tinggal sambungkan payment gateway (Midtrans/Xendit/dll) di bagian `POST /pay/:ref/confirm` dan `POST /admin/order/save`.

---

## 5. Struktur Folder

```
server.js          → semua route & API
src/store.js       → database JSON (baca/tulis data/db.json)
src/auth.js        → login, cookie, sesi
src/render.js      → render halaman + komponen (produk, ulasan, invoice)
src/pages.js       → halaman dashboard, admin, pembayaran, aktivasi key
views/             → template halaman HTML
public/css         → tailwind.css + app.css
public/js          → icons.js, layout.js, home.js
public/media       → gambar produk + banner (+ thumbs/ untuk ukuran kecil)
public/uploads     → logo, gambar uploadan admin (QRIS, produk, avatar)
data/seed.json     → data awal: 24 produk, 4 ulasan, kategori, voucher
data/db.json       → DATABASE (dibuat otomatis saat pertama jalan)
```

---

## 6. Data & Backup

- Semua data toko (user, pesanan, produk, pengaturan) tersimpan di **`data/db.json`**.
- Backup = copy file `data/db.json`.
- **Reset total**: hapus `data/db.json` lalu restart → data kembali ke `data/seed.json`
  (24 produk, ulasan, admin `admin` / `admin123`).

---

## 7. Deploy ke Server

**VPS (Ubuntu/Debian):**

```bash
# install Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# upload folder ini ke /var/www/aghanl, lalu:
cd /var/www/aghanl
npm install
npm install -g pm2
pm2 start server.js --name aghanl
pm2 save && pm2 startup
```

**Nginx + HTTPS** (reverse proxy ke port 3000):

```nginx
server {
    server_name domainkamu.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Lalu `sudo certbot --nginx -d domainkamu.com`.

**Panel hosting / Railway / Render / Replit:** cukup set `PORT` (kalau disediakan) dan start command `npm start`,
build command `npm install`.

---

## 8. Catatan

- Ganti password admin setelah login pertama.
- `data/db.json` berisi data pengguna (password di-hash scrypt) — jangan dijadikan file publik.
- Gambar produk: Admin → Produk → Edit → kolom upload gambar.
- Voucher contoh: `AGHA10` (diskon 10%, min. belanja Rp 5.000) — ubah/hapus di Admin → Voucher.
