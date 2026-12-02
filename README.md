# FRISS LICENSE SERVER

Central license manager untuk beberapa APK dan website. Dashboard dan data berjalan langsung di EdgeOne Pages menggunakan KV binding EdgeOne.

## Fitur
- Dashboard admin.
- Generate key otomatis, nama pengguna, ID aplikasi, dan masa aktif.
- Cari/filter license, salin detail, blokir/buka blokir, dan hapus.
- API validasi untuk aplikasi lain.
- Data disimpan langsung di EdgeOne KV.

## Setup EdgeOne Pages

1. Hubungkan repository ini ke EdgeOne Pages dan deploy dari branch `main`.
2. Buat namespace KV di project EdgeOne.
3. Tambahkan KV binding pada project dengan **Variable name** persis `FRISS_KV`, lalu pilih namespace yang dibuat.
4. Pada Environment Variables / Secrets project EdgeOne, tambahkan:
   - `FRISS_ADMIN_PASSWORD` = password admin yang kuat dan unik.
   - `FRISS_SESSION_SECRET` = secret acak panjang (minimal 32 karakter).
5. Redeploy project setelah konfigurasi selesai.
6. Buka URL project EdgeOne dan login memakai `FRISS_ADMIN_PASSWORD`.

**Penting:** Password admin dan session secret hanya disimpan sebagai Environment Variables / Secrets EdgeOne. Jangan masukkan ke HTML, APK, repository, atau chat.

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
- KV dapat memiliki eventual consistency; perubahan mungkin tidak langsung terlihat di semua lokasi.
- Sesi admin bertanda tangan berlaku 12 jam.
