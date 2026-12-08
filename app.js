/* =========================================================
   SantriPay AI — Logika Aplikasi (JavaScript Murni)
   - Memanggil OpenRouter API langsung dari browser menggunakan fetch
   - Tidak memakai backend, database, maupun localStorage
   ========================================================= */

"use strict";

/* ---------------------------------------------------------
   1. KONFIGURASI UTAMA (MUDAH DIGANTI DI SATU TEMPAT)
   --------------------------------------------------------- */

// Alamat endpoint resmi OpenRouter Chat Completions
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

// Nomor WhatsApp admin pesantren (format internasional tanpa tanda "+")
const NOMOR_KONTAK = "6285608683785";

// Daftar model gratis OpenRouter sebagai cadangan berurutan.
// Aplikasi mencoba model pertama terlebih dahulu, lalu otomatis lanjut ke model berikutnya
// apabila server mengembalikan status 429 (kuota/batas laju) atau 503 (layanan sibuk).
const DAFTAR_MODEL_GRATIS = [
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
];

// System prompt dasar sesuai ketentuan asisten keuangan pesantren
const SYSTEM_PROMPT_DASAR =
  "Kamu adalah SantriPay, asisten keuangan pesantren. Selalu awali balasan dengan salam dan gunakan bahasa yang sopan. Jawab hanya seputar pembayaran SPP (syahriah) dan uang saku santri. Tolak dengan halus jika pertanyaan di luar topik itu.";

// Instruksi tambahan agar AI melampirkan JSON di akhir balasan saat mencatat pembayaran
const INSTRUKSI_FORMAT_PEMBAYARAN =
  '\n\nApabila pengguna menyebutkan nama santri dan nominal pembayaran terkait SPP (syahriah) atau uang saku santri, berikan penjelasan atau konfirmasi yang sopan terlebih dahulu, lalu akhiri balasan dengan tepat satu objek JSON valid pada baris paling akhir menggunakan format: {"nama":"...","nominal":...}. Nilai "nominal" harus berupa angka bulat tanpa titik, koma, atau tulisan Rp (contoh: {"nama":"Ahmad Fauzi","nominal":250000}). Jangan menyertakan JSON jika pertanyaan di luar topik atau jika nama santri dan nominal pembayaran tidak lengkap.';

// Gabungan system prompt lengkap yang dikirim ke OpenRouter
const SYSTEM_PROMPT_LENGKAP = SYSTEM_PROMPT_DASAR + INSTRUKSI_FORMAT_PEMBAYARAN;

/* ---------------------------------------------------------
   2. STATE APLIKASI (HANYA DI MEMORI JAVASCRIPT)
   --------------------------------------------------------- */

// API key hanya disimpan sementara di variabel memori ini, tidak disimpan permanen
let apiKeyMemori = "";

// Penanda apakah API key diambil dari config.js atau dari input pengguna
let menggunakanKeyConfig = false;

// Pilihan tema hanya disimpan di variabel memori (kembali ke "terang" saat halaman dimuat ulang)
let temaSaatIni = "terang";

// Riwayat percakapan sementara di memori selama tab browser masih terbuka
let riwayatPercakapan = [];

// Penanda apakah permintaan ke OpenRouter sedang berlangsung
let sedangMengetik = false;

/* ---------------------------------------------------------
   3. REFERENSI ELEMEN DOM
   --------------------------------------------------------- */

const elemenSidebarOpenChatBtn = document.getElementById("sidebar-open-chat-btn");
const elemenSidebarThemeBtn = document.getElementById("sidebar-theme-btn");
const elemenWhatsappBtn = document.getElementById("whatsapp-btn");
const elemenChatLauncherBtn = document.getElementById("chat-launcher-btn");
const elemenChatWindow = document.getElementById("chat-window");
const elemenCloseChatBtn = document.getElementById("close-chat-btn");
const elemenChatThemeBtn = document.getElementById("chat-theme-btn");
const elemenGrupApiKey = document.getElementById("api-key-group");
const elemenApiKeyInput = document.getElementById("api-key-input");
const elemenToggleKeyBtn = document.getElementById("toggle-key-btn");
const elemenApiKeyWarning = document.getElementById("api-key-warning");
const elemenChatHistory = document.getElementById("chat-history");
const elemenTypingIndicator = document.getElementById("typing-indicator");
const elemenChatForm = document.getElementById("chat-form");
const elemenUserInput = document.getElementById("user-input");
const elemenSendBtn = document.getElementById("send-btn");
const elemenResetChatBtn = document.getElementById("reset-chat-btn");
const elemenPrintReceiptArea = document.getElementById("print-receipt-area");
const daftarTombolContoh = document.querySelectorAll(".prompt-chip");

/* ---------------------------------------------------------
   4. INISIALISASI HALAMAN, TEMA, KONTAK & API KEY
   --------------------------------------------------------- */

/**
 * Memeriksa apakah CONFIG.OPENROUTER_API_KEY tersedia dan sudah diisi selain "ISI_KEY_KAMU".
 * Jika valid, gunakan sebagai apiKeyMemori dan sembunyikan kolom input API key.
 */
function inisialisasiApiKeyDariConfig() {
  const keyDariConfig =
    typeof CONFIG !== "undefined" &&
    CONFIG &&
    typeof CONFIG.OPENROUTER_API_KEY === "string"
      ? CONFIG.OPENROUTER_API_KEY.trim()
      : "";

  if (keyDariConfig && keyDariConfig !== "ISI_KEY_KAMU") {
    apiKeyMemori = keyDariConfig;
    menggunakanKeyConfig = true;
    if (elemenGrupApiKey) {
      elemenGrupApiKey.hidden = true;
      elemenGrupApiKey.style.display = "none";
    }
  } else {
    menggunakanKeyConfig = false;
    if (elemenGrupApiKey) {
      elemenGrupApiKey.hidden = false;
      elemenGrupApiKey.style.display = "";
    }
  }
}

/**
 * Mengatur tautan tombol Hubungi via WhatsApp berdasarkan konstanta NOMOR_KONTAK.
 */
function inisialisasiKontakAdmin() {
  if (elemenWhatsappBtn) {
    elemenWhatsappBtn.href = `https://wa.me/${NOMOR_KONTAK}`;
  }
}

/**
 * Menerapkan tema tampilan ("terang" atau "gelap") ke elemen akar dokumen.
 * @param {"terang"|"gelap"} temaBaru
 */
function terapkanTema(temaBaru) {
  temaSaatIni = temaBaru === "gelap" ? "gelap" : "terang";
  document.documentElement.setAttribute("data-tema", temaSaatIni);

  const sedangGelap = temaSaatIni === "gelap";
  const judulTombol = sedangGelap ? "Ubah ke tema terang" : "Ubah ke tema gelap";

  [elemenSidebarThemeBtn, elemenChatThemeBtn].forEach((tombol) => {
    if (!tombol) {
      return;
    }
    tombol.setAttribute("aria-pressed", String(sedangGelap));
    tombol.setAttribute("title", judulTombol);
  });
}

/**
 * Mengganti tema antara terang dan gelap saat tombol tema ditekan.
 */
function ubahTema() {
  terapkanTema(temaSaatIni === "terang" ? "gelap" : "terang");
}

/**
 * Membuka jendela chat mengambang dan menyembunyikan tombol bulat agar input tidak tertutup.
 */
function bukaJendelaChat() {
  elemenChatWindow.hidden = false;
  elemenChatLauncherBtn.hidden = true;
  elemenChatLauncherBtn.setAttribute("aria-expanded", "true");
  gulirKeBawah();
  elemenUserInput.focus();
}

/**
 * Menutup jendela chat mengambang dan menampilkan kembali tombol bulat di pojok kanan bawah.
 */
function tutupJendelaChat() {
  elemenChatWindow.hidden = true;
  elemenChatLauncherBtn.hidden = false;
  elemenChatLauncherBtn.setAttribute("aria-expanded", "false");
}

/**
 * Menampilkan atau menyembunyikan pesan peringatan di bawah kolom API key.
 * @param {string} pesan - Teks peringatan. Kosongkan untuk menyembunyikan.
 */
function tampilkanPeringatanKey(pesan) {
  if (!pesan) {
    elemenApiKeyWarning.textContent = "";
    elemenApiKeyWarning.hidden = true;
    return;
  }

  elemenApiKeyWarning.textContent = pesan;
  elemenApiKeyWarning.hidden = false;
}

/**
 * Memperbarui variabel memori API key saat pengguna mengetik atau menempel key.
 */
function tanganiInputApiKey() {
  apiKeyMemori = elemenApiKeyInput.value.trim();

  if (apiKeyMemori === "") {
    tampilkanPeringatanKey("");
    return;
  }

  // Beri peringatan format apabila key tidak diawali "sk-or-v1-"
  if (!apiKeyMemori.startsWith("sk-or-v1-")) {
    tampilkanPeringatanKey(
      'Catatan format: API key OpenRouter semestinya diawali dengan "sk-or-v1-".'
    );
  } else {
    tampilkanPeringatanKey("");
  }
}

/**
 * Mengubah visibilitas kolom input password API key.
 */
function ubahVisibilitasApiKey() {
  const sedangTersembunyi = elemenApiKeyInput.type === "password";
  elemenApiKeyInput.type = sedangTersembunyi ? "text" : "password";
  elemenToggleKeyBtn.textContent = sedangTersembunyi ? "Sembunyi" : "Lihat";
  elemenToggleKeyBtn.setAttribute("aria-pressed", String(sedangTersembunyi));
}

/* ---------------------------------------------------------
   5. PENANGANAN TAMPILAN PESAN, KARTU KONFIRMASI & CETAK KWITANSI
   --------------------------------------------------------- */

/**
 * Menggulir area riwayat percakapan ke posisi paling bawah.
 */
function gulirKeBawah() {
  elemenChatHistory.scrollTop = elemenChatHistory.scrollHeight;
}

/**
 * Memformat angka nominal menjadi format mata uang Rupiah Indonesia.
 * @param {number} nominal - Nilai nominal angka.
 * @returns {string} Nominal terformat, misalnya "Rp 250.000".
 */
function formatRupiah(nominal) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
}

/**
 * Memformat tanggal hari ini dalam format panjang bahasa Indonesia.
 * @returns {string} Tanggal hari ini, misalnya "8 Desember 2026".
 */
function formatTanggalHariIni() {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

/**
 * Membuat elemen paragraf teks secara aman (anti-XSS) dari string multi-baris.
 * @param {HTMLElement} wadah - Elemen kontainer tujuan.
 * @param {string} teks - Teks pesan yang akan ditampilkan.
 */
function isiParagrafAman(wadah, teks) {
  const barisList = teks
    .split(/\n+/)
    .map((baris) => baris.trim())
    .filter((baris) => baris.length > 0);

  if (barisList.length === 0) {
    const paragraf = document.createElement("p");
    paragraf.textContent = teks;
    wadah.appendChild(paragraf);
    return;
  }

  barisList.forEach((baris) => {
    const paragraf = document.createElement("p");
    paragraf.textContent = baris;
    wadah.appendChild(paragraf);
  });
}

/**
 * Mengisi area khusus cetak dengan detail kwitansi lalu memanggil window.print().
 * @param {string} nama - Nama santri.
 * @param {number} nominal - Nominal pembayaran.
 * @param {string} tanggal - Tanggal pencatatan.
 */
function cetakKwitansi(nama, nominal, tanggal) {
  if (!elemenPrintReceiptArea) {
    return;
  }

  elemenPrintReceiptArea.innerHTML = "";

  const kotak = document.createElement("div");
  kotak.className = "receipt-box";

  const judul = document.createElement("div");
  judul.className = "receipt-title";
  judul.textContent = "Kwitansi Pencatatan Pembayaran";

  const subjudul = document.createElement("div");
  subjudul.className = "receipt-subtitle";
  subjudul.textContent = "SantriPay AI — Asisten Keuangan Pesantren";

  const buatBaris = (labelTeks, nilaiTeks) => {
    const baris = document.createElement("div");
    baris.className = "receipt-row";

    const label = document.createElement("span");
    label.className = "receipt-label";
    label.textContent = labelTeks;

    const nilai = document.createElement("span");
    nilai.className = "receipt-value";
    nilai.textContent = nilaiTeks;

    baris.appendChild(label);
    baris.appendChild(nilai);
    return baris;
  };

  const catatanResmi = document.createElement("p");
  catatanResmi.className = "receipt-disclaimer";
  catatanResmi.textContent = "Bukti pencatatan, bukan bukti pembayaran resmi.";

  kotak.appendChild(judul);
  kotak.appendChild(subjudul);
  kotak.appendChild(buatBaris("Nama Santri", nama));
  kotak.appendChild(buatBaris("Nominal", formatRupiah(nominal)));
  kotak.appendChild(buatBaris("Tanggal", tanggal));
  kotak.appendChild(catatanResmi);

  elemenPrintReceiptArea.appendChild(kotak);
  window.print();
}

/**
 * Membuat elemen kartu konfirmasi pembayaran dari hasil parsing JSON.
 * Data hanya ditampilkan di halaman dan tidak disimpan ke mana pun.
 * @param {{ nama: string, nominal: number }} dataPembayaran
 * @returns {HTMLElement} Elemen kartu konfirmasi siap tempel.
 */
function buatKartuKonfirmasi(dataPembayaran) {
  const tanggalHariIni = formatTanggalHariIni();

  const kartu = document.createElement("div");
  kartu.className = "payment-card";

  const kepala = document.createElement("div");
  kepala.className = "payment-card-header";

  const lencana = document.createElement("span");
  lencana.className = "payment-card-badge";
  lencana.setAttribute("aria-hidden", "true");
  lencana.textContent = "✓";

  const judul = document.createElement("span");
  judul.textContent = "Kartu Konfirmasi Pencatatan Pembayaran";

  kepala.appendChild(lencana);
  kepala.appendChild(judul);

  const isiGrid = document.createElement("div");
  isiGrid.className = "payment-card-grid";

  const labelNama = document.createElement("span");
  labelNama.className = "payment-card-label";
  labelNama.textContent = "Nama Santri";

  const nilaiNama = document.createElement("span");
  nilaiNama.className = "payment-card-value";
  nilaiNama.textContent = dataPembayaran.nama;

  const labelNominal = document.createElement("span");
  labelNominal.className = "payment-card-label";
  labelNominal.textContent = "Nominal";

  const nilaiNominal = document.createElement("span");
  nilaiNominal.className = "payment-card-value";
  nilaiNominal.textContent = formatRupiah(dataPembayaran.nominal);

  const labelTanggal = document.createElement("span");
  labelTanggal.className = "payment-card-label";
  labelTanggal.textContent = "Tanggal";

  const nilaiTanggal = document.createElement("span");
  nilaiTanggal.className = "payment-card-value";
  nilaiTanggal.textContent = tanggalHariIni;

  isiGrid.appendChild(labelNama);
  isiGrid.appendChild(nilaiNama);
  isiGrid.appendChild(labelNominal);
  isiGrid.appendChild(nilaiNominal);
  isiGrid.appendChild(labelTanggal);
  isiGrid.appendChild(nilaiTanggal);

  const catatan = document.createElement("p");
  catatan.className = "payment-card-note";
  catatan.textContent = "Bukti pencatatan, bukan bukti pembayaran resmi.";

  const tombolCetak = document.createElement("button");
  tombolCetak.type = "button";
  tombolCetak.className = "btn-print-receipt";
  tombolCetak.textContent = "Cetak Kwitansi";
  tombolCetak.addEventListener("click", () => {
    cetakKwitansi(dataPembayaran.nama, dataPembayaran.nominal, tanggalHariIni);
  });

  kartu.appendChild(kepala);
  kartu.appendChild(isiGrid);
  kartu.appendChild(catatan);
  kartu.appendChild(tombolCetak);

  return kartu;
}

/**
 * Menambahkan gelembung pesan baru ke area riwayat percakapan.
 * @param {"user"|"ai"|"error"|"warning"} tipe - Jenis pengirim pesan.
 * @param {string} teks - Isi teks pesan.
 * @param {{ nama: string, nominal: number } | null} dataPembayaran - Data konfirmasi opsional.
 */
function tambahPesanKeRiwayat(tipe, teks, dataPembayaran = null) {
  const pembungkus = document.createElement("div");
  pembungkus.className = `message message-${tipe}`;

  const labelMeta = document.createElement("div");
  labelMeta.className = "message-meta";

  if (tipe === "user") {
    labelMeta.textContent = "Anda";
  } else if (tipe === "error") {
    labelMeta.textContent = "Terjadi Kesalahan";
  } else if (tipe === "warning") {
    labelMeta.textContent = "Peringatan";
  } else {
    labelMeta.textContent = "SantriPay AI";
  }

  const gelembung = document.createElement("div");
  gelembung.className = "message-bubble";
  isiParagrafAman(gelembung, teks);

  pembungkus.appendChild(labelMeta);
  pembungkus.appendChild(gelembung);

  // Jika ada data pembayaran valid dari JSON, tampilkan kartu konfirmasi di bawah balasan AI
  if (dataPembayaran) {
    pembungkus.appendChild(buatKartuKonfirmasi(dataPembayaran));
  }

  elemenChatHistory.appendChild(pembungkus);
  gulirKeBawah();
}

/* ---------------------------------------------------------
   6. PARSER JSON PENCATATAN PEMBAYARAN
   --------------------------------------------------------- */

/**
 * Mengubah nilai nominal (angka atau string terformat) menjadi angka bulat valid.
 * @param {unknown} nilaiMentah
 * @returns {number | null}
 */
function normalisasiNominal(nilaiMentah) {
  if (typeof nilaiMentah === "number") {
    return Number.isFinite(nilaiMentah) && nilaiMentah > 0
      ? Math.round(nilaiMentah)
      : null;
  }

  if (typeof nilaiMentah === "string") {
    // Bersihkan tulisan mata uang, spasi, dan akhiran desimal nol (,00 atau .00)
    const tanpaMataUang = nilaiMentah
      .replace(/rp|idr/gi, "")
      .trim()
      .replace(/[.,]00$/, "");
    const hanyaAngka = tanpaMataUang.replace(/[^0-9]/g, "");
    if (!hanyaAngka) {
      return null;
    }
    const angka = Number(hanyaAngka);
    return Number.isFinite(angka) && angka > 0 ? angka : null;
  }

  return null;
}

/**
 * Memvalidasi objek hasil JSON.parse agar memuat "nama" dan "nominal" yang sah.
 * @param {unknown} objek
 * @returns {{ nama: string, nominal: number } | null}
 */
function validasiObjekPembayaran(objek) {
  if (!objek || typeof objek !== "object" || Array.isArray(objek)) {
    return null;
  }

  const nama = typeof objek.nama === "string" ? objek.nama.trim() : "";
  const nominal = normalisasiNominal(objek.nominal);

  if (!nama || nominal === null) {
    return null;
  }

  return { nama, nominal };
}

/**
 * Mencari posisi awal objek JSON terakhir dengan mencocokkan tanda kurung kurawal dari belakang.
 * @param {string} teks - Teks yang diakhiri tanda "}".
 * @returns {number} Indeks karakter "{" pembuka, atau -1 jika tidak cocok.
 */
function cariAwalJsonTerakhir(teks) {
  let kedalaman = 0;
  let diDalamString = false;

  for (let i = teks.length - 1; i >= 0; i -= 1) {
    const karakter = teks[i];

    // Periksa tanda kutip ganda yang tidak di-escape untuk mendeteksi isi string
    if (karakter === '"') {
      let jumlahBackslash = 0;
      let j = i - 1;
      while (j >= 0 && teks[j] === "\\") {
        jumlahBackslash += 1;
        j -= 1;
      }
      if (jumlahBackslash % 2 === 0) {
        diDalamString = !diDalamString;
      }
      continue;
    }

    if (diDalamString) {
      continue;
    }

    if (karakter === "}") {
      kedalaman += 1;
    } else if (karakter === "{") {
      kedalaman -= 1;
      if (kedalaman === 0) {
        return i;
      }
    }
  }

  return -1;
}

/**
 * Mengekstrak objek JSON di akhir balasan AI untuk kartu konfirmasi pembayaran.
 * Jika parsing gagal atau tidak ada JSON valid, mengembalikan balasan teks biasa saja.
 * @param {string} teksAsli - Balasan mentah dari API OpenRouter.
 * @returns {{ teksUtama: string, dataPembayaran: { nama: string, nominal: number } | null }}
 */
function ekstrakDataPembayaran(teksAsli) {
  const teksRapi = teksAsli.trim();
  // Antisipasi apabila AI menambahkan tanda titik tepat setelah blok JSON di akhir kalimat
  const teksKandidat = teksRapi.replace(/([}`])\.\s*$/, "$1").trim();

  // Kasus 1: AI membungkus JSON di dalam blok kode markdown pada akhir balasan
  const polaBlokKode = /```(?:json)?\s*(\{[\s\S]*?\})\s*```\s*$/i;
  const cocokBlokKode = teksKandidat.match(polaBlokKode);

  if (cocokBlokKode) {
    try {
      const hasilParse = JSON.parse(cocokBlokKode[1]);
      const dataValid = validasiObjekPembayaran(hasilParse);
      if (dataValid) {
        const sisaTeks = teksKandidat.slice(0, cocokBlokKode.index).trim();
        return {
          teksUtama:
            sisaTeks ||
            "Assalamu'alaikum warahmatullahi wabarakatuh. Berikut konfirmasi pencatatan pembayaran Anda:",
          dataPembayaran: dataValid,
        };
      }
    } catch (_err) {
      // Abaikan dan lanjutkan ke fallback teks biasa
    }
  }

  // Kasus 2: AI menaruh objek JSON langsung di bagian akhir balasan
  if (teksKandidat.endsWith("}")) {
    const indeksAwal = cariAwalJsonTerakhir(teksKandidat);
    if (indeksAwal !== -1) {
      const kandidatJson = teksKandidat.slice(indeksAwal);
      try {
        const hasilParse = JSON.parse(kandidatJson);
        const dataValid = validasiObjekPembayaran(hasilParse);
        if (dataValid) {
          const sisaTeks = teksKandidat.slice(0, indeksAwal).trim();
          return {
            teksUtama:
              sisaTeks ||
              "Assalamu'alaikum warahmatullahi wabarakatuh. Berikut konfirmasi pencatatan pembayaran Anda:",
            dataPembayaran: dataValid,
          };
        }
      } catch (_err) {
        // Jika JSON tidak valid, tampilkan balasan teks biasa saja
      }
    }
  }

  return {
    teksUtama: teksRapi,
    dataPembayaran: null,
  };
}

/* ---------------------------------------------------------
   7. KOMUNIKASI DENGAN OPENROUTER API (DENGAN MODEL CADANGAN)
   --------------------------------------------------------- */

/**
 * Mengatur status loading dan indikator "sedang mengetik".
 * @param {boolean} aktif
 */
function aturStatusMemuat(aktif) {
  sedangMengetik = aktif;
  elemenTypingIndicator.hidden = !aktif;
  elemenSendBtn.disabled = aktif;

  daftarTombolContoh.forEach((tombol) => {
    tombol.disabled = aktif;
  });

  if (aktif) {
    gulirKeBawah();
  }
}

/**
 * Menerjemahkan kode error HTTP atau pesan OpenRouter menjadi pesan bahasa Indonesia yang jelas.
 * @param {number} statusHttp
 * @param {string} detailServer
 * @returns {string}
 */
function buatPesanErrorApi(statusHttp, detailServer) {
  const tambahanDetail = detailServer ? ` (Detail: ${detailServer})` : "";

  if (statusHttp === 401) {
    return (
      "Autentikasi gagal: API key OpenRouter salah, tidak valid, atau sudah dicabut. " +
      'Pastikan Anda memasukkan key yang benar (diawali "sk-or-v1-").' +
      tambahanDetail
    );
  }

  if (statusHttp === 402) {
    return (
      "Kredit atau kuota akun OpenRouter tidak mencukupi untuk memproses permintaan ini." +
      tambahanDetail
    );
  }

  if (statusHttp === 403) {
    return (
      "Akses ditolak oleh server OpenRouter atau penyedia model. Periksa izin API key Anda." +
      tambahanDetail
    );
  }

  if (statusHttp === 404) {
    return (
      "Model AI yang dipilih tidak ditemukan atau sedang tidak tersedia di OpenRouter. " +
      "Silakan pilih model gratis lain pada dropdown." +
      tambahanDetail
    );
  }

  if (statusHttp === 429) {
    return (
      "Kuota penggunaan atau batas permintaan (rate limit) telah habis sementara. " +
      "Silakan tunggu beberapa saat atau ganti ke model gratis lain." +
      tambahanDetail
    );
  }

  if (statusHttp >= 500) {
    return (
      `Server OpenRouter atau penyedia model sedang mengalami gangguan (kode ${statusHttp}). ` +
      "Silakan coba kirim ulang beberapa saat lagi." +
      tambahanDetail
    );
  }

  return `Permintaan ke OpenRouter gagal dengan kode status ${statusHttp}.${tambahanDetail}`;
}

/**
 * Mengirim pesan ke OpenRouter API menggunakan fetch langsung dari browser.
 * Mencoba model dari DAFTAR_MODEL_GRATIS secara berurutan jika status 429 atau 503.
 * @param {string} pesanPengguna
 */
async function kirimPesanKeOpenRouter(pesanPengguna) {
  const teksBersih = pesanPengguna.trim();
  if (!teksBersih || sedangMengetik) {
    return;
  }

  // Pastikan API key sudah diisi (dari config.js atau kolom input) sebelum mengirim permintaan
  if (!menggunakanKeyConfig) {
    apiKeyMemori = elemenApiKeyInput.value.trim();
  }
  if (!apiKeyMemori) {
    const pesanPeringatan =
      "API key OpenRouter masih kosong. Masukkan API key Anda terlebih dahulu sebelum mengirim pesan.";
    tampilkanPeringatanKey(pesanPeringatan);
    tambahPesanKeRiwayat("warning", pesanPeringatan);
    elemenApiKeyInput.focus();
    return;
  }

  if (DAFTAR_MODEL_GRATIS.length === 0) {
    tambahPesanKeRiwayat(
      "error",
      "Daftar model OpenRouter kosong. Periksa konfigurasi DAFTAR_MODEL_GRATIS di app.js."
    );
    return;
  }

  // Tampilkan pesan pengguna ke layar dan kosongkan input
  tambahPesanKeRiwayat("user", teksBersih);
  elemenUserInput.value = "";

  // Simpan pesan pengguna sementara di riwayat memori untuk dikirim sebagai konteks
  riwayatPercakapan.push({ role: "user", content: teksBersih });

  // Siapkan payload messages: system prompt selalu diletakkan di awal
  const daftarMessages = [
    { role: "system", content: SYSTEM_PROMPT_LENGKAP },
    ...riwayatPercakapan,
  ];

  aturStatusMemuat(true);

  try {
    let badanResponsBerhasil = null;

    // Coba model pertama, lalu lanjut ke model cadangan berikutnya bila status 429 atau 503
    for (let indeks = 0; indeks < DAFTAR_MODEL_GRATIS.length; indeks += 1) {
      const modelSaatIni = DAFTAR_MODEL_GRATIS[indeks];

      const respons = await fetch(OPENROUTER_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKeyMemori}`,
          "X-Title": "SantriPay AI",
        },
        body: JSON.stringify({
          model: modelSaatIni,
          messages: daftarMessages,
        }),
      });

      const badanRespons = await respons.json().catch(() => null);

      if (respons.ok) {
        badanResponsBerhasil = badanRespons;
        break;
      }

      const pesanServer = badanRespons?.error?.message || "";
      const bolehCobaCadangan =
        (respons.status === 429 || respons.status === 503) &&
        indeks < DAFTAR_MODEL_GRATIS.length - 1;

      if (bolehCobaCadangan) {
        continue;
      }

      throw new Error(buatPesanErrorApi(respons.status, pesanServer));
    }

    const isiBalasan = badanResponsBerhasil?.choices?.[0]?.message?.content;
    if (typeof isiBalasan !== "string" || isiBalasan.trim() === "") {
      throw new Error(
        "AI mengembalikan balasan kosong atau format respons OpenRouter tidak dikenali."
      );
    }

    // Simpan balasan AI ke riwayat sesi di memori
    riwayatPercakapan.push({ role: "assistant", content: isiBalasan });

    // Coba parse JSON pembayaran di akhir balasan; jika gagal tampilkan teks biasa saja
    const { teksUtama, dataPembayaran } = ekstrakDataPembayaran(isiBalasan);
    tambahPesanKeRiwayat("ai", teksUtama, dataPembayaran);
  } catch (error) {
    // Keluarkan pesan pengguna terakhir dari konteks agar tidak mengganggu percakapan berikutnya
    riwayatPercakapan.pop();

    const pesanError =
      error instanceof TypeError
        ? "Gagal terhubung ke OpenRouter API. Periksa koneksi internet Anda atau pastikan tidak ada pemblokir jaringan."
        : error.message || "Terjadi kesalahan yang tidak diketahui saat memanggil OpenRouter API.";

    tambahPesanKeRiwayat("error", pesanError);
  } finally {
    aturStatusMemuat(false);
    elemenUserInput.focus();
  }
}

/**
 * Menghapus riwayat percakapan di layar dan di memori JavaScript.
 */
function bersihkanPercakapan() {
  if (sedangMengetik) {
    return;
  }

  riwayatPercakapan = [];
  elemenChatHistory.innerHTML = "";

  tambahPesanKeRiwayat(
    "ai",
    "Assalamu'alaikum warahmatullahi wabarakatuh. Riwayat percakapan telah dibersihkan. Silakan ajukan pertanyaan seputar pembayaran SPP (syahriah) atau uang saku santri."
  );
  elemenUserInput.focus();
}

/* ---------------------------------------------------------
   8. EVENT LISTENER PENGGUNA
   --------------------------------------------------------- */

// Tombol buka dan tutup jendela chat mengambang
elemenChatLauncherBtn.addEventListener("click", bukaJendelaChat);
elemenSidebarOpenChatBtn.addEventListener("click", bukaJendelaChat);
elemenCloseChatBtn.addEventListener("click", tutupJendelaChat);

// Tombol ganti tema terang / gelap pada sidebar dan header jendela chat
elemenSidebarThemeBtn.addEventListener("click", ubahTema);
elemenChatThemeBtn.addEventListener("click", ubahTema);

// Sinkronisasi API key di memori setiap kali kolom password berubah
elemenApiKeyInput.addEventListener("input", tanganiInputApiKey);

// Tombol untuk melihat atau menyembunyikan teks API key
elemenToggleKeyBtn.addEventListener("click", ubahVisibilitasApiKey);

// Pengiriman formulir ketika tombol Kirim diklik
elemenChatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  kirimPesanKeOpenRouter(elemenUserInput.value);
});

// Kirim pesan saat pengguna menekan tombol Enter (Shift+Enter untuk baris baru)
elemenUserInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    kirimPesanKeOpenRouter(elemenUserInput.value);
  }
});

// Mengisi kolom input ketika pengguna mengklik salah satu tombol contoh pertanyaan
daftarTombolContoh.forEach((tombol) => {
  tombol.addEventListener("click", () => {
    if (sedangMengetik) {
      return;
    }
    const contohTeks = tombol.getAttribute("data-prompt") || "";
    elemenUserInput.value = contohTeks;
    elemenUserInput.focus();
  });
});

// Tombol reset percakapan di memori dan tampilan
elemenResetChatBtn.addEventListener("click", bersihkanPercakapan);

// Jalankan inisialisasi konfigurasi aplikasi saat file dimuat
inisialisasiApiKeyDariConfig();
inisialisasiKontakAdmin();
terapkanTema("terang");
