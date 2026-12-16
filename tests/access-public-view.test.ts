// Public read rules: drafts stay hidden, comment emails and internal ids are stripped,
// and donor matching sends only the keys the public pixel needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isPostVisible,
  postVisibilityWhere,
  publicAdvancedMatching,
  toPublicComment,
} from "../lib/access/public-view";

test("anonymous post lists are filtered to published rows", () => {
  assert.deepEqual(postVisibilityWhere(undefined, false), { published: true });
  const search = { OR: [{ title: { contains: "x" } }] };
  assert.deepEqual(postVisibilityWhere(search as never, false), {
    AND: [{ published: true }, search],
  });
});

test("users who can see drafts get the unfiltered query", () => {
  assert.deepEqual(postVisibilityWhere(undefined, true), {});
  const search = { OR: [{ title: { contains: "x" } }] };
  assert.equal(postVisibilityWhere(search as never, true), search as never);
});

test("single post visibility: drafts hidden from anonymous callers", () => {
  assert.equal(isPostVisible({ published: true }, false), true);
  assert.equal(isPostVisible({ published: false }, false), false);
  assert.equal(isPostVisible({ published: false }, true), true);
});

test("toPublicComment strips email and internal userId, keeps display fields", () => {
  const input = {
    id: "c1",
    text: "hello",
    userId: "u1",
    campaignId: "camp",
    user: { name: "Sara", image: "img.png", email: "sara@example.com" },
  };
  const out = toPublicComment(input, null);
  assert.deepEqual(out.user, { name: "Sara", image: "img.png" });
  assert.equal(out.text, "hello");
  assert.equal("userId" in out, false);
  assert.equal(JSON.stringify(out).includes("sara@example.com"), false);
  // input is not mutated
  assert.equal(input.user.email, "sara@example.com");
});

test("toPublicComment marks only the viewer's own comments", () => {
  const c = { id: "c1", userId: "u1", user: { name: "A", email: "a@x.com" } };
  assert.equal(toPublicComment(c, "u1").isOwn, true);
  assert.equal(toPublicComment(c, "u2").isOwn, false);
  assert.equal(toPublicComment(c, null).isOwn, false);
  assert.equal(toPublicComment(c, undefined).isOwn, false);
});

test("toPublicComment tolerates a missing user", () => {
  const out = toPublicComment({ id: "c2", userId: "u1", user: null }, "u1");
  assert.equal(out.user, null);
  assert.equal(out.isOwn, true);
});

test("donation matching drops phone, DOB and external_id", () => {
  const out = publicAdvancedMatching({
    em: "h-email",
    ph: "h-phone",
    fn: "h-first",
    ln: "h-last",
    db: "h-dob",
    external_id: "donor-1",
    ct: "cairo",
    country: "eg",
  });
  assert.deepEqual(out, { em: "h-email", fn: "h-first", ln: "h-last", ct: "cairo", country: "eg" });
});

test("donation matching returns undefined when nothing public is left", () => {
  assert.equal(publicAdvancedMatching({ ph: "x", db: "y", external_id: "z" }), undefined);
  assert.equal(publicAdvancedMatching({}), undefined);
});
