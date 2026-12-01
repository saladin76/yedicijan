import "server-only";

import type { ReactElement } from "react";
import ThanksCertificate from "@/components/minbar/certificates/ThanksCertificate";
import ThanksCertificatePortrait from "@/components/minbar/certificates/ThanksCertificatePortrait";
import ReceiptSheet, { RECEIPT_RESPONSIVE_CSS } from "@/components/minbar/certificates/ReceiptSheet";
import { APP_FONT_GOOGLE_LINK } from "@/lib/templates/font";
import type { ReceiptDocument, ThanksDocument } from "./documents";

/**
 * Self-contained HTML for each document, for the PDF renderer and the
 * dashboard preview (ported from Minber al-Aqsa; Yedicihan's fonts and
 * neutral sheets, no waqf certificate).
 *
 * The React sheets are rendered to static markup inside a minimal page: the
 * site font stylesheet, the page size and the print rules. Assets are
 * absolute URLs on the site's origin, so the headless browser fetches the
 * same logo the site uses.
 */

const BASE_CSS = `
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { margin: 0; padding: 0; background: #fff; color-scheme: light; }
  body { font-family: "Poppins", "Noto Kufi Arabic", system-ui, sans-serif; color: #1F2A37; line-height: 1.5; }
`;

async function toMarkup(element: ReactElement): Promise<string> {
  /* Imported at call time: pulling `react-dom/server` into the module graph
     at build time trips Next's page-data collection under React 19. */
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(element);
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function page(lang: string, dir: "rtl" | "ltr", css: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="${escapeAttr(lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<link href="${escapeAttr(APP_FONT_GOOGLE_LINK)}" rel="stylesheet">
<style>${BASE_CSS}${css}</style>
</head>
<body>${body}</body>
</html>`;
}

export type ThanksLayout = "landscape" | "portrait";

/** A4 landscape, no margins, the sheet fills the page. The portrait alternate is A4 portrait. */
export async function renderThanksHtml(doc: ThanksDocument, assetBase: string, layout: ThanksLayout = "landscape"): Promise<string> {
  const css =
    layout === "portrait"
      ? `
  @page { size: A4 portrait; margin: 0; }
  .cert-sheet { box-shadow: none !important; margin: 0 !important; width: 209mm !important; height: 295mm !important; max-width: none !important; aspect-ratio: auto !important; break-inside: avoid; overflow: hidden; }
  `
      : `
  @page { size: A4 landscape; margin: 0; }
  .cert-sheet { box-shadow: none !important; margin: 0 !important; width: 296mm !important; height: 209mm !important; max-width: none !important; aspect-ratio: auto !important; break-inside: avoid; overflow: hidden; }
  .cert-body { grid-template-rows: auto auto minmax(0,1fr) auto !important; }
  .cert-main { align-content: center !important; }
  `;
  const props = { donorName: doc.donorName, copy: doc.copy, dir: doc.dir, assetBase, issuedDate: doc.issuedDate, serial: doc.serial, sealUrl: doc.artwork?.sealUrl, signatureUrl: doc.artwork?.signatureUrl };
  const body = await toMarkup(layout === "portrait" ? <ThanksCertificatePortrait {...props} /> : <ThanksCertificate {...props} />);
  return page(doc.locale, doc.dir, css, body);
}

/** A4 portrait, 8mm margin, one page per language copy. */
export async function renderReceiptHtml(pages: ReceiptDocument[], assetBase: string): Promise<string> {
  const css = `
  @page { size: A4 portrait; margin: 8mm; }
  .rcp-page { break-after: page; }
  .rcp-page:last-child { break-after: auto; }
  .rcp-sheet { width: 194mm !important; max-width: none !important; margin: 0 !important; box-shadow: none !important; break-inside: avoid; }
  ${RECEIPT_RESPONSIVE_CSS}
  `;
  const bodies: string[] = [];
  for (const doc of pages) {
    const markup = await toMarkup(
      <ReceiptSheet
        copy={doc.copy}
        org={doc.org}
        receiptNo={doc.receiptNo}
        issueDate={doc.issueDate}
        payMethod={doc.payMethod}
        payStatus={doc.payStatus}
        donorName={doc.donorName}
        donorContact={doc.donorContact}
        lines={doc.lines}
        totalAmount={doc.totalAmount}
        verifyCode={doc.verifyCode}
        copyOf={doc.copyOf}
        pairNote={doc.pairNote}
        dir={doc.dir}
        assetBase={assetBase}
        sealUrl={doc.artwork?.sealUrl}
        signatureUrl={doc.artwork?.signatureUrl}
      />
    );
    bodies.push(`<div class="rcp-page" lang="${escapeAttr(doc.locale)}" dir="${doc.dir}">${markup}</div>`);
  }
  const first = pages[0];
  return page(first.locale, first.dir, css, bodies.join(""));
}
