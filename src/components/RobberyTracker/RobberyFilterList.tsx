import type { ReactNode } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { getHyperchromeJarUrl } from "@/utils/items/hyperchrome";

export interface RobberyFilterGroup {
  label: string;
  rows: {
    key: string;
    label: string;
    count: number;
    selected: boolean;
    icon: ReactNode;
    hyperchrome?: string;
    onToggle: () => void;
  }[];
}

export default function RobberyFilterList({
  groups,
  activeCount,
  onClear,
}: {
  groups: RobberyFilterGroup[];
  activeCount: number;
  onClear: () => void;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex h-6 items-center justify-between">
        <p className="text-secondary-text text-sm font-medium">
          {activeCount > 0
            ? `${activeCount} ${activeCount === 1 ? "filter" : "filters"} on`
            : "Showing everything"}
        </p>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-link hover:text-link-hover cursor-pointer text-sm font-medium"
          >
            Clear Filters
          </button>
        )}
      </div>
      <div className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:gap-3 lg:overflow-visible lg:px-0">
        {groups.map(({ label, rows }) => (
          <div
            key={label}
            role="group"
            aria-label={label}
            className="flex shrink-0 gap-2 lg:flex-col lg:gap-0.5"
          >
            <p
              aria-hidden="true"
              className="text-tertiary-text hidden px-2 text-xs font-medium lg:block"
            >
              {label}
            </p>
            {rows.map((row) => (
              <button
                key={row.key}
                type="button"
                aria-pressed={row.selected}
                aria-label={`${row.label}, ${row.count}`}
                onClick={row.onToggle}
                className={cn(
                  "border-border-card focus-visible:ring-border-focus flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset lg:border-transparent",
                  row.selected
                    ? "border-button-info! bg-button-info/20 text-primary-text"
                    : "hover:bg-quaternary-bg",
                  !row.selected &&
                    (row.count > 0
                      ? "text-primary-text"
                      : "text-tertiary-text"),
                )}
              >
                {row.icon}
                <span className="lg:flex-1 lg:truncate lg:text-left">
                  {row.label}
                </span>
                {row.hyperchrome && (
                  <Image
                    src={getHyperchromeJarUrl(row.hyperchrome)}
                    alt=""
                    width={20}
                    height={20}
                    draggable={false}
                    className="size-5 object-contain"
                  />
                )}
                <span className="text-secondary-text min-w-6 text-right tabular-nums">
                  {row.count}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
