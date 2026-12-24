import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import StardustPurchaseBadge from "./StardustPurchaseBadge";
import { SALE_START, SALE_END, SALE_DAYS } from "@/utils/items/stardustSale";

const render = (boughtAt?: number, itemId = 981) =>
  renderToStaticMarkup(
    <StardustPurchaseBadge itemId={itemId} boughtAt={boughtAt} />,
  );

test("purchase badges use standard styling and comma-formatted amounts without a currency sign", () => {
  expect(render(SALE_START - 1)).toContain("Paid 5,000,000");
  expect(render(SALE_START)).toContain("Paid 5,000,000");
  expect(render(1797966617)).toContain("Paid 4,934,750");
  expect(render(SALE_DAYS[1].startsAt)).toContain("Paid 4,250,000");
  expect(render(SALE_END - 1)).toContain("Paid 1,250,000");
  expect(render(SALE_START)).toContain("bg-button-info");
  expect(render(SALE_START)).not.toContain("Founder");
  expect(render(SALE_START)).not.toContain("$");
});

test("purchase badges omit other items and missing or invalid acquisition times", () => {
  for (const timestamp of [undefined, 0, -1, NaN, Infinity, SALE_END]) {
    expect(render(timestamp)).toBe("");
  }
  expect(render(SALE_START, 982)).toBe("");
});
