import { describe, expect, it } from "vitest";
import { NOT_FOUND_HTML } from "../worker/http";

describe("Cringe 7ae495c SOLL-2: 404-Seite ohne Scroll-Überhang", () => {
  it("body mit min-height: 100dvh + padding nutzt box-sizing: border-box", () => {
    const body = /body\s*\{([^}]*)\}/.exec(NOT_FOUND_HTML)?.[1] ?? "";
    expect(body, "body-Block fehlt in NOT_FOUND_HTML").toMatch(/min-height:\s*100dvh/);
    expect(body, "body braucht box-sizing: border-box, sonst 48 px Scroll-Überhang (min-height 100dvh + padding 24px)").toMatch(/box-sizing:\s*border-box/);
  });
});
