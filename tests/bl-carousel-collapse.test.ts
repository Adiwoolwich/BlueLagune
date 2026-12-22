import { describe, expect, it } from "vitest";
import { resolveCarouselSwipe, tx } from "../src/components/shell/design-shell";

describe("Carousel collapse swipe & i18n", () => {
  it("klappt bei vertikalem Runterwischen (dy > 48) ein", () => {
    expect(resolveCarouselSwipe(0, 60, false)).toBe("collapse");
    expect(resolveCarouselSwipe(20, 80, false)).toBe("collapse");
    expect(resolveCarouselSwipe(0, 48, false)).toBeNull();
    expect(resolveCarouselSwipe(0, 80, true)).toBeNull();
  });

  it("klappt bei Hochwischen (dy < -48) erst auf, dann öffnet es die Liste", () => {
    expect(resolveCarouselSwipe(0, -60, true)).toBe("expand");
    expect(resolveCarouselSwipe(0, -60, false)).toBe("list");
    expect(resolveCarouselSwipe(0, -48, true)).toBeNull();
  });

  it("ignoriert horizontales oder zu flaches Wischen", () => {
    expect(resolveCarouselSwipe(100, 60, false)).toBeNull();
    expect(resolveCarouselSwipe(-90, -60, true)).toBeNull();
    expect(resolveCarouselSwipe(50, 70, false)).toBeNull(); // 70 <= 50 * 1.4
  });

  it("liefert DE/EN-Labels für Ein- und Ausklappen", () => {
    expect(tx("collapseCarousel", "de")).toContain("einklappen");
    expect(tx("expandCarousel", "de")).toContain("ausklappen");
    expect(tx("collapseCarousel", "en")).toContain("Collapse");
    expect(tx("expandCarousel", "en")).toContain("Expand");
  });
});
