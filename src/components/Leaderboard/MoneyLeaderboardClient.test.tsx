import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("money leaderboard displays total cash, successful fetch age and active refresh status", () => {
  let isFetching = false;
  let isPending = false;
  let isError = false;
  let searchTerm = "";
  let leaderboard = Array.from({ length: 1000 }, (_, index) => ({
    user_id: String(index + 1),
    rank: index + 1,
    money: (1000 - index) * 1000,
  }));
  let relativeTime = "20 seconds ago";
  let dataUpdatedAt = 1796123456000;
  let cashSnapshot: unknown = null;
  let stateChanged = false;
  const exports = {} as { default: () => unknown };
  const jsx = (type: unknown, props: unknown): unknown =>
    typeof type === "function" && type.name === "ChangeChip"
      ? type(props)
      : { type, props };
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL("./MoneyLeaderboardClient.tsx", import.meta.url),
        "utf8",
      ),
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
            useState: (initial: unknown) =>
              initial === null
                ? [
                    cashSnapshot,
                    (next: unknown) => {
                      cashSnapshot = next;
                      stateChanged = true;
                    },
                  ]
                : [initial === "" ? searchTerm : initial, () => {}],
            useRef: () => ({ current: null }),
            useEffect: () => {},
          };
        if (name === "@/hooks/useDebounce")
          return { useDebounce: (value: unknown) => value };
        if (name === "@/components/charts/chartParts")
          return { formatValue: (value: number) => value.toLocaleString() };
        if (name === "@/components/Home/CountUpNumber")
          return { default: "count-up-number" };
        if (name === "@/hooks/useSharedTimer")
          return {
            useOptimizedRealTimeRelativeDate: (timestamp: number) => {
              expect(timestamp).toBe(dataUpdatedAt);
              return relativeTime;
            },
          };
        if (name === "@tanstack/react-query")
          return {
            useQuery: ({ queryKey }: { queryKey: string[] }) =>
              queryKey[0] === "moneyLeaderboard"
                ? {
                    data: leaderboard,
                    dataUpdatedAt,
                    isFetching,
                    isPending,
                    isError,
                  }
                : queryKey[0] === "moneyLeaderboardCount"
                  ? { data: 1042 }
                  : queryKey[0] === "moneyLeaderboardUserData"
                    ? { data: {}, isSuccess: true }
                    : { data: undefined },
          };
        return { default: name, Icon: "icon" };
      },
    },
  );
  const render = () => {
    let tree: unknown;
    do {
      stateChanged = false;
      tree = exports.default();
    } while (stateChanged);
    return JSON.stringify(tree, (_key, value) =>
      String(value?.props?.["aria-hidden"]) === "true" ? null : value,
    );
  };
  expect(render()).toContain("Updated 20 seconds ago");
  expect(render()).toContain("1,042 players");
  expect(render()).toContain("Top 1,000 total cash");
  expect(render()).toContain(
    '"type":"count-up-number","props":{"value":500500000}',
  );
  expect(render()).not.toContain("since previous refresh");
  expect(render().match(/"user":\{/g)).toHaveLength(100);
  searchTerm = "999";
  expect(render()).toContain("1 in the top 1,000");
  expect(render()).toContain(
    '"type":"count-up-number","props":{"value":500500000}',
  );
  searchTerm = "no_matches";
  expect(render()).toContain("0 in the top 1,000");
  expect(render()).toContain(
    '"type":"count-up-number","props":{"value":500500000}',
  );
  searchTerm = "";
  isFetching = true;
  expect(render()).toContain("Updating…");
  expect(render()).not.toContain("Updated 20 seconds ago");
  isFetching = false;
  relativeTime = "just now";
  expect(render()).toContain("Updated just now");
  relativeTime = "";
  expect(render()).not.toContain("Updated ");

  cashSnapshot = null;
  leaderboard = [{ user_id: "123", rank: 1, money: 1000 }];
  expect(render()).not.toContain("since previous refresh");
  const poll = (money: number) => {
    leaderboard = [{ user_id: "123", rank: 1, money }];
    dataUpdatedAt += 60_000;
    return render();
  };
  expect(poll(1100)).toContain("+10%");
  expect(render()).toContain('"type":"count-up-number","props":{"value":1100}');
  expect(render()).toContain("text-button-success");
  expect(render()).toContain("+$100 since previous refresh");
  searchTerm = "123";
  expect(render()).toContain("+10%");
  searchTerm = "";
  isFetching = true;
  expect(render()).toContain("+10%");
  isFetching = false;
  expect(poll(1100)).toContain("no change since previous refresh");
  expect(render()).toContain('"0%"');
  expect(poll(1050)).toContain("−4.55%");
  expect(render()).toContain('"type":"count-up-number","props":{"value":1050}');
  expect(render()).toContain("text-button-danger");
  expect(render()).toContain("−$50 since previous refresh");
  poll(1_000_000);
  expect(poll(1_000_001)).toContain("<0.01%");
  poll(0);
  expect(poll(100)).toContain("+$100 since previous refresh");
  expect(render()).not.toContain("Infinity");
  expect(render()).not.toContain("NaN");

  cashSnapshot = null;
  leaderboard = [{ user_id: "123", rank: 1, money: 0 }];
  expect(render()).toContain("Top 1 total cash");
  expect(render()).toContain('"type":"count-up-number","props":{"value":0}');
  isPending = true;
  expect(render()).not.toContain("total cash");
  isPending = false;
  isError = true;
  expect(render()).not.toContain("total cash");
  isError = false;
  leaderboard = [];
  expect(render()).toContain("No ranked players yet");
  expect(render()).not.toContain("total cash");
});
