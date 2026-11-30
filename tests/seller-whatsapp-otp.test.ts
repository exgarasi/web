import test from "node:test";
import assert from "node:assert/strict";
import { isValidWhatsAppOtp, maskWhatsAppPhone } from "../src/lib/seller-whatsapp-otp";

test("accepts exactly six numeric OTP digits", () => {
  assert.equal(isValidWhatsAppOtp("123456"), true);
  assert.equal(isValidWhatsAppOtp("000001"), true);
  assert.equal(isValidWhatsAppOtp("12345"), false);
  assert.equal(isValidWhatsAppOtp("1234567"), false);
  assert.equal(isValidWhatsAppOtp("12a456"), false);
  assert.equal(isValidWhatsAppOtp(123456), false);
});

test("masks an Indonesian WhatsApp number without exposing the full number", () => {
  assert.equal(maskWhatsAppPhone("+628123456789"), "+6281••••789");
});

test("leaves unexpected phone formats unchanged instead of fabricating a mask", () => {
  assert.equal(maskWhatsAppPhone("+14155550123"), "+14155550123");
});
