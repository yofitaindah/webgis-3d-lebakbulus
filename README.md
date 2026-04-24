# 3D WebGIS — Lebak Bulus Jakarta

## Setup & Cara Menjalankan

## Struktur Folder

```
webgis-3d/
├── server.js          ← Express server + CORS proxy
├── package.json       ← Dependency list
├── README.md
└── public/            ← Static files (di-serve oleh server.js)
    ├── index.html
    ├── style.css
    └── app.js
```

---

## Step-by-Step

### 1. Pastikan Node.js sudah terinstall

```bash
node -v
# Output: v18.x.x atau lebih baru
```

Kalau belum ada, download di https://nodejs.org

---

### 2. Masuk ke folder proyek

```bash
cd webgis-3d
```

---

### 3. Install semua dependency

```bash
npm install
```

Akan menginstall:

- `express` — web server
- `http-proxy-middleware` — CORS proxy
- `cors` — header CORS untuk response
- `morgan` — logger request di terminal
- `nodemon` — auto-restart saat file berubah (devDependency)

---

### 4. Jalankan server

**Mode production (biasa):**

```bash
node server.js
```

**Mode development (auto-restart saat file berubah):**

```bash
npm run dev
```

Output di terminal:

```
============================================
  🗺️  3D WebGIS Server berjalan!
  URL  : http://localhost:3000
  Proxy: http://localhost:3000/arcgis-proxy/...
============================================
```

---

### 5. Buka di browser

```
http://localhost:3000
```

> ⚠️ JANGAN buka index.html langsung (file://) atau lewat Live Server (127.0.0.1:5500).
> Harus lewat http://localhost:3000 agar proxy berfungsi.

---

## Cara Kerja CORS Proxy

```
Browser (localhost:3000)
    │
    │  GET /arcgis-proxy/server/rest/services/Hosted/Data_Trial_SLPK/SceneServer
    │
    ▼
server.js (Express)
    │
    │  Forward ke → https://tataruang.jakarta.go.id/server/rest/services/...
    │  + Inject header: Access-Control-Allow-Origin: *
    │
    ▼
Browser menerima response ✓ (tidak ada CORS block)
```

Karena request keluar dari Node.js (bukan dari browser), tidak ada CORS restriction.
Node.js kemudian inject header CORS ke response sebelum dikirim balik ke browser.

---

## Troubleshooting

| Problem                              | Solusi                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `Cannot find module 'express'`       | Jalankan `npm install` dulu                                                                      |
| `EADDRINUSE: address already in use` | Port 3000 sudah dipakai — ganti port: `PORT=3001 node server.js`                                 |
| Layer tetap tidak muncul             | Cek terminal — lihat apakah ada `[PROXY]` log. Kalau tidak ada berarti request tidak masuk proxy |
| `502 Bad Gateway` di terminal        | Server Jakarta sedang down atau URL SceneServer berubah                                          |
| `net::ERR_CONNECTION_REFUSED`        | `node server.js` belum dijalankan                                                                |
