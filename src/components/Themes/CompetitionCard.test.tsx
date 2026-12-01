import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createElement, type ReactNode } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";
import {
  competitionStatus,
  type ThemeCompetition,
} from "@/utils/api/userThemes";

const competition: ThemeCompetition = {
  id: 7,
  title: "Fall Theme Competition",
  description: "Share your autumn colors.",
  style: "fall",
  max_entries_per_user: 2,
  entries: 5,
  starts_at: Date.now() / 1000 - 3600,
  ends_at: Date.now() / 1000 + 3600,
  status: "running",
  winner: null,
};

const code = transpileModule(
  readFileSync(new URL("./CompetitionCard.tsx", import.meta.url), "utf8"),
  { compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX } },
).outputText;

function render(
  options: {
    competition?: ThemeCompetition | null;
  } = {},
) {
  const queries: unknown[][] = [];
  const exports = {} as { default: () => ReactNode };
  runInNewContext(code, {
    exports,
    require: (name: string) => {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "next/link")
        return {
          default: ({ children, ...props }: { children?: ReactNode }) =>
            createElement("a", { ...props, prefetch: undefined }, children),
        };
      if (name.endsWith("/button"))
        return { Button: ({ children }: { children?: ReactNode }) => children };
      if (name.endsWith("IconWrapper")) return { Icon: () => null };
      if (name.endsWith("userThemes")) return { competitionStatus };
      if (name === "@tanstack/react-query")
        return {
          useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
            queries.push(queryKey);
            return {
              data:
                options.competition === undefined
                  ? competition
                  : options.competition,
            };
          },
        };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return {
    html: renderToStaticMarkup(createElement(exports.default)),
    queries,
  };
}

test("running competitions hide scores and ranks without fetching standings", () => {
  const { html, queries } = render();
  expect(html).toContain("Fall Theme Competition");
  expect(html).toContain('href="/themes/competitions/7"');
  expect(html).toContain('href="/themes/competitions/7#submit"');
  expect(html).toContain("Rules &amp; prizes");
  expect(html).toContain("Standings are revealed when the competition ends");
  expect(html).not.toContain("Top themes");
  expect(html).not.toContain("#1");
  expect(html).not.toContain("avg users");
  expect(queries).toEqual([["theme-competition-current"]]);
});

test("upcoming competitions show information without fetching standings or offering submission", () => {
  const { html, queries } = render({
    competition: {
      ...competition,
      starts_at: competition.ends_at,
      ends_at: competition.ends_at + 3600,
    },
  });
  expect(html).toContain("Upcoming theme competition");
  expect(html).toContain("Starts");
  expect(html).toContain("Rules &amp; prizes");
  expect(html).not.toContain("Enter competition");
  expect(queries).toHaveLength(1);
});

test("absent and ended competitions do not show the card or fetch standings", () => {
  for (const value of [
    null,
    { ...competition, ends_at: competition.starts_at },
  ]) {
    const { html, queries } = render({ competition: value });
    expect(html).toBe("");
    expect(queries).toHaveLength(1);
  }
});
