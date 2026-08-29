"use client";

import { WarningCircle } from "@phosphor-icons/react";
import type { TaskStatus } from "@/features/projects/graphql/operations";
import {
  dueTooltip,
  formatDueLabel,
  getDueState,
} from "@/features/projects/lib/task-due";
import { cn } from "@/lib/utils";

export function TaskDueBadge({
  dueAt,
  status,
  className,
}: {
  dueAt?: string | null;
  status: TaskStatus;
  className?: string;
}) {
  const label = formatDueLabel(dueAt);
  if (!label) return null;

  const state = getDueState(dueAt, status);
  const tip = dueTooltip(state, dueAt);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        state === "overdue" && "font-medium text-danger",
        state === "soon" && "font-medium text-brand",
        state === "none" && "text-ink-faint",
        className,
      )}
      title={tip}
      aria-label={tip ? `${tip}: ${label}` : `Due ${label}`}
    >
      {state === "overdue" ? (
        <WarningCircle weight="fill" className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      <span>
        {state === "overdue" ? "Overdue" : "Due"} {label}
      </span>
    </span>
  );
}
