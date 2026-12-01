import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("money leaderboard displays successful fetch age and active refresh status", () => {
  let isFetching = false;
  let relativeTime = "20 seconds ago";
  const dataUpdatedAt = 1796123456000;
  const exports = {} as { default: () => unknown };
  const jsx = (type: unknown, props: unknown) => ({ type, props });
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
            useState: (initial: unknown) => [initial, () => {}],
            useRef: () => ({ current: null }),
            useEffect: () => {},
          };
        if (name === "@/hooks/useDebounce")
          return { useDebounce: (value: unknown) => value };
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
                    data: [{ user_id: "123", rank: 1, money: 100 }],
                    dataUpdatedAt,
                    isFetching,
                    isPending: false,
                    isError: false,
                  }
                : queryKey[0] === "moneyLeaderboardCount"
                  ? { data: 42 }
                  : queryKey[0] === "moneyLeaderboardUserData"
                    ? { data: {}, isSuccess: true }
                    : { data: undefined },
          };
        return { default: name, Icon: "icon" };
      },
    },
  );
  const render = () => JSON.stringify(exports.default());
  expect(render()).toContain("Updated 20 seconds ago");
  expect(render()).toContain("42 players");
  isFetching = true;
  expect(render()).toContain("Updating…");
  expect(render()).not.toContain("Updated 20 seconds ago");
  isFetching = false;
  relativeTime = "just now";
  expect(render()).toContain("Updated just now");
  relativeTime = "";
  expect(render()).not.toContain("Updated ");
});
