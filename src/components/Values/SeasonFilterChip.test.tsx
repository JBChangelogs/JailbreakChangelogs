import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { FilterSort } from "@/types";
import { SeasonFilterChip } from "./SeasonFilterChip";
import { chipFilterOptions } from "./valuesFilterOptions";

test("the season chip offers a one-click clear only while a season is picked", () => {
  const render = (filters: FilterSort[]) =>
    renderToStaticMarkup(
      <SeasonFilterChip
        option={chipFilterOptions.find(
          (option) => option.value === "name-seasonal-items",
        )!}
        seasonFilterGroups={[]}
        filters={filters}
        onToggle={() => {}}
      />,
    );

  expect(render(["name-seasonal-items"])).toContain("Clear season filter");
  expect(render(["season-5", "season-6"])).toContain("Clear season filter");
  expect(render(["name-rims"])).not.toContain("Clear season filter");
});
