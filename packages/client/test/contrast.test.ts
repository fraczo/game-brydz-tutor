import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const BACKGROUNDS = ["bg", "bg-from", "bg-to", "surface", "felt", "control"];
/** Pary tekst–tło używane w interfejsie (WCAG 1.4.3: min. 4,5:1). */
const PAIRS: [string, string][] = [
  ...["ink", "muted", "accent-text"].flatMap((text) => BACKGROUNDS.map((bg): [string, string] => [text, bg])),
  ["suit-red", "surface"],
  ["accent-ink", "accent"],
  ["info-ink", "info"],
  ["note-ink", "note"],
  ["danger-ink", "danger"],
  ["success-ink", "success"],
];

describe.each([
  ["ciemny", ":root"],
  ["jasny", ':root[data-theme="light"]'],
])("kontrast motywu: %s", (_name, selector) => {
  const t = tokens(selector);
  it.each(PAIRS)("%s na %s", (text, bg) => {
    expect(contrast(t[text]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it("wskaźnik fokusu i obramowanie pola mają co najmniej 3:1", () => {
    for (const bg of BACKGROUNDS) expect(contrast(t.focus!, t[bg]!), bg).toBeGreaterThanOrEqual(3);
    expect(contrast(t.muted!, t.surface!)).toBeGreaterThanOrEqual(3);
  });
});
