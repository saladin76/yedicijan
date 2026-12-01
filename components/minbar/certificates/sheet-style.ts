import type { CSSProperties } from "react";

/**
 * Yedicihan's neutral document palette and the plain sheet ground shared by
 * the preview and every generated PDF. (Minber al-Aqsa's gold/red palette,
 * woven ground and artwork are its own design and are not ported.)
 */
export const SHEET_COLORS = {
  ink: "#1F2A37",
  muted: "#5B6673",
  accent: "#334E68",
  line: "#CBD2D9",
  line2: "#E4E7EB",
  soft: "#F4F6F8",
  paper: "#FFFFFF",
} as const;

export const SHEET_FONT = '"Poppins", "Noto Kufi Arabic", system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';

/** One opaque, light ground: Chromium's PDF output composites it reliably. */
export const CERTIFICATE_GROUND: CSSProperties = {
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  backgroundColor: SHEET_COLORS.paper,
};

/** Yedicihan's own logo, from its `public/` folder. */
export const SHEET_LOGO_PATH = "/yedicijan_logo.png";
