import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("only Polaire exposes the runner and closing the dialog unloads the game", () => {
  type Element = { type: unknown; props: Record<string, unknown> };
  let open = false;
  const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
  const exports = {} as {
    default: (props: { itemId: number }) => Element | null;
  };
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL("./PolaireRunnerButton.tsx", import.meta.url),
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
            useState: () => [
              open,
              (value: boolean) => {
                open = value;
              },
            ],
          };
        if (name === "@/components/ui/button") return { Button: "button" };
        if (name === "@/components/ui/JailbreakRunner")
          return { default: "runner" };
        if (name === "@/components/ui/tooltip")
          return Object.fromEntries(
            ["Tooltip", "TooltipContent", "TooltipTrigger"].map((key) => [
              key,
              key,
            ]),
          );
        if (name === "@/components/ui/dialog")
          return Object.fromEntries(
            [
              "Dialog",
              "DialogContent",
              "DialogDescription",
              "DialogTitle",
              "DialogTrigger",
            ].map((key) => [key, key]),
          );
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  );
  function elements(node: unknown): Element[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!node || typeof node !== "object" || !("props" in node)) return [];
    const element = node as Element;
    return [element, ...elements(element.props.children)];
  }
  for (const itemId of [1, 811, 813])
    expect(exports.default({ itemId })).toBeNull();
  const render = () => exports.default({ itemId: 812 })!;
  const initial = render();
  const button = elements(initial).find((node) => node.type === "button")!;
  expect(button.props["aria-label"]).toBe("Play Jailbreak Runner as Polaire");
  expect(button.props["data-rybbit-event"]).toBe(
    "Polaire Easter Egg Discovered",
  );
  expect(button.props.title).toBeUndefined();
  expect(button.props.size).toBe("xs");
  expect(
    elements(initial).find((node) => node.type === "TooltipContent")?.props
      .children,
  ).toBe("Take Polaire for a run");
  const character = button.props.children as Element;
  expect(character.props["aria-hidden"]).toBe("true");
  expect(character.props.style).toEqual({
    maskImage: "url(/assets/polaire-wingding.png)",
  });
  expect(
    readFileSync(
      new URL("../../../public/assets/polaire-wingding.png", import.meta.url),
    ).length,
  ).toBeGreaterThan(0);
  expect(button.props.type).toBe("button");
  expect(elements(initial).some((node) => node.type === "runner")).toBe(false);
  const toggle = initial.props.onOpenChange as (value: boolean) => void;
  toggle(true);
  const opened = elements(render());
  expect(opened.some((node) => node.type === "runner")).toBe(true);
  expect(
    opened.find((node) => node.type === "DialogTitle")?.props.children,
  ).toBe("Jailbreak Runner");
  const content = opened.find((node) => node.type === "DialogContent")!;
  expect(content.props.showClose).toBe(true);
  expect(content.props).toHaveProperty("onOpenAutoFocus", undefined);
  toggle(false);
  expect(elements(render()).some((node) => node.type === "runner")).toBe(false);
});
