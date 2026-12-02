# FRISS LICENSE SERVER

Central license manager untuk beberapa APK dan website. Dashboard/API utama berjalan di EdgeOne Pages, sedangkan data persisten disimpan di Cloudflare Workers KV melalui Worker penghubung yang dilindungi secret.

## Fitur
- Dashboard admin.
- Generate key otomatis, nama pengguna, ID aplikasi, dan masa aktif.
- Cari/filter license, salin detail, blokir/buka blokir, dan hapus.
- API validasi untuk aplikasi lain.
- Data disimpan di Cloudflare KV.

## Struktur
- `index.html` — dashboard.
- `functions/api/index.js` — API utama di EdgeOne Pages.
- `cloudflare-worker/worker.js` — Worker penghubung privat ke Cloudflare KV.

## Setup Cloudflare KV dan Worker

1. Buat namespace KV bernama `FRISS_KV` di Cloudflare.
2. Buka **Workers & Pages**, buat Worker baru, lalu salin isi file `cloudflare-worker/worker.js` ke editor Worker dan deploy.
3. Pada pengaturan Worker, tambahkan binding KV:
   - Variable name: `FRISS_KV`
   - KV namespace: pilih namespace `FRISS_KV` yang sudah dibuat.
4. Tambahkan Worker secret bernama `FRISS_STORAGE_SECRET`. Buat nilai acak panjang (minimal 32 karakter). Jangan kirim nilainya ke chat atau masukkan ke repository.
5. Catat URL Worker yang sudah deploy, misalnya `https://nama-worker.nama-akun.workers.dev`.

## Setup EdgeOne Pages

1. Hubungkan repository ini ke EdgeOne Pages dan deploy dari branch `main`.
2. Pada Environment Variables / Secrets project EdgeOne, tambahkan:
   - `FRISS_ADMIN_PASSWORD` = password admin yang kuat dan unik.
   - `FRISS_SESSION_SECRET` = secret acak panjang (minimal 32 karakter).
   - `FRISS_KV_WORKER_URL` = URL Worker Cloudflare dari langkah sebelumnya.
   - `FRISS_KV_WORKER_SECRET` = nilai yang sama persis dengan secret `FRISS_STORAGE_SECRET` pada Cloudflare Worker.
3. Redeploy project EdgeOne setelah konfigurasi selesai.
4. Buka URL project EdgeOne dan login memakai `FRISS_ADMIN_PASSWORD`.

**Penting:** Jangan pernah memasukkan password atau secret ke file HTML, APK, repository, atau chat. Secret penyimpanan hanya dipakai oleh EdgeOne dan Cloudflare Worker.

## API untuk aplikasi lain

Endpoint: `POST https://DOMAIN-EDGEONE-KAMU/api`

Header: `Content-Type: application/json`

### Validasi license

Request:
```json
{
  "action": "validate",
  "key": "FRIS-XXXX-XXXX-XXXX",
  "appId": "FRISS-TOOLS"
}
```

Response:
```json
{
  "valid": true,
  "name": "Nama Pengguna",
  "appId": "FRISS-TOOLS",
  "expiresAt": "2027-01-01T00:00:00.000Z",
  "remainingDays": 30,
  "status": "active",
  "message": "License valid."
}
```

Key hanya valid untuk ID aplikasi yang sama, berstatus aktif, dan belum expired.

## Catatan keamanan dan batasan
- Jangan pernah memasukkan password admin atau secret ke APK/frontend.
- Worker penghubung hanya menerima request dengan secret yang benar dan hanya mengizinkan akses ke key KV `friss:licenses`.
- Validasi license sebaiknya dilakukan dari backend aplikasi bila memungkinkan; validasi dari APK yang sepenuhnya dikendalikan client dapat dimodifikasi.
- KV bersifat eventual consistency; perubahan mungkin tidak langsung terlihat di semua lokasi.
- Implementasi awal menyimpan daftar license dalam satu record KV, cocok untuk skala kecil. Untuk penggunaan besar/serentak, gunakan penyimpanan transaksional.
- Sesi admin bertanda tangan berlaku 12 jam.
