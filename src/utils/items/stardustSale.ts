export const STARDUST_ITEM_ID = 981;

const DAY = 86400;
const START_PRICE = 5_000_000;
export const DAILY_DROP = 750_000;
// Dec 23 2026, 6:05 AM NZDT
export const SALE_START = Date.UTC(2026, 11, 22, 17, 5) / 1000;

const DRIFT = "Orbital Reentry Drift";
const SKIN = "Snowdrift Vehicle Skin";
const RIMS = "Zero-G Rims";

export const SALE_DAYS = [
  ["Founders Plaque", DRIFT, SKIN, RIMS],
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
  if (now < SALE_START || now >= SALE_END) return null;
  const elapsed = now - SALE_START;
  return {
    day: Math.floor(elapsed / DAY) + 1,
    price: Math.round(START_PRICE - (elapsed * DAILY_DROP) / DAY),
  };
}
