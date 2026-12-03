import assert from "node:assert/strict";
import test from "node:test";
import { resolveAuthHostConfig } from "../src/lib/auth-host-config";

test("production trusts only the four official portal hostnames", () => {
  const config = resolveAuthHostConfig("production", "attacker.example");
  assert.deepEqual(config.allowedHosts, [
    "exgarasi.id",
    "www.exgarasi.id",
    "seller.exgarasi.id",
    "admin.exgarasi.id",
  ]);
  assert.deepEqual(config.trustedOrigins, [
    "https://exgarasi.id",
    "https://www.exgarasi.id",
    "https://seller.exgarasi.id",
    "https://admin.exgarasi.id",
  ]);
  assert.equal(config.protocol, "https");
});

test("preview trusts only explicitly configured exact preview hostnames", () => {
  const config = resolveAuthHostConfig(
    "preview",
    "exgarasi-preview.example.workers.dev, seller-preview.example.workers.dev",
  );
  assert.deepEqual(config.allowedHosts, [
    "exgarasi-preview.example.workers.dev",
    "seller-preview.example.workers.dev",
  ]);
  assert.deepEqual(config.trustedOrigins, [
    "https://exgarasi-preview.example.workers.dev",
    "https://seller-preview.example.workers.dev",
  ]);
  assert.equal(config.protocol, "https");
});

test("preview fails closed when no explicit hosts are configured", () => {
  assert.throws(() => resolveAuthHostConfig("preview"), /at least one exact hostname/);
});

test("preview rejects wildcard host patterns and URL values", () => {
  assert.throws(() => resolveAuthHostConfig("preview", "*.workers.dev"), /exact hostnames/);
  assert.throws(() => resolveAuthHostConfig("preview", "https://preview.example.workers.dev"), /hostnames only/);
});

test("preview cannot trust Production portal hosts", () => {
  assert.throws(() => resolveAuthHostConfig("preview", "exgarasi.id"), /must not trust a Production/);
});

test("development uses only loopback hosts and HTTP origins", () => {
  const config = resolveAuthHostConfig("development");
  assert.deepEqual(config.allowedHosts, ["localhost", "127.0.0.1"]);
  assert.equal(config.protocol, "http");
});
