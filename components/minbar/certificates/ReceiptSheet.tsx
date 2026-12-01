import type { CSSProperties } from "react";
import { artworkSrc, type ReceiptCopy, type ReceiptOrgData } from "@/lib/certificates/copy-defaults";
import { SHEET_COLORS, SHEET_FONT, SHEET_LOGO_PATH } from "./sheet-style";

/**
 * The donation receipt: Yedicihan's neutral accounting layout (A4 portrait),
 * with the same data fields and sizes as Minber al-Aqsa's receipt.
 *
 * Registration header, the receipt number box, bordered field rows, a
 * numbered line table, the total, a signature strip and a foot with the
 * verification code. Every rule is visible because the sheet is printed and
 * filed.
 *
 * SEAL / SIGNATURE SLOT: `sealUrl` / `signatureUrl` are optional and empty by
 * default; until the owner supplies them, the signature strip prints only its
 * line and label.
 *
 * Responsive to its own width (container query `rcp`), so it also works as a
 * scaled preview.
 */

export interface ReceiptLine {
  title: string;
  /** Donation kind: project / category / extra. */
  kind: string;
  /** Formatted amount in the receipt's one currency. */
  amount: string;
}

export interface ReceiptSheetProps {
  copy: ReceiptCopy;
  org: ReceiptOrgData;
  receiptNo: string;
  issueDate: string;
  payMethod: string;
  payStatus: string;
  donorName: string;
  donorContact: string;
  lines: ReceiptLine[];
  totalAmount: string;
  amountInWords?: string;
  verifyCode: string;
  /** "1 / 2" on the donor-language copy, "2 / 2" on the Turkish, "1 / 1" alone. */
  copyOf: string;
  /** Shown only on the donor-language copy of a bilingual receipt. */
  pairNote: string;
  dir: "rtl" | "ltr";
  assetBase?: string;
  /** Optional seal image (empty: nothing printed). */
  sealUrl?: string;
  /** Optional signature image (empty: nothing printed). */
  signatureUrl?: string;
}

const C = { deep: SHEET_COLORS.ink, accent: SHEET_COLORS.accent, green: "#2F7D4F", soft: SHEET_COLORS.soft, muted: SHEET_COLORS.muted, line: SHEET_COLORS.line, line2: SHEET_COLORS.line2 };

const cell: CSSProperties = { padding: "9px 12px", borderInlineStart: `1px solid ${C.line2}` };
const micro: CSSProperties = { fontSize: 9.5, fontWeight: 700, color: C.muted };

export default function ReceiptSheet(props: ReceiptSheetProps) {
  const { copy, org, lines, dir, assetBase = "" } = props;
  const seal = artworkSrc(props.sealUrl ?? "", assetBase);
  const signature = artworkSrc(props.signatureUrl ?? "", assetBase);

  return (
    <div
      className="rcp-sheet"
      dir={dir}
      style={{ position: "relative", width: "100%", maxWidth: 810, margin: "0 auto", background: "#FFFFFF", border: `1px solid ${C.line}`, boxShadow: "0 18px 46px rgba(31,42,55,.12)", containerType: "inline-size", containerName: "rcp", overflow: "hidden", fontFamily: SHEET_FONT, color: C.deep, boxSizing: "border-box" }}
    >
      <div className="rcp-head" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "stretch", borderBottom: `2px solid ${C.deep}` }}>
        <div style={{ display: "grid", gap: 6, padding: "20px 22px 16px", minWidth: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- letterhead */}
          <img src={`${assetBase}${SHEET_LOGO_PATH}`} alt={copy.orgName} style={{ width: 170, maxWidth: "44cqw", height: "auto" }} />
          <span dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "right", fontSize: 11.5, fontWeight: 700, color: C.deep }}>{org.orgLegalName}</span>
          {org.orgAddress ? <span dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "right", fontSize: 10.5, lineHeight: 1.55, color: C.muted }}>{org.orgAddress}</span> : null}
          <span style={{ fontSize: 10.5, color: C.muted }}>
            {org.taxNo ? <>{copy.taxLabel}: <b dir="ltr" style={{ unicodeBidi: "isolate", fontWeight: 700 }}>{org.taxNo}</b>{org.orgContact ? " · " : null}</> : null}
            {org.orgContact ? <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{org.orgContact}</span> : null}
          </span>
        </div>
        <div className="rcp-idbox" style={{ display: "grid", alignContent: "center", gap: 5, minWidth: 210, padding: "18px 22px", textAlign: "end", background: C.soft, borderInlineStart: `1px solid ${C.line}` }}>
          <span style={{ fontSize: 15.5, fontWeight: 800, color: C.deep }}>{copy.docTitle}</span>
          <span dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "left", fontSize: 10, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: C.muted }}>{copy.docTitleLatin}</span>
          <span style={{ height: 1, background: C.line, margin: "5px 0" }} />
          <span style={{ fontSize: 9.5, fontWeight: 600, color: C.muted }}>{copy.receiptNoLabel}</span>
          <b dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "left", fontSize: 18, fontWeight: 800, color: C.accent }}>{props.receiptNo}</b>
        </div>
      </div>

      <div className="rcp-band" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", borderBottom: `1px solid ${C.line}` }}>
        <div className="rcp-cell" style={{ ...cell, borderInlineStart: 0, display: "grid", gap: 3 }}>
          <span style={micro}>{copy.dateLabel}</span>
          <b dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "right", fontSize: 13.5, fontWeight: 700 }}>{props.issueDate}</b>
        </div>
        <div className="rcp-cell" style={{ ...cell, display: "grid", gap: 3 }}>
          <span style={micro}>{copy.methodLabel}</span>
          <b style={{ fontSize: 13.5, fontWeight: 700 }}>{props.payMethod}</b>
        </div>
        <div className="rcp-cell" style={{ ...cell, display: "grid", gap: 3 }}>
          <span style={micro}>{copy.statusLabel}</span>
          <span style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 800, color: C.green }}>
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 7" /></svg>
            {props.payStatus}
          </span>
        </div>
      </div>

      <div className="rcp-band" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", borderBottom: `2px solid ${C.deep}` }}>
        <div className="rcp-cell" style={{ ...cell, borderInlineStart: 0, display: "grid", gap: 3, padding: 12 }}>
          <span style={micro}>{copy.donorLabel}</span>
          <b style={{ fontSize: "clamp(14px,2.1cqw,17px)", fontWeight: 800, overflowWrap: "anywhere" }}>{props.donorName}</b>
        </div>
        <div className="rcp-cell" style={{ ...cell, display: "grid", gap: 3, padding: 12 }}>
          <span style={micro}>{copy.donorRefLabel}</span>
          <b dir="ltr" style={{ unicodeBidi: "isolate", textAlign: "right", fontSize: 13, fontWeight: 700, color: C.muted, overflowWrap: "anywhere" }}>{props.donorContact}</b>
        </div>
      </div>

      {lines.length ? (
        <>
          <div className="rcp-thead" style={{ display: "grid", gridTemplateColumns: "34px minmax(0,1fr) 116px 132px", padding: 0, background: C.soft, borderBottom: `1px solid ${C.line}` }}>
            <span className="rcp-cell" style={{ ...cell, borderInlineStart: 0, padding: "8px 6px", textAlign: "center", fontSize: 9.5, fontWeight: 800, color: C.muted }}>#</span>
            <span className="rcp-cell" style={{ ...cell, padding: "8px 12px", fontSize: 9.5, fontWeight: 800, color: C.muted }}>{copy.colItem}</span>
            <span className="rcp-cell rcp-kind" style={{ ...cell, padding: "8px 12px", fontSize: 9.5, fontWeight: 800, color: C.muted }}>{copy.colType}</span>
            <span className="rcp-cell" style={{ ...cell, padding: "8px 12px", textAlign: "end", fontSize: 9.5, fontWeight: 800, color: C.muted }}>{copy.colAmount}</span>
          </div>
          {lines.map((ln, i) => (
            <div key={i} className="rcp-trow" style={{ display: "grid", gridTemplateColumns: "34px minmax(0,1fr) 116px 132px", borderBottom: `1px solid ${C.line2}`, background: i % 2 === 0 ? "rgba(244,246,248,.6)" : "transparent" }}>
              <span className="rcp-cell" style={{ ...cell, borderInlineStart: 0, padding: "11px 6px", textAlign: "center", fontSize: 11.5, fontWeight: 700, color: C.muted }}>{i + 1}</span>
              <span className="rcp-cell" style={{ ...cell, padding: "11px 12px", fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>{ln.title}</span>
              <span className="rcp-cell rcp-kind" style={{ ...cell, padding: "11px 12px", fontSize: 11.5, fontWeight: 700, color: C.muted }}>{ln.kind}</span>
              <b className="rcp-cell" dir="ltr" style={{ ...cell, unicodeBidi: "isolate", padding: "11px 12px", textAlign: "end", fontSize: 13.5, fontWeight: 800, whiteSpace: "nowrap" }}>{ln.amount}</b>
            </div>
          ))}
        </>
      ) : (
        <div style={{ display: "grid", justifyItems: "center", gap: 6, padding: "30px 22px", borderBottom: `1px solid ${C.line}`, background: C.soft, textAlign: "center" }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: C.muted }}>{copy.emptyTitle}</span>
          <span style={{ maxWidth: "100%", fontSize: 11, color: C.muted, textWrap: "pretty" }}>{copy.emptyHint}</span>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 14, padding: "14px 22px", borderBottom: `1px solid ${C.line}`, background: C.soft }}>
        <div style={{ display: "grid", gap: 3 }}>
          <b style={{ fontSize: 14.5, fontWeight: 800 }}>{copy.totalLabel}</b>
          {props.amountInWords ? (
            <span style={{ fontSize: 11, fontWeight: 600, color: C.muted }}>
              {copy.wordsLabel} {props.amountInWords}
            </span>
          ) : null}
        </div>
        <b dir="ltr" style={{ unicodeBidi: "isolate", fontSize: "clamp(21px,3.3cqw,29px)", fontWeight: 800, color: C.accent, whiteSpace: "nowrap" }}>{props.totalAmount}</b>
      </div>

      <div className="rcp-sign" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "end", gap: 20, padding: "22px 22px 22px" }}>
        <div style={{ display: "grid", gridTemplateRows: "auto auto auto", gap: 7, justifyItems: "center" }}>
          {/* Optional seal/signature slot: keeps its height and prints nothing until the owner supplies the images. */}
          <div data-slot="seal-signature" style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 10, minHeight: 64, width: "86%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied artwork */}
            {seal ? <img src={seal} alt="" aria-hidden="true" style={{ display: "block", width: 96, maxWidth: "45%", height: "auto" }} /> : null}
            {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied artwork */}
            {signature ? <img src={signature} alt="" aria-hidden="true" style={{ display: "block", width: 140, maxWidth: "55%", height: "auto" }} /> : null}
          </div>
          <span style={{ width: "86%", borderBottom: `1px solid ${C.line}` }} />
          <span style={{ fontSize: 11.5, fontWeight: 700 }}>{copy.signatureLabel}</span>
        </div>
        <div style={{ display: "grid", gridTemplateRows: "auto auto auto", gap: 7, justifyItems: "center", alignContent: "end" }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: C.muted }}>{copy.accountantLabel}</span>
          <span style={{ width: "86%", borderBottom: `1px solid ${C.line}` }} />
          <span style={{ fontSize: 11.5, fontWeight: 700, color: C.muted }}>{copy.orgName}</span>
        </div>
      </div>

      <div className="rcp-foot" style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 14, padding: "13px 22px", borderTop: `1px solid ${C.line}`, background: C.soft }}>
        <p style={{ margin: 0, fontSize: 10.5, lineHeight: 1.85, color: C.muted }}>{copy.legalNote}</p>
        <span style={{ justifySelf: "end", display: "grid", gap: 2, textAlign: "end", whiteSpace: "nowrap" }}>
          <span style={{ fontSize: 9, fontWeight: 700, color: C.muted }}>{copy.verifyLabel}</span>
          <b dir="ltr" style={{ unicodeBidi: "isolate", fontSize: 11, fontWeight: 700, letterSpacing: ".04em", color: C.deep }}>{props.verifyCode}</b>
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 12, padding: "9px 22px", borderTop: `1px solid ${C.line2}` }}>
        <span style={{ fontSize: 9.5, fontWeight: 600, color: C.muted }}>{props.pairNote}</span>
        <span dir="ltr" style={{ unicodeBidi: "isolate", fontSize: 9.5, fontWeight: 700, color: C.muted, whiteSpace: "nowrap" }}>{props.copyOf}</span>
      </div>
      <div aria-hidden="true" style={{ height: 4, background: C.accent }} />
    </div>
  );
}

/** The container-query rules, shared by the preview and the PDF. */
export const RECEIPT_RESPONSIVE_CSS = `
@container rcp (max-width: 640px) {
  .rcp-head { grid-template-columns: minmax(0,1fr) !important; }
  .rcp-head > .rcp-idbox { min-width: 0 !important; text-align: start !important; }
  .rcp-band { grid-template-columns: minmax(0,1fr) !important; }
  .rcp-band > * { border-inline-start: 0 !important; border-top: 1px solid #E4E7EB; }
  .rcp-band > *:first-child { border-top: 0 !important; }
  .rcp-sign { grid-template-columns: minmax(0,1fr) !important; gap: 34px !important; }
  .rcp-foot { grid-template-columns: minmax(0,1fr) !important; }
  .rcp-thead, .rcp-trow { grid-template-columns: 28px minmax(0,1fr) 92px !important; }
  .rcp-kind { display: none !important; }
}`;
