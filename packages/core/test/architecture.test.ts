import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const pkgs = readdirSync(join(root, "packages")).filter((p) => statSync(join(root, "packages", p)).isDirectory());

function deps(pkg: string): string[] {
  const json = JSON.parse(readFileSync(join(root, "packages", pkg, "package.json"), "utf8"));
  return Object.keys({ ...json.dependencies }).filter((d) => d.startsWith("@brydz/")).map((d) => d.slice("@brydz/".length));
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.tsx?$/.test(p)) out.push(p);
  }
  return out;
}

// Dozwolone krawędzie (docs/superpowers/specs/2026-12-25-brydz-tutor-design.md, CLAUDE.md).
const allowed: Record<string, string[]> = {
  core: [],
  engine: ["core"],
  tutor: ["core"],
  bots: ["core", "tutor"],
  protocol: ["core"],
  sim: ["core", "engine", "bots"],
  client: ["core", "protocol"],
  server: ["core", "engine", "tutor", "bots", "protocol"],
};

describe("granice zależności", () => {
  for (const pkg of pkgs) {
    it(`${pkg} używa tylko dozwolonych zależności`, () => {
      const ok = allowed[pkg];
      expect(ok, `brak reguły dla pakietu ${pkg}`).toBeDefined();
      for (const d of deps(pkg)) expect(ok).toContain(d);
    });
  }

  it("klient nie importuje engine ani tutor w kodzie", () => {
    for (const f of sourceFiles(join(root, "packages", "client", "src"))) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/from\s+["']@brydz\/(engine|tutor)["']/);
    }
  });
});

describe("czystość silnika", () => {
  it("engine nie używa zegara ani losowości bez seeda", () => {
    for (const f of sourceFiles(join(root, "packages", "engine", "src"))) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/Date\.now\(|Math\.random\(|new Date\(\)|node:fs|node:net|node:http/);
    }
  });
});
