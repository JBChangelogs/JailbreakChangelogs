import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("the website ban gate keeps appeals reachable while blocking the rest of the site", () => {
  let siteBan: { reason: string; expiresAt: number; banType: string } | null = {
    reason: "Test ban",
    expiresAt: 0,
    banType: "website",
  };
  type Element = { type: unknown; props: Record<string, unknown> };
  const jsx = (type: unknown, props: Record<string, unknown>) => ({
    type,
    props,
  });
  const exports = {} as {
    SiteBanGate: (props: { children: string }) => Element | string;
  };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./SiteBanScreen.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText,
    {
      exports,
      require: (name: string) => {
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "react") return { useState: () => [false, () => {}] };
        if (name === "next/image") return { default: "image" };
        if (name === "@/components/ui/button") return { Button: "button" };
        if (name === "@/contexts/AuthContext")
          return {
            useAuthContext: () => ({
              siteBan,
              user: null,
              logout: async () => {},
            }),
          };
        if (name === "@/utils/helpers/timestamp")
          return { formatFullDate: () => "date" };
        if (name === "@/components/Settings/BanHistory")
          return { default: "BanHistory" };
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  );
  const gated = exports.SiteBanGate({
    children: "protected content",
  }) as Element;
  const screen = (gated.type as () => Element)();
  function contains(node: unknown, value: string): boolean {
    if (node === value) return true;
    if (Array.isArray(node))
      return node.some((child) => contains(child, value));
    if (!node || typeof node !== "object" || !("props" in node)) return false;
    const element = node as Element;
    return element.type === value || contains(element.props.children, value);
  }
  expect(contains(screen, "BanHistory")).toBe(true);
  expect(contains(screen, "protected content")).toBe(false);
  expect(contains(screen, "Log out")).toBe(true);
  siteBan = null;
  expect(exports.SiteBanGate({ children: "protected content" })).toBe(
    "protected content",
  );
});
