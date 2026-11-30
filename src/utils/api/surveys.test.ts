import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ModuleKind, transpileModule } from "typescript";
import type * as Surveys from "./surveys";

const survey: Surveys.Survey = {
  id: 3,
  title: "Feedback",
  description: null,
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
      required: true,
      options: ["A", "B"],
    },
    {
      id: "multi",
      type: "multi",
      prompt: "Pick several",
      required: true,
      options: ["A", "B"],
    },
    { id: "text", type: "text", prompt: "Why?", required: true },
    { id: "optional", type: "text", prompt: "Anything else?", required: false },
  ],
};

function setup(storage = new Map<string, string>()) {
  const calls: { url: string; init: RequestInit }[] = [];
  let status = 200;
  let body: unknown = { survey };
  let fail = false;
  const exports = {} as typeof Surveys;
  runInNewContext(
    transpileModule(
      readFileSync(new URL("./surveys.ts", import.meta.url), "utf8"),
      {
        compilerOptions: { module: ModuleKind.CommonJS },
      },
    ).outputText,
    {
      exports,
      process: { env: { NEXT_PUBLIC_API_URL: "https://api.example.com" } },
      fetch: async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        if (fail) throw new Error("Offline");
        return { ok: status === 200, status, json: async () => body };
      },
      require: (name: string) => {
        if (name.endsWith("apiDevToken"))
          return {
            buildApiFetchRequest: (base: string, path: string) => ({
              url: base + path,
              headers: { Authorization: "dev-token" },
            }),
          };
        if (name.endsWith("safeStorage"))
          return {
            safeSessionStorage: {
              getItem: (key: string) => storage.get(key) ?? null,
              setItem: (key: string, value: string) => storage.set(key, value),
            },
          };
        throw new Error(name);
      },
    },
  );
  return {
    api: exports,
    calls,
    storage,
    reply: (nextStatus: number, nextBody: unknown) => {
      status = nextStatus;
      body = nextBody;
    },
    offline: () => {
      fail = true;
    },
  };
}

test("survey discovery deduplicates mounts, survives reloads, and separates accounts", async () => {
  const app = setup();
  const first = app.api.getSurveyOnce("a");
  expect(app.api.getSurveyOnce("a")).toBe(first);
  expect(await first).toEqual(survey);
  expect(app.calls).toHaveLength(1);
  expect(app.calls[0]).toEqual({
    url: "https://api.example.com/v2/users/me/surveys",
    init: {
      headers: { Authorization: "dev-token" },
      credentials: "include",
      cache: "no-store",
    },
  });
  expect(await setup(app.storage).api.getSurveyOnce("a")).toBeNull();
  await app.api.getSurveyOnce("b");
  expect(app.calls).toHaveLength(2);
  app.api.hideSurvey("a");
  expect(await app.api.getSurveyOnce("a")).toBeNull();
});

test("null, unauthorized, and offline discovery never interrupt the page or retry", async () => {
  for (const mode of ["null", "unauthorized", "offline"]) {
    const app = setup();
    if (mode === "null") app.reply(200, { survey: null });
    if (mode === "unauthorized") app.reply(401, {});
    if (mode === "offline") app.offline();
    expect(await app.api.getSurveyOnce("a")).toBeNull();
    expect(await app.api.getSurveyOnce("a")).toBeNull();
    expect(app.calls).toHaveLength(1);
  }
});

test("responses preserve all answer types; dismissal has no body", async () => {
  const app = setup();
  const answers = { score: 4, choice: "A", multi: ["A"], text: "Feedback" };
  await app.api.respondToSurvey(3, answers);
  expect(app.calls[0]).toEqual({
    url: "https://api.example.com/v2/users/me/surveys/3/response",
    init: {
      method: "POST",
      credentials: "include",
      headers: {
        Authorization: "dev-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ answers }),
    },
  });
  await app.api.respondToSurvey(3);
  expect(app.calls[1].url).toEndWith("/3/dismissal");
  expect(app.calls[1].init.body).toBeUndefined();
  expect(app.calls[1].init.headers).toEqual({ Authorization: "dev-token" });
});

test("already responded is complete; validation and rate limits give useful errors", async () => {
  const app = setup();
  app.reply(409, { error: "already_responded" });
  await app.api.respondToSurvey(3, {});
  await app.api.respondToSurvey(3);
  app.reply(400, {
    error: "invalid_answers",
    message: "Invalid answer for question 'score'.",
  });
  await expect(app.api.respondToSurvey(3, { score: 9 })).rejects.toThrow(
    "question 'score'",
  );
  app.reply(429, {});
  await expect(app.api.respondToSurvey(3, {})).rejects.toThrow("wait a minute");
  app.offline();
  await expect(app.api.respondToSurvey(3, {})).rejects.toThrow("Offline");
});

test("required rating, choice, multi and trimmed text must be filled, optional fields may be omitted", () => {
  const { api } = setup();
  const answers: Surveys.SurveyAnswers = {};
  for (const [id, value] of Object.entries({
    score: 1,
    choice: "B",
    multi: ["A"],
    text: "Hello",
  })) {
    expect(api.requiredSurveyQuestion(survey, answers)?.id).toBe(id);
    answers[id] = value;
  }
  expect(api.requiredSurveyQuestion(survey, answers)).toBeUndefined();
  expect(
    api.requiredSurveyQuestion(survey, { ...answers, multi: [] })?.id,
  ).toBe("multi");
  expect(
    api.requiredSurveyQuestion(survey, { ...answers, text: "  \n" })?.id,
  ).toBe("text");
});
