import sanitizeHtml, { type IOptions } from "sanitize-html";

/**
 * Render-time sanitizer for stored rich-text HTML (legacy blog post bodies and
 * any other public HTML fragment). Runs on the server only: BlogPostContent is
 * a server component, so the sanitized string is what reaches the browser.
 *
 * Policy mirrors the tags/attributes the blog WYSIWYG editor (TipTap
 * StarterKit + Link, Image, Color, TextStyle, Highlight, TaskList) emits.
 */

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;
const RGB_COLOR = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/i;
const COLOR = [HEX_COLOR, RGB_COLOR];
const FONT_SIZE = /^\d{1,3}(\.\d{1,2})?(px|em|rem|%)$/i;

export const BLOG_HTML_SANITIZE_OPTIONS: IOptions = {
  allowedTags: [
    "p", "br", "hr",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "mark",
    "sub", "sup", "span", "div",
    "ul", "ol", "li", "blockquote", "pre", "code",
    "a", "img",
    "label", "input",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel", "title"],
    img: ["src", "alt", "title", "width", "height"],
    ol: ["start"],
    ul: ["data-type"],
    li: ["data-type", "data-checked"],
    div: ["data-type"],
    mark: ["data-color"],
    code: ["class"],
    pre: ["class"],
    input: ["type", "checked", "disabled"],
    "*": ["style"],
  },
  // Only these CSS properties survive in style attributes (text color,
  // highlight, size, alignment). Anything else, including url(), is dropped.
  allowedStyles: {
    "*": {
      color: COLOR,
      "background-color": COLOR,
      "font-size": [FONT_SIZE],
      "font-weight": [/^(normal|bold|bolder|lighter|[1-9]00)$/i],
      "text-align": [/^(left|right|center|justify|start|end)$/i],
    },
  },
  // Only web and mail/phone links. javascript:, vbscript:, data: are removed.
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: {},
  allowProtocolRelative: false,
  // Drop the text content of these entirely rather than leaking it as text.
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed", "template", "title", "svg", "math", "form"],
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.target === "_blank") {
        next.rel = "noopener noreferrer";
      }
      return { tagName, attribs: next };
    },
    // Task-list checkboxes are rendered read-only; never emit an active control.
    input: (_tagName, attribs) => ({
      tagName: "input",
      attribs: {
        type: "checkbox",
        disabled: "",
        ...(attribs.checked !== undefined ? { checked: "" } : {}),
      },
    }),
  },
};

export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, BLOG_HTML_SANITIZE_OPTIONS);
}
