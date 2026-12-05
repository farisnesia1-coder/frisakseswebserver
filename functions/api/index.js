const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
}

function fromB64url(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

async function makeToken(secret) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({
    role: "admin", exp: Date.now() + 12 * 60 * 60 * 1000,
  })));
  return payload + "." + await sign(payload, secret);
}

async function isAdmin(request, secret) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !secret) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = await sign(payload, secret);
  if (signature !== expected) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return data.role === "admin" && data.exp > Date.now();
  } catch {
    return false;
  }
}

function makeKey() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), n => alphabet[n % alphabet.length]).join("");
  return "FRIS-" + part() + "-" + part() + "-" + part();
}

function daysLeft(expiresAt) {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000));
}

function createStorage(env) {
  const rawBaseUrl = String(env?.FRISS_KV_WORKER_URL || "");
  const baseUrl = rawBaseUrl.endsWith("/") ? rawBaseUrl.slice(0, -1) : rawBaseUrl;
  const secret = String(env?.FRISS_KV_WORKER_SECRET || "");
  if (!baseUrl || !secret) return null;

  return {
    async request(path, payload) {
      const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-friss-storage-secret": secret,
        },
        body: JSON.stringify(payload),
      });
      let data;
      try { data = await response.json(); } catch { throw new Error("Cloudflare Worker mengirim respons yang tidak valid."); }
      if (!response.ok || !data.ok) throw new Error(data.message || "Gagal mengakses penyimpanan Cloudflare KV.");
      return data;
    },
    async get(key) {
      const data = await this.request("/_internal/kv/get", { key });
      return data.value ?? null;
    },
    async put(key, value) {
      await this.request("/_internal/kv/put", { key, value });
    },
  };
}

async function getLicenses(kv) {
  const raw = await kv.get("friss:licenses");
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    throw new Error("Data license di KV rusak; data tidak ditimpa demi keamanan.");
  }
}

async function saveLicenses(kv, items) {
  await kv.put("friss:licenses", JSON.stringify(items));
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type, authorization",
    }});
  }
  if (request.method === "GET") {
    return json({
      ok: true,
      service: "FRISS LICENSE API",
      storageConfigured: Boolean(env?.FRISS_KV_WORKER_URL && env?.FRISS_KV_WORKER_SECRET),
      adminConfigured: Boolean(env?.FRISS_ADMIN_PASSWORD && env?.FRISS_SESSION_SECRET),
    });
  }
  if (request.method !== "POST") return json({ ok: false, message: "Method not allowed" }, 405);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, message: "JSON tidak valid." }, 400); }

  const adminPassword = env?.FRISS_ADMIN_PASSWORD;
  const sessionSecret = env?.FRISS_SESSION_SECRET;
  if (!adminPassword || !sessionSecret) {
    return json({ ok: false, message: "Konfigurasi belum lengkap. Tambahkan FRISS_ADMIN_PASSWORD dan FRISS_SESSION_SECRET di Environment Variables." }, 503);
  }

  const action = String(body.action || "");

  if (action === "login") {
    if (String(body.password || "") !== adminPassword) return json({ ok: false, message: "Password admin salah." }, 401);
    return json({ ok: true, token: await makeToken(sessionSecret) });
  }

  const kv = createStorage(env);
  if (!kv) {
    return json({ ok: false, message: "Cloudflare storage belum dikonfigurasi. Tambahkan FRISS_KV_WORKER_URL dan FRISS_KV_WORKER_SECRET di Environment Variables EdgeOne." }, 503);
  }

  if (!(await isAdmin(request, sessionSecret)) && action !== "validate") {
    return json({ ok: false, message: "Sesi admin tidak valid. Login ulang." }, 401);
  }

  if (action === "list") {
    const licenses = await getLicenses(kv);
    licenses.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return json({ ok: true, licenses });
  }

  if (action === "create") {
    const name = String(body.name || "").trim().slice(0, 80);
    const days = Number(body.days);
    if (!name) return json({ ok: false, message: "Nama pengguna wajib diisi." }, 400);
    if (!Number.isInteger(days) || days < 1 || days > 3650) return json({ ok: false, message: "Durasi harus berupa angka bulat 1 sampai 3650 hari." }, 400);
    const licenses = await getLicenses(kv);
    let key;
    do { key = makeKey(); } while (licenses.some(item => item.key === key));
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
    const item = { key, name, createdAt, expiresAt, status: "active" };
    licenses.push(item);
    await saveLicenses(kv, licenses);
    return json({ ok: true, license: item });
  }

  if (action === "update") {
    const licenses = await getLicenses(kv);
    const index = licenses.findIndex(item => item.key === body.key);
    if (index < 0) return json({ ok: false, message: "Key tidak ditemukan." }, 404);
    const item = licenses[index];
    if (body.name !== undefined) item.name = String(body.name).trim().slice(0, 80);
    if (body.status !== undefined) {
      if (!["active", "blocked"].includes(body.status)) return json({ ok: false, message: "Status tidak valid." }, 400);
      item.status = body.status;
    }
    if (body.expiresAt !== undefined) {
      const time = new Date(body.expiresAt).getTime();
      if (!Number.isFinite(time)) return json({ ok: false, message: "Tanggal expired tidak valid." }, 400);
      item.expiresAt = new Date(time).toISOString();
    }
    await saveLicenses(kv, licenses);
    return json({ ok: true, license: item });
  }

  if (action === "extend") {
    const days = Number(body.days);
    if (!Number.isInteger(days) || days < 1 || days > 3650) return json({ ok: false, message: "Durasi perpanjangan harus berupa angka bulat 1 sampai 3650 hari." }, 400);
    const licenses = await getLicenses(kv);
    const item = licenses.find(entry => entry.key === String(body.key || ""));
    if (!item) return json({ ok: false, message: "Key tidak ditemukan." }, 404);
    const currentExpiry = new Date(item.expiresAt).getTime();
    if (!Number.isFinite(currentExpiry)) return json({ ok: false, message: "Tanggal expired license tidak valid." }, 400);
    const baseTime = Math.max(currentExpiry, Date.now());
    item.expiresAt = new Date(baseTime + days * 86400000).toISOString();
    await saveLicenses(kv, licenses);
    return json({ ok: true, license: item, addedDays: days, message: "Masa aktif license berhasil diperpanjang." });
  }

  if (action === "delete") {
    const licenses = await getLicenses(kv);
    const next = licenses.filter(item => item.key !== body.key);
    if (next.length === licenses.length) return json({ ok: false, message: "Key tidak ditemukan." }, 404);
    await saveLicenses(kv, next);
    return json({ ok: true });
  }

  if (action === "reset-device") {
    const licenses = await getLicenses(kv);
    const item = licenses.find(entry => entry.key === String(body.key || ""));
    if (!item) return json({ ok: false, message: "Key tidak ditemukan." }, 404);
    delete item.deviceId;
    await saveLicenses(kv, licenses);
    return json({ ok: true, message: "Ikatan perangkat berhasil direset." });
  }

  if (action === "validate") {
    const licenses = await getLicenses(kv);
    const item = licenses.find(entry => entry.key === String(body.key || ""));
    if (!item) return json({ valid: false, message: "Key tidak ditemukan." });
    const deviceId = String(body.deviceId || "").trim();
    if (deviceId.length < 16 || deviceId.length > 128) return json({ valid: false, message: "ID perangkat tidak valid." });
    const remainingDays = daysLeft(item.expiresAt);
    const active = item.status === "active" && new Date(item.expiresAt).getTime() > Date.now();
    if (!active) return json({ valid: false, name: item.name, expiresAt: item.expiresAt, remainingDays, status: item.status, deviceBound: Boolean(item.deviceId), message: item.status !== "active" ? "Key diblokir." : "Masa aktif habis." });
    if (item.deviceId && item.deviceId !== deviceId) return json({ valid: false, name: item.name, expiresAt: item.expiresAt, remainingDays, status: item.status, deviceBound: true, message: "Key sudah terikat ke perangkat lain. Hubungi admin untuk reset perangkat." });
    if (!item.deviceId) {
      item.deviceId = deviceId;
      await saveLicenses(kv, licenses);
    }
    return json({ valid: true, name: item.name, expiresAt: item.expiresAt, remainingDays, status: item.status, deviceBound: true, message: "License valid. Perangkat ini sudah terikat." });
  }

  return json({ ok: false, message: "Action tidak dikenal." }, 400);
}
