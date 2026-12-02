# FRISS LICENSE SERVER

Central license manager untuk beberapa APK dan website. Website dan API berjalan di EdgeOne Pages, sedangkan penyimpanan lisensi menggunakan Cloudflare Worker + Cloudflare KV.

## Fitur
- Dashboard admin.
- Generate key otomatis, nama pengguna, ID aplikasi, dan masa aktif.
- Cari/filter license, salin detail, blokir/buka blokir, dan hapus.
- API validasi untuk aplikasi lain.
- Data lisensi disimpan di Cloudflare KV dan diakses melalui Worker privat.

## Setup Cloudflare (penyimpanan)

1. Buat namespace KV di Cloudflare.
2. Buka Cloudflare Workers & Pages, buat Worker baru, lalu isi kodenya dengan file `cloudflare-worker/worker.js` dari repository ini.
3. Pada pengaturan Worker, tambahkan binding KV:
   - **Variable name:** `FRISS_KV`
   - **KV namespace:** pilih namespace yang dibuat.
4. Tambahkan Worker secret bernama `FRISS_STORAGE_SECRET`. Gunakan secret acak panjang yang unik.
5. Deploy Worker dan salin URL Worker, misalnya `https://nama-worker.username.workers.dev`.

## Setup EdgeOne Pages (website + API)

Hubungkan repository ini ke EdgeOne Pages dan deploy dari branch `main`. Pada Environment Variables / Secrets EdgeOne, tambahkan:

- `FRISS_ADMIN_PASSWORD` = password admin yang kuat dan unik.
- `FRISS_SESSION_SECRET` = secret acak panjang minimal 32 karakter.
- `FRISS_KV_WORKER_URL` = URL Worker Cloudflare, tanpa garis miring di akhir.
- `FRISS_KV_WORKER_SECRET` = nilai yang sama persis dengan secret `FRISS_STORAGE_SECRET` di Worker.

Redeploy EdgeOne setelah semua variabel terpasang. Tidak perlu membuat atau menghubungkan EdgeOne KV.

**Penting:** Simpan semua password dan secret hanya di Environment Variables / Secrets masing-masing layanan. Jangan masukkan ke HTML, APK, repository, atau chat. Jika secret lama pernah dibagikan, buat secret baru dan perbarui di kedua layanan.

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

## Catatan
- Implementasi menyimpan daftar license dalam satu record KV, cocok untuk skala kecil.
- Cloudflare KV bersifat eventually consistent; perubahan mungkin tidak langsung terlihat di semua lokasi.
- Worker hanya menerima operasi baca/tulis untuk key internal `friss:licenses` dan memerlukan secret.
- Sesi admin bertanda tangan berlaku 12 jam.
