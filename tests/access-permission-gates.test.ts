// OR-gate semantics for admin routes: one of the listed permissions is enough.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Session } from "next-auth";
import {
  MEDIA_EDITOR_PERMISSION_KEYS,
  requireAnyDashboardPermission,
  userHasAnyDashboardPermission,
} from "../lib/dashboard/any-permission";

const staff = (dashboardPermissions: string[]) => ({
  role: "STAFF",
  dashboardPermissions,
});
const sessionFor = (user: unknown) => ({ user }) as unknown as Session;

test("a single matching permission is enough (OR, not AND)", () => {
  const adsOnly = staff(["ads"]);
  assert.equal(userHasAnyDashboardPermission(adsOnly, ["pixels", "ads"]), true);
  assert.equal(userHasAnyDashboardPermission(staff(["pixels"]), ["pixels", "ads"]), true);
  assert.equal(
    userHasAnyDashboardPermission(staff(["platformConnections"]), ["platformConnections", "pixels"]),
    true
  );
});

test("a user with none of the listed permissions is refused", () => {
  assert.equal(userHasAnyDashboardPermission(staff(["messages"]), ["pixels", "ads"]), false);
  assert.equal(userHasAnyDashboardPermission(undefined, ["pixels", "ads"]), false);
  assert.equal(userHasAnyDashboardPermission({ role: "DONOR" }, ["pixels", "ads"]), false);
});

test("admins pass any gate", () => {
  assert.equal(userHasAnyDashboardPermission({ role: "ADMIN" }, ["pixels", "ads"]), true);
});

test("requireAnyDashboardPermission: 401 without session, 403 without a matching key, null when allowed", () => {
  const keys = ["platformConnections", "ads"] as const;
  assert.equal(requireAnyDashboardPermission(null, [...keys])?.status, 401);
  assert.equal(
    requireAnyDashboardPermission(sessionFor(staff(["messages"])), [...keys])?.status,
    403
  );
  assert.equal(requireAnyDashboardPermission(sessionFor(staff(["ads"])), [...keys]), null);
  assert.equal(
    requireAnyDashboardPermission(sessionFor({ role: "ADMIN" }), [...keys]),
    null
  );
});

test("media upload/delete: plain signed-in users are refused, section editors allowed", () => {
  const gate = (user: unknown) =>
    requireAnyDashboardPermission(sessionFor(user), MEDIA_EDITOR_PERMISSION_KEYS);
  assert.equal(gate({ role: "DONOR", dashboardPermissions: [] })?.status, 403);
  assert.equal(gate(staff(["messages"]))?.status, 403);
  assert.equal(gate(staff(["blog"])), null);
  assert.equal(gate(staff(["campaigns"])), null);
  assert.equal(gate({ role: "ADMIN" }), null);
});
