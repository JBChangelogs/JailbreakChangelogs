import { Icon } from "@/components/ui/IconWrapper";
import { getTrendColor } from "@/utils/items/badgeColors";
import { formatFullValue } from "@/utils/trading/values";
import { cn } from "@/lib/utils";
import { trendDescriptions } from "@/utils/trading/tradingDefinitions";
import { TrendChip } from "@/components/Items/TrendChip";

export function TrendChips({
  trends,
  chipClassName,
  className,
}: {
  trends: string[];
  chipClassName: string;
  className?: string;
}) {
  const shown = trends.length > 0 ? trends : [null];
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)}>
      {shown.map((trend) => {
        const description = trend ? trendDescriptions[trend] : undefined;
        if (trend && description)
          return (
            <TrendChip
              key={trend}
              trend={trend}
              description={description}
              className={chipClassName}
            />
          );
        return (
          <span
            key={trend ?? "unknown"}
            className={cn(getTrendColor(trend), chipClassName)}
          >
            {trend ?? "Unknown"}
          </span>
        );
      })}
    </span>
  );
}

// Suggestion/changelog values are lists for `trends` suggestions.
export type SuggestionFieldValue = string | string[] | null;

export const suggestionValueText = (value: SuggestionFieldValue | undefined) =>
  Array.isArray(value) ? value.join(", ") || "N/A" : formatFullValue(value);

export function SuggestionValue({
  value,
  format = formatFullValue,
}: {
  value: SuggestionFieldValue | undefined;
  format?: (value: string) => string;
}) {
  if (Array.isArray(value)) return <>{value.join(", ") || "N/A"}</>;
  return <>{format(value || "N/A")}</>;
}

export function SuggestionValueChange({
  current,
  suggested,
  format,
  size = "sm",
  variant = "suggestions",
  className,
  valueClassName,
}: {
  current: SuggestionFieldValue | undefined;
  suggested: SuggestionFieldValue | undefined;
  format?: (value: string) => string;
  size?: "sm" | "lg";
  variant?: "suggestions" | "changes";
  className?: string;
  valueClassName?: string;
}) {
  const large = size === "lg";
  const labelClass = "text-secondary-text text-xs";
  // Grid so both labels share a row when the values differ in size.
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-[minmax(0,auto)_auto_minmax(0,auto)] items-baseline gap-x-3 sm:gap-x-4",
        className,
      )}
    >
      <p className={labelClass}>
        {variant === "changes" ? "Previous" : "Current"}
      </p>
      <span />
      <p className={labelClass}>
        {variant === "changes" ? "Updated" : "Suggested"}
      </p>
      <p
        className={cn(
          "text-secondary-text min-w-0 font-semibold tabular-nums line-through",
          large ? "text-lg" : "text-sm",
          valueClassName,
        )}
        style={{ overflowWrap: "anywhere" }}
      >
        <SuggestionValue value={current} format={format} />
      </p>
      <Icon
        icon="material-symbols:arrow-forward-rounded"
        className={cn(
          "text-secondary-text shrink-0",
          large ? "mb-1.5 h-5 w-5" : "mb-0.5 h-4 w-4",
        )}
        inline
      />
      <p
        className={cn(
          "text-primary-text min-w-0 font-bold tabular-nums",
          large ? "text-2xl" : "text-base",
          valueClassName,
        )}
        style={{ overflowWrap: "anywhere" }}
      >
        <SuggestionValue value={suggested} format={format} />
      </p>
    </div>
  );
}
