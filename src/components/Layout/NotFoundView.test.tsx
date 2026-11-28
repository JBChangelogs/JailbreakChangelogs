import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("404 runner syncs themes and auth on load and changes without restarting", () => {
  type Element = { type: unknown; props: Record<string, unknown> };
  let theme = "dark";
  let customTheme: Record<string, unknown> | null = null;
  let initialTheme: string;
  let effects: (() => void)[] = [];
  const effect = () => effects.forEach((callback) => callback());
  let isAuthenticated = true;
  let cookieToken: string | null = "test-cookie-token";
  let isDevEnv = true;
  const messages: unknown[] = [];
  const ref = {
    current: {
      contentWindow: {
        postMessage: (data: unknown, origin: string) =>
          messages.push({ data, origin }),
      },
    } as {
      contentWindow: { postMessage: (data: unknown, origin: string) => void };
    } | null,
  };
  const exports = {} as { default: (props: object) => Element };
  const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./NotFoundView.tsx", import.meta.url), "utf8"),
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
            useRef: () => ref,
            useState: (value: string) => [(initialTheme ??= value)],
            useCallback: (callback: () => void) => callback,
            useEffect: (callback: () => void) => effects.push(callback),
          };
        if (name === "@/contexts/ThemeContext")
          return { useTheme: () => ({ theme, customTheme }) };
        if (name === "@/contexts/AuthContext")
          return { useAuthContext: () => ({ isAuthenticated }) };
        if (name === "@/utils/auth/sessionToken")
          return { getJbclToken: () => cookieToken };
        if (name === "@/utils/api/apiDevToken")
          return {
            getDevToken: () => ({ isDevEnv, injectedToken: "test-dev-token" }),
          };
        return { default: name };
      },
    },
  );
  const findIframe = (element: Element): Element | undefined => {
    if (element.type === "iframe") return element;
    const children = element.props.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child && typeof child === "object" && "props" in child) {
        const found = findIframe(child);
        if (found) return found;
      }
    }
  };
  const render = () => {
    effects = [];
    const iframe = findIframe(exports.default({}));
    expect(iframe).toBeDefined();
    return iframe!;
  };
  const iframe = render();
  const src = "https://runner.jailbreakchangelogs.com/iframe?theme=dark";
  expect(iframe.props.src).toBe(src);
  expect(iframe.props["aria-label"]).toBe("Jailbreak Runner");
  expect(iframe.props.title).toBeUndefined();
  expect(iframe.props.className).toContain("h-[220px]");
  effect();
  messages.length = 0;
  (iframe.props.onLoad as () => void)();
  expect(messages).toEqual([
    {
      data: { type: "jbcl-theme", theme: "dark", customTheme: null },
      origin: "https://runner.jailbreakchangelogs.com",
    },
    {
      data: { type: "jbcl-auth", token: "test-cookie-token" },
      origin: "https://runner.jailbreakchangelogs.com",
    },
  ]);
  for (const next of [
    { theme: "light", customTheme: null },
    { theme: "light", customTheme: { code: "DK32P5WE", scheme: "dark" } },
    { theme: "light", customTheme: { code: "DK32P5WE", scheme: "light" } },
    { theme: "light", customTheme: null },
  ]) {
    ({ theme, customTheme } = next);
    expect(render().props.src).toBe(src);
    effect();
    expect(messages.at(-2)).toEqual({
      data: { type: "jbcl-theme", theme, customTheme },
      origin: "https://runner.jailbreakchangelogs.com",
    });
  }
  for (const next of [
    {
      cookieToken: null,
      isDevEnv: true,
      isAuthenticated: true,
      token: "test-dev-token",
    },
    { cookieToken: null, isDevEnv: false, isAuthenticated: true, token: null },
    {
      cookieToken: "test-refreshed-token",
      isDevEnv: false,
      isAuthenticated: true,
      token: "test-refreshed-token",
    },
    {
      cookieToken: "test-refreshed-token",
      isDevEnv: true,
      isAuthenticated: false,
      token: null,
    },
  ]) {
    ({ cookieToken, isDevEnv, isAuthenticated } = next);
    expect(render().props.src).toBe(src);
    effect();
    expect(messages.at(-1)).toEqual({
      data: { type: "jbcl-auth", token: next.token },
      origin: "https://runner.jailbreakchangelogs.com",
    });
  }
  ref.current = null;
  expect(effect).not.toThrow();
});
