"use client";

import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { formatTime, TimeBlocks } from "@/components/Seasons/SeasonCountdown";
import {
  DAILY_DROP,
  FINAL_PRICE,
  getStardustSale,
  SALE_DAYS,
  SALE_END,
} from "@/utils/items/stardustSale";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function InlineTimeLeft({ left }: { left: number }) {
  const { days, hours, minutes, seconds } = formatTime(left);
  const units = [
    { value: days, suffix: "d", tensMax: undefined },
    { value: hours, suffix: "h", tensMax: 2 },
    { value: minutes, suffix: "m", tensMax: 5 },
    { value: seconds, suffix: "s", tensMax: 5 },
  ];
  return (
    <span
      className={`inline-flex items-baseline gap-x-1 tabular-nums ${left < 86400 ? "text-status-error in-data-[scheme=dark]:text-button-danger" : ""}`}
    >
      {units.slice(days ? 0 : 1).map(({ value, suffix, tensMax }) => (
        <NumberFlow
          key={suffix}
          translate="no"
          value={value}
          suffix={suffix}
          trend={-1}
          digits={tensMax ? { 1: { max: tensMax } } : undefined}
          format={{ minimumIntegerDigits: tensMax ? 2 : 1 }}
        />
      ))}
      <span>left</span>
    </span>
  );
}

export default function StardustSaleCard() {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  const sale = now === null ? null : getStardustSale(now);
  if (now === null || !sale) return null;

  return (
    <section
      aria-labelledby="stardust-sale-title"
      className="border-border-card bg-secondary-bg mt-3 rounded-lg border p-4"
    >
      <h3
        id="stardust-sale-title"
        className="text-secondary-text text-sm font-medium"
      >
        Estimated in-game price right now
      </h3>
      <NumberFlow
        translate="no"
        value={sale.price}
        trend={-1}
        locales="en-US"
        format={{
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }}
        className="text-primary-text text-4xl font-bold tabular-nums"
      />
      <p className="text-secondary-text text-sm">
        {sale.price > FINAL_PRICE
          ? `Drops about $${(DAILY_DROP / 86400).toFixed(2)} every second`
          : "Final price until it leaves"}
      </p>

      <div className="border-border-card mt-3 border-t pt-3">
        <span className="text-secondary-text text-sm font-medium">
          Leaves in
        </span>
        <TimeBlocks time={formatTime(SALE_END - now)} />
      </div>

      <p className="text-secondary-text mt-3 text-sm">
        <span className="text-primary-text font-semibold">
          Day {sale.day} bonuses
          {sale.bonuses.length > 0 && (
            <>
              {" "}
              (<InlineTimeLeft left={sale.bonusesEndAt - now} />)
            </>
          )}
          :
        </span>{" "}
        {sale.bonuses.join(", ") || "None"}
      </p>

      <details className="mt-3">
        <summary className="text-link hover:text-link-hover w-fit cursor-pointer text-sm font-medium">
          Prices and bonuses for all 6 days
        </summary>
        <p className="text-secondary-text mt-2 text-xs">
          Start times are in your local time
        </p>
        <ol className="divide-border-card mt-2 divide-y">
          {SALE_DAYS.map(({ day, startsAt, price, bonuses }) => (
            <li
              key={day}
              aria-current={day === sale.day ? "date" : undefined}
              className={`py-2 text-sm ${day < sale.day ? "opacity-60" : ""}`}
            >
              <div className="text-primary-text flex flex-wrap justify-between gap-x-3 font-semibold">
                <span>
                  Day {day}
                  {day === sale.day && " (now)"}
                  {day < sale.day && " (ended)"}
                  <span className="text-secondary-text font-normal">
                    {" "}
                    {dateFormat.format(startsAt * 1000)}
                  </span>
                </span>
                <span className="tabular-nums">
                  {price > FINAL_PRICE ? "From" : "Final"} $
                  {price.toLocaleString("en-US")}
                </span>
              </div>
              <div className="text-secondary-text">
                {bonuses.join(", ") || "No bonus items"}
              </div>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
