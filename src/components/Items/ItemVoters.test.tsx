import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

type Element = { type: unknown; props: Record<string, unknown> };
function elements(value: unknown): Element[] {
  if (Array.isArray(value)) return value.flatMap(elements);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const element = value as Element;
  return [element, ...elements(element.props.children)];
}

for (const [variant, queryKey] of [
  ["suggestions", "item-value-suggestions"],
  ["changes", "item-value-changelogs"],
] as const) {
  test(`ItemSuggestionsTab (${variant}) refreshes an open voters modal from query data`, () => {
    const states: unknown[] = [];
    let stateIndex = 0;
    let usedQueryKey: unknown;
    const entry = {
      id: 7,
      field: "cash_value",
      current_value: "1",
      suggested_value: "2",
      reason: "",
      status: "pending",
      created_at: 1,
      updated_at: 1,
      user: { id: "submitter" },
      upvotes: 0,
      downvotes: 1,
      votes: {
        upvotes: [],
        downvotes: [{ created_at: 1, user: { id: "old-voter" } }],
      },
    };
    let data = { items: [entry], total: 1, total_pages: 1 };
    const exports = {} as { default: (props: unknown) => Element };
    const jsx = (type: unknown, props: Element["props"]): Element => ({
      type,
      props,
    });
    runInNewContext(
      transpileModule(
        readFileSync(
          new URL("./ItemSuggestionsTab.tsx", import.meta.url),
          "utf8",
        ),
        {
          compilerOptions: {
            module: ModuleKind.CommonJS,
            jsx: JsxEmit.ReactJSX,
          },
        },
      ).outputText,
      {
        exports,
        Map,
        Set,
        require: (name: string) => {
          if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
          if (name === "react")
            return {
              useState: (initial: unknown) => {
                const index = stateIndex++;
                if (!(index in states)) states[index] = initial;
                return [
                  states[index],
                  (update: unknown) => {
                    states[index] = update;
                  },
                ];
              },
              useRef: (current: unknown) => ({ current }),
              useEffect: () => {},
            };
          if (name === "@tanstack/react-query")
            return {
              useQuery: (options: { queryKey: unknown[] }) => {
                usedQueryKey = options.queryKey[0];
                return { data, isPending: false };
              },
            };
          if (name === "@/services/logger") return { createLogger: () => ({}) };
          if (name === "@/components/Items/Suggestions/shared")
            return { fieldLabel: (field: string) => field, statusColors: {} };
          if (name === "@/components/Items/Suggestions/VotersModal")
            return { VotersModal: "VotersModal" };
          if (name === "@/utils/helpers/timestamp")
            return { formatMessageDate: () => "date" };
          return { default: name };
        },
      },
    );
    const render = () => {
      stateIndex = 0;
      return exports.default({ itemId: 1, variant });
    };
    const modal = () =>
      elements(render()).find((element) => element.type === "VotersModal")!
        .props as {
        open: boolean;
        tab: string;
        voters: {
          down: { user: { id: string } }[];
          downCount: number;
        } | null;
      };
    const open = elements(render()).find(
      (element) => element.props["aria-label"] === "View downvoters",
    )!.props.onClick as (event: unknown) => void;
    expect(usedQueryKey).toBe(queryKey);
    open({ stopPropagation: () => {}, preventDefault: () => {} });
    const initial = modal();
    expect(initial.open).toBe(true);
    expect(initial.voters?.down.map((vote) => vote.user.id)).toEqual([
      "old-voter",
    ]);
    data = {
      ...data,
      items: [
        {
          ...entry,
          downvotes: 2,
          votes: {
            upvotes: [],
            downvotes: [{ created_at: 2, user: { id: "new-voter" } }],
          },
        },
      ],
    };
    const refreshed = modal();
    expect(refreshed.open).toBe(true);
    expect(refreshed.tab).toBe("down");
    expect(refreshed.voters?.down.map((vote) => vote.user.id)).toEqual([
      "new-voter",
    ]);
    expect(refreshed.voters?.downCount).toBe(2);
  });
}
