import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

type Node = { type: unknown; props: Record<string, unknown> };

function setupHeader(
  treatment = true,
  authenticated = false,
  pathname = "/",
  hash = "",
) {
  const states: unknown[] = [];
  let stateIndex = 0;
  let experimentEnabled = false;
  const jsx = (type: unknown, props: Node["props"]) => ({ type, props });
  const exports = {} as { default: (props: object) => Node };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./Header.tsx", import.meta.url), "utf8"),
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
            memo: (component: unknown) => component,
            useCallback: (callback: unknown) => callback,
            useEffect: () => {},
            useRef: () => ({ current: null }),
            useSyncExternalStore: (
              _subscribe: unknown,
              _getSnapshot: unknown,
              getServerSnapshot: () => string,
            ) => (getServerSnapshot() === "" ? hash : getServerSnapshot()),
            useState: (initial: unknown) => {
              const index = stateIndex++;
              if (!(index in states))
                states[index] = index === 3 ? true : initial;
              return [
                states[index],
                (value: unknown) => {
                  states[index] =
                    typeof value === "function" ? value(states[index]) : value;
                },
              ];
            },
          };
        if (name === "next/dynamic") return { default: () => "GlobalSearch" };
        if (name === "next/navigation") return { usePathname: () => pathname };
        if (name === "@/contexts/AuthContext")
          return {
            useAuthContext: () => ({
              user: authenticated ? { id: "1", username: "tester" } : null,
              isAuthenticated: authenticated,
              isLoading: false,
            }),
          };
        if (name === "@/hooks/useExperimentAccess")
          return {
            useExperimentAccess: (
              _key: string,
              _user: unknown,
              enabled: boolean,
            ) => {
              experimentEnabled = enabled;
              return enabled && treatment;
            },
          };
        if (name.startsWith("@/hooks/"))
          return new Proxy({}, { get: () => () => false });
        if (name === "@tanstack/react-query")
          return {
            useQueryClient: () => ({}),
            useQuery: ({ queryKey }: { queryKey: string[] }) => ({
              data: queryKey[0] === "messages" ? 3 : undefined,
            }),
          };
        if (name === "@/services/logger") return { createLogger: () => ({}) };
        if (name === "./UpdateAvailableNotice")
          return { useUpdateAvailable: () => false };
        if (name === "@/utils/auth/escapeLogin")
          return { useEscapeLogin: () => {} };
        if (name === "@/utils/ui/navigation")
          return {
            getNavigationHref: () => null,
            getNavigationSection: () => null,
          };
        if (name === "@/utils/ui/navigation-menu")
          return { navigationSections: [] };
        if (name === "@/utils/api/experiments")
          return { canOverrideExperiments: () => false };
        if (name === "@/lib/utils")
          return {
            cn: (...values: unknown[]) => values.filter(Boolean).join(" "),
          };
        return new Proxy({}, { get: (_, key) => String(key) });
      },
    },
  );
  return {
    render: () => {
      stateIndex = 0;
      return exports.default({});
    },
    experimentEnabled: () => experimentEnabled,
  };
}

function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object") return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}

test("mobile guests can open and close shared search while experiment controls remain effective", () => {
  const header = setupHeader();
  const trigger = nodes(header.render()).find(
    (node) => "data-mobile-search" in node.props,
  )!;
  expect(header.experimentEnabled()).toBe(true);
  expect(trigger.props["aria-label"]).toBe("Search the site");
  (trigger.props.onClick as () => void)();
  const search = nodes(header.render()).find(
    (node) => node.type === "GlobalSearch",
  )!;
  expect(search).toBeDefined();
  (search.props.onClose as () => void)();
  expect(
    nodes(header.render()).some((node) => node.type === "GlobalSearch"),
  ).toBe(false);
  expect(
    nodes(setupHeader(false).render()).some(
      (node) => "data-mobile-search" in node.props,
    ),
  ).toBe(false);
});

test("mobile messages stay discoverable through unread menu badge and drawer entry", () => {
  const tree = nodes(setupHeader(true, true).render());
  const menu = tree.find(
    (node) =>
      typeof node.props["aria-label"] === "string" &&
      node.props["aria-label"].startsWith("Open navigation menu"),
  )!;
  expect(menu.props["aria-label"]).toContain("3 unread messages");
  expect(tree.some((node) => node.props.href === "/messages")).toBe(false);
  const drawer = tree.find(
    (node) =>
      typeof node.type === "function" && node.type.name === "MobileDrawer",
  )!;
  const entries = nodes((drawer.type as (props: object) => Node)(drawer.props));
  expect(entries.some((node) => node.props.href === "/messages")).toBe(true);
  expect(
    entries.some(
      (node) => node.props.href === "/settings?highlight=themes#themes",
    ),
  ).toBe(true);
});

test("drawer prioritizes site navigation and keeps guest account actions private", () => {
  for (const authenticated of [false, true]) {
    const tree = nodes(setupHeader(true, authenticated).render());
    const drawer = tree.find(
      (node) =>
        typeof node.type === "function" && node.type.name === "MobileDrawer",
    )!;
    const entries = nodes(
      (drawer.type as (props: object) => Node)(drawer.props),
    );
    expect(
      entries.some(
        (node) => node.type === "p" && node.props.children === "Preferences",
      ),
    ).toBe(true);
    expect(entries.some((node) => node.props.children === "Menu")).toBe(
      !authenticated,
    );
    const navigationIndex = entries.findIndex((node) => node.type === "nav");
    const settingsIndex = entries.findIndex(
      (node) => node.props.href === "/settings",
    );
    expect(navigationIndex).toBeGreaterThan(-1);
    expect(settingsIndex).toBeGreaterThan(navigationIndex);
    expect(
      entries.some(
        (node) => node.props["aria-label"] === "Close navigation menu",
      ),
    ).toBe(true);
    expect(entries.some((node) => node.props.href === "/reports")).toBe(
      authenticated,
    );
    expect(
      entries.some((node) => node.props["data-rybbit-event"] === "Logout"),
    ).toBe(authenticated);
    expect(entries.some((node) => node.props.href === "/experiments")).toBe(
      false,
    );
  }
});

test("preference links identify the current route without selecting Settings and Themes together", () => {
  for (const [pathname, hash, expectedHref, expectedCurrent] of [
    ["/settings", "", "/settings", "page"],
    ["/settings", "#themes", "/settings?highlight=themes#themes", "location"],
    ["/settings", "#display", "/settings", "page"],
    ["/reports/123", "", "/reports", "location"],
    ["/settings-other", "", undefined, undefined],
  ]) {
    const tree = nodes(setupHeader(true, true, pathname, hash).render());
    const drawer = tree.find(
      (node) =>
        typeof node.type === "function" && node.type.name === "MobileDrawer",
    )!;
    const entries = nodes(
      (drawer.type as (props: object) => Node)(drawer.props),
    );
    const selected = entries.filter((node) => node.props["aria-current"]);
    expect(selected.map((node) => node.props.href)).toEqual(
      expectedHref ? [expectedHref] : [],
    );
    expect(selected[0]?.props["aria-current"]).toBe(expectedCurrent);
  }
});
