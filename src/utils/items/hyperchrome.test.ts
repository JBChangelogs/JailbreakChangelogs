import { expect, test } from "bun:test";
import { calculatePityOutlook, parseSavedHyperchromePity } from "./hyperchrome";

test("restores valid saved pity and drops anything malformed", () => {
  const green = { level: "1", pity: "26.1", small: true } as const;
  const over = { level: "0", pity: "100.1", small: false } as const;
  const unknownLevel = { level: "", pity: "40", small: false } as const;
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

test("converts pity between server sizes", () => {
  expect(calculatePityOutlook(1, 32.7, false, false)).toEqual({
    left: 319,
    oneIn: 378,
    average: 216,
  });
  expect(calculatePityOutlook(1, 32.7, false, true).left).toBe(562);
  expect(calculatePityOutlook(1, 32.7, true, true).left).toBe(482);
  expect(calculatePityOutlook(0, 0, false, false).left).toBe(224);
  expect(calculatePityOutlook(0, 100.1, false, false).left).toBe(0);
  expect(calculatePityOutlook(0, 66, true, false).left).toBe(0);
});
