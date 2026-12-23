import assert from "node:assert/strict";
import test from "node:test";
import { invitePath, isInviteToken } from "./friend-invite";
import { safePath, withNext } from "./safe-path";

const token = "0123456789abcdef0123456789abcdef";

test("only a full token counts as an invite", () => {
  assert.equal(isInviteToken(token), true);
  for (const bad of ["", "abc", token.toUpperCase(), `${token}0`, `${token}\n`, null]) assert.equal(isInviteToken(bad), false);
});

test("an invite survives the trip through sign-up and sign-in", () => {
  const link = withNext("/signup", invitePath(token));
  assert.equal(safePath(new URL(link, "https://example.test").searchParams.get("redirect")), invitePath(token));
  assert.equal(withNext("/login?error=No", invitePath(token)), `/login?error=No&redirect=%2Finvite%2F${token}`);
  assert.equal(withNext("/login", "/"), "/login");
});

test("safePath never leaves the site", () => {
  assert.equal(safePath("/friends?a=1"), "/friends?a=1");
  for (const bad of ["//evil.test", "/\\evil.test", "https://evil.test", "friends", "", undefined, ["/friends"]]) assert.equal(safePath(bad), "/");
});
