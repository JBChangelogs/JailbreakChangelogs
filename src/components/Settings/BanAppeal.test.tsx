import { expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";
import type { ComponentProps } from "react";
import type BanAppeal from "./BanAppeal";

type Props = ComponentProps<typeof BanAppeal>;
type Element = { type: unknown; props: Record<string, unknown> };

function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}

function setup(status = 200) {
  const states: unknown[] = [];
  let cursor = 0;
  const request = mock(async () =>
    Response.json({ id: 7, status: "pending" }, { status }),
  );
  const refresh = mock(() => {});
  const field = {
    focus: mock(() => {}),
    setCustomValidity: mock(() => {}),
    reportValidity: mock(() => {}),
  };
  const jsx = (type: unknown, props: Record<string, unknown>) => ({
    type,
    props,
  });
  const exports = {} as { default: (props: Props) => Element | null };
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./BanAppeal.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText,
    {
      exports,
      fetch: request,
      FormData: class {
        constructor(private form: { message: string }) {}
        get() {
          return this.form.message;
        }
      },
      require: (name: string) => {
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "react")
          return {
            useState: (initial: unknown) => {
              const index = cursor++;
              if (!(index in states)) states[index] = initial;
              return [
                states[index],
                (value: unknown) => {
                  states[index] = value;
                },
              ];
            },
            useRef: () => ({ current: field }),
            useEffect: () => {},
          };
        if (name === "@/components/ui/button") return { Button: "button" };
        if (name === "@/components/ui/textarea")
          return { Textarea: "textarea" };
        if (name === "@/utils/api/api")
          return { PUBLIC_API_URL: "https://api.example.com" };
        if (name === "@/utils/api/apiDevToken")
          return {
            buildApiFetchRequest: (base: string, path: string) => ({
              url: base + path,
              headers: { Authorization: "dev-token" },
            }),
          };
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  );
  const props: Props = {
    banId: 1,
    banType: "website",
    active: true,
    appeal: null,
    onSubmitted: refresh,
  };
  const render = () => {
    cursor = 0;
    return exports.default(props);
  };
  function open() {
    const button = elements(render()).find(
      (element) => element.type === "button",
    )!;
    (button.props.onClick as () => void)();
    return elements(render()).find((element) => element.type === "form")!;
  }
  const submit = (form: Element, message: string) =>
    (form.props.onSubmit as (event: unknown) => Promise<void>)({
      preventDefault() {},
      currentTarget: { message },
    });
  return { props, request, refresh, field, render, open, submit };
}

test("appeals are offered only for active, unappealed bans", () => {
  const context = setup();
  expect(
    elements(context.render()).some((node) => node.props.children === "Appeal"),
  ).toBe(true);
  context.props.active = false;
  expect(context.render()).toBeNull();
  for (const status of ["pending", "approved", "denied"] as const) {
    context.props.appeal = {
      id: 7,
      status,
      response: "Staff response\nDetails",
      created_at: 1,
      reviewed_at: null,
    };
    const tree = context.render();
    expect(elements(tree).some((node) => node.props.children === status)).toBe(
      true,
    );
    expect(elements(tree).some((node) => node.type === "button")).toBe(false);
    expect(
      elements(tree).some(
        (node) => node.props.children === "Staff response\nDetails",
      ),
    ).toBe(status !== "pending");
  }
});

test("submits the message with authentication and keeps pending state if the refresh has no new data", async () => {
  const context = setup();
  const form = context.open();
  const submitting = context.submit(form, "  Please review my ban.  ");
  const pendingForm = elements(context.render()).find(
    (node) => node.type === "form",
  )!;
  expect(
    elements(pendingForm).find((node) => node.props.children === "Cancel")
      ?.props.disabled,
  ).toBe(true);
  await context.submit(pendingForm, "Duplicate");
  await submitting;
  expect(context.request).toHaveBeenCalledTimes(1);
  expect(context.request).toHaveBeenCalledWith(
    "https://api.example.com/v2/users/me/bans/website/appeals",
    {
      method: "POST",
      credentials: "include",
      headers: {
        Authorization: "dev-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: "Please review my ban." }),
    },
  );
  expect(context.refresh).toHaveBeenCalledTimes(1);
  expect(
    elements(context.render()).some(
      (node) => node.props.children === "pending",
    ),
  ).toBe(true);
  expect(elements(context.render()).some((node) => node.type === "form")).toBe(
    false,
  );
});

test("Cancel sits beside Submit appeal and closes the form without posting", () => {
  const context = setup();
  const form = context.open();
  const actions = elements(form).find(
    (node) =>
      Array.isArray(node.props.children) &&
      node.props.children.some(
        (child: Element) => child?.props?.children === "Submit appeal",
      ),
  )!;
  const buttons = elements(actions).filter((node) => node.type === "button");
  expect(buttons.map((node) => node.props.children)).toEqual([
    "Submit appeal",
    "Cancel",
  ]);
  const cancel = buttons[1];
  expect(cancel.props.type).toBe("button");
  expect(cancel.props.variant).toBe("ghost");
  (cancel.props.onClick as () => void)();
  const closed = elements(context.render());
  expect(closed.some((node) => node.type === "form")).toBe(false);
  expect(closed.some((node) => node.props.children === "Appeal")).toBe(true);
  expect(context.request).not.toHaveBeenCalled();
});

test("rejects blank and oversized messages without posting", async () => {
  const context = setup();
  const form = context.open();
  for (const message of ["   ", "a".repeat(2001)])
    await context.submit(form, message);
  expect(context.request).not.toHaveBeenCalled();
  expect(context.field.reportValidity).toHaveBeenCalledTimes(2);
  await context.submit(form, "a".repeat(2000));
  expect(context.request).toHaveBeenCalledTimes(1);
});

test("handles expired bans, existing appeals, rate limits and server failures", async () => {
  for (const [status, message] of [
    [404, "This ban is no longer active."],
    [409, "You have already appealed this ban."],
    [429, "Too many appeals. Please try again later (limit: 5 per hour)."],
    [500, "Unable to submit your appeal. Please try again."],
  ] as const) {
    const context = setup(status);
    await context.submit(context.open(), "Please review.");
    const alert = elements(context.render()).find(
      (node) => node.props.role === "alert",
    );
    expect(alert?.props.children).toBe(message);
    expect(context.refresh).toHaveBeenCalledTimes(
      status === 404 || status === 409 ? 1 : 0,
    );
    expect(
      elements(context.render()).find((node) => node.props.type === "submit")
        ?.props.disabled,
    ).toBe(false);
  }
});
