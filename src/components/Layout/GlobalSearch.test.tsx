import { expect, test } from "bun:test";
import { hasSeason } from "@/utils/items/season";
import {
  filteredQuery,
  getGlobalCheckQuery,
  getGlobalUserQuery,
  parseSearchFilter,
  OMNI_GROUP_LABELS,
  type GlobalSearchResult,
} from "@/utils/ui/globalSearch";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, ScriptTarget, transpileModule } from "typescript";

type Node = { type: unknown; props: Record<string, unknown> };
type KeyEvent = {
  key: string;
  target: unknown;
  defaultPrevented: boolean;
  nativeEvent: { isComposing: boolean };
  preventDefault: () => void;
};

function setupSearch(visualViewport?: unknown, resizeObserver?: unknown) {
  const effects: (() => void | (() => void))[] = [];
  const state: unknown[] = [];
  const refs: { current: unknown }[] = [];
  let stateIndex = 0;
  let refIndex = 0;
  let focuses = 0;
  let closes = 0;
  const frames: (() => void)[] = [];
  const events: string[] = [];
  const clicks: string[] = [];
  const input = { focus: () => focuses++ };
  const results: GlobalSearchResult[] = [0, 1, 2].map((id) => ({
    group: "Pages",
    href: `/page-${id}`,
    title: `Page ${id}`,
    description: "",
  }));
  const query = { data: [], isPending: false, isError: false };
  const jsx = (type: unknown, props: Node["props"]) => ({ type, props });
  const exports = {} as { default: (props: { onClose: () => void }) => Node };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./GlobalSearch.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: {
          module: ModuleKind.CommonJS,
          jsx: JsxEmit.ReactJSX,
          target: ScriptTarget.ES2022,
        },
      },
    ).outputText,
    {
      exports,
      document: { activeElement: input },
      window: { visualViewport },
      ResizeObserver: resizeObserver,
      requestAnimationFrame: (callback: () => void) => frames.push(callback),
      require: (name: string) => {
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "react")
          return {
            useState: (initial: unknown) => {
              const index = stateIndex++;
              if (!(index in state)) state[index] = initial;
              return [
                state[index],
                (next: unknown) => {
                  state[index] =
                    typeof next === "function" ? next(state[index]) : next;
                },
              ];
            },
            useRef: (initial: unknown) => {
              const index = refIndex++;
              return (refs[index] ??= { current: initial });
            },
            useMemo: (get: () => unknown) => get(),
            useCallback: (callback: unknown) => callback,
            useReducer: () => [0, () => {}],
            useEffect: (effect: () => void | (() => void)) =>
              effects.push(effect),
          };
        if (name === "@/contexts/AuthContext")
          return { useAuthContext: () => ({ user: null }) };
        if (name === "@/contexts/ThemeContext")
          return {
            useTheme: () => ({ theme: "dark", setTheme: () => {} }),
          };
        if (name === "@/utils/api/omniSearch")
          return { SearchRateLimitError: class extends Error {} };
        if (name === "@/utils/items/categoryIcons")
          return {
            CategoryIconBadge: "CategoryIconBadge",
            getCategoryColor: () => "#c82c2c",
          };
        if (name === "@/utils/ui/images")
          return { getItemImagePath: () => "/item.webp" };
        if (name === "@/utils/trading/values")
          return { formatFullValue: () => "N/A" };
        if (name === "@/utils/items/season") return { hasSeason };
        if (name === "@tanstack/react-query")
          return {
            useQueryClient: () => ({ invalidateQueries: () => {} }),
            useQuery: () => ({ data: undefined }),
          };
        if (name === "@/utils/ui/globalSearch")
          return {
            createGlobalSearchIndex: () => [],
            getGlobalSearchResults: (_index: unknown, term: string) =>
              getGlobalUserQuery(term) !== null ? [] : results,
            getOmniSearchResults: () => [],
            splitQueryMatches: (text: string) => [text],
            parseSearchFilter,
            filteredQuery,
            SEARCH_FILTERS: {},
            OMNI_GROUP_LABELS,
            searchResultKey: (result: { title: string }) => result.title,
            getSearchHistory: () => [],
            rememberSearch: () => [],
            clearSearchHistory: () => {},
            getGlobalUserQuery,
            getGlobalCheckQuery,
          };
        if (name === "@/utils/analytics/rybbit")
          return { trackEvent: (event: string) => events.push(event) };
        if (name.startsWith("@/hooks/"))
          return new Proxy({}, { get: () => () => query });
        return new Proxy({}, { get: (_, key) => String(key) });
      },
    },
  );
  const render = () => {
    stateIndex = refIndex = 0;
    const root = exports.default({ onClose: () => closes++ });
    refs[0].current = input;
    refs[2].current = {
      querySelector: (selector: string) => ({
        click: () => clicks.push(selector),
        focus: () => focuses++,
        getAttribute: () => null,
      }),
    };
    return root.props.children as Node;
  };
  return {
    render,
    effects,
    events,
    clicks,
    input,
    results,
    sources: query,
    setQuery: (value: string) => {
      state[0] = value;
    },
    highlighted: () => state[1],
    focuses: () => focuses,
    closes: () => closes,
    flushFrames: () => frames.splice(0).forEach((callback) => callback()),
    key: (
      key: string,
      target: unknown = input,
      composing = false,
      handled = false,
    ) => {
      let prevented = false;
      const event: KeyEvent = {
        key,
        target,
        defaultPrevented: handled,
        nativeEvent: { isComposing: composing },
        preventDefault: () => {
          prevented = true;
        },
      };
      const dialog = render();
      (dialog.props.onKeyDown as (event: KeyEvent) => void)(event);
      return prevented;
    },
  };
}

test("search follows the visible viewport when the mobile keyboard opens and closes", () => {
  const listeners = new Map<string, () => void>();
  const viewport = {
    height: 800,
    offsetTop: 0,
    addEventListener: (event: string, callback: () => void) =>
      listeners.set(event, callback),
    removeEventListener: (event: string) => listeners.delete(event),
  };
  const search = setupSearch(viewport);
  search.render();
  const cleanup = search.effects[0]();
  expect(search.render().props.style).toMatchObject({
    "--search-viewport-height": "800px",
  });
  viewport.height = 360;
  listeners.get("resize")!();
  expect(search.render().props.style).toMatchObject({
    "--search-viewport-height": "360px",
  });
  viewport.offsetTop = 40;
  listeners.get("scroll")!();
  expect(search.render().props.style).toMatchObject({
    "--search-viewport-top": "40px",
  });
  viewport.height = 800;
  viewport.offsetTop = 0;
  listeners.get("resize")!();
  expect(search.render().props.style).toMatchObject({
    "--search-viewport-height": "800px",
    "--search-viewport-top": "0px",
  });
  if (cleanup) cleanup();
  expect(listeners.size).toBe(0);
  const fallback = setupSearch();
  fallback.render();
  expect(fallback.effects[0]()).toBeUndefined();
  expect(fallback.render().props.style).toBeUndefined();
});

test("only search results fade at overflowing edges and update as content or viewport resizes", () => {
  let resize = () => {};
  let disconnected = false;
  const observed: unknown[] = [];
  const search = setupSearch(
    undefined,
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe(node: unknown) {
        observed.push(node);
      }
      disconnect() {
        disconnected = true;
      }
    },
  );
  const dialog = search.render();
  const body = (dialog.props.children as Node[]).find(
    (node) => node.props["data-slot"] === "dialog-scroll-body",
  )!;
  expect(body).toBeDefined();
  expect(body.props.className).toContain("scroll-py-6");
  const attributes = new Set<string>();
  const listeners = new Map<string, () => void>();
  const node = {
    scrollTop: 0,
    clientHeight: 200,
    scrollHeight: 600,
    children: [{}, {}],
    toggleAttribute: (name: string, enabled: boolean) =>
      enabled ? attributes.add(name) : attributes.delete(name),
    addEventListener: (name: string, callback: () => void) =>
      listeners.set(name, callback),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const cleanup = (body.props.ref as (node: unknown) => () => void)(node);
  expect([...attributes]).toEqual(["data-fade-end"]);
  expect(observed).toEqual([node, ...node.children]);
  node.scrollTop = 100;
  listeners.get("scroll")!();
  expect(attributes.has("data-fade-start")).toBe(true);
  expect(attributes.has("data-fade-end")).toBe(true);
  node.scrollTop = 400;
  listeners.get("scroll")!();
  expect([...attributes]).toEqual(["data-fade-start"]);
  node.scrollTop = 0;
  node.scrollHeight = 150;
  resize();
  expect(attributes.size).toBe(0);
  node.scrollHeight = 600;
  resize();
  expect([...attributes]).toEqual(["data-fade-end"]);
  node.clientHeight = 600;
  resize();
  expect(attributes.size).toBe(0);
  cleanup();
  expect(disconnected).toBe(true);
  expect(listeners.size).toBe(0);
});

test("arrows work from dialog controls, wrap, and preserve rapid key repeats", () => {
  const search = setupSearch();
  const dialog = search.render();
  const handler = dialog.props.onKeyDown as (event: KeyEvent) => void;
  const event: KeyEvent = {
    key: "ArrowDown",
    target: {},
    defaultPrevented: false,
    nativeEvent: { isComposing: false },
    preventDefault: () => {},
  };
  handler(event);
  handler(event);
  expect(search.highlighted()).toBe(2);
  expect(search.focuses()).toBe(2);
  expect(search.key("ArrowDown", {})).toBe(true);
  expect(search.highlighted()).toBe(0);
  search.key("ArrowUp", {});
  expect(search.highlighted()).toBe(2);
  search.key("ArrowDown", {}, true);
  search.key("ArrowDown", {}, false, true);
  expect(search.highlighted()).toBe(2);
  expect(search.key("Enter")).toBe(true);
  expect(search.clicks).toEqual(["#global-search-result-2 :is(a, button)"]);
  expect(search.key("Enter", {})).toBe(false);
  expect(search.clicks).toHaveLength(1);
  search.results.length = 0;
  search.key("ArrowDown", {});
  expect(search.highlighted()).toBe(2);
  expect(search.key("Enter")).toBe(false);
});

test("opening the modal records once per mount, including focus effect replay", () => {
  const search = setupSearch();
  const event = { preventDefault: () => {} };
  const onOpen = search.render().props.onOpenAutoFocus as (
    event: object,
  ) => void;
  onOpen(event);
  onOpen(event);
  expect(search.events).toEqual(["Global Search Opened"]);
  expect(search.focuses()).toBe(2);
  const reopened = setupSearch();
  (reopened.render().props.onOpenAutoFocus as (event: object) => void)(event);
  expect(reopened.events).toEqual(["Global Search Opened"]);
});

function textContent(value: unknown): string {
  if (value == null || typeof value === "boolean") return "";
  if (Array.isArray(value)) return value.map(textContent).join(" ");
  if (typeof value === "object")
    return textContent((value as Node).props.children);
  return String(value);
}

test("item search rows pass unlock metadata and show the item type icon", () => {
  const search = setupSearch();
  search.results.splice(0, search.results.length, {
    group: "Items",
    title: "Torpedo",
    description: "Vehicle · Season 2",
    shortcuts: [{ title: "Latest changelog", href: "/changelogs/1" }],
    item: {
      id: 1,
      name: "Torpedo",
      type: "Vehicle",
      cash_value: null,
      season: 2,
      level: "2%",
      is_limited: 1,
    },
  });
  const nodes: Node[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    const node = value as Node;
    nodes.push(node);
    visit(node.props.children);
  };
  visit(search.render());
  const activeRow = nodes.find(
    (node) => node.props.result === search.results[0],
  )!;
  expect(activeRow.props.className).toContain("pr-20");
  expect(activeRow.props.className).not.toContain("pr-56");
  expect(
    nodes.find((node) => node.props["aria-label"] === "Latest changelog")?.props
      .href,
  ).toBe("/changelogs/1");
  search.results.push({ title: "Other", group: "Pages", description: "" });
  search.key("ArrowDown");
  nodes.length = 0;
  visit(search.render());
  expect(
    nodes.find((node) => node.props.result === search.results[0])?.props
      .className,
  ).toContain("pr-20");
  expect(textContent(search.render())).toContain("Limited");
  expect(textContent(search.render())).toContain("Seasonal");
  expect(
    nodes.find((node) => node.type === "ItemUnlockBadges")?.props,
  ).toMatchObject({
    season: 2,
    level: "2%",
    className: "",
  });
  expect(
    nodes.find((node) => node.type === "CategoryIconBadge")?.props,
  ).toMatchObject({
    type: "Vehicle",
    preferItemType: true,
    withContainer: false,
  });
  search.results[0].item!.is_limited = 0;
  search.results[0].item!.season = null;
  expect(textContent(search.render())).not.toContain("Limited");
  expect(textContent(search.render())).not.toContain("Seasonal");
});

test("quick link shortcuts preserve their link destinations and query actions", () => {
  const search = setupSearch();
  search.results.splice(0, search.results.length, {
    group: "Quick links",
    title: "Inventory Checker",
    description: "View any player's full inventory",
    href: "/inventories",
    shortcuts: [{ title: "View my inventory", href: "/inventories/1" }],
  });
  const collect = (value: unknown): Node[] => {
    if (Array.isArray(value)) return value.flatMap(collect);
    if (!value || typeof value !== "object") return [];
    const node = value as Node;
    return [node, ...collect(node.props.children)];
  };
  for (const shortcuts of [
    search.results[0].shortcuts!,
    [
      { title: "Configure settings", query: "setting:" },
      { title: "Choose a theme", query: "theme:" },
    ],
  ]) {
    search.results[0].shortcuts = shortcuts;
    const nodes = collect(search.render());
    const row = nodes.find((node) => node.props.result === search.results[0])!;
    expect(textContent(row)).toContain("Inventory Checker");
    const actions = nodes.find(
      (node) => "data-search-shortcuts" in node.props,
    )!;
    expect(
      collect(actions).some((node) => node.props.href === "/inventories/1"),
    ).toBe(shortcuts.length === 1);
  }
  const queryButton = collect(search.render()).find(
    (node) => node.props.children === "Choose a theme",
  )!;
  (queryButton.props.onClick as () => void)();
  expect(
    collect(search.render()).find((node) => node.props.role === "combobox")
      ?.props.placeholder,
  ).toBe("Search themes…");
  expect(search.focuses()).toBe(1);
});

test("tapping More reveals shortcuts and focuses the first action without navigating", () => {
  const search = setupSearch();
  search.results[1] = {
    group: "Pages",
    title: "Inventory Checker",
    description: "View inventories",
    href: "/inventories",
    shortcuts: [{ title: "View my inventory", href: "/inventories/1" }],
  };
  const collect = (value: unknown): Node[] => {
    if (Array.isArray(value)) return value.flatMap(collect);
    if (!value || typeof value !== "object") return [];
    const node = value as Node;
    return [node, ...collect(node.props.children)];
  };
  const more = collect(search.render()).find(
    (node) => node.props["aria-label"] === "More actions for Inventory Checker",
  )!;
  expect(more.type).toBe("button");
  (more.props.onClick as () => void)();
  expect(search.highlighted()).toBe(1);
  const revealed = collect(search.render());
  expect(revealed.some((node) => node.props.href === "/inventories/1")).toBe(
    true,
  );
  search.flushFrames();
  expect(search.focuses()).toBe(1);
  expect(search.closes()).toBe(0);
  expect(search.clicks).toEqual([]);
});

test("bare @ shows account guidance even while unrelated catalogs load or fail", () => {
  const search = setupSearch();
  search.setQuery("@ ");
  search.sources.isPending = true;
  search.sources.isError = true;
  const text = textContent(search.render());
  expect(text).toContain("Type a username to search accounts.");
  expect(text).not.toContain("Searching…");
  expect(text).not.toContain("No results found");
  expect(text).not.toContain("Search failed.");
});

test("no matches show guidance only when the active search has completed successfully", () => {
  const search = setupSearch();
  search.setQuery("missing");
  search.results.length = 0;
  expect(textContent(search.render())).toContain("No results found");
  expect(textContent(search.render())).toContain(
    "Try a different name, or @username for users only.",
  );
  search.sources.isPending = true;
  expect(textContent(search.render())).not.toContain("No results found");
  expect(textContent(search.render())).toContain("Searching…");
  search.sources.isPending = false;
  search.sources.isError = true;
  expect(textContent(search.render())).not.toContain("No results found");

  expect(textContent(search.render())).toContain("Search failed.");

  // "@name" goes to the same search, as typed.
  search.setQuery("@missing");
  search.sources.isError = false;
  search.sources.isPending = true;
  expect(textContent(search.render())).toContain("Searching…");
  search.sources.isPending = false;
  expect(textContent(search.render())).toContain("No results found");
});
