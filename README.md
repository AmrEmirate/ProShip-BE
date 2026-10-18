# 📦 PROSHIP Backend (REST API Server)

REST API Server untuk platform logistik **PROSHIP** (Digital Shipping On-Demand). Dibangun dengan Express.js, TypeScript, Prisma ORM, PostgreSQL, dan background cron workers.

---

## 🚀 Fitur Backend

- **Health Check (`GET /api/health`)**: Status uptime, sistem, dan modul fitur yang aktif.
- **Autentikasi & Profil (`/api/auth`)**: JWT Authentication, registrasi, login, dan manajemen profil pengguna.
- **Mesin Estimasi Berat (`/api/estimation`)**: Kalkulasi otomatis estimasi berat paket (Kecil/Sedang/Besar/Dokumen) & rekomendasi multi-kurir (Biteship API format).
- **Manajemen Order Pengiriman (`/api/orders`)**: Pembuatan order baru, generate kode verifikasi acak (`P7K42`), resi digital, dan status stepper.
- **HUB Verification Webhook (`/api/hub/webhook`)**: Menerima verifikasi timbangan fisik HUB sortir dan memicu auto-refund saldo dompet jika terjadi selisih berat.
- **Proship E-Wallet (`/api/wallet`)**: Saldo nasabah *Non-Withdrawable*, riwayat mutasi debit/kredit, simulasi deposit saldo, dan sistem pembayaran terpisah (*Split Payment*).
- **Autonomous AI Complaint Engine (`/api/ai-dispute`)**: Analisis probabilitas SLA paket, otomasi komplain keterlambatan/kerusakan, dan pembuatan tiket klaim Biteship.
- **Background Cron Scheduler (`src/cron/slaMonitor.ts`)**: Pemantau keterlambatan paket otomatis berkala dengan `node-cron`.

---

## 🛠️ Tech Stack

- **Runtime & Bahasa**: Node.js & TypeScript (v5.5.4)
- **Framework**: Express.js (v4.19.2)
- **Database**: PostgreSQL (Port 3014)
- **ORM**: Prisma ORM (v5.19.0)
- **Autentikasi**: JWT (`jsonwebtoken`) & `bcryptjs`
- **Scheduler**: `node-cron` (v3.0.3)

---

## 💻 Cara Menjalankan

### 1. Install Dependensi
```bash
npm install
```

### 2. Konfigurasi Database
Salin berkas `.env.example` ke `.env` dan sesuaikan koneksi PostgreSQL:
```bash
cp .env.example .env
```

Jalankan migrasi skema dan seed data:
```bash
npx prisma db push
npm run seed
```

### 3. Jalankan Development Server
```bash
npm run dev
```
Server berjalan di `http://localhost:5001`.

### 4. Build Production
```bash
npm run build
npm start
```
