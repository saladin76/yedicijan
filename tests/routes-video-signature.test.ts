import test from "node:test";
import assert from "node:assert/strict";
import {
  buildVideoSignatureParams,
  buildVideoSignatureResponse,
  readCloudinaryUploadConfig,
  VIDEO_UPLOAD_FOLDER,
} from "../lib/uploads/video-signature";

test("reads Cloudinary config only when all three values are present", () => {
  assert.equal(readCloudinaryUploadConfig({}), null);
  assert.equal(readCloudinaryUploadConfig({ CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_KEY: "k" }), null);
  assert.equal(readCloudinaryUploadConfig({ CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: " " }), null);
  assert.deepEqual(
    readCloudinaryUploadConfig({ CLOUDINARY_CLOUD_NAME: " c ", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" }),
    { cloudName: "c", apiKey: "k", apiSecret: "s" },
  );
});

test("signed params contain only folder and timestamp", () => {
  assert.deepEqual(buildVideoSignatureParams(1700000000), { folder: VIDEO_UPLOAD_FOLDER, timestamp: 1700000000 });
});

test("signature response carries what the browser needs and never the API secret", () => {
  const config = { cloudName: "demo", apiKey: "public-key", apiSecret: "TOP-SECRET-VALUE" };
  let signedWith: Record<string, string | number> | null = null;
  const response = buildVideoSignatureResponse(config, 1700000000, (params) => {
    signedWith = params;
    return "abc123";
  });

  assert.deepEqual(signedWith, { folder: VIDEO_UPLOAD_FOLDER, timestamp: 1700000000 });
  assert.deepEqual(response, {
    uploadUrl: "https://api.cloudinary.com/v1_1/demo/video/upload",
    apiKey: "public-key",
    timestamp: 1700000000,
    signature: "abc123",
    folder: VIDEO_UPLOAD_FOLDER,
  });
  assert.equal(JSON.stringify(response).includes("TOP-SECRET-VALUE"), false);
});

test("cloud name is URL-encoded in the upload URL", () => {
  const response = buildVideoSignatureResponse({ cloudName: "a/b", apiKey: "k", apiSecret: "s" }, 1, () => "x");
  assert.equal(response.uploadUrl, "https://api.cloudinary.com/v1_1/a%2Fb/video/upload");
});
