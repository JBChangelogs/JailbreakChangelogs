export const STARDUST_ITEM_ID = 981;

const DAY = 86400;
export const START_PRICE = 5_000_000;
export const FINAL_PRICE = 1_250_000;
export const DAILY_DROP = 750_000;
// Dec 23 2026, 6:05 AM NZDT
export const SALE_START = Date.UTC(2026, 11, 22, 17, 5) / 1000;

export interface SaleBonus {
  label: string;
  item?: { type: string; name: string };
}

const PLAQUE: SaleBonus = { label: "Founders Plaque" };
const DRIFT: SaleBonus = {
  label: "Orbital Entry Drift",
  item: { type: "Drift", name: "Orbital Entry" },
};
const SKIN: SaleBonus = {
  label: "Snowdrift Vehicle Skin",
  item: { type: "Texture", name: "Snowdrift" },
};
const RIMS: SaleBonus = {
  label: "Zero-G Rims",
  item: { type: "Rim", name: "Zero-G" },
};

export const SALE_DAYS = [
  [PLAQUE, DRIFT, SKIN, RIMS],
  [DRIFT, SKIN, RIMS],
  [SKIN, RIMS],
  [SKIN, RIMS],
  [SKIN],
  [],
].map((bonuses, index) => ({
  day: index + 1,
  startsAt: SALE_START + index * DAY,
  price: START_PRICE - index * DAILY_DROP,
  bonuses,
}));

export const SALE_END = SALE_START + SALE_DAYS.length * DAY;

export function getStardustSale(now: number) {
  if (!(now >= SALE_START && now < SALE_END)) return null;
  const elapsed = now - SALE_START;
  const day = Math.floor(elapsed / DAY) + 1;
  const { bonuses } = SALE_DAYS[day - 1];
  const lastBonusDay = SALE_DAYS.findLastIndex(
    (saleDay) => saleDay.bonuses.length === bonuses.length,
  );
  return {
    day,
    // The game rounds the amount dropped, not the price, down to $10
    price: Math.max(
      FINAL_PRICE,
      START_PRICE - Math.floor((elapsed * DAILY_DROP) / (DAY * 10)) * 10,
    ),
    bonuses,
    bonusesEndAt: SALE_START + (lastBonusDay + 1) * DAY,
  };
}

export function getStardustPaidPrice(boughtAt?: number) {
  if (!boughtAt) return undefined;
  return getStardustSale(Math.max(boughtAt, SALE_START))?.price;
}

export function getStardustPriceTime(price: number) {
  if (!(price >= FINAL_PRICE && price <= START_PRICE)) return null;
  const drop = Math.ceil((START_PRICE - price) / 10) * 10;
  return SALE_START + Math.ceil((drop * DAY) / DAILY_DROP);
}

export function parsePrice(text: string) {
  const match = /^\$?(\d+(?:\.\d+)?)([mk]?)$/i.exec(text.replace(/[\s,]/g, ""));
  if (!match) return NaN;
  const unit = { m: 1_000_000, k: 1000 }[match[2].toLowerCase()] ?? 1;
  return Math.round(Number(match[1]) * unit);
}
