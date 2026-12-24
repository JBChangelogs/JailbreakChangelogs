"use client";

import { useId, useMemo, useState } from "react";
import type { FilterSort } from "@/types";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/IconWrapper";
import {
  DEFAULT_MAX_VALUE_RANGE,
  ValueRangeFilter,
} from "@/components/Values/ValueRangeFilter";
import { AdvancedFilterChip } from "@/components/Values/AdvancedFilterChip";
import { SeasonFilterChip } from "@/components/Values/SeasonFilterChip";
import {
  chipFilterOptions,
  type FilterGroup,
} from "@/components/Values/valuesFilterOptions";

export function BrowseItemFilters({
  advancedFilterGroups,
  seasonFilterGroups,
  filters,
  onToggle,
  onClear,
  minValue,
  maxValue,
  onRangeChange,
}: {
  advancedFilterGroups: FilterGroup[];
  seasonFilterGroups: FilterGroup[];
  filters: FilterSort[];
  onToggle: (filter: FilterSort) => void;
  onClear: () => void;
  minValue?: number;
  maxValue?: number;
  onRangeChange: (min?: number, max?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rangeValue = useMemo(
    () => [minValue ?? 0, maxValue ?? DEFAULT_MAX_VALUE_RANGE],
    [minValue, maxValue],
  );
  const active =
    filters.length > 0 || minValue !== undefined || maxValue !== undefined;
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={open ? "default" : "secondary"}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <Icon icon="rivet-icons:filter" /> Filter
        </Button>
        {chipFilterOptions
          .filter((option) => option.value !== "name-untradeable-items")
          .map((option) =>
            option.value === "name-seasonal-items" ? (
              <SeasonFilterChip
                key={option.value}
                option={option}
                seasonFilterGroups={seasonFilterGroups}
                filters={filters}
                onToggle={onToggle}
              />
            ) : (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant={
                  filters.includes(option.value) ? "default" : "secondary"
                }
                aria-pressed={filters.includes(option.value)}
                onClick={() => onToggle(option.value)}
              >
                <Icon icon={option.icon} style={{ color: option.iconColor }} />
                {option.label}
              </Button>
            ),
          )}
        {active && (
          <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
      <div
        id={panelId}
        hidden={!open}
        className="border-border-card bg-secondary-bg space-y-4 rounded-lg border p-4"
      >
        {advancedFilterGroups.map((group) => {
          const selected = group.options
            .filter((option) => filters.includes(option.value))
            .map((option) => option.value);
          return (
            <fieldset key={group.label}>
              <legend className="text-primary-text mb-2 flex items-center gap-3 text-sm font-medium">
                <span>
                  {group.label === "Demand" ? "Demand (clean)" : group.label}
                  {selected.length > 0 && (
                    <span className="text-link ml-1">({selected.length})</span>
                  )}
                </span>
                {selected.length > 0 && (
                  <button
                    type="button"
                    aria-label={`Clear ${group.label.toLowerCase()} filters`}
                    onClick={() => selected.forEach(onToggle)}
                    className="text-link hover:text-link-hover cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </legend>
              <div className="flex flex-wrap gap-2">
                {group.options.map((option) => (
                  <AdvancedFilterChip
                    key={option.value}
                    group={group.label}
                    label={option.label}
                    selected={filters.includes(option.value)}
                    onToggle={() => onToggle(option.value)}
                  />
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
      <ValueRangeFilter
        rangeValue={rangeValue}
        maxValueRange={DEFAULT_MAX_VALUE_RANGE}
        onCommit={(range) =>
          onRangeChange(
            range[0] > 0 ? range[0] : undefined,
            range[1] < DEFAULT_MAX_VALUE_RANGE ? range[1] : undefined,
          )
        }
      />
    </div>
  );
}
