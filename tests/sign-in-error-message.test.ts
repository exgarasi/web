import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getSignInErrorMessage } from "../src/lib/sign-in-error-message";

const signInPage = readFileSync(new URL("../src/app/sign-in/page.tsx", import.meta.url), "utf8");

test("invalid credentials always use a generic message that does not reveal account existence", () => {
  const idMessage = getSignInErrorMessage("INVALID_EMAIL_OR_PASSWORD", "id");
  const enMessage = getSignInErrorMessage("INVALID_EMAIL_OR_PASSWORD", "en");
  assert.match(idMessage, /Email atau kata sandi salah/);
  assert.match(enMessage, /Email or password is incorrect/);
  assert.doesNotMatch(idMessage, /akun tidak ditemukan|email tidak terdaftar/i);
  assert.doesNotMatch(enMessage, /account does not exist|email not found/i);
});

test("verification, origin, and session errors explain a safe next step in both languages", () => {
  assert.match(getSignInErrorMessage("EMAIL_NOT_VERIFIED", "id"), /belum terverifikasi/);
  assert.match(getSignInErrorMessage("EMAIL_NOT_VERIFIED", "en"), /not verified/);
  assert.match(getSignInErrorMessage("INVALID_ORIGIN", "id"), /Muat ulang/);
  assert.match(getSignInErrorMessage("INVALID_CALLBACK_URL", "en"), /Reload the page/);
  assert.match(getSignInErrorMessage("FAILED_TO_CREATE_SESSION", "id"), /Coba lagi/);
  assert.match(getSignInErrorMessage("FAILED_TO_GET_SESSION", "en"), /try again shortly/);
});

test("network and unknown errors use a generic retry message instead of backend details", () => {
  assert.match(getSignInErrorMessage(null, "id"), /Login gagal.*coba lagi/);
  assert.match(getSignInErrorMessage("UNRECOGNIZED_PRIVATE_ERROR", "en"), /Sign-in failed.*try again/);
  assert.doesNotMatch(getSignInErrorMessage("UNRECOGNIZED_PRIVATE_ERROR", "en"), /UNRECOGNIZED_PRIVATE_ERROR/);
});

test("the sign-in page uses mapped codes and announces errors accessibly", () => {
  assert.match(signInPage, /getSignInErrorMessage\(result\.error\.code, errorLocale\)/);
  assert.match(signInPage, /role="alert" aria-live="assertive"/);
  assert.doesNotMatch(signInPage, /result\.error\.message/);
});
