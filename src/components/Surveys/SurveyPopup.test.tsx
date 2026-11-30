import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setImmediate as flush } from "node:timers/promises";
import { JsxEmit, ModuleKind, transpileModule } from "typescript";
import {
  requiredSurveyQuestion,
  type Survey,
  type SurveyAnswers,
} from "@/utils/api/surveys";

type Node = {
  type: unknown;
  props: {
    children?: unknown;
    type?: string;
    disabled?: boolean;
    maxLength?: number;
    "aria-pressed"?: boolean;
    onClick: () => void;
    onChange: (event: {
      target: { checked?: boolean; value?: string };
    }) => void;
    onSubmit: (event: { preventDefault: () => void }) => void;
  };
};
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}

function form() {
  const survey: Survey = {
    id: 3,
    title: "Feedback",
    description: "Quick survey",
    questions: [
      {
        id: "score",
        type: "rating",
        prompt: "Useful?",
        required: true,
        scale: 5,
      },
      {
        id: "choice",
        type: "choice",
        prompt: "Pick one",
        required: false,
        options: ["A", "B"],
      },
      {
        id: "multi",
        type: "multi",
        prompt: "Pick several",
        required: true,
        options: ["A", "B"],
      },
      { id: "text", type: "text", prompt: "Why?", required: false },
    ],
  };
  const states: unknown[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const events: unknown[] = [];
  const posts: unknown[] = [];
  let hidden = 0;
  let failure = false;
  let release: () => void = () => {};
  const exports = {} as {
    SurveyForm: (props: unknown) => Node;
    default: () => Node | null;
  };
  const jsx = (type: unknown, props: Node["props"]) => ({ type, props });
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./SurveyPopup.tsx", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX },
      },
    ).outputText + "\nexports.SurveyForm = SurveyForm;",
    {
      exports,
      Error,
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
                  states[index] =
                    typeof value === "function" ? value(states[index]) : value;
                },
              ];
            },
            useRef: (current: unknown) => {
              const index = cursor++;
              states[index] ??= { current };
              return states[index];
            },
            useEffect: (callback: () => void) => effects.push(callback),
          };
        if (name.endsWith("surveys"))
          return {
            requiredSurveyQuestion,
            respondToSurvey: async (id: number, answers?: SurveyAnswers) => {
              posts.push({ id, answers });
              await new Promise<void>((resolve) => {
                release = resolve;
              });
              if (failure)
                throw new Error("Invalid answer for question 'score'.");
            },
          };
        if (name.endsWith("web"))
          return { trackWebEvent: (...args: unknown[]) => events.push(args) };
        if (name === "sonner")
          return { toast: { success: () => {}, error: () => {} } };
        if (name.endsWith("AuthContext"))
          return {
            useAuthContext: () => ({
              isAuthenticated: false,
              user: null,
              isLoading: false,
            }),
          };
        return new Proxy({}, { get: (_, key) => key });
      },
    },
  );
  const render = () => {
    cursor = 0;
    const tree = exports.SurveyForm({
      survey,
      onHide: () => {
        hidden++;
      },
    });
    effects.splice(0).forEach((effect) => effect());
    return nodes(tree);
  };
  return {
    render,
    events,
    posts,
    hidden: () => hidden,
    fail: () => {
      failure = true;
    },
    release: () => release(),
    anonymous: () => {
      cursor = 0;
      const tree = exports.default();
      effects.splice(0).forEach((effect) => effect());
      return tree;
    },
  };
}

test("logged-out users render nothing; survey controls validate and submit typed answers once", async () => {
  const app = form();
  expect(form().anonymous()).toBeNull();
  let tree = app.render();
  const find = (type: string) => tree.find((node) => node.type === type)!;
  const submit = () => find("form").props.onSubmit({ preventDefault() {} });
  submit();
  tree = app.render();
  expect(app.posts).toHaveLength(0);
  expect(find("p").props.children).toContain("Useful?");
  tree
    .find((node) => node.type === "Button" && node.props.children === 4)!
    .props.onClick();
  tree = app.render();
  submit();
  tree = app.render();
  expect(find("p").props.children).toContain("Pick several");
  tree
    .find((node) => node.type === "input" && node.props.type === "checkbox")!
    .props.onChange({ target: { checked: true } });
  tree = app.render();
  tree
    .find((node) => node.type === "input" && node.props.type === "radio")!
    .props.onChange({ target: { checked: true } });
  find("textarea").props.onChange({ target: { value: "Hello" } });
  expect(find("textarea").props.maxLength).toBe(2000);
  tree = app.render();
  submit();
  submit();
  expect(app.posts).toEqual([
    { id: 3, answers: { score: 4, multi: ["A"], choice: "A", text: "Hello" } },
  ]);
  expect(app.events).toEqual([["survey_shown", { survey_id: 3 }]]);
  expect(app.hidden()).toBe(0);
  app.release();
  await flush();
  expect(app.hidden()).toBe(1);
});

test("dismissal bypasses validation, hides immediately and sends no answers", async () => {
  const app = form();
  const tree = app.render();
  tree
    .find(
      (node) => node.type === "Button" && node.props.children === "Dismiss",
    )!
    .props.onClick();
  expect(app.hidden()).toBe(1);
  expect(app.posts).toEqual([{ id: 3, answers: undefined }]);
  app.release();
  await flush();
});

test("a failed submission preserves answers and allows retry", async () => {
  const app = form();
  let tree = app.render();
  tree
    .find((node) => node.type === "Button" && node.props.children === 3)!
    .props.onClick();
  tree
    .find((node) => node.type === "input" && node.props.type === "checkbox")!
    .props.onChange({ target: { checked: true } });
  tree = app.render();
  app.fail();
  tree
    .find((node) => node.type === "form")!
    .props.onSubmit({ preventDefault() {} });
  app.release();
  await flush();
  tree = app.render();
  expect(app.hidden()).toBe(0);
  expect(tree.find((node) => node.type === "p")!.props.children).toContain(
    "question 'score'",
  );
  expect(
    tree.find((node) => node.type === "Button" && node.props.children === 3)!
      .props["aria-pressed"],
  ).toBe(true);
  expect(
    tree.find((node) => node.type === "Button" && node.props.type === "submit")!
      .props.disabled,
  ).toBe(false);
});
