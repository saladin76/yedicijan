// resolve-url guard: https only, allowlisted hosts, no private or reserved addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hostResolvesToPublicAddress,
  isAllowedResolveHost,
  isPrivateOrReservedAddress,
  parseResolveTarget,
} from "../lib/access/resolve-url-guard";

test("only https URLs on allowlisted hosts are accepted", () => {
  assert.equal(parseResolveTarget("https://www.facebook.com/share/v/abc/")?.hostname, "www.facebook.com");
  assert.ok(parseResolveTarget("https://facebook.com/share/abc"));
  assert.equal(parseResolveTarget("http://www.facebook.com/share/abc"), null);
  assert.equal(parseResolveTarget("https://evil.example.com/share/abc"), null);
  assert.equal(parseResolveTarget("https://facebook.com.evil.example/share/abc"), null);
  assert.equal(parseResolveTarget("https://user:pw@www.facebook.com/share/abc"), null);
  assert.equal(parseResolveTarget("https://www.facebook.com:8443/share/abc"), null);
  assert.equal(parseResolveTarget("file:///etc/passwd"), null);
  assert.equal(parseResolveTarget("not a url"), null);
});

test("hosts outside the allowlist are rejected, including internal names", () => {
  assert.equal(isAllowedResolveHost("WWW.FACEBOOK.COM"), true);
  assert.equal(isAllowedResolveHost("localhost"), false);
  assert.equal(isAllowedResolveHost("169.254.169.254"), false);
  assert.equal(isAllowedResolveHost("metadata.google.internal"), false);
});

test("loopback, private, link-local, CGNAT and reserved IPv4 are blocked", () => {
  for (const ip of [
    "0.0.0.0",
    "10.1.2.3",
    "127.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "999.1.1.1",
  ]) {
    assert.equal(isPrivateOrReservedAddress(ip), true, ip);
  }
});

test("public IPv4 addresses are allowed", () => {
  for (const ip of ["8.8.8.8", "172.32.0.1", "157.240.0.1", "100.63.255.255"]) {
    assert.equal(isPrivateOrReservedAddress(ip), false, ip);
  }
});

test("loopback, link-local, unique-local and mapped IPv6 are blocked", () => {
  for (const ip of ["::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.5"]) {
    assert.equal(isPrivateOrReservedAddress(ip), true, ip);
  }
});

test("public IPv6 and mapped public IPv4 are allowed", () => {
  for (const ip of ["2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isPrivateOrReservedAddress(ip), false, ip);
  }
});

test("non-IP strings are treated as unsafe", () => {
  assert.equal(isPrivateOrReservedAddress("not-an-ip"), true);
});

test("hostname resolution: literal private IPs and loopback names fail the check", async () => {
  assert.equal(await hostResolvesToPublicAddress("127.0.0.1"), false);
  assert.equal(await hostResolvesToPublicAddress("10.0.0.1"), false);
  assert.equal(await hostResolvesToPublicAddress("::1"), false);
  assert.equal(await hostResolvesToPublicAddress("8.8.8.8"), true);
});
