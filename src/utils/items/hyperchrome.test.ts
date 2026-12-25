import { expect, test } from "bun:test";
import { calculatePityOutlook, parseSavedHyperchromePity } from "./hyperchrome";

test("restores valid saved pity and drops anything malformed", () => {
  const green = { level: "1", pity: "26.1" } as const;
  const over = { level: "0", pity: "100.1" } as const;
  const unknownLevel = { level: "", pity: "40" } as const;
  expect(
    parseSavedHyperchromePity(
      JSON.stringify({
        selected: "HyperGreen",
        colors: {
          HyperGreen: green,
          HyperBlue: unknownLevel,
          HyperOrange: over,
          HyperRed: { level: "9", pity: "5" },
          HyperPink: { level: "1", pity: "500" },
          Unknown: green,
        },
      }),
    ),
  ).toEqual({
    selected: "HyperGreen",
    colors: {
      HyperGreen: green,
      HyperBlue: unknownLevel,
      HyperOrange: over,
    },
  });
  for (const raw of [null, "{oops", "3", '{"selected":"Nope"}']) {
    expect(parseSavedHyperchromePity(raw)).toEqual({
      selected: null,
      colors: {},
    });
  }
});

test("works out what is left in each server size", () => {
  expect(calculatePityOutlook(1, 32.7, false)).toEqual({
    left: 319,
    oneIn: 378,
    average: 216,
  });
  expect(calculatePityOutlook(1, 32.7, true)).toEqual({
    left: 482,
    oneIn: 573,
    average: 326,
  });
  expect(calculatePityOutlook(0, 0, false).left).toBe(224);
  expect(calculatePityOutlook(0, 99.7, false).left).toBe(1);
  expect(calculatePityOutlook(0, 100.1, false).left).toBe(0);
});
