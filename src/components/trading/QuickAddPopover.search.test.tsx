import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";
import * as itemSearch from "@/utils/helpers/itemSearch";
import * as values from "@/utils/trading/values";
import * as tradeItems from "@/utils/trading/tradeItems";
import type { TradeItem } from "@/types/trading";
import type { QuickAddPopover } from "./QuickAddPopover";

type Node = { type: unknown; props: Record<string, unknown> };
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}

const items: TradeItem[] = [
  {
    id: 1,
    name: "Manga",
    type: "Texture",
    cash_value: "10M",
    duped_value: "8M",
  },
  {
    id: 2,
    name: "Manta",
    type: "Vehicle",
    cash_value: "1M",
    duped_value: "500K",
  },
  { id: 3, name: "Manga", type: "Weapon Skin", cash_value: "100K" },
  {
    id: 4,
    name: "Manta Ray",
    type: "Spoiler",
    cash_value: "20M",
    duped_value: "2M",
  },
  { id: 5, name: "Manta", type: "Furniture", cash_value: "100M", tradable: 0 },
].map((item) => ({
  duped_value: "N/A",
  is_limited: 0,
  is_seasonal: 0,
  tradable: 1,
  ...item,
}));

function setup(useCatalogApi = false, allowOg = false) {
  const state: unknown[] = [];
  let cursor = 0;
  const selected: TradeItem[] = [];
  const jsx = (type: unknown, props: Node["props"]) => ({ type, props });
  const exports = {} as { QuickAddPopover: typeof QuickAddPopover };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./QuickAddPopover.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText,
    {
      exports,
      require: (name: string) => {
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "react")
          return {
            useMemo: (calculate: () => unknown) => calculate(),
            useRef: () => ({ current: null }),
            useState: (initial: unknown) => {
              const index = cursor++;
              if (!(index in state)) state[index] = initial;
              return [state[index], (next: unknown) => (state[index] = next)];
            },
          };
        if (name === "@tanstack/react-virtual")
          return {
            useVirtualizer: ({ count }: { count: number }) => ({
              getTotalSize: () => count * 44,
              getVirtualItems: () =>
                Array.from({ length: count }, (_, index) => ({
                  index,
                  start: index * 44,
                })),
              scrollToIndex: () => {},
            }),
          };
        if (name.endsWith("/itemSearch")) return itemSearch;
        if (name.endsWith("/values")) return values;
        if (name.endsWith("/tradeItems")) return tradeItems;
        if (name.endsWith("/valuesFilterOptions"))
          return { filterGroups: [], filterOptions: [] };
        if (name.endsWith("/usePartialItems"))
          return { usePartialItemFields: () => ({ data: items }) };
        if (name.endsWith("/useSearchTracking"))
          return { useSearchTracking: () => {} };
        return new Proxy({}, { get: (_, key) => String(key) });
      },
    },
  );
  const render = () => {
    cursor = 0;
    return nodes(
      exports.QuickAddPopover({
        items: useCatalogApi ? [] : items,
        onSelect: (item) => selected.push(item),
        children: null,
        useCatalogApi,
        allowOg,
      }),
    );
  };
  let tree = render();
  const input = () => tree.find((node) => node.type === "input")!;
  return {
    selected,
    tree: () => tree,
    condition: (value: string) => {
      const selector = tree.find(
        (node) => node.type === "Tabs" && node.props.radio,
      );
      (selector!.props.onValueChange as (value: string) => void)(value);
      tree = render();
    },
    clickResult: (index: number) => {
      const row = tree.filter(
        (node) => node.type === "button" && node.props.onClick,
      )[index];
      (row.props.onClick as () => void)();
      tree = render();
    },
    search: (value: string) => {
      (input().props.onChange as (event: unknown) => void)({
        target: { value },
      });
      tree = render();
    },
    key: (key: string) => {
      (input().props.onKeyDown as (event: unknown) => void)({
        key,
        preventDefault: () => {},
        nativeEvent: { isComposing: false },
      });
      tree = render();
    },
    resultNames: () =>
      tree
        .filter((node) => node.type === "button" && node.props.onClick)
        .map(
          (node) =>
            nodes(node.props.children).find(
              (child) =>
                child.type === "span" &&
                typeof child.props.children === "string",
            )?.props.children,
        ),
  };
}

for (const useCatalogApi of [false, true]) {
  test(`exact Manta match precedes fuzzy Manga matches and Enter selects it (catalog: ${useCatalogApi})`, () => {
    const picker = setup(useCatalogApi);
    picker.search(" MANTA ");
    expect(picker.resultNames()).toEqual([
      "Manta",
      "Manta Ray",
      "Manga",
      "Manga",
    ]);
    picker.key("Enter");
    expect(picker.selected.map((item) => item.id)).toEqual([2]);
  });
}

test("empty search and equal-rank matches retain cash order; fuzzy results remain selectable", () => {
  const picker = setup();
  expect(picker.resultNames()).toEqual([
    "Manta Ray",
    "Manga",
    "Manta",
    "Manga",
  ]);
  picker.search("manga");
  expect(picker.resultNames()).toEqual([
    "Manga",
    "Manga",
    "Manta Ray",
    "Manta",
  ]);
  picker.key("ArrowDown");
  picker.key("ArrowDown");
  picker.key("Enter");
  expect(picker.selected.map((item) => item.id)).toEqual([4]);
});

for (const useCatalogApi of [false, true]) {
  test(`one shared condition selector applies to click and Enter picks (catalog: ${useCatalogApi})`, () => {
    const picker = setup(useCatalogApi, true);
    expect(
      picker.tree().filter((node) => node.type === "TabsList"),
    ).toHaveLength(1);
    expect(
      picker.tree().find((node) => node.type === "TabsList")?.props[
        "aria-label"
      ],
    ).toBe("Item condition");
    expect(
      picker
        .tree()
        .filter((node) => node.type === "TabsTrigger")
        .map((node) => node.props.value),
    ).toEqual(["clean", "duped", "og"]);

    picker.condition("duped");
    picker.search("Manta");
    picker.key("Enter");
    expect(picker.selected[0]).toMatchObject({
      id: 2,
      isDuped: true,
      isOG: false,
    });
    picker.clickResult(0);
    expect(picker.selected[1]).toMatchObject({ isDuped: true, isOG: false });

    picker.condition("og");
    picker.clickResult(0);
    expect(picker.selected[2]).toMatchObject({ isDuped: false, isOG: true });
    picker.condition("clean");
    picker.key("Enter");
    expect(picker.selected[3]).toMatchObject({ isDuped: false, isOG: false });
  });
}

test("OG is omitted when the caller does not support it", () => {
  const picker = setup();
  expect(
    picker
      .tree()
      .filter((node) => node.type === "TabsTrigger")
      .map((node) => node.props.value),
  ).toEqual(["clean", "duped"]);
});

test("Duped mode displays and sorts by duped values, including unavailable values", () => {
  const picker = setup();
  picker.condition("duped");
  expect(picker.resultNames()).toEqual([
    "Manga",
    "Manta Ray",
    "Manta",
    "Manga",
  ]);
  const values = picker
    .tree()
    .filter((node) => node.type === "button" && node.props.onClick)
    .map(
      (row) =>
        nodes(row.props.children)
          .filter((node) => node.type === "span")
          .at(-1)?.props.children,
    );
  expect(values).toEqual(["8,000,000", "2,000,000", "500,000", "N/A"]);
});
