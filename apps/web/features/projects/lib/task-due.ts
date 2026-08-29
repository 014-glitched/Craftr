import type { TaskStatus } from "@/features/projects/graphql/operations";

export type DueState = "none" | "soon" | "overdue";

const SOON_DAYS = 2;

function startOfLocalDay(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function calendarDaysBetween(from: Date, to: Date): number {
  const a = startOfLocalDay(from).getTime();
  const b = startOfLocalDay(to).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Derive deadline escalation for UI.
 * - overdue: due before start of today, status not DONE
 * - soon: due within next 2 local calendar days (including today), not overdue, not DONE
 */
export function getDueState(
  dueAt: string | null | undefined,
  status: TaskStatus,
  now = new Date(),
): DueState {
  if (!dueAt || status === "DONE") return "none";
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return "none";

  const today = startOfLocalDay(now);
  const dueDay = startOfLocalDay(due);

  if (dueDay.getTime() < today.getTime()) return "overdue";

  const daysUntil = calendarDaysBetween(today, dueDay);
  if (daysUntil >= 0 && daysUntil <= SOON_DAYS) return "soon";

  return "none";
}

export function formatDueLabel(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
      new Date(iso),
    );
  } catch {
    return null;
  }
}

export function dueTooltip(
  state: DueState,
  dueAt: string | null | undefined,
  now = new Date(),
): string | undefined {
  if (state === "overdue") return "Deadline passed";
  if (state === "soon" && dueAt) {
    const due = new Date(dueAt);
    const daysUntil = calendarDaysBetween(startOfLocalDay(now), startOfLocalDay(due));
    if (daysUntil === 0) return "Due today";
    if (daysUntil === 1) return "Due in 1 day";
    return `Due in ${daysUntil} days`;
  }
  return undefined;
}
