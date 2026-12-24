import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as jsxRuntime from "react/jsx-runtime";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

type Node = { props: Record<string, unknown> & { children?: unknown } };
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}

function render(value: string, disabled = false) {
  const changes: unknown[] = [];
  const exports = {} as { TimePicker: (props: unknown) => Node };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./time-picker.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText,
    {
      exports,
      require: (name: string) => {
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "react")
          return {
            useId: () => "test",
            useRef: () => ({ current: null }),
            useState: () => [true, (value: unknown) => changes.push(value)],
          };
        return {
          Button: "button",
          Icon: "icon",
          Popover: "popover",
          PopoverTrigger: "trigger",
          PopoverContent: "content",
        };
      },
    },
  );
  return {
    tree: nodes(
      exports.TimePicker({
        value,
        disabled,
        onChange: (next: string) => changes.push(next),
      }),
    ),
    changes,
  };
}

test("picker offers AM/PM hours, all minutes, and preserves seconds when present", () => {
  for (const [value, display, count] of [
    ["00:00", "12:00 AM", 84],
    ["12:33", "12:33 PM", 84],
    ["23:59:42", "11:59:42 PM", 144],
  ] as const) {
    const { tree, changes } = render(value);
    const options = tree.filter((node) => node.props.type === "radio");
    expect(options).toHaveLength(count);
    expect(
      options
        .filter((node) => node.props.checked)
        .map((node) => node.props.value),
    ).toEqual(value.split(":"));
    expect(
      tree.some(
        (node) =>
          node.props["aria-label"] === `Time ${display} (your local time)`,
      ),
    ).toBe(true);
    const hour = tree.find((node) => node.props["aria-label"] === "Hour 1 PM")!;
    (hour.props.onChange as () => void)();
    expect(changes[0]).toBe(["13", ...value.split(":").slice(1)].join(":"));
    const minute = tree.find(
      (node) => node.props["aria-label"] === "Minute 07",
    )!;
    (minute.props.onChange as () => void)();
    const parts = value.split(":");
    parts[1] = "07";
    expect(changes[1]).toBe(parts.join(":"));
    if (count === 144) {
      const second = tree.find(
        (node) => node.props["aria-label"] === "Second 01",
      )!;
      (second.props.onChange as () => void)();
      expect(changes[2]).toBe("23:59:01");
    }
    const done = tree.find((node) => node.props.children === "Done")!;
    (done.props.onClick as () => void)();
    expect(changes.at(-1)).toBe(false);
    const selectedStyle = tree.find(
      (node) =>
        typeof node.props.className === "string" &&
        node.props.className.includes("peer-checked:bg"),
    )!.props.className as string;
    expect(selectedStyle).toContain("peer-not-checked:hover:bg-tertiary-bg");
    expect(selectedStyle.split(" ")).not.toContain("hover:bg-tertiary-bg");
  }
});

test("disabled expiry picker cannot open", () => {
  const { tree } = render("00:00:00", true);
  expect(tree[0].props.open).toBe(false);
  expect(
    tree.find(
      (node) =>
        node.props["aria-label"] === "Time 12:00:00 AM (your local time)",
    )!.props.disabled,
  ).toBe(true);
});
