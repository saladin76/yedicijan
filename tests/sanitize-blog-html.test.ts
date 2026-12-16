import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeRichHtml } from "../lib/security/sanitize-html";

// Shape of HTML the blog TipTap editor (StarterKit, Link, Image, Color,
// TextStyle, Highlight, TaskList) emits via getHTML().
const EDITOR_HTML = [
  '<h2>عنوان المقال</h2>',
  '<p>نص <strong>عريض</strong> و<em>مائل</em> و<u>مسطر</u> و<s>مشطوب</s>.</p>',
  '<p><span style="color:#c2185b">لون النص</span> و<mark data-color="#fff3a3" style="background-color:#fff3a3">تمييز</mark></p>',
  '<p><span style="font-size:18px">حجم</span></p>',
  '<p style="text-align:center">محاذاة</p>',
  '<h3>قائمة</h3>',
  '<ul><li><p>عنصر أول</p></li><li><p>عنصر <a href="https://example.org/page" target="_blank" rel="noopener noreferrer nofollow">رابط</a></p></li></ul>',
  '<ol start="3"><li><p>ثالث</p></li></ol>',
  '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>مهمة منجزة</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>مهمة مفتوحة</p></div></li></ul>',
  '<blockquote><p>اقتباس</p></blockquote>',
  '<pre><code class="language-js">const x = 1;</code></pre>',
  '<p>شيفرة <code>inline</code></p>',
  '<hr>',
  '<img src="https://cdn.example.org/uploads/photo.jpg" alt="صورة" title="صورة" width="640" height="480">',
  '<p><a href="mailto:info@example.org">بريد</a> · <a href="tel:+902125550000">هاتف</a> · <a href="/ar/campaign/water">داخلي</a></p>',
].join("");

test("script elements and their bodies are removed", () => {
  const out = sanitizeRichHtml('<p>ok</p><script>fetch("/steal?c="+document.cookie)</script>');
  assert.equal(out, "<p>ok</p>");
  assert.ok(!/script/i.test(out));
  assert.ok(!/document\.cookie/.test(out));
});

test("on* event handler attributes are stripped", () => {
  const out = sanitizeRichHtml(
    '<img src="https://example.org/a.png" onerror="alert(1)"><div onmouseover="alert(2)">x</div><a href="https://example.org" onclick="alert(3)">y</a>',
  );
  assert.ok(!/onerror|onmouseover|onclick|alert/i.test(out), out);
  assert.match(out, /<img src="https:\/\/example\.org\/a\.png" \/>/);
  assert.match(out, /<a href="https:\/\/example\.org">y<\/a>/);
});

test("javascript:, vbscript: and data: hrefs are stripped", () => {
  const cases = [
    '<a href="javascript:alert(1)">x</a>',
    '<a href="JaVaScRiPt:alert(1)">x</a>',
    '<a href="  javascript:alert(1)">x</a>',
    '<a href="java&#x09;script:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href="vbscript:msgbox(1)">x</a>',
    '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
  ];
  for (const html of cases) {
    const out = sanitizeRichHtml(html);
    assert.ok(!/javascript|vbscript|data:/i.test(out), `${html} -> ${out}`);
    assert.ok(!/href/i.test(out), `${html} -> ${out}`);
  }
});

test("data: image sources are stripped from img", () => {
  const out = sanitizeRichHtml('<img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" alt="a">');
  assert.ok(!/src=/.test(out), out);
});

test("iframe, object, embed, form and non-checkbox inputs are removed", () => {
  const out = sanitizeRichHtml(
    '<iframe src="https://evil.example"></iframe><object data="x.swf"></object><embed src="x.swf"><form action="https://evil.example"><input type="password" name="p"><button>go</button></form><p>after</p>',
  );
  assert.ok(!/<(iframe|object|embed|form|input|button)\b/i.test(out), out);
  assert.match(out, /<p>after<\/p>/);
});

test("style injection is limited to safe CSS properties", () => {
  const out = sanitizeRichHtml(
    '<style>body{display:none}</style><p style="position:fixed;top:0;background-image:url(javascript:alert(1));color:#ff0000">t</p>',
  );
  assert.ok(!/<style/i.test(out));
  assert.ok(!/position|background-image|url\(|javascript/i.test(out), out);
  assert.match(out, /color:#ff0000/);
});

test("target=_blank links are forced to rel=\"noopener noreferrer\"", () => {
  const out = sanitizeRichHtml('<a href="https://example.org" target="_blank">x</a>');
  assert.match(out, /target="_blank"/);
  assert.match(out, /rel="noopener noreferrer"/);

  const spoofed = sanitizeRichHtml('<a href="https://example.org" target="_blank" rel="opener">x</a>');
  assert.match(spoofed, /rel="noopener noreferrer"/);
  assert.ok(!/rel="opener"/.test(spoofed));
});

test("safe formatting from the blog editor is kept", () => {
  const out = sanitizeRichHtml(EDITOR_HTML);
  for (const fragment of [
    "<h2>عنوان المقال</h2>",
    "<strong>عريض</strong>",
    "<em>مائل</em>",
    "<u>مسطر</u>",
    "<s>مشطوب</s>",
    '<span style="color:#c2185b">لون النص</span>',
    '<mark data-color="#fff3a3" style="background-color:#fff3a3">تمييز</mark>',
    '<span style="font-size:18px">حجم</span>',
    '<p style="text-align:center">محاذاة</p>',
    "<ul><li>",
    '<ol start="3">',
    "<blockquote>",
    '<pre><code class="language-js">const x = 1;</code></pre>',
    "<code>inline</code>",
    "<hr />",
    '<img src="https://cdn.example.org/uploads/photo.jpg" alt="صورة" title="صورة" width="640" height="480" />',
    'href="mailto:info@example.org"',
    'href="tel:+902125550000"',
    'href="/ar/campaign/water"',
    'href="https://example.org/page" target="_blank" rel="noopener noreferrer"',
  ]) {
    assert.ok(out.includes(fragment), `missing ${fragment}\n in ${out}`);
  }
});

test("task-list checkboxes survive as read-only checkboxes", () => {
  const out = sanitizeRichHtml(EDITOR_HTML);
  assert.match(out, /data-type="taskList"/);
  assert.match(out, /data-checked="true"/);
  assert.match(out, /<input type="checkbox" disabled checked \/>/);
  assert.match(out, /<input type="checkbox" disabled \/>/);
  assert.ok(out.includes("مهمة منجزة"));
});

test("empty or missing input returns an empty string", () => {
  assert.equal(sanitizeRichHtml(""), "");
  assert.equal(sanitizeRichHtml(null), "");
  assert.equal(sanitizeRichHtml(undefined), "");
});
