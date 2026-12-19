"use client";

import { type FormEvent, type ReactElement, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { track } from "@vercel/analytics";
import PageHero from "@/components/brand/PageHero";

/**
 * Partnership enquiry form. Posts to the existing `POST /api/messages` endpoint under the
 * `PARTNERSHIP` subject, which routes it to the same dashboard inbox the contact page uses.
 */

const TRACKS: ReadonlyArray<{ icon: string; title: string; text: string }> = [
  { icon: "company", title: "trackCompanyTitle", text: "trackCompanyText" },
  { icon: "organization", title: "trackOrgTitle", text: "trackOrgText" },
  { icon: "donor", title: "trackDonorTitle", text: "trackDonorText" },
];

const ICONS: Record<string, ReactElement> = {
  company: (
    <>
      <rect x="4" y="9" width="7" height="12" />
      <rect x="13" y="4" width="7" height="17" />
      <path d="M7 13h1M7 17h1M16 8h1M16 12h1M16 16h1" />
    </>
  ),
  organization: (
    <>
      <circle cx="7" cy="8" r="2.6" />
      <circle cx="17" cy="8" r="2.6" />
      <path d="M2.5 20c.6-3 2.3-4.7 4.5-4.7s3.9 1.7 4.5 4.7M12.5 20c.6-3 2.3-4.7 4.5-4.7s3.9 1.7 4.5 4.7" />
    </>
  ),
  donor: <path d="M12 21s-7.5-4.7-7.5-10A4.5 4.5 0 0 1 12 8a4.5 4.5 0 0 1 7.5 3c0 5.3-7.5 10-7.5 10Z" />,
};

const EMAIL_RE = /\S+@\S+\.\S+/;

const INPUT_CLASS = "h-11 w-full rounded-xl border bg-white px-4 text-sm";

export default function PartnerPage() {
  const locale = useLocale();
  const t = useTranslations("partner");

  const [org, setOrg] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const emailValid = EMAIL_RE.test(email);
  const orgMissing = !org.trim();

  const fail = () => setError(t("errorValidation"));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (orgMissing || !emailValid) {
      fail();
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: "PARTNERSHIP",
          // The inbox needs a body, so a blank message falls back to the form's title rather than invented text.
          body: [org.trim(), email.trim(), message.trim() || t("formTitle")].join("\n"),
          locale,
          guestName: org.trim(),
          guestEmail: email.trim(),
        }),
      });
      if (!res.ok) throw new Error("send failed");
      setSent(true);
      try {
        track("partner_lead_sent", { source: "partner_page", locale });
      } catch {}
    } catch {
      // Nothing was delivered, so the form keeps what was typed.
      fail();
      try {
        track("partner_lead_failed", { source: "partner_page", locale });
      } catch {}
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setOrg("");
    setEmail("");
    setMessage("");
    setSent(false);
    setError("");
  };

  return (
    <main className="min-h-screen bg-offwhite">
      <PageHero eyebrow={t("eyebrow")} title={t("heroTitle")} subtitle={t("metaDescription")} />

      <section className="border-b border-line bg-white py-14">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6">
          <h2 className="text-2xl font-black text-gray-900 sm:text-3xl">{t("tracksTitle")}</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {TRACKS.map((item) => (
              <div key={item.title} className="grid content-start gap-3 rounded-2xl border border-line bg-sand p-6">
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-lg bg-gold/15 text-burgundy">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {ICONS[item.icon]}
                  </svg>
                </span>
                <b className="text-base text-gray-900">{t(item.title)}</b>
                <span className="text-sm leading-relaxed text-gray-600">{t(item.text)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          {sent ? (
            <div className="grid justify-items-center gap-4 rounded-2xl border border-line bg-white px-8 py-12 text-center shadow-sm">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-green-100 text-green-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              <h2 className="text-xl font-black text-gray-900">{t("sentTitle")}</h2>
              <p className="max-w-md text-sm leading-relaxed text-gray-600">{t("sentText")}</p>
              <button
                type="button"
                onClick={reset}
                className="h-10 rounded-xl border border-line bg-white px-5 text-sm font-bold text-gray-900 hover:bg-sand"
              >
                {t("sendAnother")}
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="grid gap-4 rounded-2xl border border-line border-t-4 border-t-gold bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-xl font-black text-gray-900">{t("formTitle")}</h2>

              <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                {t("fieldOrg")}
                <input
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  autoComplete="organization"
                  aria-invalid={Boolean(error) && orgMissing}
                  className={`${INPUT_CLASS} ${Boolean(error) && orgMissing ? "border-red-500" : "border-line"}`}
                />
              </label>

              <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                {t("fieldEmail")}
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  aria-invalid={Boolean(error) && !emailValid}
                  className={`${INPUT_CLASS} ${Boolean(error) && !emailValid ? "border-red-500" : "border-line"}`}
                />
              </label>

              <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                {t("fieldMessage")}
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  className="w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-sm"
                />
              </label>

              {error ? (
                <span role="alert" className="text-sm font-bold text-red-600">
                  {error}
                </span>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="h-12 w-fit rounded-full bg-burgundy px-7 text-sm font-black text-white hover:bg-burgundyDark disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? t("submitLabelSending") : t("submitLabel")}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
