import { expect, test } from "bun:test";
import { parseSavedHyperchromePity } from "./hyperchrome";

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
