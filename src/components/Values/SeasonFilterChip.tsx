import type { FilterSort } from "@/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/IconWrapper";
import {
  type chipFilterOptions,
  type FilterGroup,
  getSeasonChipLabel,
  isSeasonFilter,
} from "./valuesFilterOptions";

export function SeasonFilterChip({
  option,
  seasonFilterGroups,
  filters,
  onToggle,
}: {
  option: (typeof chipFilterOptions)[number];
  seasonFilterGroups: FilterGroup[];
  filters: FilterSort[];
  onToggle: (filter: FilterSort) => void;
}) {
  const active = filters.some(
    (value) => value === option.value || isSeasonFilter(value),
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant={active ? "default" : "secondary"}
        >
          <Icon icon={option.icon} style={{ color: option.iconColor }} />
          <span>{getSeasonChipLabel(filters)}</span>
          <Icon
            icon="heroicons:chevron-down"
            className="h-4 w-4"
            inline={true}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="border-border-card bg-secondary-bg text-primary-text max-h-80 min-w-40 scrollbar-thin overflow-x-hidden overflow-y-auto rounded-xl border p-1 shadow-lg"
      >
        {[
          { value: option.value, label: "All seasons" },
          ...seasonFilterGroups.flatMap((group) => group.options),
        ].map((season) => (
          <DropdownMenuCheckboxItem
            key={season.value}
            checked={filters.includes(season.value)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={() => onToggle(season.value)}
            className="focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-8 pl-3 text-sm"
          >
            {season.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
