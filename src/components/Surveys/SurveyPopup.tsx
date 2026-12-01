"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { trackWebEvent } from "@/utils/analytics/web";
import {
  getSurveyOnce,
  hideSurvey,
  requiredSurveyQuestion,
  respondToSurvey,
  type Survey,
  type SurveyAnswers,
} from "@/utils/api/surveys";

export default function SurveyPopup() {
  const { user, isAuthenticated, isLoading } = useAuthContext();
  if (isLoading || !isAuthenticated || !user) return null;
  return <UserSurvey key={user.id} userId={user.id} />;
}

function UserSurvey({ userId }: { userId: string }) {
  const [survey, setSurvey] = useState<Survey | null>(null);
  useEffect(() => {
    let active = true;
    void getSurveyOnce(userId).then((value) => {
      if (active) setSurvey(value);
    });
    return () => {
      active = false;
    };
  }, [userId]);
  if (!survey) return null;
  return (
    <SurveyForm
      survey={survey}
      onHide={() => {
        hideSurvey(userId);
        setSurvey(null);
      }}
    />
  );
}

function SurveyForm({
  survey,
  onHide,
}: {
  survey: Survey;
  onHide: () => void;
}) {
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const shown = useRef(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    trackWebEvent("survey_shown", { survey_id: survey.id });
  }, [survey.id]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function answer(id: string, value: SurveyAnswers[string]) {
    setAnswers((previous) => ({ ...previous, [id]: value }));
    setError("");
  }

  async function save(dismiss = false) {
    if (inFlight.current) return;
    if (!dismiss) {
      const missing = requiredSurveyQuestion(survey, answers);
      if (missing) {
        setError(`Please answer: ${missing.prompt}`);
        return;
      }
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    if (dismiss) onHide();
    try {
      await respondToSurvey(survey.id, dismiss ? undefined : answers);
      if (!dismiss) {
        toast.success("Thanks for your feedback!");
        onHide();
      }
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Could not save your survey. Please try again.";
      if (dismiss) toast.error(message);
      else setError(message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void save(true);
      }}
    >
      <DialogContent
        onOpenAutoFocus={undefined}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogTitle>{survey.title}</DialogTitle>
        <DialogDescription className="mt-2">
          {survey.description || "Share your feedback with us."}
        </DialogDescription>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          {survey.questions.map((question) => (
            <fieldset key={question.id} disabled={busy} className="space-y-1.5">
              <legend className="text-primary-text text-sm font-medium">
                {question.prompt}
                {"\u00A0"}
                {question.required ? (
                  <>
                    <span className="text-status-error" aria-hidden="true">
                      *
                    </span>
                    <span className="sr-only">required</span>
                  </>
                ) : (
                  <span className="text-secondary-text">(optional)</span>
                )}
              </legend>
              {question.type === "rating" && (
                <div className="flex flex-wrap gap-2">
                  {Array.from(
                    { length: question.scale },
                    (_, index) => index + 1,
                  ).map((value) => (
                    <Button
                      key={value}
                      type="button"
                      className="min-h-12 min-w-12"
                      variant={
                        answers[question.id] === value ? "default" : "secondary"
                      }
                      aria-pressed={answers[question.id] === value}
                      onClick={() => answer(question.id, value)}
                    >
                      {value}
                    </Button>
                  ))}
                </div>
              )}
              {(question.type === "choice" || question.type === "multi") && (
                <div className="flex flex-wrap gap-x-4">
                  {question.options.map((option, index) => {
                    const value = answers[question.id];
                    return (
                      <label
                        key={option}
                        className="text-primary-text flex min-h-8 cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-12"
                      >
                        <input
                          type={
                            question.type === "choice" ? "radio" : "checkbox"
                          }
                          name={question.id}
                          value={option}
                          required={
                            question.type === "choice" && question.required
                          }
                          checked={
                            question.type === "choice"
                              ? value === option
                              : Array.isArray(value) && value.includes(option)
                          }
                          onChange={(event) => {
                            if (question.type === "choice")
                              answer(question.id, option);
                            else {
                              const selected = Array.isArray(value)
                                ? value
                                : [];
                              answer(
                                question.id,
                                event.target.checked
                                  ? [...selected, option]
                                  : selected.filter((item) => item !== option),
                              );
                            }
                          }}
                          id={`survey-${survey.id}-${question.id}-${index}`}
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
              )}
              {question.type === "text" && (
                <textarea
                  name={question.id}
                  aria-label={question.prompt}
                  required={question.required}
                  maxLength={2000}
                  rows={2}
                  className="border-border-card bg-primary-bg text-primary-text focus-visible:ring-border-focus w-full rounded-lg border p-3 text-base focus-visible:ring-2"
                  value={
                    typeof answers[question.id] === "string"
                      ? (answers[question.id] as string)
                      : ""
                  }
                  onChange={(event) => answer(question.id, event.target.value)}
                />
              )}
            </fieldset>
          ))}
          {error && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="text-status-error text-sm"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void save(true)}
            >
              Dismiss
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Submitting…" : "Submit feedback"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
