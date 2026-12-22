import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// App-Icon Variante 3 (Camper-Horizont, Quelle /workspace/minihard/bluelagune-icons/icon-v3.png, LANCZOS).
const ICONS = [
  ["public/icon-512.png", 512, "a06ee237a38775941d77d8557b0e0ac9689705b4b1ea836083c6b3dd69e09bbf"],
  ["public/icon-192.png", 192, "58a990935d45250103bee7cce3989b80d41894949c31ab87d0a8488232352c1f"],
  ["public/apple-touch-icon.png", 180, "d2e20ffb3025a5487281289aecc934ea79f7b3decf9eeda2fbf0edb679d6fba2"],
  ["public/favicon-32.png", 32, "feee7a2dbb799669d044dbe2b7646af62a3c043a195523f1815f2eefc54a9c92"],
] as const;

describe("App-Icon Variante 3", () => {
  for (const [file, px, sha] of ICONS) {
    it(file + " ist PNG " + px + "×" + px + " aus Variante 3", () => {
      const b = readFileSync(file);
      expect(b.subarray(0, 4).toString("hex")).toBe("89504e47");
      expect([b.readUInt32BE(16), b.readUInt32BE(20)], file + " Maße").toEqual([px, px]);
      expect(createHash("sha256").update(b).digest("hex"), file + " ist nicht Icon-Variante 3 (neu aus icon-v3.png mit LANCZOS erzeugen)").toBe(sha);
    });
  }
  it("manifest & index.html referenzieren die Icons", () => {
    const mf = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(mf.icons.map((i: { src: string }) => i.src)).toEqual(["/icon-192.png", "/icon-512.png"]);
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('href="/favicon-32.png"');
  });
});
