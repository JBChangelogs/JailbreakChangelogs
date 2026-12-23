import React from "react";
import { Icon } from "@/components/ui/IconWrapper";
import Image from "next/image";
import {
  formatFullValue,
  formatPrice,
  getValueChange,
} from "@/utils/trading/values";
import { getDemandColor } from "@/utils/items/badgeColors";
import { TrendChips } from "@/components/Items/TrendChips";
import { RecentChange } from "@/types";
import { hasItemValue } from "@/utils/items/itemValue";

interface ItemValuesProps {
  cashValue: string | null;
  dupedValue: string | null;
  demand: string | null;
  dupedDemand?: string | null;
  trends: string[];
  notes: string | null;
  price: string;
  health: number | null;
  type: string;
  recentChanges?: RecentChange[] | null;
  placementLimit?: number | null;
  children?: React.ReactNode;
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm">
      <dt className="text-secondary-text shrink-0">{label}</dt>
      <dd className="text-primary-text flex min-w-0 flex-wrap items-center justify-end gap-2 text-right font-semibold">
        {children}
      </dd>
    </div>
  );
}

function ItemValues({
  cashValue,
  dupedValue,
  demand,
  dupedDemand,
  trends,
  notes,
  price,
  health,
  type,
  recentChanges,
  placementLimit,
  children,
}: ItemValuesProps) {
  const hasNoPrice = !hasItemValue(price);
  const priceParts = hasNoPrice ? [] : formatPrice(price).split(" / ");
  const values = [
    {
      label: "Cash Value",
      value: cashValue,
      change: getValueChange(recentChanges, "cash_value"),
      demand: !demand || demand === "N/A" ? "Unknown" : demand,
    },
    {
      label: "Duped Value",
      value: dupedValue,
      change: getValueChange(recentChanges, "duped_value"),
      demand: dupedDemand || "N/A",
    },
  ];

  return (
    <div className="space-y-4">
      <h3 className="text-primary-text text-2xl font-bold">Item Values</h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {values.map(({ label, value, change, demand }) => (
          <div
            key={label}
            className="border-border-card bg-secondary-bg rounded-lg border p-4"
          >
            <div className="flex min-h-6 flex-wrap items-center gap-2">
              <h4 className="text-secondary-text text-sm font-medium">
                {label}
              </h4>
              {change && change.difference !== 0 && (
                <span
                  className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs leading-none font-semibold ${
                    change.difference > 0
                      ? "bg-status-success text-button-success-text"
                      : "bg-status-error text-button-danger-text"
                  }`}
                >
                  {change.difference > 0 ? "+" : "-"}
                  {Math.abs(change.difference).toLocaleString("en-US")}
                </span>
              )}
            </div>
            <p className="text-primary-text mt-1 text-3xl font-bold break-words tabular-nums">
              {formatFullValue(value)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-secondary-text">Demand</span>
              <span
                className={`${getDemandColor(demand === "N/A" ? "Unknown" : demand)} inline-flex min-h-6 max-w-full items-center rounded-md px-2 text-xs font-semibold break-words`}
              >
                {demand}
              </span>
            </div>
          </div>
        ))}
      </div>

      <dl className="border-border-card bg-secondary-bg divide-border-card divide-y rounded-lg border px-4">
        <DetailRow label="Trend">
          <TrendChips
            trends={trends}
            className="justify-end gap-2"
            chipClassName="inline-flex h-6 items-center rounded-md px-2 text-xs leading-none font-semibold"
          />
        </DetailRow>
        {hasItemValue(notes) && (
          <DetailRow label="Notes">
            <span className="min-w-0 text-left leading-relaxed font-normal break-words whitespace-pre-wrap">
              {notes}
            </span>
          </DetailRow>
        )}
      </dl>

      {children}

      <dl className="border-border-card bg-secondary-bg divide-border-card divide-y rounded-lg border px-4">
        <DetailRow label="Original Price">
          {hasNoPrice
            ? formatPrice(price)
            : priceParts.map((part, index) => {
                const lowerPart = part.toLowerCase();
                return (
                  <React.Fragment key={index}>
                    {index > 0 && <span>/</span>}
                    <span className="inline-flex items-center gap-1.5">
                      {lowerPart.includes("robux") ? (
                        <Image
                          src="/assets/icons/Robux_Icon.webp"
                          alt="Robux"
                          width={16}
                          height={16}
                          className="h-4 w-4"
                        />
                      ) : (
                        !part.includes("$") &&
                        lowerPart !== "free" && (
                          <Icon
                            icon="heroicons:banknotes"
                            className="h-4 w-4"
                          />
                        )
                      )}
                      {part}
                    </span>
                  </React.Fragment>
                );
              })}
        </DetailRow>
        {type.toLowerCase() === "vehicle" && (
          <DetailRow label="Vehicle Health">{health || "???"}</DetailRow>
        )}
        {type === "Furniture" && placementLimit != null && (
          <DetailRow label="Placement Limit">{placementLimit}</DetailRow>
        )}
      </dl>
    </div>
  );
}

export default React.memo(ItemValues);
