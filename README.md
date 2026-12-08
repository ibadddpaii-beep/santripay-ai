# SantriPay AI

**SantriPay AI** adalah aplikasi web statis berupa chatbot asisten keuangan pesantren yang berjalan langsung di browser menggunakan HTML, CSS, dan JavaScript murni (tanpa framework, tanpa build tool, tanpa backend, dan tanpa database). Aplikasi ini terhubung langsung ke API OpenRouter melalui `fetch` untuk melayani pertanyaan serta membantu merapikan konfirmasi pencatatan pembayaran **SPP (syahriah)** dan **uang saku santri**.

---

## Fitur-Fitur Aplikasi

1. **Halaman Utama & Sidebar Responsif**
   - Halaman utama menampilkan judul **SantriPay AI** dan sambutan di bagian tengah di atas latar belakang foto pondok pesantren (`pondok.jpg`) dengan lapisan gelap semi-transparan agar teks tetap jelas terbaca.
   - Di layar lebar, terdapat **sidebar** di sisi kiri berisi inisial **SP**, judul **SantriPay AI**, tombol **Buka Chat**, tombol **Tema Gelap / Terang**, bagian **Kontak admin** dengan tombol **Hubungi via WhatsApp** (membuka WhatsApp admin di tab baru), serta keterangan bahwa aplikasi berjalan tanpa database.
   - Di layar di bawah `720px`, sidebar otomatis berubah menjadi bilah atas ringkas yang tidak memakan ruang layar.
2. **Widget Chat Mengambang di Pojok Kanan Bawah**
   - Tombol bulat hijau berlabel **SantriPay** di pojok kanan bawah untuk membuka jendela chat mengambang (lebar sekitar `380px`, tinggi `520px`, dan memenuhi layar penuh pada ukuran di bawah `720px`).
   - Jendela chat dilengkapi header (**SantriPay AI**, tombol **Reset**, tombol tema, dan tombol tutup `✕`), area riwayat pesan dengan perbedaan warna pengguna dan AI, tombol contoh pertanyaan cepat, kotak input, serta tombol **Kirim** (`Enter` untuk kirim, `Shift + Enter` untuk baris baru).
3. **Tema Gelap dan Terang**
   - Tema default adalah **terang** (putih) dan dapat diganti langsung ke tema **gelap** melalui tombol ikon bulan/matahari di header jendela chat maupun di sidebar.
   - Pengaturan warna dikelola melalui variabel CSS sehingga berubah seketika tanpa memuat ulang halaman. Pilihan tema hanya disimpan di variabel memori JavaScript (kembali ke tema terang saat halaman di-refresh).
4. **Model Gratis OpenRouter dengan Cadangan Otomatis (`:free`)**
   - Tidak menggunakan dropdown pilihan model. Aplikasi menggunakan daftar model cadangan di `app.js` secara berurutan:
     1. `nvidia/nemotron-3.5-lightning:free`
     2. `google/gemma-4-26b-a4b-it:free`
     3. `google/gemma-4-31b-it:free`
   - Saat mengirim pesan, aplikasi mencoba model pertama dan otomatis mencoba model berikutnya apabila mendapat status `429` atau `503`.
5. **System Prompt Khusus Keuangan Pesantren**
   - Chatbot otomatis menyapa dengan salam dan bahasa yang sopan.
   - Fokus menjawab seputar pembayaran SPP (syahriah) serta uang saku santri, dan menolak dengan halus pertanyaan di luar topik tersebut.
6. **Kartu Konfirmasi & Tombol Cetak Kwitansi**
   - Ketika pengguna menyebutkan nama santri dan nominal pembayaran, AI menyertakan data JSON di akhir balasan (`{"nama":"...","nominal":...}`).
   - Aplikasi mem-parse JSON tersebut dan menampilkannya sebagai **Kartu Konfirmasi Pencatatan Pembayaran** berisi nama santri, nominal Rupiah, tanggal hari ini, catatan *"Bukti pencatatan, bukan bukti pembayaran resmi."*, dan tombol **Cetak Kwitansi**.
   - Menekan **Cetak Kwitansi** memanggil `window.print()` dengan aturan `@media print` agar hanya kartu kwitansi yang tercetak rapi di kertas (sidebar, jendela chat, tombol, dan background disembunyikan).
   - Jika parsing JSON gagal, balasan ditampilkan sebagai teks biasa saja.
7. **Indikator Mengetik & Penanganan Error yang Jelas**
   - Menampilkan indikator *"SantriPay sedang mengetik..."* saat menunggu respons API.
   - Menampilkan pesan peringatan jika API key kosong serta pesan error berbahasa Indonesia jika API gagal.

---

## Manfaat Aplikasi

- Mempermudah wali santri dan pengurus pesantren mendapatkan informasi terkait pembayaran SPP (syahriah) dan uang saku santri secara cepat dan sopan.
- Membantu merapikan ringkasan konfirmasi nominal pembayaran dan mencetak kwitansi catatan sementara.
- Mudah dipasang dan dijalankan karena bersifat 100% web statis tanpa perlu server backend atau konfigurasi database.

---

## Alur Kerja (Workflow)

```text
Input Pengguna (API Key + Pesan di Jendela Chat)
        │
        ▼
Validasi API Key di Memori Browser
        │
        ▼
fetch() POST ke https://openrouter.ai/api/v1/chat/completions
(Coba model utama -> otomatis cadangan jika status 429 / 503)
        │
        ▼
Balasan AI dari OpenRouter
        │
        ▼
Cek & Parse JSON Pembayaran di Akhir Balasan
  ├── Berhasil -> Tampilkan teks + Kartu Konfirmasi + Tombol Cetak Kwitansi
  └── Gagal / Tidak Ada JSON -> Tampilkan balasan teks biasa saja
```

Ringkasnya:
**Input pengguna** → **`fetch` ke OpenRouter** → **Balasan AI** → **Tampilan di halaman** (beserta kartu konfirmasi & cetak kwitansi jika format JSON valid).

---

## Cara Menjalankan

Karena project ini merupakan web statis murni tanpa build tool, Anda dapat langsung menjalankannya menggunakan server lokal statis:

### Opsi 1: Menggunakan Python (`http.server`)

1. Buka terminal di folder project `santripay-ai`.
2. Jalankan perintah berikut:
   ```bash
   python -m http.server 8000
   ```
3. Buka browser dan kunjungi `http://localhost:8000`.

### Opsi 2: Menggunakan Ekstensi Live Server (VS Code)

1. Buka folder project `santripay-ai` di Visual Studio Code.
2. Klik kanan pada file `index.html`, lalu pilih **Open with Live Server**.
3. Halaman aplikasi akan terbuka otomatis di browser.

> **Catatan Latar Belakang:** Halaman utama menggunakan file gambar `pondok.jpg` di folder project yang sama sebagai foto latar belakang.

---

## Cara Memakai

1. Dapatkan API key dari akun [OpenRouter](https://openrouter.ai/) (format diawali `sk-or-v1-`).
2. **Opsional — Menggunakan `config.js` (dari `config.example.js`)**:
   - Salin file `config.example.js` menjadi `config.js` (di Windows PowerShell: `Copy-Item config.example.js config.js`, atau di Linux/macOS: `cp config.example.js config.js`).
   - Buka `config.js`, lalu ganti nilai `"ISI_KEY_KAMU"` pada `CONFIG.OPENROUTER_API_KEY` dengan API key OpenRouter Anda.
   - Jika `config.js` sudah diisi key yang valid (bukan `"ISI_KEY_KAMU"`), aplikasi akan memakainya otomatis dan menyembunyikan kolom input API key di jendela chat.
3. Klik tombol bulat hijau **SantriPay** di pojok kanan bawah atau tombol **Buka Chat** di **sidebar** untuk membuka jendela chat.
4. Jika `config.js` belum diisi (masih `"ISI_KEY_KAMU"`), masukkan API key Anda pada kolom **API Key OpenRouter** di bagian atas jendela chat.
5. Gunakan tombol ikon bulan/matahari di **header jendela chat** atau tombol **Tema Gelap / Terang** di **sidebar** untuk mengganti tampilan antara tema terang dan gelap.
6. Jika membutuhkan bantuan pengurus secara langsung, klik **Hubungi via WhatsApp** pada bagian **Kontak admin** di sidebar.
7. Ketik pertanyaan seputar pembayaran SPP (syahriah) atau uang saku santri, lalu tekan **Enter** atau klik tombol **Kirim**.
8. Untuk memunculkan kartu konfirmasi dan mencetak kwitansi sementara, kirim pesan yang mencantumkan nama santri dan nominal pembayaran, misalnya:
   > `Catat pembayaran SPP atas nama Ahmad Fauzi sebesar 250000`
   Lalu klik tombol **Cetak Kwitansi** pada kartu konfirmasi yang muncul.

---

## Mengapa Tidak Ada Fitur Login?

SantriPay AI sengaja dirancang **tanpa sistem login** karena aplikasi ini bersifat **web statis murni** dan **tidak memiliki database maupun server backend**. Seluruh proses berlangsung langsung di browser pengguna tanpa menyimpan data akun, riwayat percakapan, maupun catatan pembayaran ke server mana pun.

---

## Screenshot & Video Demo

### Screenshot Aplikasi

> **Placeholder Screenshot:** Ganti tautan di bawah ini dengan tangkapan layar aplikasi saat sudah dijalankan.

![Placeholder Screenshot SantriPay AI](./docs/screenshot-santripay.png)

### Video Demo

> **Placeholder Video Demo:** Tambahkan tautan video demo atau file rekaman demo aplikasi di bagian ini.

- Tautan Video Demo: `[Tambahkan link video demo di sini](https://contoh-tautan-video-demo.com)`

---

## Catatan Keamanan

- **API key tidak disimpan di dalam kode sumber** (`index.html`, `style.css`, maupun `app.js`).
- **Tidak menggunakan `localStorage`**, `sessionStorage`, ataupun cookie browser untuk menyimpan API key, pilihan tema, maupun data percakapan. Seluruh data hanya berada di variabel memori JavaScript dan akan hilang otomatis saat halaman dimuat ulang atau tab ditutup.
- Apabila kolom API key masih kosong, aplikasi akan menampilkan pesan peringatan dan **tidak mengirim permintaan** ke server OpenRouter.
- Jangan mengunggah file rahasia seperti `.env` atau `config.js` ke repositori publik (sudah tercantum dalam `.gitignore`).
