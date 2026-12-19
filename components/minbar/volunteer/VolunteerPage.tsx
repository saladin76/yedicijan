"use client";

import { type FormEvent, type ReactElement, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { track } from "@vercel/analytics";
import PageHero from "@/components/brand/PageHero";

/**
 * Volunteer application form. Posts to the existing `POST /api/messages` endpoint (the same one
 * the contact page uses) under the `VOLUNTEERING` subject, so applications reach the dashboard inbox.
 */

const TRACKS: ReadonlyArray<{ icon: string; title: string; text: string }> = [
  { icon: "translate", title: "track1Title", text: "track1Text" },
  { icon: "media", title: "track2Title", text: "track2Text" },
  { icon: "remote", title: "track3Title", text: "track3Text" },
  { icon: "remote", title: "track4Title", text: "track4Text" },
  { icon: "agent", title: "track5Title", text: "track5Text" },
];

const ICONS: Record<string, ReactElement> = {
  translate: (
    <>
      <path d="M4 5h9M8 3v2M6.5 8.5C7.5 11 10 13.5 13 14.5M11 8.5c-1 2.5-3.5 5-6.5 6" />
      <path d="m14 20 4-9 4 9M15.3 17h5.4" />
    </>
  ),
  media: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
      <path d="m10 8 4 2.5-4 2.5V8Z" />
    </>
  ),
  remote: (
    <>
      <rect x="2" y="4" width="14" height="10" rx="2" />
      <path d="M6 20h6M9 14v6" />
      <path d="M17 8h4a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-4" />
    </>
  ),
  agent: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5" />
      <path d="M12 4.5v-1M9 6l-1-1M15 6l1-1" />
    </>
  ),
};

const EMAIL_RE = /\S+@\S+\.\S+/;

const INPUT_CLASS = "h-11 w-full rounded-xl border bg-white px-4 text-sm";

export default function VolunteerPage() {
  const locale = useLocale();
  const t = useTranslations("volunteer");
  const tContact = useTranslations("ContactUs");

  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [trackIndex, setTrackIndex] = useState(0);
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const emailValid = EMAIL_RE.test(email);
  const nameMissing = !name.trim();
  const chosen = TRACKS[trackIndex] ?? TRACKS[0];
  const chosenTitle = t(chosen.title);

  const fail = () => setError(t("errorValidation"));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (nameMissing || !emailValid) {
      fail();
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      // The inbox has a phone field but none for country or track, so both lead the message body.
      const lines = [
        `${tContact("nameLabel")}: ${name.trim()}`,
        `${tContact("emailLabel")}: ${email.trim()}`,
        `${t("fieldLabel")}: ${chosenTitle}`,
        country.trim() ? `${t("countryLabel")}: ${country.trim()}` : null,
        bio.trim(),
      ].filter(Boolean);

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: "VOLUNTEERING",
          body: lines.join("\n"),
          locale,
          guestName: name.trim(),
          guestEmail: email.trim(),
          contactPhone: phone.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("send failed");
      setSubmitted(true);
      try {
        track("volunteer_application_sent", { source: "volunteer_page", locale });
      } catch {}
    } catch {
      // Nothing was delivered, so the form keeps what was typed.
      fail();
      try {
        track("volunteer_application_failed", { source: "volunteer_page", locale });
      } catch {}
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setName("");
    setCountry("");
    setEmail("");
    setPhone("");
    setTrackIndex(0);
    setBio("");
    setSubmitted(false);
    setError("");
  };

  return (
    <main className="min-h-screen bg-offwhite">
      <PageHero title={t("heroTitle")} subtitle={t("heroSubtitle")} />

      <section className="border-b border-line bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="mb-8 text-2xl font-black text-gray-900 sm:text-3xl">{t("fieldsTitle")}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {TRACKS.map((item) => (
              <div key={item.title} className="grid content-start gap-3 rounded-2xl border border-t-4 border-line border-t-gold bg-sand p-6">
                <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-gold/15 text-burgundy">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {ICONS[item.icon]}
                  </svg>
                </span>
                <b className="text-base leading-snug text-gray-900">{t(item.title)}</b>
                <span className="text-sm leading-relaxed text-gray-600">{t(item.text)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          {submitted ? (
            <div className="grid justify-items-center gap-4 rounded-2xl border border-line bg-white px-8 py-12 text-center shadow-sm">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-green-100 text-green-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              <h2 className="text-xl font-black text-gray-900">{t("receivedTitle")}</h2>
              <p className="max-w-md text-sm leading-relaxed text-gray-600">{t("receivedNote", { field: chosenTitle })}</p>
              <button
                type="button"
                onClick={reset}
                className="h-10 rounded-xl border border-line bg-white px-5 text-sm font-bold text-gray-900 hover:bg-sand"
              >
                {t("sendAnother")}
              </button>
            </div>
          ) : (
            <form
              onSubmit={onSubmit}
              noValidate
              className="grid gap-4 rounded-2xl border border-line border-t-4 border-t-gold bg-white p-6 shadow-sm sm:p-8"
            >
              <h2 className="text-xl font-black text-gray-900">{t("formTitle")}</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                  {tContact("nameLabel")}
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    aria-invalid={Boolean(error) && nameMissing}
                    className={`${INPUT_CLASS} ${Boolean(error) && nameMissing ? "border-red-500" : "border-line"}`}
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                  {t("countryLabel")}
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    autoComplete="country-name"
                    className={`${INPUT_CLASS} border-line`}
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                  {tContact("emailLabel")}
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
                  {tContact("phoneLabel")}
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    dir="ltr"
                    type="tel"
                    autoComplete="tel"
                    className={`${INPUT_CLASS} border-line`}
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                {t("fieldLabel")}
                {/* The value is the track's index, not its title, so a translation change cannot break the choice. */}
                <select
                  value={trackIndex}
                  onChange={(e) => setTrackIndex(Number(e.target.value))}
                  className={`${INPUT_CLASS} cursor-pointer border-line`}
                >
                  {TRACKS.map((item, index) => (
                    <option key={item.title} value={index}>
                      {t(item.title)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-xs font-bold text-gray-500">
                {t("bioLabel")}
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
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
