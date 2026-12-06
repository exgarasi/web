import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const globals = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const logoComponent = readFileSync(new URL("../src/components/brand-logo.tsx", import.meta.url), "utf8");

test("official light and dark EXGARASI wordmarks are checked in as PNG assets", () => {
  for (const file of ["public/brand/exgarasi-wordmark-light.png", "public/brand/exgarasi-wordmark-dark.png"]) {
    const path = new URL(file, root);
    assert.ok(existsSync(path), `Missing official wordmark asset: ${file}`);
    assert.ok(statSync(path).size > 1000, `Wordmark asset looks incomplete: ${file}`);
    assert.deepEqual([...readFileSync(path).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  }
});

test("approved palette and logo variants are exposed through shared brand tokens", () => {
  assert.ok(globals.includes("--brand-primary: #001424"));
  assert.ok(globals.includes("--brand: #008EFF"));
  assert.ok(globals.includes("--brand-soft: #D7EDFF"));
  assert.ok(logoComponent.includes('light: "/brand/exgarasi-wordmark-light.png"'));
  assert.ok(logoComponent.includes('dark: "/brand/exgarasi-wordmark-dark.png"'));
  assert.match(logoComponent, /object-cover object-center/);
});

test("shared Customer, Seller, and Admin chrome uses the official wordmark component", () => {
  for (const file of ["src/app/home-content.tsx", "src/app/sign-in/page.tsx", "src/components/account-header.tsx", "src/components/workspace-footer.tsx"]) {
    const source = readFileSync(new URL(file, root), "utf8");
    assert.match(source, /BrandLogo/);
  }
});
