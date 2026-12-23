import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";
import { updateSession } from "./supabase/middleware";

// Runs the real proxy code against a stand-in auth server.
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] };
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const COOKIE = "sb-auth-auth-token";

function sessionCookie() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const body = `${b64({ alg: "ES256", typ: "JWT", kid: "test" })}.${b64({ sub: "person", exp })}`;
  const signature = createSign("SHA256").update(body).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `base64-${b64({ access_token: `${body}.${signature}`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: "person" } })}`;
}

const realFetch = globalThis.fetch;
let calls: string[] = [];
let userAnswer: () => Response;
const answer = (status: number, body: unknown) => () =>
  Response.json(body, { status, headers: { "x-supabase-api-version": "2024-01-01" } });

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://auth.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
  calls = [];
  globalThis.fetch = async (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    if (pathname.endsWith("/jwks.json")) return Response.json({ keys: [jwk] });
    calls.push(pathname);
    if (pathname === "/auth/v1/user") return userAnswer();
    // Signing out an account that is gone.
    return answer(403, { code: "user_not_found", message: "Gone" })();
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

const visit = (path: string, cookie = `${COOKIE}=${sessionCookie()}`) =>
  updateSession(new NextRequest(`http://site.test${path}`, { headers: { cookie } }));
const cleared = (res: Response) => res.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=;`) && /max-age=0/i.test(c));

for (const code of ["user_not_found", "session_not_found"]) {
  for (const path of ["/login", "/signup"]) {
    test(`${path} opens and clears the session when the answer is ${code}`, async () => {
      userAnswer = answer(403, { code, message: "Gone" });
      const res = await visit(path);
      assert.equal(res.headers.get("location"), null);
      assert.ok(cleared(res));
    });
  }
}

test("a real person who follows a link to /login goes home, still signed in", async () => {
  userAnswer = answer(200, { id: "person" });
  const res = await visit("/login");
  assert.equal(res.headers.get("location"), "http://site.test/");
  assert.deepEqual(res.headers.getSetCookie(), []);
});

const faults: [string, () => Response][] = [
  ["a server error", answer(500, { code: "unexpected_failure", message: "Database error" })],
  ["an outage", answer(503, { message: "Unavailable" })],
  ["a rate limit", answer(429, { code: "over_request_rate_limit", message: "Slow down" })],
  ["an unexplained refusal", answer(403, { message: "Forbidden" })],
  ["a lost connection", () => { throw new TypeError("fetch failed"); }],
];
for (const [name, fault] of faults) {
  test(`${name} never signs anyone out`, async () => {
    userAnswer = fault;
    const res = await visit("/login");
    assert.equal(res.headers.get("location"), "http://site.test/");
    assert.deepEqual(res.headers.getSetCookie(), []);
  });
}

test("ordinary pages don't ask the auth server", async () => {
  const res = await visit("/albums");
  assert.equal(res.headers.get("location"), null);
  assert.deepEqual(calls, []);
});

test("signed-out visitors still see /login, with no extra call", async () => {
  const res = await visit("/login", "");
  assert.equal(res.headers.get("location"), null);
  assert.deepEqual(calls, []);
});
