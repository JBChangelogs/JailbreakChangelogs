import { buildApiFetchRequest } from "@/utils/api/apiDevToken";
import { safeSessionStorage } from "@/utils/storage/safeStorage";

type QuestionBase = { id: string; prompt: string; required: boolean };
export type SurveyQuestion = QuestionBase &
  (
    | { type: "rating"; scale: number }
    | { type: "choice" | "multi"; options: string[] }
    | { type: "text" }
  );
export type Survey = {
  id: number;
  title: string;
  description: string | null;
  questions: SurveyQuestion[];
};
export type SurveyAnswers = Record<string, number | string | string[]>;

const requests = new Map<string, Promise<Survey | null>>();

export function getSurveyOnce(userId: string): Promise<Survey | null> {
  const pending = requests.get(userId);
  if (pending) return pending;
  const key = `survey-checked:${userId}`;
  if (safeSessionStorage.getItem(key)) return Promise.resolve(null);
  safeSessionStorage.setItem(key, "1");
  const request = (async () => {
    try {
      const { url, headers } = buildApiFetchRequest(
        process.env.NEXT_PUBLIC_API_URL,
        "/v2/users/me/surveys",
      );
      const response = await fetch(url, {
        headers,
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data.survey as Survey | null;
    } catch {
      return null;
    }
  })();
  requests.set(userId, request);
  return request;
}

export function hideSurvey(userId: string) {
  requests.set(userId, Promise.resolve(null));
}

export async function respondToSurvey(
  surveyId: number,
  answers?: SurveyAnswers,
): Promise<void> {
  const { url, headers } = buildApiFetchRequest(
    process.env.NEXT_PUBLIC_API_URL,
    `/v2/users/me/surveys/${surveyId}/${answers ? "response" : "dismissal"}`,
  );
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      ...headers,
      ...(answers ? { "Content-Type": "application/json" } : {}),
    },
    ...(answers ? { body: JSON.stringify({ answers }) } : {}),
  });
  if (response.ok || response.status === 409) return;
  const data = await response.json().catch(() => null);
  throw new Error(
    data?.message ??
      (response.status === 429
        ? "Too many attempts. Please wait a minute and try again."
        : "Could not save your survey. Please try again."),
  );
}

export function requiredSurveyQuestion(survey: Survey, answers: SurveyAnswers) {
  return survey.questions.find((question) => {
    const value = answers[question.id];
    return (
      question.required &&
      (value === undefined ||
        (typeof value === "string" && !value.trim()) ||
        (Array.isArray(value) && value.length === 0))
    );
  });
}
