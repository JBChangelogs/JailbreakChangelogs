"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/IconWrapper";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { demandOrder, trendOrder } from "@/utils/trading/values";
import { FilterSort } from "@/types";
import { trendDescriptions } from "@/utils/trading/tradingDefinitions";
import {
  getDemandCssColor,
  getTrendCssColor,
  getTrendColor,
} from "@/utils/items/badgeColors";

interface TradingGuidesProps {
  selectedFilterSorts: FilterSort[];
  onToggleFilterSort: (filterSort: FilterSort) => void;
  onScrollToSearch: () => void;
}

const tradingTerms = [
  {
    term: "Demand",
    description: "A measurement of how desired an item is in trading",
  },
  {
    term: "Lowball",
    description:
      "When someone offers for your items but their side is lower in value and or demand",
  },
  {
    term: "Avoided",
    description:
      "Items that traders generally avoid, typically due to low demand",
  },
  {
    term: "Overpay(s)",
    description:
      "When one party offers additional value on top of an item's base value, usually due to a difference in demand between the two parties",
  },
  {
    term: "Base value",
    description:
      "The flat value of an item without factoring in its pull power",
  },
  {
    term: "Pull power / Pull value",
    description:
      "The highest value an item can consistently obtain in trades based on current market demand and offers",
  },
  { term: "LF", description: "Looking for" },
  { term: "D", description: "Duped; items that are duped" },
  { term: "C", description: "Clean; items that are not duped" },
  { term: "TR", description: "Trading" },
  { term: "IA", description: "Instant accept" },
  { term: "AA", description: "Auto Accept" },
  { term: "MLF", description: "Mainly looking for" },
  { term: "NLF", description: "Not looking for" },
  {
    term: "W",
    description:
      "Win; a trade in which one side clearly receives greater overall value or demand",
  },
  {
    term: "L",
    description:
      "Loss; a trade in which one side clearly receives lower overall value or demand",
  },
  {
    term: "F",
    description: "Fair; a trade balanced in value and/or demand",
  },
  {
    term: "WFL",
    description:
      "Win/Fair/Loss. Asking if a particular trade is or was good (e.g: Was this a win, fair, or loss?)",
  },
  {
    term: "Adds",
    description:
      "Additional items included in a trade to compensate for a value or demand imbalance",
  },
  {
    term: "Downgrade",
    description: "Trading one high-value item for multiple lower-value items",
  },
  {
    term: "Upgrade",
    description: "Trading multiple lower-value items for one higher-value item",
  },
];

function TradingGuides({
  selectedFilterSorts,
  onToggleFilterSort,
  onScrollToSearch,
}: TradingGuidesProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const getDemandValue = (demand: string): string => {
    switch (demand) {
      case "Close To None":
        return "demand-close-to-none";
      case "Very Low":
        return "demand-very-low";
      case "Low":
        return "demand-low";
      case "Below Average":
        return "demand-below-average";
      case "Average":
        return "demand-average";
      case "Decent":
        return "demand-decent";
      case "High":
        return "demand-high";
      case "Very High":
        return "demand-very-high";
      default:
        return "demand-close-to-none";
    }
  };

  const handleDemandClick = (demand: string) => {
    onToggleFilterSort(getDemandValue(demand) as FilterSort);
    onScrollToSearch();
  };

  const getTrendValue = (trend: string): string => {
    switch (trend) {
      case "Dropping":
        return "trend-dropping";
      case "Unstable":
        return "trend-unstable";
      case "Hoarded":
        return "trend-hoarded";
      case "Manipulated":
        return "trend-manipulated";
      case "Stable":
        return "trend-stable";
      case "Recovering":
        return "trend-recovering";
      case "Rising":
        return "trend-rising";
      case "Hyped":
        return "trend-hyped";
      case "Projected":
        return "trend-projected";
      default:
        return "trend-stable";
    }
  };

  const handleTrendClick = (trend: string) => {
    onToggleFilterSort(getTrendValue(trend) as FilterSort);
    onScrollToSearch();
  };

  return (
    <div>
      {/* Collapsible Header */}
      <button
        onClick={() => {
          const newExpanded = !isExpanded;
          if (newExpanded) {
            window.rybbit?.event("Trading Guides Expanded");
          }
          setIsExpanded(newExpanded);
        }}
        aria-expanded={isExpanded}
        className="border-border-card bg-tertiary-bg hover:bg-quaternary-bg group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Icon
            icon="heroicons:book-open"
            className="text-link h-5 w-5 shrink-0"
            inline={true}
          />
          <div className="min-w-0">
            <h3 className="text-primary-text text-base font-semibold">
              Trading Guides & Information
            </h3>
            <p className="text-secondary-text text-xs">
              Demand levels, trend levels, trading terms and trader notes
            </p>
          </div>
        </div>
        <span className="text-link group-hover:text-link-hover inline-flex shrink-0 items-center gap-1 text-sm font-medium">
          {isExpanded ? "Hide" : "Show"}
          <Icon
            icon={
              isExpanded
                ? "heroicons-outline:chevron-up"
                : "heroicons-outline:chevron-down"
            }
            className="h-4 w-4"
            inline={true}
          />
        </span>
      </button>

      {isExpanded && (
        <Tabs defaultValue="demand" className="mt-4">
          <div className="w-full overflow-x-auto">
            <TabsList fullWidth className="w-full min-w-0">
              <TabsTrigger value="demand" fullWidth>
                Demand Levels
              </TabsTrigger>
              <TabsTrigger value="trends" fullWidth>
                Trend Levels
              </TabsTrigger>
              <TabsTrigger value="terms" fullWidth>
                Trading Terms
              </TabsTrigger>
              <TabsTrigger value="notes" fullWidth>
                Trader Notes
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="demand" className="mt-4">
            <div className="min-w-0">
              <h3 className="text-primary-text mb-2 text-base font-semibold">
                Demand Levels Guide
              </h3>
              <div className="mb-2 flex flex-wrap gap-2">
                {demandOrder.map((demand) => {
                  const selected = selectedFilterSorts.includes(
                    getDemandValue(demand) as FilterSort,
                  );
                  return (
                    <button
                      key={demand}
                      onClick={() => handleDemandClick(demand)}
                      aria-pressed={selected}
                      className={`bg-tertiary-bg text-primary-text flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-all hover:bg-(--hover-bg) focus:outline-none ${
                        selected ? "ring-2" : ""
                      }`}
                      style={
                        {
                          borderColor: getDemandCssColor(demand),
                          "--tw-ring-color": getDemandCssColor(demand),
                          "--hover-bg": `color-mix(in srgb, ${getDemandCssColor(demand)} 10%, transparent)`,
                        } as React.CSSProperties
                      }
                    >
                      <span className="text-sm font-semibold">{demand}</span>
                      {selected && (
                        <Icon
                          icon="heroicons:check"
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-secondary-text text-sm">
                <strong>Note:</strong> Demand levels are ranked from lowest to
                highest. Items with higher demand are generally easier to trade
                and may have better values.
              </p>
              <p className="text-secondary-text mt-3 text-xs italic">
                This is NOT an official list, it is 100% community based, and
                some values may be outdated.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="trends" className="mt-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {trendOrder.map((trend) => {
                const selected = selectedFilterSorts.includes(
                  getTrendValue(trend) as FilterSort,
                );
                return (
                  <button
                    key={trend}
                    onClick={() => handleTrendClick(trend)}
                    aria-pressed={selected}
                    className={`bg-secondary-bg relative flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-2 text-left transition-all hover:bg-(--hover-bg) focus:outline-none ${
                      selected ? "ring-2" : ""
                    }`}
                    style={
                      {
                        borderColor: getTrendCssColor(trend),
                        "--tw-ring-color": getTrendCssColor(trend),
                        "--hover-bg": `color-mix(in srgb, ${getTrendCssColor(trend)} 10%, transparent)`,
                      } as React.CSSProperties
                    }
                  >
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold tracking-wider uppercase ${getTrendColor(trend)}`}
                    >
                      {trend}
                    </span>
                    <p className="text-secondary-text text-xs leading-snug">
                      {trendDescriptions[trend]}
                    </p>
                    {selected && (
                      <Icon
                        icon="heroicons:check"
                        className="text-primary-text absolute top-2 right-2 h-4 w-4"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="terms" className="mt-4">
            <div className="max-h-60 overflow-y-auto">
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
                {tradingTerms.map((item) => (
                  <div
                    key={item.term}
                    className="border-border-secondary border-b pb-2 last:border-0 md:border-0 md:pb-0"
                  >
                    <span className="text-link font-bold">{item.term}: </span>
                    <span className="text-secondary-text text-sm">
                      {item.description}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="notes" className="mt-4">
            <ul className="text-secondary-text list-inside list-disc space-y-1 text-sm">
              <li>This is NOT an official list, it is 100% community based</li>
              <li>
                Some values may be outdated but we do our best to make sure
                it&apos;s accurate as possible
              </li>
              <li>
                Please don&apos;t 100% rely on the value list, use your own
                judgment as well
              </li>
              <li>
                If an item&apos;s duped value is marked as &quot;N/A&quot;, it
                means the duped value is the same as the clean value
              </li>
            </ul>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default React.memo(TradingGuides);
