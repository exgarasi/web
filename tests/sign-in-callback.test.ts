import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveSignInCallbackURL } from "../src/lib/sign-in-callback";

const customerOrigin = "https://exgarasi.id";
const signInPage = readFileSync(new URL("../src/app/sign-in/page.tsx", import.meta.url), "utf8");

test("sign-in page uses the validated query callback for email and Google login", () => {
  assert.match(signInPage, /new URLSearchParams\(window\.location\.search\)\.get\("callbackURL"\)/);
  assert.match(signInPage, /resolveSignInCallbackURL\(/);
  assert.match(signInPage, /signIn\.email\(\{ email, password, callbackURL \}\)/);
  assert.match(signInPage, /signIn\.social\(\{ provider: "google", callbackURL:/);
});

test("uses safe Customer destinations after sign-in", () => {
  for (const destination of [
    "/cart",
    "/checkout",
    "/orders",
    "/orders/8a1a9b87-83b4-4c53-9a74-2aa61f56ce10",
    "/catalog/0dc80bc5-6d7d-4c5b-a0f3-16534bf934d4",
    "/catalog?category=diecast&q=car",
    "/account/addresses",
    "https://exgarasi.id/orders/order_123?tab=tracking",
  ]) {
    assert.equal(resolveSignInCallbackURL(destination, customerOrigin, "exgarasi.id"), new URL(destination, customerOrigin).pathname + new URL(destination, customerOrigin).search + new URL(destination, customerOrigin).hash);
  }
});

test("preserves host-specific defaults when the callback is absent", () => {
  assert.equal(resolveSignInCallbackURL(null, customerOrigin, "exgarasi.id"), "/account/dashboard");
  assert.equal(resolveSignInCallbackURL(null, "https://seller.exgarasi.id", "seller.exgarasi.id"), "/seller/dashboard");
  assert.equal(resolveSignInCallbackURL(null, "https://admin.exgarasi.id", "admin.exgarasi.id"), "/admin/dashboard");
});

test("rejects external, protocol-relative and malformed callbacks", () => {
  for (const destination of [
    "https://attacker.example/phish",
    "//attacker.example/phish",
    "javascript:alert(1)",
    " /cart",
    "\\\\attacker.example\\phish",
    "/api/auth/sign-out",
    "/sign-in?callbackURL=/sign-in",
    "/admin/dashboard",
    "/seller/dashboard",
    "/unknown/path",
    "x".repeat(2_049),
  ]) {
    assert.equal(resolveSignInCallbackURL(destination, customerOrigin, "exgarasi.id"), "/account/dashboard", destination);
  }
});

test("callback routes cannot cross seller and admin portal boundaries", () => {
  assert.equal(resolveSignInCallbackURL("/seller/orders", "https://seller.exgarasi.id", "seller.exgarasi.id"), "/seller/orders");
  assert.equal(resolveSignInCallbackURL("/admin/orders", "https://admin.exgarasi.id", "admin.exgarasi.id"), "/admin/orders");
  assert.equal(resolveSignInCallbackURL("/admin/orders", "https://seller.exgarasi.id", "seller.exgarasi.id"), "/seller/dashboard");
  assert.equal(resolveSignInCallbackURL("/seller/orders", "https://admin.exgarasi.id", "admin.exgarasi.id"), "/admin/dashboard");
});
