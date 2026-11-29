"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { buildApiFetchRequest } from "@/utils/api/apiDevToken";
import { PUBLIC_API_URL } from "@/utils/api/api";

export type Appeal = {
  id: number;
  status: "pending" | "approved" | "denied";
  response: string | null;
  created_at: number;
  reviewed_at: number | null;
};

export default function BanAppeal({
  banId,
  banType,
  active,
  appeal,
  onSubmitted,
}: {
  banId: number;
  banType: string;
  active: boolean;
  appeal: Appeal | null;
  onSubmitted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const appealTriggerRef = useRef<HTMLButtonElement>(null);
  const fieldId = `ban-appeal-${banId}`;

  useEffect(() => {
    if (!open) return;
    messageRef.current?.focus();
    const trigger = appealTriggerRef.current;
    return () => trigger?.focus();
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || submitted) return;
    const form = event.currentTarget;
    const message = String(new FormData(form).get("message") ?? "").trim();
    if (!message || message.length > 2000) {
      messageRef.current?.setCustomValidity(
        "Enter an appeal message between 1 and 2,000 characters.",
      );
      messageRef.current?.reportValidity();
      return;
    }

    setSending(true);
    setError(null);
    try {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL,
        `/v2/users/me/bans/${encodeURIComponent(banType)}/appeals`,
      );
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 409) onSubmitted();
        throw new Error(
          res.status === 404
            ? "This ban is no longer active."
            : res.status === 409
              ? "You have already appealed this ban."
              : res.status === 429
                ? "Too many appeals. Please try again later (limit: 5 per hour)."
                : "Unable to submit your appeal. Please try again.",
        );
      }
      setSubmitted(true);
      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit your appeal. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  if (appeal || submitted) {
    return (
      <div className="border-border-card mt-4 space-y-2 border-t pt-3 text-sm">
        <p role="status" className="text-primary-text">
          Appeal status:{" "}
          <span className="capitalize">{appeal?.status ?? "pending"}</span>
        </p>
        {appeal && appeal.status !== "pending" && appeal.response && (
          <div>
            <p className="text-secondary-text text-xs font-medium">
              Staff response
            </p>
            <p className="text-primary-text break-words whitespace-pre-wrap">
              {appeal.response}
            </p>
          </div>
        )}
      </div>
    );
  }

  if (!active) return null;

  return (
    <div className="mt-4">
      <Button
        ref={appealTriggerRef}
        className={open ? "hidden" : undefined}
        type="button"
        variant="secondary"
        aria-expanded={open}
        aria-controls={`${fieldId}-form`}
        onClick={() => setOpen(true)}
      >
        Appeal
      </Button>
      {open && (
        <form
          id={`${fieldId}-form`}
          aria-label={`${banType.replace(/_/g, " ")} ban appeal`}
          onSubmit={handleSubmit}
          className="space-y-3"
        >
          <label
            htmlFor={fieldId}
            className="text-primary-text block text-sm font-medium"
          >
            Appeal message (required)
          </label>
          <p id={`${fieldId}-help`} className="text-secondary-text text-xs">
            Explain why this ban should be reviewed (1–2,000 characters). You
            can appeal each ban only once.
          </p>
          <Textarea
            id={fieldId}
            name="message"
            required
            minLength={1}
            maxLength={2000}
            rows={4}
            aria-describedby={`${fieldId}-help${error ? ` ${fieldId}-error` : ""}`}
            disabled={sending}
            ref={messageRef}
            onInput={(event) => {
              event.currentTarget.setCustomValidity("");
              setError(null);
            }}
          />
          {error && (
            <p
              id={`${fieldId}-error`}
              role="alert"
              className="text-status-error text-sm"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={sending}>
              {sending ? "Submitting…" : "Submit appeal"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={sending}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
