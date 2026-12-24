// Stands in for Supabase's API: sign-in, the database API (through PostgREST)
// and cover images. LATENCY_MS adds a delay to every call, to show how a page
// feels when the server and database are far apart. GET /__calls lists the
// calls made since the last look, so a page's round trips can be counted.
import http from "node:http";
import { createSign, generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { albums, people } from "./data.mjs";
import { cover } from "./covers.mjs";

const port = Number(process.env.PORT ?? 54321), rest = Number(process.env.REST_PORT ?? 54322);
let latency = Number(process.env.LATENCY_MS ?? 0);
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "preview", alg: "ES256", use: "sig", key_ops: ["verify"] };
if (process.env.JWKS_FILE) writeFileSync(process.env.JWKS_FILE, JSON.stringify({ keys: [jwk] }));

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
const users = people.map((name, i) => ({
  id: `00000001-0000-4000-8000-${String(i).padStart(12, "0")}`, email: `${name.split(" ")[0].toLowerCase()}@example.test`,
  aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: { display_name: name }, created_at: "2026-01-01T00:00:00Z",
}));
function sign(claims) {
  const body = `${b64({ alg: "ES256", typ: "JWT", kid: "preview" })}.${b64(claims)}`;
  return `${body}.${createSign("SHA256").update(body).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
// Deleting someone from auth.users removes their profile, so that shows who is left.
async function stillExists(user) {
  const token = sign({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 60 });
  const res = await fetch(`http://127.0.0.1:${rest}/profiles?select=id&id=eq.${user.id}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`PostgREST said ${res.status}`);
  return (await res.json()).length > 0;
}
function session(user) {
  const now = Math.floor(Date.now() / 1000), exp = now + 86400;
  return { access_token: sign({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", session_id: user.id, iat: now, exp }), refresh_token: user.email, token_type: "bearer", expires_in: 86400, expires_at: exp, user };
}
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
let calls = [];

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  // The version header makes the client read error codes the way it does on Supabase.
  const json = (v, status = 200) => { res.writeHead(status, { ...cors, "content-type": "application/json", "x-supabase-api-version": "2024-01-01" }); res.end(JSON.stringify(v)); };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (url.pathname === "/__calls") { const c = calls; calls = []; return json(c); }
  if (url.pathname === "/__latency") { latency = Number(url.searchParams.get("ms")); return json({ latency }); }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  const image = url.pathname.match(/\/covers\/(\d+)\.svg$/);
  if (image) {
    const [title, , , , style, colors] = albums[Number(image[1])] ?? albums[0];
    res.writeHead(200, { ...cors, "content-type": "image/svg+xml", "cache-control": "max-age=3600" });
    return res.end(cover(style, colors, title.split(" ")[0]));
  }
  const started = Date.now();
  await new Promise((r) => setTimeout(r, latency));
  const log = () => calls.push({ start: started, end: Date.now(), call: `${req.method} ${url.pathname}`, query: decodeURIComponent(url.search).slice(0, 120) });

  if (url.pathname === "/auth/v1/.well-known/jwks.json") { log(); return json({ keys: [jwk] }); }
  if (url.pathname === "/auth/v1/token") {
    log();
    const input = JSON.parse(body.toString() || "{}");
    const user = users.find((u) => u.email === (input.email ?? input.refresh_token));
    return user && await stillExists(user).catch(() => true) ? json(session(user)) : json({ code: "invalid_credentials", message: "Invalid login credentials" }, 400);
  }
  if (url.pathname === "/auth/v1/user") {
    log();
    const sub = JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1] ?? "e30", "base64url").toString() || "{}").sub;
    const user = users.find((u) => u.id === sub);
    if (!user) return json({ code: "bad_jwt", message: "invalid" }, 401);
    try {
      return await stillExists(user) ? json(user) : json({ code: "user_not_found", message: "User from sub claim in JWT does not exist" }, 403);
    } catch { return json({ code: "unexpected_failure", message: "Database error" }, 500); }
  }
  if (url.pathname.startsWith("/auth/v1/")) { log(); return json({}); }
  if (url.pathname.startsWith("/rest/v1/")) {
    const headers = { ...req.headers, host: `127.0.0.1:${rest}` };
    // The server's own key, which gets past row level security. Local only: this database is made up.
    if (headers.authorization === "Bearer preview-service") headers.authorization = `Bearer ${sign({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 60 })}`;
    // The public key isn't a token; without this PostgREST would reject it.
    if ((headers.authorization ?? "").split(".").length !== 3) delete headers.authorization;
    const up = http.request({ host: "127.0.0.1", port: rest, method: req.method, path: url.pathname.slice("/rest/v1".length) + url.search, headers }, (r) => {
      res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res); r.on("end", log);
    });
    up.on("error", () => json({ message: "PostgREST isn't running" }, 502));
    return up.end(body);
  }
  json({ message: "Not in the preview" }, 404);
}).listen(port, "127.0.0.1", () => console.log(`preview API on ${port}, latency ${latency} ms`));
