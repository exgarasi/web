import assert from "node:assert/strict";
import test from "node:test";
import { isValidOptionalPhone } from "../src/lib/phone-validation";

test("accepts an empty optional phone number", () => {
  assert.equal(isValidOptionalPhone(""), true);
});

test("accepts Indonesian phone numbers with a leading plus and spaces", () => {
  assert.equal(isValidOptionalPhone("+62 812-3456-7890"), true);
});

test("rejects malformed and overlong phone numbers", () => {
  assert.equal(isValidOptionalPhone("abc1234567"), false);
  assert.equal(isValidOptionalPhone("+62 812 3456 7890 1234567890123"), false);
});
