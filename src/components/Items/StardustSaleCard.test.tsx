import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as jsxRuntime from "react/jsx-runtime";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";
import * as dateFns from "date-fns";
import * as saleUtils from "@/utils/items/stardustSale";

type Node = { props: Record<string, unknown> & { children?: unknown } };

function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}

function render(time: string, price = "") {
  const states = [new Date(2026, 11, 25), false, time, price];
  const changes: unknown[] = [];
  const exports = {} as { SaleCalculator: () => Node };
  const source = readFileSync(
    new URL("./StardustSaleCard.tsx", import.meta.url),
    "utf8",
  );
  runInNewContext(
    transpileModule(`${source}\nexport { SaleCalculator };`, {
      compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
    }).outputText,
    {
      exports,
      require: (name: string) => {
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "react")
          return {
            useId: () => "test",
            useState: () => [
              states.shift(),
              (value: unknown) => changes.push(value),
            ],
            useRef: () => ({ current: null }),
          };
        if (name === "date-fns") return dateFns;
        if (name === "@/utils/items/stardustSale") return saleUtils;
        return {
          default: name,
          Input: "input",
          Button: "button",
          TimePicker: "TimePicker",
        };
      },
    },
  );
  return { tree: nodes(exports.SaleCalculator()), changes };
}

test("calculator passes local time to the shared picker and keeps date results", () => {
  const { tree, changes } = render("06:33");
  const picker = tree.find((node) => node.props.value === "06:33")!;
  (picker.props.onChange as (value: string) => void)("23:59");
  expect(changes).toEqual(["23:59"]);
  expect(
    tree.some((node) => node.props.children === "Bonuses at that time"),
  ).toBe(true);
});

test("out-of-range prices show an immediate error while valid prices show results", () => {
  expect(
    render("06:33", "1m").tree.some(
      (node) => node.props.id === "test-price-error",
    ),
  ).toBe(true);
  expect(
    render("06:33", "3m").tree.some(
      (node) => node.props.id === "test-price-error",
    ),
  ).toBe(false);
});
