import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMeasurementHost } from "../lib/tracking/measurement-host";
import { isPublicAnalyticsPath } from "../lib/tracking/private-path";

const clarity = readFileSync("components/MicrosoftClarity.tsx", "utf8").replace(/\r\n/g, "\n");

test("the recorder runs on the production site and nowhere else", () => {
  assert.equal(isMeasurementHost("yedicihan.org", "production"), true);
  assert.equal(isMeasurementHost("www.yedicihan.org", "production"), true);
  assert.equal(isMeasurementHost("YediCihan.org.", "production"), true, "case and trailing dot");
  assert.equal(isMeasurementHost("yedicihan.org", "development"), false, "not in development");
  assert.equal(isMeasurementHost("localhost", "production"), false);
  assert.equal(isMeasurementHost("staging.yedicihan.org", "production"), false);
  assert.equal(isMeasurementHost("yedicihan.org.evil.test", "production"), false, "no suffix match");
  // an operator may name the hosts explicitly
  assert.equal(isMeasurementHost("a.test", "production", "a.test, b.test"), true);
  assert.equal(isMeasurementHost("c.test", "production", "a.test, b.test"), false);
});

test("the pages that carry donor data are not public analytics paths", () => {
  for (const url of ["/dashboard", "/ar/dashboard/users/donors", "/ar/auth/signin", "/ar/profile",
                     "/ar/success/6b16841faa6ba6d5de82d63d", "/ar/donation-failed?donationId=abc",
                     "/api/donations", "/ar/cart", "/ar/%2563heckout"]) {
    assert.equal(isPublicAnalyticsPath(url), false, url);
  }
  for (const url of ["/ar", "/ar/campaigns", "/ar/zakat", "/ar/waqf?type=general",
                     "/ar/campaign/water-well?utm_source=meta"]) {
    assert.equal(isPublicAnalyticsPath(url), true, url);
  }
});

test("the loader checks the host, the path and the visitor's refusal before starting", () => {
  assert.ok(clarity.includes("isMeasurementHost(window.location.hostname)"));
  assert.ok(clarity.includes("isPublicAnalyticsPath(liveHref())"));
  assert.ok(clarity.includes("privacyAllowsRecorder()"));
  assert.ok(clarity.includes("globalPrivacyControl") && clarity.includes('navigator.doNotTrack === "1"'));
  assert.ok(/analytics_consent|tracking_consent/.test(clarity));
  // router state alone is never enough to start recording
  assert.ok(clarity.includes("recordingAllowedNow() && (!pathname || isPublicAnalyticsPath(pathname))"));
});

test("it stops on a private route instead of only skipping the first load", () => {
  assert.ok(clarity.includes('window.clarity?.("stop")'));
  assert.ok(clarity.includes("if (!allowed) { stopRecorder(); return; }"));
  // and resumes when the visit returns to a public page
  assert.ok(clarity.includes('window.clarity?.("start")'));
  // the checks that carry a change with no navigation
  for (const event of ["hashchange", "focus", "pageshow", "analytics-consent-changed", "visibilitychange"]) {
    assert.ok(clarity.includes(`"${event}"`), event);
  }
  // it reacts to client navigation, not just the first mount
  assert.ok(clarity.includes("}, [pathname]);"));
});

test("a recorder that fails never reaches the donor", () => {
  const init = clarity.slice(clarity.indexOf("Clarity.init(id)"));
  assert.ok(init.includes("} catch {"));
  assert.ok(clarity.includes("try { window.clarity?.(\"stop\"); } catch"));
});

test("the root document's recorder never opts pages out of static rendering", () => {
  // useSearchParams() here makes every prerendered page bail out of static generation and the
  // production build fails on /auth/error and /dashboard/ads. usePathname() is safe.
  assert.ok(!/useSearchParams\s*\(/.test(clarity), "not called");
  assert.ok(!/import[^;]*useSearchParams/.test(clarity), "not imported");
  assert.ok(clarity.includes("usePathname"));
  const root = readFileSync("components/root/RootDocument.tsx", "utf8");
  assert.ok(root.includes("<MicrosoftClarity />"), "still mounted at the root");
});
