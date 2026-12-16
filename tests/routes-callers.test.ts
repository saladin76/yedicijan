import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const callers = [
  "components/dashboard/content-editor/ProjectVideoLibrary.tsx",
  "app/(dashboard)/dashboard/_components/ProjectLocaleSlugEditor.tsx",
  "app/(dashboard)/dashboard/_components/ProjectEditorSectionsEnhancer.tsx",
  "app/(dashboard)/dashboard/campaigns/_components/UpdateMediaFields.tsx",
];
const routeFiles: Record<string, string> = {
  "/api/videos/admin": "app/api/videos/admin/route.ts",
  "/api/campaigns/${projectId}/locale-links": "app/api/campaigns/[id]/locale-links/route.ts",
  "/api/upload/video-signature": "app/api/upload/video-signature/route.ts",
};

test("every frontend call to the three new endpoints has a route file", () => {
  const source = callers.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
  for (const [endpoint, routeFile] of Object.entries(routeFiles)) {
    const escaped = endpoint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = endpoint.includes("${projectId}") ? new RegExp(escaped.replace("\\$\\{projectId\\}", "\\$\\{[^}]+\\}")) : new RegExp(escaped);
    assert.ok(pattern.test(source), `no caller uses ${endpoint}`);
    assert.ok(fs.existsSync(path.join(root, routeFile)), `missing route file ${routeFile}`);
  }
});

test("callers pass the expected query string and locale-links path", () => {
  const source = callers.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
  assert.equal(/\/api\/videos\/admin\?campaignId/.test(source), true);
  assert.equal(/\/locale-links`/.test(source), true);
});
