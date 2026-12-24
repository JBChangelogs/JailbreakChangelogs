import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { HOLIDAY_EFFECTS_INIT_SCRIPT } from "./holidayEffects";

test("holiday effects are only turned off before paint by a saved 'off'", () => {
  for (const [stored, expected] of [
    ["off", "off"],
    ["on", undefined],
    [null, undefined],
    ["invalid", undefined],
    [new Error("Storage blocked"), undefined],
  ] as const) {
    const attributes = new Map<string, string>();
    runInNewContext(HOLIDAY_EFFECTS_INIT_SCRIPT, {
      localStorage: {
        getItem: () => {
          if (stored instanceof Error) throw stored;
          return stored;
        },
      },
      document: {
        documentElement: {
          setAttribute: (key: string, value: string) =>
            attributes.set(key, value),
        },
      },
    });
    expect(attributes.get("data-holiday-effects")).toBe(expected);
  }
});
