import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";

test("requests only active account bans, including during a website ban, and disables requests after logout", async () => {
  let viewer: {
    id: string;
    flags: { flag: string; enabled?: boolean }[];
  } | null = { id: "123", flags: [] };
  let siteBan: { banType: string } | null = null;
  let ban: { expires_at: number | null } | null = null;
  let query: {
    queryKey: unknown[];
    enabled: boolean;
    queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
  };
  const paths: string[] = [];
  const exports = {} as { default: () => unknown };
  const jsx = (type: unknown, props: unknown) => ({ type, props });
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./BanHistory.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText,
    {
      exports,
      fetch: async (url: string) => {
        paths.push(url);
        return Response.json({ items: [], total: 0 });
      },
      require: (name: string) => {
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "@/contexts/AuthContext")
          return { useAuthContext: () => ({ user: viewer, siteBan }) };
        if (name === "@tanstack/react-query")
          return {
            useQuery: (options: typeof query) => {
              query = options;
              return {
                data: {
                  items: ban
                    ? [
                        {
                          id: 1,
                          ban_type: "website",
                          reason: "Test reason",
                          banned_at: 1795880000,
                          active: true,
                          appeal: null,
                          banned_by_user: null,
                          ...ban,
                        },
                      ]
                    : [],
                },
              };
            },
          };
        if (name === "@/utils/api/api")
          return { PUBLIC_API_URL: "https://public-api.example.com" };
        if (name === "@/utils/api/apiDevToken")
          return {
            buildApiFetchRequest: (_base: string, path: string) => ({
              url: path,
              headers: {},
            }),
          };
        return {};
      },
    },
  );
  const context = { signal: new AbortController().signal };
  exports.default();
  expect(query!.enabled).toBe(true);
  await query!.queryFn(context);
  expect(paths).toEqual(["/v2/users/me/bans?status=active"]);

  viewer = { id: "789", flags: [{ flag: "is_owner", enabled: true }] };
  exports.default();
  expect(query!.enabled).toBe(true);
  expect(query!.queryKey).toEqual(["account-bans", "789", "active"]);
  await query!.queryFn(context);
  expect(paths).toEqual([
    "/v2/users/me/bans?status=active",
    "/v2/users/me/bans?status=active",
  ]);

  viewer = null;
  expect(exports.default()).toBeNull();
  expect(query!.enabled).toBe(false);

  siteBan = { banType: "website" };
  expect(exports.default()).not.toBeNull();
  expect(query!.enabled).toBe(true);
  await query!.queryFn(context);
  expect(paths.at(-1)).toBe("/v2/users/me/bans?status=active");

  type Element = {
    props: { children?: unknown; style?: Record<string, unknown> };
  };
  function elements(node: unknown): Element[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!node || typeof node !== "object" || !("props" in node)) return [];
    const element = node as Element;
    return [element, ...elements(element.props.children)];
  }
  function text(node: unknown): string {
    if (typeof node === "string") return node;
    if (Array.isArray(node)) return node.map(text).join("");
    if (!node || typeof node !== "object" || !("props" in node)) return "";
    return text((node as Element).props.children);
  }
  for (const expires_at of [null, 0, 1893456000]) {
    ban = { expires_at };
    const rendered = exports.default();
    const tree = elements(rendered);
    expect(tree.some((node) => node.props.children === "Permanent")).toBe(
      !expires_at,
    );
    expect(text(rendered).includes("Expires")).toBe(Boolean(expires_at));
    expect(text(rendered)).not.toContain("1970");
    expect(
      tree.some(
        (node) =>
          node.props.style?.borderLeftColor === "var(--color-button-danger)",
      ),
    ).toBe(true);
    const status = tree.find((node) => node.props.children === "Active");
    expect(status?.props.style?.color).toBe("var(--color-button-danger)");
  }
});
