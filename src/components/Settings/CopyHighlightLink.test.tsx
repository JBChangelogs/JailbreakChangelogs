import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

type Element = {
  type: unknown;
  props: { children?: Element | Element[]; onClick?: () => Promise<void> };
};

function copyAction(element: Element): (() => Promise<void>) | undefined {
  if (element.type === "CopyLinkButton") return element.props.onClick!;
  for (const child of [element.props.children].flat()) {
    if (child && typeof child === "object") {
      const action = copyAction(child);
      if (action) return action;
    }
  }
}

for (const [path, component, props, highlight] of [
  [
    "./SettingToggle.tsx",
    "SettingToggle",
    { name: "dark_mode", displayName: "Dark Mode", value: true },
    "dark_mode",
  ],
  [
    "./NotificationPreferenceToggle.tsx",
    "NotificationPreferenceToggle",
    { title: "trade_updates", enabled: true },
    "trade_updates",
  ],
  ["../../hooks/useSectionHighlight.ts", "useSectionHighlight", {}, "themes"],
] as const) {
  test(`${component} confirms only completed copies and handles unavailable or denied clipboard`, async () => {
    const messages: string[] = [];
    let resolveCopy: () => void = () => {};
    let rejectCopy: (reason: Error) => void = () => {};
    const copied: string[] = [];
    const navigator: {
      clipboard?: { writeText: (value: string) => Promise<void> };
    } = {
      clipboard: {
        writeText: (value) => {
          copied.push(value);
          return new Promise<void>((resolve, reject) => {
            resolveCopy = resolve;
            rejectCopy = reject;
          });
        },
      },
    };
    const exports: Record<
      string,
      (props: unknown) => Element & {
        copySectionLink: (id: string, title: string) => Promise<void>;
      }
    > = {};
    const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
    runInNewContext(
      transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      }).outputText,
      {
        exports,
        URL,
        navigator,
        window: {
          location: { href: "https://example.test/settings?keep=1#section" },
        },
        require: (name: string) => {
          if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
          if (name === "react")
            return { useState: () => [null, () => {}], useEffect() {} };
          if (name === "next/navigation")
            return { useSearchParams: () => new URLSearchParams() };
          if (name === "./CopyLinkButton")
            return { CopyLinkButton: "CopyLinkButton" };
          if (name === "sonner")
            return {
              toast: {
                success: () => messages.push("success"),
                error: () => messages.push("error"),
              },
            };
          return {};
        },
      },
    );
    const result = exports[component]({
      ...props,
      userData: { flags: [{ flag: "is_owner" }] },
    });
    const copy =
      component === "useSectionHighlight"
        ? () => result.copySectionLink("themes", "Themes")
        : copyAction(result)!;
    const pending = copy();
    expect(messages).toEqual([]);
    const url = new URL(copied[0]);
    expect(url.searchParams.get("highlight")).toBe(highlight);
    expect(url.searchParams.get("keep")).toBe("1");
    expect(url.hash).toBe("#section");
    resolveCopy();
    await pending;
    expect(messages).toEqual(["success"]);

    const denied = copy();
    rejectCopy(new Error("Clipboard denied"));
    await denied;
    expect(messages).toEqual(["success", "error"]);

    delete navigator.clipboard;
    await copy();
    expect(messages).toEqual(["success", "error", "error"]);
  });
}
