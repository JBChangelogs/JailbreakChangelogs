import Link from "next/link";
import { SuggestionValueChange } from "@/components/Items/TrendChips";
import { Icon } from "@/components/ui/IconWrapper";
import type { Item, RecentChange } from "@/types";
import { getCategoryColor, getCategoryIcon } from "@/utils/items/categoryIcons";
import {
  formatMessageDate,
  formatRelativeDate,
} from "@/utils/helpers/timestamp";

const toMs = (timestamp: number) =>
  timestamp > 1000000000000 ? timestamp : timestamp * 1000;

const fieldLabel = (field: string) =>
  field
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** Newest change with a field; the API doesn't guarantee recent_changes order. */
export function getLatestRecordedChange(
  item: Pick<Item, "recent_changes">,
): RecentChange | null {
  return (
    (item.recent_changes ?? [])
      .filter((c) => c.field)
      .sort((a, b) => toMs(b.created_at) - toMs(a.created_at))[0] ?? null
  );
}

export default function LatestItemUpdate({ item }: { item: Item }) {
  const itemUrl = `/item/${encodeURIComponent(item.type)}/${encodeURIComponent(item.name)}`;
  const latest = getLatestRecordedChange(item);
  const categoryColor = getCategoryColor(item.type);
  const CategoryIcon = getCategoryIcon(item.type)?.Icon;

  return (
    <div className="border-border-card bg-tertiary-bg hover:bg-quaternary-bg relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-2.5 text-sm transition-colors">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-secondary-text shrink-0 text-xs whitespace-nowrap">
          Latest update
        </span>
        <Link
          href={itemUrl}
          className="text-link hover:text-link-hover relative z-10 min-w-0 font-semibold break-words transition-colors"
        >
          {item.name}
        </Link>
        <span
          className="text-primary-text inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl"
          style={{
            borderColor: categoryColor,
            backgroundColor: `${categoryColor}22`,
          }}
        >
          {CategoryIcon && (
            <CategoryIcon
              className="h-3 w-3"
              style={{ color: categoryColor }}
            />
          )}
          {item.type}
        </span>
      </div>

      <div className="text-secondary-text order-last flex w-full items-center justify-between gap-3 text-xs sm:order-none sm:ml-auto sm:w-auto">
        <time
          dateTime={new Date(toMs(item.last_updated)).toISOString()}
          title={`Last updated ${formatMessageDate(item.last_updated)}`}
        >
          {formatRelativeDate(item.last_updated)}
        </time>
        <Link
          href={
            latest
              ? `/items/changelogs/${latest.changelog_id}`
              : `${itemUrl}?tab=changes`
          }
          className="text-link hover:text-link-hover focus-visible:after:ring-border-focus inline-flex items-center gap-1 font-medium transition-colors after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2"
        >
          View changelog
          <Icon icon="heroicons:arrow-right" className="h-3.5 w-3.5" inline />
        </Link>
      </div>

      {latest ? (
        <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-6">
          <div className="flex shrink-0 items-baseline gap-2 sm:block">
            <p className="text-secondary-text text-xs">Field</p>
            <p className="text-primary-text text-sm font-semibold">
              {fieldLabel(latest.field)}
            </p>
          </div>
          <SuggestionValueChange
            current={latest.current_value}
            suggested={latest.suggested_value}
            variant="changes"
            valueClassName="line-clamp-2"
            className="border-border-card sm:border-l sm:pl-6"
          />
        </div>
      ) : (
        <span className="text-secondary-text w-full text-xs">
          No value changes recorded yet.
        </span>
      )}
    </div>
  );
}

/** Same box and row heights as the loaded strip, so it doesn't shift the header. */
export function LatestItemUpdateSkeleton() {
  return (
    <div
      aria-hidden
      className="border-border-card bg-tertiary-bg flex animate-pulse flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-2.5"
    >
      <div className="bg-button-secondary h-6 w-72 rounded" />
      <div className="bg-button-secondary ml-auto h-4 w-40 rounded" />
      <div className="bg-button-secondary h-5 w-full max-w-md rounded" />
    </div>
  );
}
