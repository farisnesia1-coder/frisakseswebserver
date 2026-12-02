# FRISS LICENSE SERVER

Central license manager untuk beberapa APK dan website, dibuat untuk EdgeOne Pages.

## Fitur
- Dashboard admin dark premium.
- Generate key otomatis, nama pengguna, ID aplikasi, dan masa aktif.
- Cari/filter license, salin detail, blokir/buka blokir, dan hapus.
- API validasi untuk aplikasi lain.
- Tidak memakai database eksternal. Data disimpan secara persisten di EdgeOne KV.

## Struktur
- `index.html` — dashboard.
- `functions/api/index.js` — API `POST /api`.

## Setup EdgeOne Pages

1. Hubungkan repository ini ke EdgeOne Pages dan deploy dari branch `main`.
2. Aktifkan layanan **KV Storage** di konsol EdgeOne.
3. Buat namespace baru, misalnya `friss-license-store`.
4. Bind namespace itu ke project Pages ini dengan **Variable Name** persis: `FRISS_KV`.
5. Di pengaturan Environment Variables / Secrets project, tambahkan:
   - `FRISS_ADMIN_PASSWORD` = password admin yang kuat dan unik.
   - `FRISS_SESSION_SECRET` = secret acak panjang (minimal 32 karakter).
6. Redeploy project setelah pengaturan selesai.
7. Buka URL project. Login memakai nilai `FRISS_ADMIN_PASSWORD`.

**Penting:** KV harus sudah aktif dan terikat sebelum API dipakai. Pada EdgeOne Pages, binding KV tersedia untuk Edge Functions dan nama binding menjadi variabel global di function. Jangan menaruh password atau secret di file HTML atau repository.

## API untuk aplikasi lain

Endpoint: `POST https://DOMAIN-KAMU/api`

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

Response sukses:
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

### Catatan keamanan & batasan
- Jangan pernah memasukkan password admin atau session secret ke APK/frontend.
- Validasi license harus dilakukan dari backend aplikasi bila memungkinkan; validasi dari APK yang sepenuhnya dikendalikan client dapat dimodifikasi oleh pengguna.
- Penyimpanan KV EdgeOne bersifat eventual consistency; perubahan dapat memerlukan waktu hingga sekitar 60 detik untuk terlihat di node lain.
- Implementasi awal menyimpan daftar license dalam satu record KV, cocok untuk skala kecil. Untuk penggunaan besar/serentak, pindahkan data ke penyimpanan transaksional.
- Endpoint admin menggunakan sesi bertanda tangan dengan masa berlaku 12 jam.
