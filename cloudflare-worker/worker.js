export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "POST") {
      return Response.json({ ok: false, message: "Method not allowed" }, { status: 405 });
    }

    const supplied = request.headers.get("x-friss-storage-secret") || "";
    const expected = env.FRISS_STORAGE_SECRET || "";
    if (!expected || supplied.length !== expected.length) {
      return Response.json({ ok: false }, { status: 401 });
    }
    let matched = true;
    for (let i = 0; i < expected.length; i++) {
      if (supplied.charCodeAt(i) !== expected.charCodeAt(i)) matched = false;
    }
    if (!matched) return Response.json({ ok: false }, { status: 401 });

    if (!env.FRISS_KV) {
      return Response.json({ ok: false, message: "KV binding FRISS_KV belum dipasang." }, { status: 503 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, message: "JSON tidak valid." }, { status: 400 });
    }

    if (url.pathname === "/_internal/kv/get") {
      if (typeof body.key !== "string" || body.key !== "friss:licenses") {
        return Response.json({ ok: false }, { status: 400 });
      }
      const value = await env.FRISS_KV.get(body.key);
      return Response.json({ ok: true, value });
    }

    if (url.pathname === "/_internal/kv/put") {
      if (typeof body.key !== "string" || body.key !== "friss:licenses" || typeof body.value !== "string") {
        return Response.json({ ok: false }, { status: 400 });
      }
      if (body.value.length > 900000) {
        return Response.json({ ok: false, message: "Data terlalu besar." }, { status: 413 });
      }
      await env.FRISS_KV.put(body.key, body.value);
      return Response.json({ ok: true });
    }

    return Response.json({ ok: false, message: "Not found" }, { status: 404 });
  }
};
