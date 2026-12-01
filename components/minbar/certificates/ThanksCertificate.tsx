import type { CSSProperties } from "react";
import { CERTIFICATE_GROUND, SHEET_COLORS as C, SHEET_FONT, SHEET_LOGO_PATH } from "./sheet-style";
import { artworkSrc, type ThanksCopy } from "@/lib/certificates/copy-defaults";

/**
 * The thank-you certificate sheet: Yedicihan's neutral layout (A4 landscape),
 * with the same data fields and sizes as Minber al-Aqsa's sheet so the
 * preview, the dashboard and the PDF engine all work unchanged.
 *
 * It takes no hooks: every string arrives as a prop, resolved by the caller
 * from the built-in text and the dashboard's overrides
 * (`lib/certificates/copy.ts`). It scales from its own width via container
 * query units, so one set of sizes serves the 1060px sheet, a scaled preview
 * and the A4 print.
 *
 * SEAL / SIGNATURE SLOT: `sealUrl` and `signatureUrl` are optional and empty
 * by default (dashboard → الشهادات → صور الختم والتوقيع). Until the owner
 * supplies them, the slot keeps its space and prints nothing.
 */

export interface ThanksCertificateProps {
  /** The name on the certificate. Empty renders a blank line to write on. */
  donorName: string;
  copy: ThanksCopy;
  /** `rtl` for Arabic, `ltr` otherwise. */
  dir: "rtl" | "ltr";
  /** Origin to prefix asset paths with when the sheet renders outside the site. */
  assetBase?: string;
  issuedDate?: string;
  serial?: string;
  /** Optional seal image (empty: nothing printed). */
  sealUrl?: string;
  /** Optional signature image (empty: nothing printed). */
  signatureUrl?: string;
}

const frame = (inset: string, style: string): CSSProperties => ({ position: "absolute", inset, border: style, pointerEvents: "none" });

export function ArtworkSlot({ sealUrl, signatureUrl, assetBase = "", size }: { sealUrl?: string; signatureUrl?: string; assetBase?: string; size: string }) {
  const seal = artworkSrc(sealUrl ?? "", assetBase);
  const signature = artworkSrc(signatureUrl ?? "", assetBase);
  return (
    // Optional seal/signature slot: empty until the owner supplies the images.
    <div data-slot="seal-signature" style={{ display: "flex", alignItems: "flex-end", gap: 10, minWidth: size, minHeight: `calc(${size} * .6)` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied artwork, sized in container units */}
      {seal ? <img src={seal} alt="" aria-hidden="true" style={{ width: size, height: "auto" }} /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied artwork, sized in container units */}
      {signature ? <img src={signature} alt="" aria-hidden="true" style={{ width: size, height: "auto" }} /> : null}
    </div>
  );
}

export default function ThanksCertificate({ donorName, copy, dir, assetBase = "", issuedDate, serial, sealUrl, signatureUrl }: ThanksCertificateProps) {
  return (
    <div
      className="cert-sheet"
      dir={dir}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 1060,
        margin: "0 auto",
        aspectRatio: "1.414/1",
        containerType: "inline-size",
        background: C.paper,
        boxShadow: "0 20px 50px rgba(31,42,55,.14)",
        overflow: "hidden",
        fontFamily: SHEET_FONT,
        lineHeight: 1.5,
        colorScheme: "light",
        color: C.ink,
      }}
    >
      <div aria-hidden="true" style={CERTIFICATE_GROUND} />
      <div aria-hidden="true" style={frame("3%", `2px solid ${C.accent}`)} />
      <div aria-hidden="true" style={frame("4.2%", `1px solid ${C.line}`)} />

      <div className="cert-body" style={{ position: "relative", height: "100%", padding: "6% 10% 6%", display: "grid", gridTemplateRows: "auto auto minmax(0,1fr) auto", textAlign: "center", boxSizing: "border-box" }}>
        <div style={{ display: "grid", justifyItems: "center", gap: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- sized as a share of the sheet, not in pixels */}
          <img src={`${assetBase}${SHEET_LOGO_PATH}`} alt={copy.orgName} style={{ width: "18%", maxWidth: 190, height: "auto" }} />
        </div>

        <div style={{ display: "grid", justifyItems: "center", gap: 6, padding: "2% 0 1%" }}>
          <h1 style={{ margin: 0, fontSize: "clamp(26px,4cqw,54px)", fontWeight: 700, letterSpacing: ".02em", color: C.accent, lineHeight: 1.25 }}>
            {copy.title}
          </h1>
          <span aria-hidden="true" style={{ width: "12%", height: 2, background: C.line }} />
        </div>

        <div className="cert-main" style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: "1cqw" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: 6, width: "100%" }}>
            <span style={{ fontSize: "clamp(11px,1.45cqw,19px)", fontWeight: 600, color: C.muted }}>{copy.nameLabel}</span>
            {/* The name line keeps its height when empty, so a certificate
                printed before the donor's name is known has a line to write on. */}
            <span style={{ display: "grid", placeItems: "center", width: "70%", minHeight: 44, padding: "4px 6px", borderBottom: `1px solid ${C.line}`, fontSize: donorName.length > 45 ? "clamp(14px,1.8cqw,24px)" : "clamp(18px,2.9cqw,40px)", fontWeight: 700, color: C.ink, overflowWrap: "anywhere" }}>
              {donorName}
            </span>
          </div>

          <p style={{ margin: 0, width: "86%", fontSize: copy.body.length > 700 ? "clamp(11px,1.05cqw,14px)" : "clamp(11px,1.3cqw,17px)", lineHeight: copy.body.length > 700 ? 1.6 : 1.85, color: C.ink, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{copy.body}</p>
          {copy.duaText ? <p style={{ margin: 0, width: "86%", fontSize: "clamp(11px,1.3cqw,17px)", lineHeight: 1.8, color: C.muted }}>{copy.duaText}</p> : null}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, paddingTop: "1.5%", alignSelf: "end" }}>
          <ArtworkSlot sealUrl={sealUrl} signatureUrl={signatureUrl} assetBase={assetBase} size="clamp(66px,8cqw,112px)" />
          <div style={{ display: "grid", justifyItems: "end", gap: 4, textAlign: "end" }}>
            {copy.motto ? <span style={{ fontSize: "clamp(12px,1.5cqw,20px)", fontWeight: 600, color: C.accent }}>{copy.motto}</span> : null}
            <span style={{ fontSize: "clamp(10px,1.2cqw,16px)", fontWeight: 700, color: C.ink }}>{copy.orgName}</span>
            {issuedDate && <span style={{ fontSize: "clamp(9px,1cqw,12px)", color: C.muted }}><bdi>{serial}</bdi> · {issuedDate}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
