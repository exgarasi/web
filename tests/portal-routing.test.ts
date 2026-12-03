import assert from "node:assert/strict";
import test from "node:test";
import { resolvePortalRoute } from "../src/lib/portal-routing";

test("customer portal redirects seller and admin workspaces to their own hosts", () => {
  assert.deepEqual(
    resolvePortalRoute("exgarasi.id", "/seller/dashboard", "?tab=orders"),
    { kind: "redirect", hostname: "seller.exgarasi.id", pathname: "/seller/dashboard", search: "?tab=orders" },
  );
  assert.deepEqual(
    resolvePortalRoute("exgarasi.id", "/admin/catalog"),
    { kind: "redirect", hostname: "admin.exgarasi.id", pathname: "/admin/catalog", search: "" },
  );
});

test("seller and admin roots rewrite to their respective dashboards", () => {
  assert.deepEqual(
    resolvePortalRoute("seller.exgarasi.id", "/"),
    { kind: "rewrite", pathname: "/seller/dashboard" },
  );
  assert.deepEqual(
    resolvePortalRoute("admin.exgarasi.id", "/"),
    { kind: "rewrite", pathname: "/admin/dashboard" },
  );
});

test("portal cross-navigation redirects to the matching portal", () => {
  assert.deepEqual(
    resolvePortalRoute("seller.exgarasi.id", "/admin/dashboard"),
    { kind: "redirect", hostname: "admin.exgarasi.id", pathname: "/admin/dashboard", search: "" },
  );
  assert.deepEqual(
    resolvePortalRoute("admin.exgarasi.id", "/seller/orders"),
    { kind: "redirect", hostname: "seller.exgarasi.id", pathname: "/seller/orders", search: "" },
  );
});

test("shared auth/API routes and static assets remain available on each portal", () => {
  assert.deepEqual(resolvePortalRoute("seller.exgarasi.id", "/api/auth/sign-in/email"), { kind: "next" });
  assert.deepEqual(resolvePortalRoute("admin.exgarasi.id", "/sign-in"), { kind: "next" });
  assert.deepEqual(resolvePortalRoute("seller.exgarasi.id", "/brand/logo.svg"), { kind: "next" });
});

test("www canonicalizes to the customer apex and unknown hosts are untouched", () => {
  assert.deepEqual(
    resolvePortalRoute("www.exgarasi.id", "/catalog", "?q=diecast"),
    { kind: "redirect", hostname: "exgarasi.id", pathname: "/catalog", search: "?q=diecast" },
  );
  assert.deepEqual(resolvePortalRoute("preview.example.workers.dev", "/"), { kind: "next" });
});
