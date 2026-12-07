import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const home = readFileSync(new URL("../src/app/home-content.tsx", import.meta.url), "utf8");

test("home sign-out reports returned and thrown failures accessibly", () => {
  assert.match(home, /if \(result\.error\) \{\s*setSignOutError\(true\);\s*return;/);
  assert.match(home, /catch \{\s*setSignOutError\(true\);\s*\}/);
  assert.match(home, /role="alert"[^>]*>\{t\.signOutError\}/);
  assert.match(home, /signOutError: "Tidak dapat keluar/);
  assert.match(home, /signOutError: "Unable to sign out/);
});

test("home sign-out disables both buttons while pending and prevents duplicate requests", () => {
  assert.match(home, /if \(signOutPending\) return;/);
  assert.equal((home.match(/disabled=\{signOutPending\}/g) ?? []).length, 2);
  assert.equal((home.match(/aria-busy=\{signOutPending\}/g) ?? []).length, 2);
  assert.match(home, /finally \{\s*setSignOutPending\(false\);\s*\}/);
  assert.match(home, /signOutPending \? t\.signingOut : "Logout"/);
});
