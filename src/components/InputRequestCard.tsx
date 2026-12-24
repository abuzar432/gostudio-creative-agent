"use client";

import { useState } from "react";
import { Check, CheckCircle2, HelpCircle, Loader2, ShieldAlert, X } from "lucide-react";
import type { AgentAnswer, AgentInputRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

interface InputRequestCardProps {
  request: AgentInputRequest;
  responseId: string;
  isSubmitting: boolean;
  needsRetry?: boolean;
  onSubmitAnswer: (responseId: string, inputRequestId: string, answer: AgentAnswer) => Promise<void>;
}

export function InputRequestCard({
  request,
  responseId,
  isSubmitting,
  needsRetry,
  onSubmitAnswer,
}: InputRequestCardProps) {
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [freeText, setFreeText] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  const isActionable = request.status === "pending" || Boolean(needsRetry);

  if (!isActionable) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)]/50 px-3.5 py-2 text-xs text-[var(--text-muted)]">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400/80" />
        <span className="truncate">{request.prompt}</span>
        <span className="ml-auto shrink-0 capitalize">{request.status}</span>
      </div>
    );
  }

  if (request.kind === "approval") {
    const canApprove = request.accepted_answers.includes("approve");
    const canReject = request.accepted_answers.includes("reject");

    return (
      <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.05] p-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-amber-300">
              Approval requested
            </p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-100">{request.prompt}</p>

            {needsRetry && (
              <p className="mt-2 text-xs text-amber-200/90">
                Your decision was saved, but execution paused. Click below to retry resuming.
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {canApprove && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() =>
                    onSubmitAnswer(responseId, request.id, {
                      kind: "approval",
                      decision: "approve",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Approve &amp; generate
                </button>
              )}
              {canReject && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() =>
                    onSubmitAnswer(responseId, request.id, {
                      kind: "approval",
                      decision: "reject",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-[var(--surface-hover)] disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const toggleOption = (questionId: string, optionId: string, multiple: boolean) => {
    setValidationError(null);
    setSelections((prev) => {
      const current = prev[questionId] ?? [];
      if (multiple) {
        return {
          ...prev,
          [questionId]: current.includes(optionId)
            ? current.filter((id) => id !== optionId)
            : [...current, optionId],
        };
      }
      return {
        ...prev,
        [questionId]: current[0] === optionId ? [] : [optionId],
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setValidationError(null);

    const formattedAnswers = [];
    for (const question of request.questions) {
      const selected = selections[question.id] ?? [];
      const text = (freeText[question.id] ?? "").trim();

      if (selected.length === 0 && !text) {
        setValidationError(`Please answer: "${question.text}"`);
        return;
      }

      formattedAnswers.push({
        question_id: question.id,
        selected_option_ids: selected,
        ...(question.allow_text && text ? { text } : {}),
      });
    }

    await onSubmitAnswer(responseId, request.id, {
      kind: "answers",
      answers: formattedAnswers,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-amber-400/25 bg-[var(--surface)] p-4"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
          <HelpCircle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-300">
            Quick question
          </p>
          <p className="mt-1 text-sm text-zinc-100">{request.prompt}</p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {request.questions.map((question) => {
          const selected = selections[question.id] ?? [];
          return (
            <fieldset key={question.id} className="space-y-2">
              <legend className="text-sm font-medium text-zinc-200">
                {question.text}
                {question.multiple && (
                  <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">
                    Select one or more
                  </span>
                )}
              </legend>

              {question.options.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {question.options.map((option) => {
                    const active = selected.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => toggleOption(question.id, option.id, question.multiple)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left transition",
                          active
                            ? "border-zinc-100 bg-zinc-100/10 text-white"
                            : "border-[var(--border)] bg-[var(--surface-elevated)] text-zinc-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium">{option.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-white" />}
                        </div>
                        {option.description && (
                          <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                            {option.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {question.allow_text && (
                <input
                  type="text"
                  disabled={isSubmitting}
                  value={freeText[question.id] ?? ""}
                  onChange={(event) => {
                    setValidationError(null);
                    setFreeText((prev) => ({
                      ...prev,
                      [question.id]: event.target.value,
                    }));
                  }}
                  placeholder={
                    question.options.length > 0
                      ? "Or type your own preference…"
                      : "Type your answer…"
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-zinc-100 placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              )}
            </fieldset>
          );
        })}
      </div>

      {validationError && (
        <p className="mt-3 text-xs text-rose-300">{validationError}</p>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {needsRetry ? "Retry answer" : "Continue"}
        </button>
      </div>
    </form>
  );
}
