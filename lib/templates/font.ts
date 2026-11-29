/**
 * Font stack matching the public web app (next/font Poppins + Noto Kufi Arabic).
 * This is what email recipients should see by default.
 */
export const APP_FONT_STACK =
  '"Poppins", "Noto Kufi Arabic", -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';

/**
 * What @usewaypoint/email-builder renders for the default `MODERN_SANS` enum.
 * We string-swap this for APP_FONT_STACK so blocks using the editor's default
 * font carry the same look as the rest of the app. Admin-chosen fonts (BOOK_SANS,
 * MODERN_SERIF, etc.) are untouched.
 */
export const MODERN_SANS_STACK =
  '"Helvetica Neue", "Arial Nova", "Nimbus Sans", Arial, sans-serif';

/** Stylesheet URL used by emails AND the editor preview. */
export const APP_FONT_GOOGLE_LINK =
  "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&family=Noto+Kufi+Arabic:wght@400;500;700&display=swap";

/**
 * Automatic (transactional) e-mail typography, ported from Minber al-Aqsa with Yedicihan's own font stack:
 * a restrained, explicit inline font size and line height on every text element (clients that drop head
 * stylesheets still get them), a light-only colour scheme, and the app font stylesheet link.
 * `locale` is accepted for Minber's signature; Yedicihan uses one stack for every language.
 */
export function automaticEmailHtml(html: string, locale?: string): string {
  void locale;
  const styled = html.replace(/<(body|main|table|td|div|p|span|a|strong|b|li|h[1-6])\b([^>]*)>/gi, (_tag, tag: string, attrs: string) => {
    const heading = /^h[1-6]$/i.test(tag);
    const baseSize = heading ? (/^h1$/i.test(tag) ? 22 : 18) : 14;
    const styleMatch = /\bstyle\s*=\s*(["'])(.*?)\1/i.exec(attrs);
    let css = (styleMatch?.[2] ?? "").replace(/&quot;/g, '"').replace(/&#(?:39|x27);/gi, "'").replace(/&amp;/g, "&");
    const requested = /(?:^|;)\s*font-size\s*:\s*([\d.]+)px\b/i.exec(css);
    const size = requested ? Math.min(Number(requested[1]), baseSize) : baseSize;
    css = css.replace(/(?:^|;)\s*(?:font-family|font-size|line-height|-webkit-text-size-adjust)\s*:[^;]*/gi, "");
    css = css.replace(/;{2,}/g, ";").replace(/^;|;$/g, "");
    css += `${css ? ";" : ""}font-family:${APP_FONT_STACK};font-size:${size}px;line-height:${heading ? "1.5" : "1.8"};-webkit-text-size-adjust:100%`;
    const rest = attrs.replace(/\bstyle\s*=\s*(["'])(.*?)\1/i, "").trim();
    return `<${tag}${rest ? ` ${rest}` : ""} style="${css.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`;
  });
  const head = `<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><link rel="stylesheet" href="${APP_FONT_GOOGLE_LINK}" />`;
  return /<head\b[^>]*>/i.test(styled) ? styled.replace(/<head\b[^>]*>/i, `$&${head}`) : styled.replace(/<html\b[^>]*>/i, `$&<head>${head}</head>`);
}
