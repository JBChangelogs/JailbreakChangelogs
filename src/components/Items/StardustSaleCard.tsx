"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { format, startOfDay } from "date-fns";
import { formatTime, TimeBlocks } from "@/components/Seasons/SeasonCountdown";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/IconWrapper";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DAILY_DROP,
  FINAL_PRICE,
  getStardustPriceTime,
  getStardustSale,
  parsePrice,
  SALE_DAYS,
  SALE_END,
  SALE_START,
  START_PRICE,
  type SaleBonus,
} from "@/utils/items/stardustSale";
import {
  getDriftVideoPath,
  getItemImagePath,
  handleImageError,
} from "@/utils/ui/images";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const timeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

const formatPrice = (price: number) => `$${price.toLocaleString("en-US")}`;

const itemHref = ({ type, name }: NonNullable<SaleBonus["item"]>) =>
  `/item/${encodeURIComponent(type)}/${encodeURIComponent(name)}`;

function BonusTile({ bonus: { label, item } }: { bonus: SaleBonus }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const className =
    "bg-tertiary-bg border-border-card text-primary-text flex h-full min-h-12 items-center gap-2 rounded-md border p-1.5 text-xs font-medium sm:text-sm";
  if (!item) return <span className={className}>{label}</span>;
  return (
    <Link
      href={itemHref(item)}
      prefetch={false}
      className={`${className} group/bonus hover:bg-quaternary-bg transition-colors`}
      onMouseEnter={() => {
        videoRef.current?.play().catch(() => {});
      }}
      onMouseLeave={() => {
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        }
      }}
    >
      <div
        aria-hidden="true"
        className="relative h-9 w-16 shrink-0 overflow-hidden rounded"
      >
        <Image
          src={getItemImagePath(item.type, item.name, true)}
          alt=""
          fill
          className="object-cover"
          onError={handleImageError}
        />
        {item.type === "Drift" && (
          <video
            ref={videoRef}
            src={getDriftVideoPath(item.name, true)}
            loop
            muted
            playsInline
            preload="none"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover/bonus:opacity-100"
          />
        )}
      </div>
      {label}
    </Link>
  );
}

function BonusGrid({ bonuses }: { bonuses: SaleBonus[] }) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-2">
      {bonuses.map((bonus) => (
        <li key={bonus.label}>
          <BonusTile bonus={bonus} />
        </li>
      ))}
    </ul>
  );
}

const fieldClassName =
  "border-border-card bg-tertiary-bg text-primary-text hover:border-border-focus focus-visible:border-button-info hover:bg-tertiary-bg! active:bg-tertiary-bg! h-10 w-full justify-between rounded-lg border px-3 text-sm font-normal";

const pad = (value: number) => String(value).padStart(2, "0");

function TimeSelect({
  label,
  count,
  value,
  onChange,
}: {
  label: string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <DropdownMenu>
      <div className="min-w-0 flex-1">
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={`${label} ${pad(value)}`}
            className={`${fieldClassName} tabular-nums`}
          >
            {pad(value)}
            <Icon icon="heroicons:chevron-down" />
          </Button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent
        align="start"
        className="max-h-64 w-(--radix-popper-anchor-width) min-w-(--radix-popper-anchor-width)"
      >
        <DropdownMenuRadioGroup
          value={String(value)}
          onValueChange={(next) => onChange(Number(next))}
        >
          {Array.from({ length: count }, (_, option) => (
            <DropdownMenuRadioItem
              key={option}
              value={String(option)}
              className="tabular-nums"
            >
              {pad(option)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SaleCalculator() {
  const id = useId();
  const [date, setDate] = useState<Date>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [hour, setHour] = useState(() => new Date().getHours());
  const [minute, setMinute] = useState(() => new Date().getMinutes());
  const [price, setPrice] = useState("");
  const [priceLeft, setPriceLeft] = useState(false);
  const firstDay = startOfDay(SALE_START * 1000);
  const lastDay = startOfDay((SALE_END - 1) * 1000);
  const sale = date
    ? getStardustSale(
        Math.floor(new Date(date).setHours(hour, minute, 0, 0) / 1000),
      )
    : null;
  const priceTime = price ? getStardustPriceTime(parsePrice(price)) : null;

  return (
    <details className="mt-3">
      <summary className="text-link hover:text-link-hover w-fit cursor-pointer text-sm font-medium">
        Price calculator
      </summary>
      <div className="mt-2">
        <label
          id={`${id}-time-label`}
          htmlFor={`${id}-time`}
          className="text-secondary-text text-sm font-medium"
        >
          Price at a date and time
        </label>
        <div className="mt-1 flex flex-wrap gap-2">
          <div className="min-w-44 flex-[2_1_11rem]">
            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  id={`${id}-time`}
                  type="button"
                  variant="ghost"
                  aria-labelledby={`${id}-time-label ${id}-time-value`}
                  className={fieldClassName}
                >
                  <span
                    id={`${id}-time-value`}
                    className={date ? undefined : "text-secondary-text"}
                  >
                    {date ? format(date, "PPP") : "Pick a date"}
                  </span>
                  <Icon icon="heroicons:chevron-down" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                collisionPadding={16}
                className="border-border-card bg-secondary-bg w-auto p-0"
              >
                <Calendar
                  mode="single"
                  selected={date}
                  defaultMonth={date ?? firstDay}
                  startMonth={firstDay}
                  endMonth={lastDay}
                  onSelect={(next) => {
                    setDate(next);
                    setIsDatePickerOpen(false);
                  }}
                  disabled={(day) => day < firstDay || day > lastDay}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex flex-[1_1_9rem] items-center gap-1">
            <TimeSelect
              label="Hour"
              count={24}
              value={hour}
              onChange={setHour}
            />
            <span aria-hidden="true" className="text-secondary-text text-sm">
              :
            </span>
            <TimeSelect
              label="Minute"
              count={60}
              value={minute}
              onChange={setMinute}
            />
          </div>
        </div>
        {date &&
          (sale ? (
            <>
              <p className="text-primary-text mt-1 text-sm font-semibold tabular-nums">
                {formatPrice(sale.price)}
                <span className="text-secondary-text font-normal">
                  {" "}
                  on day {sale.day}
                </span>
              </p>
              <p className="text-secondary-text mt-2 text-sm">
                {sale.bonuses.length > 0
                  ? "Bonuses at that time"
                  : "No bonuses at that time"}
              </p>
              {sale.bonuses.length > 0 && <BonusGrid bonuses={sale.bonuses} />}
            </>
          ) : (
            <p className="text-secondary-text mt-1 text-sm">
              Outside sale window
            </p>
          ))}
      </div>
      <div className="mt-3">
        <label
          htmlFor={`${id}-price`}
          className="text-secondary-text text-sm font-medium"
        >
          When it reaches a price
        </label>
        <Input
          id={`${id}-price`}
          placeholder="3,000,000 or 3m"
          autoComplete="off"
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
            setPriceLeft(false);
          }}
          onBlur={() => setPriceLeft(true)}
          className="mt-1"
        />
        {priceTime !== null && (
          <p className="text-primary-text mt-1 text-sm font-semibold">
            {timeFormat.format(priceTime * 1000)}
            <span className="text-secondary-text font-normal">
              {" "}
              (your local time)
            </span>
          </p>
        )}
        {price && priceTime === null && priceLeft && (
          <p className="text-form-error mt-1 text-sm">
            Enter a price between {formatPrice(FINAL_PRICE)} and{" "}
            {formatPrice(START_PRICE)}
          </p>
        )}
      </div>
    </details>
  );
}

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

      <h4 className="text-primary-text mt-3 text-sm font-semibold">
        Day {sale.day} bonuses
        {sale.bonuses.length > 0 ? (
          <>
            {" "}
            (<InlineTimeLeft left={sale.bonusesEndAt - now} />)
          </>
        ) : (
          ": None"
        )}
      </h4>
      {sale.bonuses.length > 0 && <BonusGrid bonuses={sale.bonuses} />}

      <SaleCalculator />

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
                {bonuses.length === 0 && "No bonus items"}
                {bonuses.map(({ label, item }, index) => (
                  <Fragment key={label}>
                    {index > 0 && ", "}
                    {item ? (
                      <Link
                        href={itemHref(item)}
                        prefetch={false}
                        className="text-link hover:text-link-hover hover:underline"
                      >
                        {label}
                      </Link>
                    ) : (
                      label
                    )}
                  </Fragment>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
