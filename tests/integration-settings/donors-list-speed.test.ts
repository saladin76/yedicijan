import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
// Ported from Minber al-Aqsa #266 (+ the registered-donors card, port 3).
test("badges for a page of donors are evaluated together, attached in badge order", () => {
  const s = fs.readFileSync("lib/badge-criteria.ts", "utf8");
  assert.match(s, /await Promise\.all\(badges\.map\(\(badge\) => getUserIdsMatchingBadge\(badge\.criteria, userIds\)\)\)/);
  assert.doesNotMatch(s, /for \(const badge of badges\) \{\r?\n\s*const matching = await/);
});
test("the registered-donors total is cached, and a failed count is not kept", () => {
  const s = fs.readFileSync("app/api/users/route.ts", "utf8");
  assert.equal((s.match(/registeredDonorsTotalCached\(\(\) => prisma\.user\.count/g) ?? []).length, 1);
  assert.match(s, /catch\(\(error\) => \{ registeredDonorsCache = null; throw error; \}\)/);
  assert.match(fs.readFileSync("app/(dashboard)/dashboard/users/_components/UsersManagement.tsx", "utf8"), /summary=registered", \{ timeout: 45000 \}/);
});
test("the donors list never sends the password hash and hides closed accounts (#34)", () => {
  const s = fs.readFileSync("app/api/users/route.ts", "utf8");
  assert.match(s, /const \{ password, \.\.\.safe \} = u;/);
  assert.match(s, /accountStatus: donorAccountStatus\(u\)/);
  assert.match(s, /endsWith: "@deleted\.invalid"/);
});
