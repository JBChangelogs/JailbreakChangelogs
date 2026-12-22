import { expect, test } from "bun:test";
import { getStardustSale, SALE_END, SALE_START } from "./stardustSale";

test("Stardust price drops linearly by 750k a day and stops at the sale end", () => {
  expect(getStardustSale(SALE_START - 1)).toBeNull();
  expect(getStardustSale(SALE_START)).toEqual({ day: 1, price: 5_000_000 });
  expect(getStardustSale(SALE_START + 1)?.price).toBe(4_999_991);
  expect(getStardustSale(SALE_START + 86399)?.day).toBe(1);
  expect(getStardustSale(SALE_START + 86400)).toEqual({
    day: 2,
    price: 4_250_000,
  });
  expect(getStardustSale(SALE_START + 5 * 86400)).toEqual({
    day: 6,
    price: 1_250_000,
  });
  expect(getStardustSale(SALE_END - 1)?.day).toBe(6);
  expect(getStardustSale(SALE_END)).toBeNull();
});
