import { expect, test } from "bun:test";
import { tooltipSurfacePath } from "./tooltip-surface";

test("the continuous outline places the arrow on the edge facing the trigger", () => {
  const arrows = {
    top: "L 63 56.5 L 57 62.5 L 51 56.5",
    bottom: "L 51 7.5 L 57 1.5 L 63 7.5",
    left: "L 206.5 26 L 212.5 32 L 206.5 38",
    right: "L 7.5 38 L 1.5 32 L 7.5 26",
  } as const;
  for (const side of ["top", "bottom", "left", "right"] as const) {
    const center = side === "top" || side === "bottom" ? 50 : 25;
    const outline = tooltipSurfacePath(200, 50, 12, side, center, true);
    expect(outline).toContain(arrows[side]);
    expect(outline).toStartWith("M 19 7.5");
    expect(outline).toEndWith("Z");
    expect(tooltipSurfacePath(200, 50, 12, side, center, false)).not.toContain(
      arrows[side],
    );
  }
});

test("rounded corners fit short content and square corners remain valid", () => {
  expect(tooltipSurfacePath(20, 10, 12, "top", 10, false)).toStartWith(
    "M 12 7.5",
  );
  expect(tooltipSurfacePath(20, 10, 0, "top", 10, false)).toStartWith(
    "M 7.5 7.5",
  );
});
