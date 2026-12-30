// Minimal PDF writer for print jobs: vector paths, dashes, clipping, and text in the standard Helvetica
// fonts. No dependencies. One page per page model, at true size (1 cm = 72 / 2.54 pt).
import type { Pt } from "../../engine/types";
import type { Shape } from "../../pattern/drawing";
import type { PageModel } from "./pages";
import { renderPage, type Sink } from "./render";

export const PT_PER_CM = 72 / 2.54;

// Helvetica advance widths (1/1000 em) for codes 32 to 126 (Adobe AFM; recalled, medium).
const W = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];

// Characters outside Latin-1 that the designs use (Polish, typographic marks), put on codes 128 and up
// with a /Differences encoding. Latin-1 characters (Spanish accents, ×, °, ·) keep their WinAnsi codes.
const EXTRA: [string, string][] = [
  ["Ł", "Lslash"],
  ["ł", "lslash"],
  ["Ą", "Aogonek"],
  ["ą", "aogonek"],
  ["Ę", "Eogonek"],
  ["ę", "eogonek"],
  ["Ś", "Sacute"],
  ["ś", "sacute"],
  ["Ć", "Cacute"],
  ["ć", "cacute"],
  ["Ń", "Nacute"],
  ["ń", "nacute"],
  ["Ź", "Zacute"],
  ["ź", "zacute"],
  ["Ż", "Zdotaccent"],
  ["ż", "zdotaccent"],
  ["–", "endash"],
  ["—", "emdash"],
  ["‘", "quoteleft"],
  ["’", "quoteright"],
  ["“", "quotedblleft"],
  ["”", "quotedblright"],
  ["…", "ellipsis"],
  ["•", "bullet"],
  ["€", "Euro"],
  ["≤", "less"],
  ["≥", "greater"],
  ["→", "greater"],
  ["←", "less"],
];
const EXTRA_CODE = new Map(EXTRA.map(([ch], i) => [ch, 128 + i]));
const DIFFERENCES = `[128 ${EXTRA.map(([, g]) => "/" + g).join(" ")}]`;

/** Bytes of a string in the font encoding; unknown characters become "?". */
export function encode(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (EXTRA_CODE.has(ch)) out.push(EXTRA_CODE.get(ch)!);
    else if ((c >= 32 && c < 127) || (c >= 160 && c <= 255)) out.push(c);
    else out.push(63);
  }
  return out;
}

export function textWidth(text: string, size: number, bold = false): number {
  const sum = encode(text).reduce((s, c) => s + (c >= 32 && c <= 126 ? W[c - 32] : 556), 0);
  return (sum / 1000) * size * (bold ? 1.06 : 1);
}

const num = (v: number): string => {
  const r = Math.round(v * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};
const pdfString = (bytes: number[]): string =>
  "(" +
  bytes
    .map((b) =>
      b === 40 || b === 41 || b === 92
        ? "\\" + String.fromCharCode(b)
        : b < 32 || b > 126
          ? "\\" + b.toString(8).padStart(3, "0")
          : String.fromCharCode(b),
    )
    .join("") +
  ")";
const rgb = (hex: string): string => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => num(c / 255)).join(" ");
};

function pageContent(pg: PageModel): string {
  const ops: string[] = [];
  const sink: Sink = {
    begin(_w, h) {
      // user space in cm, y down, origin at the top-left corner of the page
      ops.push(`${num(PT_PER_CM)} 0 0 ${num(-PT_PER_CM)} 0 ${num(h * PT_PER_CM)} cm`, "1 J 1 j");
    },
    push(m, clip) {
      ops.push("q");
      if (m) ops.push(`${m.map(num).join(" ")} cm`);
      if (clip) ops.push(`${num(clip[0])} ${num(clip[1])} ${num(clip[2] - clip[0])} ${num(clip[3] - clip[1])} re W n`);
    },
    pop: () => ops.push("Q"),
    path(pts: Pt[], closed, st) {
      if (pts.length < 2) return;
      ops.push(
        `${rgb(st.color)} RG ${num(st.widthMm / 10)} w [${(st.dashMm ?? []).map((d) => num(d / 10)).join(" ")}] 0 d`,
        `${num(pts[0][0])} ${num(pts[0][1])} m ` +
          pts
            .slice(1)
            .map((p) => `${num(p[0])} ${num(p[1])} l`)
            .join(" ") +
          (closed ? " s" : " S"),
      );
    },
    circle(c, r, st) {
      const k = 0.5523 * r;
      const [x, y] = c;
      ops.push(
        `${rgb(st.color)} RG ${num(st.widthMm / 10)} w [] 0 d`,
        `${num(x + r)} ${num(y)} m ${num(x + r)} ${num(y + k)} ${num(x + k)} ${num(y + r)} ${num(x)} ${num(y + r)} c ` +
          `${num(x - k)} ${num(y + r)} ${num(x - r)} ${num(y + k)} ${num(x - r)} ${num(y)} c ` +
          `${num(x - r)} ${num(y - k)} ${num(x - k)} ${num(y - r)} ${num(x)} ${num(y - r)} c ` +
          `${num(x + k)} ${num(y - r)} ${num(x + r)} ${num(y - k)} ${num(x + r)} ${num(y)} c s`,
      );
    },
    text(s: Extract<Shape, { type: "text" }>) {
      const wdt = textWidth(s.text, s.size, s.bold);
      const x = s.anchor === "start" ? s.at[0] : s.anchor === "end" ? s.at[0] - wdt : s.at[0] - wdt / 2;
      ops.push(
        `BT ${rgb(s.color ?? "#111111")} rg /${s.bold ? "F2" : "F1"} ${num(s.size)} Tf 1 0 0 -1 ${num(x)} ${num(s.at[1])} Tm ${pdfString(encode(s.text))} Tj ET`,
      );
    },
    end() {},
  };
  renderPage(pg, sink);
  return ops.join("\n");
}

/** A PDF file (bytes) with one page per page model. */
export function buildPdf(pages: PageModel[], title: string): Uint8Array {
  const objs: string[] = [];
  const add = (body: string): number => objs.push(body);
  const catalog = add("");
  const pagesObj = add("");
  const enc = add(`<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences ${DIFFERENCES} >>`);
  const f1 = add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding ${enc} 0 R >>`);
  const f2 = add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding ${enc} 0 R >>`);
  const kids: number[] = [];
  for (const pg of pages) {
    const content = pageContent(pg);
    const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const w = num(pg.geometry.w * PT_PER_CM);
    const h = num(pg.geometry.h * PT_PER_CM);
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${c} 0 R ` +
          `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> >>`,
      ),
    );
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R /ViewerPreferences << /PrintScaling /None >> >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  const info = add(`<< /Title ${pdfString(encode(title))} /Producer (atelier-studio) >>`);
  let out = "%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n";
  const offsets: number[] = [];
  // all object text is ASCII, so string length equals byte length (the header comment is written as Latin-1)
  objs.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out +=
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
