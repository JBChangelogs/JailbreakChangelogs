import { expect, test } from "bun:test";
import {
  getStardustPaidPrice,
  getStardustPriceTime,
  getStardustSale,
  parsePrice,
  SALE_END,
  SALE_START,
} from "./stardustSale";

const DAY = 86400;

test("Stardust price drops by 750k a day in $10 steps and stops at the sale end", () => {
  expect(getStardustSale(SALE_START - 1)).toBeNull();
  expect(getStardustSale(SALE_START)).toMatchObject({
    day: 1,
    price: 5_000_000,
  });
  expect(getStardustSale(SALE_START + 1)?.price).toBe(5_000_000);
  expect(getStardustSale(SALE_START + 2)?.price).toBe(4_999_990);
  // In game: $4,673,240 within the second showing 5d 13h 32m 38s left
  expect(
    getStardustSale(SALE_END - (5 * DAY + 13 * 3600 + 32 * 60 + 38))?.price,
  ).toBe(4_673_250);
  expect(
    getStardustSale(SALE_END - (5 * DAY + 13 * 3600 + 32 * 60 + 37))?.price,
  ).toBe(4_673_240);
  expect(getStardustSale(SALE_START + DAY - 1)?.day).toBe(1);
  expect(getStardustSale(SALE_START + DAY)).toMatchObject({
    day: 2,
    price: 4_250_000,
  });
  expect(getStardustSale(SALE_START + 5 * DAY)).toMatchObject({
    day: 6,
    price: 1_250_000,
  });
  expect(getStardustSale(SALE_START + 5 * DAY - 1)?.price).toBe(1_250_010);
  expect(getStardustSale(SALE_START + 5 * DAY - 2)?.price).toBe(1_250_020);
  expect(getStardustSale(SALE_END - 1)?.price).toBe(1_250_000);
  expect(getStardustSale(SALE_END)).toBeNull();
  expect(getStardustSale(Number.NaN)).toBeNull();
});

test("Stardust bonuses end when the next day offers fewer, so days 3 and 4 share one deadline", () => {
  const endDays = [0, 1, 2, 3, 4, 5].map(
    (day) =>
      (getStardustSale(SALE_START + day * DAY)!.bonusesEndAt - SALE_START) /
      DAY,
  );
  expect(endDays).toEqual([1, 2, 4, 4, 5, 6]);
});

test("Stardust price lookup returns the first second the price reaches a value", () => {
  expect(getStardustPriceTime(5_000_001)).toBeNull();
  expect(getStardustPriceTime(1_249_999)).toBeNull();
  expect(getStardustPriceTime(Number.NaN)).toBeNull();
  expect(getStardustPriceTime(5_000_000)).toBe(SALE_START);
  expect(getStardustPriceTime(4_250_000)).toBe(SALE_START + DAY);
  expect(getStardustPriceTime(1_250_000)).toBe(SALE_START + 5 * DAY);
  const time = getStardustPriceTime(4_673_240)!;
  expect(getStardustSale(time)?.price).toBe(4_673_240);
  expect(getStardustSale(time - 1)?.price).toBe(4_673_250);
  expect(getStardustPriceTime(4_999_999)).toBe(SALE_START + 2);
  expect(getStardustPriceTime(1_250_001)).toBe(SALE_START + 5 * DAY);
});

test("Stardust paid price is full price before the sale start and unknown without a sale time", () => {
  expect(getStardustPaidPrice(1797958428)).toBe(5_000_000);
  expect(getStardustPaidPrice(SALE_START + DAY)).toBe(4_250_000);
  expect(getStardustPaidPrice(SALE_END)).toBeUndefined();
  expect(getStardustPaidPrice(undefined)).toBeUndefined();
  expect(getStardustPaidPrice(0)).toBeUndefined();
});

test("Stardust price input accepts commas, a dollar sign and m or k", () => {
  for (const text of ["3000000", "$3,000,000", "3m", "3.0 M", "3000k"]) {
    expect(parsePrice(text)).toBe(3_000_000);
  }
  expect(parsePrice("4.67324m")).toBe(4_673_240);
  for (const text of ["", "m", "abc", "3.000.000", "-3m"]) {
    expect(parsePrice(text)).toBeNaN();
  }
});
