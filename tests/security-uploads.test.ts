// Upload validation: images are checked by their first bytes (SVG refused), and archive uploads need
// both an allowed extension and an allowed MIME type that belongs to that extension, plus matching content.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_IMAGE_MIME,
  sniffImageMime,
  validateImageFile,
  validateImageUpload,
} from "../lib/uploads/image-file-rules";
import { archiveContentMatches, isAllowedArchiveFile } from "../lib/archive/uploaded-files";

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (value: string) => new TextEncoder().encode(value);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d);
const GIF = text("GIF89a\x01\x00\x01\x00");
const WEBP = new Uint8Array([...text("RIFF"), 0x24, 0, 0, 0, ...text("WEBP"), ...text("VP8 ")]);
const AVIF = new Uint8Array([0, 0, 0, 0x1c, ...text("ftyp"), ...text("avif"), 0, 0, 0, 0]);
const SVG = text('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = text("<!doctype html><html><script>alert(1)</script>");

test("magic bytes identify each allowed raster format", () => {
  assert.equal(sniffImageMime(JPEG), "image/jpeg");
  assert.equal(sniffImageMime(PNG), "image/png");
  assert.equal(sniffImageMime(GIF), "image/gif");
  assert.equal(sniffImageMime(WEBP), "image/webp");
  assert.equal(sniffImageMime(AVIF), "image/avif");
});

test("SVG and HTML are never identified as images, and SVG is not an allowed MIME any more", () => {
  assert.equal(sniffImageMime(SVG), null);
  assert.equal(sniffImageMime(HTML), null);
  assert.equal(sniffImageMime(new Uint8Array(0)), null);
  assert.equal((ALLOWED_IMAGE_MIME as readonly string[]).includes("image/svg+xml"), false);
  assert.notEqual(validateImageFile({ type: "image/svg+xml", size: 120 }), null);
});

test("server check accepts a real image whose declared type matches its bytes", async () => {
  assert.equal(await validateImageUpload(new Blob([PNG], { type: "image/png" })), null);
  assert.equal(await validateImageUpload(new Blob([JPEG], { type: "image/jpeg" })), null);
});

test("server check rejects a spoofed type (SVG or HTML declared as PNG, PNG declared as JPEG)", async () => {
  assert.notEqual(await validateImageUpload(new Blob([SVG], { type: "image/png" })), null);
  assert.notEqual(await validateImageUpload(new Blob([HTML], { type: "image/jpeg" })), null);
  assert.notEqual(await validateImageUpload(new Blob([PNG], { type: "image/jpeg" })), null);
  assert.notEqual(await validateImageUpload(new Blob([SVG], { type: "image/svg+xml" })), null);
});

test("archive uploads need an allowed extension AND an allowed MIME (AND, not OR)", () => {
  assert.equal(isAllowedArchiveFile("pdf", "application/pdf"), true);
  assert.equal(isAllowedArchiveFile("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), true);
  assert.equal(isAllowedArchiveFile("pdf", "application/octet-stream"), true);
  assert.equal(isAllowedArchiveFile("exe", "application/pdf"), false, "allowed MIME must not rescue a disallowed extension");
  assert.equal(isAllowedArchiveFile("pdf", "image/png"), false, "allowed extension must not rescue a disallowed MIME");
  assert.equal(isAllowedArchiveFile("pdf", "application/vnd.ms-excel"), false, "MIME must belong to the extension");
  assert.equal(isAllowedArchiveFile("pdf", ""), false);
});

test("archive content must carry the signature of its extension", () => {
  assert.equal(archiveContentMatches("pdf", text("%PDF-1.7\n")), true);
  assert.equal(archiveContentMatches("pdf", SVG), false);
  assert.equal(archiveContentMatches("xlsx", text("PK\u0003\u0004rest")), true);
  assert.equal(archiveContentMatches("xlsx", text("%PDF-1.7")), false);
  assert.equal(archiveContentMatches("xls", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)), true);
  assert.equal(archiveContentMatches("xls", HTML), false);
  assert.equal(archiveContentMatches("exe", PNG), false);
});
