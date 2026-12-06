import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../src/components/admin-workspace-nav.tsx", import.meta.url), "utf8");

test("Admin navigation wraps on desktop and remains keyboard-scrollable on narrow screens", () => {
  assert.match(source, /role="group"\s+tabIndex=\{0\}/);
  assert.match(source, /aria-label=\{id \? "Tautan navigasi Admin[\s\S]*?" : "Admin navigation links[\s\S]*?"\}/);
  assert.match(source, /flex-nowrap[^"]*overflow-x-auto[^"]*lg:flex-wrap[^"]*lg:overflow-x-visible/);
  assert.match(source, /focus-visible:scroll-mx-2/);
  assert.match(source, /focus-visible:outline-2/);
});
