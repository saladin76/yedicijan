import type { CSSProperties } from "react";
import { CERTIFICATE_GROUND, SHEET_COLORS as C, SHEET_FONT, SHEET_LOGO_PATH } from "./sheet-style";
import { ArtworkSlot, type ThanksCertificateProps } from "./ThanksCertificate";

/**
 * The thank-you certificate, portrait (A4). The alternate layout: the
 * landscape sheet is the one issued to donors and e-mailed; this one is
 * offered inside the dashboard only (`?layout=portrait`). Same props, same
 * wording, Yedicihan's neutral design.
 */

const frame = (inset: string, style: string): CSSProperties => ({ position: "absolute", inset, border: style, pointerEvents: "none" });

export default function ThanksCertificatePortrait({ donorName, copy, dir, assetBase = "", issuedDate, serial, sealUrl, signatureUrl }: ThanksCertificateProps) {
  return (
    <div
      className="cert-sheet cert-sheet-portrait"
      dir={dir}
      style={{ position: "relative", width: "100%", maxWidth: 760, margin: "0 auto", aspectRatio: "1/1.414", containerType: "inline-size", background: C.paper, boxShadow: "0 20px 50px rgba(31,42,55,.14)", overflow: "hidden", fontFamily: SHEET_FONT, lineHeight: 1.5, colorScheme: "light", color: C.ink }}
    >
      <div aria-hidden="true" style={CERTIFICATE_GROUND} />
      <div aria-hidden="true" style={frame("3%", `2px solid ${C.accent}`)} />
      <div aria-hidden="true" style={frame("4.2%", `1px solid ${C.line}`)} />

      <div style={{ position: "relative", height: "100%", padding: "11% 11% 9%", display: "grid", gridTemplateRows: "auto auto 1fr auto", textAlign: "center", boxSizing: "border-box" }}>
        <div style={{ display: "grid", justifyItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- letterhead */}
          <img src={`${assetBase}${SHEET_LOGO_PATH}`} alt={copy.orgName} style={{ width: "32%", maxWidth: 200, height: "auto" }} />
        </div>

        <div style={{ display: "grid", justifyItems: "center", gap: 12, paddingTop: "6%" }}>
          <h1 style={{ margin: 0, fontSize: "clamp(30px,7.6cqw,62px)", fontWeight: 700, letterSpacing: ".02em", color: C.accent, lineHeight: 1.3 }}>{copy.title}</h1>
          <span aria-hidden="true" style={{ width: "18%", height: 2, background: C.line }} />
        </div>

        <div style={{ display: "grid", alignContent: "center", justifyItems: "center", gap: "3%" }}>
          <div style={{ display: "grid", justifyItems: "center", gap: 10, width: "84%" }}>
            <span style={{ fontSize: "clamp(10px,1.9cqw,14px)", fontWeight: 600, color: C.muted }}>{copy.nameLabel}</span>
            <span style={{ display: "grid", placeItems: "center", width: "100%", minHeight: 46, padding: "4px 6px", borderBottom: `1px solid ${C.line}`, fontSize: "clamp(14px,3.4cqw,27px)", fontWeight: 700, color: C.ink, overflowWrap: "anywhere" }}>{donorName}</span>
          </div>

          <p style={{ margin: 0, width: "92%", fontSize: "clamp(10px,2cqw,15px)", lineHeight: 2, color: C.ink, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{copy.body}</p>
          {copy.duaText ? <p style={{ margin: 0, width: "92%", fontSize: "clamp(10px,2cqw,15px)", lineHeight: 1.9, color: C.muted }}>{copy.duaText}</p> : null}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, paddingTop: "3%" }}>
          <ArtworkSlot sealUrl={sealUrl} signatureUrl={signatureUrl} assetBase={assetBase} size="clamp(66px,12.5cqw,110px)" />
          <div style={{ display: "grid", justifyItems: "end", gap: 6, textAlign: "end" }}>
            {copy.motto ? <span style={{ fontSize: "clamp(12px,2.4cqw,20px)", fontWeight: 600, color: C.accent }}>{copy.motto}</span> : null}
            <span style={{ fontSize: "clamp(9px,1.6cqw,13px)", fontWeight: 700, color: C.ink }}>{copy.orgName}</span>
            {issuedDate && <span style={{ fontSize: "clamp(9px,1.3cqw,11px)", color: C.muted }}><bdi>{serial}</bdi> · {issuedDate}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
