"use client";

import { useMutation, useQuery } from "@apollo/client/react";
import { FormEvent, useEffect, useId, useState } from "react";
import {
  CalendarBlank,
  CircleNotch,
  Trash,
  UserPlus,
  X,
} from "@phosphor-icons/react";
import {
  ADD_TASK_ASSIGNEE,
  DELETE_TASK,
  PROJECT_BOARD,
  PROJECT_MEMBERS,
  PROJECT_TASKS,
  REMOVE_TASK_ASSIGNEE,
  TASK_ACTIVITY,
  UPDATE_TASK,
  type ProjectMembersQuery,
  type TaskActivityQuery,
  type TaskPriority,
  type TaskRow,
  type TaskStatus,
} from "@/features/projects/graphql/operations";
import { AUDIT_ACTION_LABELS } from "@/features/audit/graphql/operations";
import { apolloErrorMessage } from "@/lib/apollo-errors";
import { ConfirmDialog } from "@/features/app/components/confirm-dialog";
import { TaskDueBadge } from "@/features/projects/components/task-due-badge";
import { cn } from "@/lib/utils";

const STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "TODO", label: "To do" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "DONE", label: "Done" },
];

const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "NONE", label: "None" },
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Med" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

export function TaskDetailPanel({
  task,
  projectId,
  filterVars,
  currentUserId,
  canEdit = false,
  canAssign = false,
  canDelete = false,
  onClose,
}: {
  task: TaskRow;
  projectId: string;
  filterVars: Record<string, unknown>;
  currentUserId: string | null;
  /** Creator, assignee, or workspace admin. */
  canEdit?: boolean;
  /** Project members with write can manage assignees. */
  canAssign?: boolean;
  /** Workspace OWNER/ADMIN only. */
  canDelete?: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueAt, setDueAt] = useState(
    task.dueAt ? task.dueAt.slice(0, 10) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description ?? "");
    setStatus(task.status);
    setPriority(task.priority);
    setDueAt(task.dueAt ? task.dueAt.slice(0, 10) : "");
    setError(null);
  }, [task.id]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !deleteOpen) onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, deleteOpen]);

  const { data: membersData } = useQuery<ProjectMembersQuery>(PROJECT_MEMBERS, {
    variables: { projectId },
  });
  const { data: activityData, loading: activityLoading } =
    useQuery<TaskActivityQuery>(TASK_ACTIVITY, {
      variables: { taskId: task.id, limit: 20 },
    });

  const members = membersData?.projectMembers ?? [];
  const activity = activityData?.taskActivity ?? [];

  const refetchTasks = {
    query: PROJECT_TASKS,
    variables: { projectId, ...filterVars },
  };
  const refetchBoard = {
    query: PROJECT_BOARD,
    variables: { projectId },
  };
  const refetchActivity = {
    query: TASK_ACTIVITY,
    variables: { taskId: task.id, limit: 20 },
  };

  const [updateTask, { loading: saving }] = useMutation(UPDATE_TASK);
  const [addAssignee, { loading: adding }] = useMutation(ADD_TASK_ASSIGNEE);
  const [removeAssignee, { loading: removing }] =
    useMutation(REMOVE_TASK_ASSIGNEE);
  const [deleteTask, { loading: deleting }] = useMutation(DELETE_TASK);

  const assignedIds = new Set(task.assignees.map((a) => a.userId));
  const candidates = members.filter((m) => !assignedIds.has(m.userId));

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    try {
      const result = await updateTask({
        variables: {
          input: {
            taskId: task.id,
            title: title.trim(),
            description: description.trim() || null,
            status,
            priority,
            dueAt: dueAt ? new Date(dueAt).toISOString() : null,
          },
        },
        refetchQueries: [refetchTasks, refetchBoard, refetchActivity],
      });
      if (result.error) {
        setError(apolloErrorMessage(result.error, "Unable to save task."));
        return;
      }
      onClose();
    } catch (err) {
      setError(apolloErrorMessage(err, "Unable to save task."));
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-3 backdrop-blur-[2px] sm:items-center sm:p-6 animate-auth-fade"
        role="presentation"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="relative flex max-h-[min(92dvh,860px)] w-full max-w-2xl origin-bottom flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_28px_64px_-24px_rgba(12,17,24,0.35)] animate-auth-rise sm:origin-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="h-1.5 shrink-0 bg-lane-work" aria-hidden />

          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-7 sm:py-5">
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
                Task
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                {canEdit
                  ? "Edit details, people, and timing"
                  : "View details — ask to be assigned to edit"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-[10px] p-2 text-ink-faint transition-[colors,transform] hover:bg-canvas hover:text-ink active:scale-[0.98]"
              aria-label="Close"
            >
              <X weight="bold" className="size-4" />
            </button>
          </div>

          <form onSubmit={onSave} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
              <div>
                <label htmlFor={titleId} className="sr-only">
                  Title
                </label>
                <input
                  id={titleId}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Task title"
                  required
                  readOnly={!canEdit}
                  className="w-full border-0 bg-transparent font-display text-2xl tracking-[-0.04em] text-ink outline-none placeholder:text-ink-faint read-only:cursor-default sm:text-[1.75rem]"
                />
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add a description…"
                  rows={3}
                  readOnly={!canEdit}
                  className="mt-3 w-full resize-none border-0 bg-transparent text-sm leading-relaxed text-ink-muted outline-none placeholder:text-ink-faint read-only:cursor-default"
                />
              </div>

              <div className="space-y-3">
                <p className="text-[13px] font-medium text-ink">Status</p>
                <div
                  role="group"
                  aria-label="Status"
                  className="flex flex-wrap gap-1.5"
                >
                  {STATUSES.map((s) => {
                    const active = status === s.value;
                    return (
                      <button
                        key={s.value}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setStatus(s.value)}
                        className={cn(
                          "rounded-[10px] px-3 py-1.5 text-sm transition-[transform,colors,background-color] enabled:active:scale-[0.98] disabled:opacity-70",
                          active
                            ? "bg-brand-soft font-medium text-ink"
                            : "bg-canvas text-ink-muted enabled:hover:text-ink",
                        )}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-[13px] font-medium text-ink">Priority</p>
                <div
                  role="group"
                  aria-label="Priority"
                  className="flex flex-wrap gap-1.5"
                >
                  {PRIORITIES.map((p) => {
                    const active = priority === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setPriority(p.value)}
                        className={cn(
                          "rounded-[10px] px-3 py-1.5 text-sm transition-[transform,colors,background-color] enabled:active:scale-[0.98] disabled:opacity-70",
                          active
                            ? p.value === "URGENT"
                              ? "bg-danger-soft font-medium text-danger"
                              : "bg-brand-soft font-medium text-ink"
                            : "bg-canvas text-ink-muted enabled:hover:text-ink",
                        )}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    className="flex items-center gap-1.5 text-[13px] font-medium text-ink"
                    htmlFor="task-due"
                  >
                    <CalendarBlank
                      weight="bold"
                      className="size-3.5 text-brand"
                    />
                    Due date
                  </label>
                  <TaskDueBadge
                    dueAt={dueAt ? new Date(dueAt).toISOString() : null}
                    status={status}
                  />
                </div>
                <input
                  id="task-due"
                  type="date"
                  value={dueAt}
                  disabled={!canEdit}
                  onChange={(e) => setDueAt(e.target.value)}
                  className="w-full max-w-xs rounded-[10px] border border-line-strong bg-canvas px-3 py-2.5 text-sm text-ink outline-none transition-colors focus:border-brand disabled:opacity-70"
                />
              </div>

              <div className="space-y-3 border-t border-line pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-ink">Assignees</p>
                  <span className="font-mono text-[11px] text-ink-faint">
                    {task.assignees.length}
                  </span>
                </div>

                {task.assignees.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed border-line bg-canvas px-3 py-4 text-sm text-ink-faint">
                    Nobody assigned yet
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {task.assignees.map((a) => {
                      const isYou = currentUserId === a.userId;
                      return (
                        <li
                          key={a.id}
                          className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-canvas py-1 pl-1 pr-2.5"
                        >
                          <span
                            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-[10px] font-medium text-ink"
                            aria-hidden
                          >
                            {a.user.name
                              .split(" ")
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((p) => p[0]?.toUpperCase() ?? "")
                              .join("")}
                          </span>
                          <span className="truncate text-sm text-ink">
                            {a.user.name}
                            {isYou ? (
                              <span className="ml-1 font-mono text-[10px] text-brand">
                                You
                              </span>
                            ) : null}
                          </span>
                          {canAssign ? (
                            <button
                              type="button"
                              disabled={removing}
                              onClick={async () => {
                                setError(null);
                                try {
                                  await removeAssignee({
                                    variables: {
                                      input: {
                                        taskId: task.id,
                                        userId: a.userId,
                                      },
                                    },
                                    refetchQueries: [
                                      refetchTasks,
                                      refetchBoard,
                                      refetchActivity,
                                    ],
                                  });
                                } catch (err) {
                                  setError(
                                    apolloErrorMessage(
                                      err,
                                      "Unable to remove assignee.",
                                    ),
                                  );
                                }
                              }}
                              className="rounded-full p-0.5 text-ink-faint transition-colors hover:text-ink disabled:opacity-60"
                              aria-label={`Remove ${a.user.name}`}
                            >
                              <X weight="bold" className="size-3" />
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {canAssign && candidates.length > 0 ? (
                  <label className="relative block max-w-sm">
                    <span className="sr-only">Add assignee</span>
                    <UserPlus
                      weight="bold"
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
                    />
                    <select
                      defaultValue=""
                      disabled={adding}
                      onChange={async (e) => {
                        const userId = e.target.value;
                        e.target.value = "";
                        if (!userId) return;
                        setError(null);
                        try {
                          await addAssignee({
                            variables: {
                              input: { taskId: task.id, userId },
                            },
                            refetchQueries: [refetchTasks, refetchBoard, refetchActivity],
                          });
                        } catch (err) {
                          setError(
                            apolloErrorMessage(err, "Unable to add assignee."),
                          );
                        }
                      }}
                      className="w-full appearance-none rounded-[10px] border border-line-strong bg-canvas py-2.5 pr-3 pl-9 text-sm text-ink outline-none transition-colors focus:border-brand disabled:opacity-60"
                    >
                      <option value="" disabled>
                        Add assignee…
                      </option>
                      {candidates.map((m) => (
                        <option key={m.user.id} value={m.user.id}>
                          {m.user.name}
                          {currentUserId === m.user.id ? " (You)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>

              <div className="space-y-3 border-t border-line pt-5">
                <p className="text-[13px] font-medium text-ink">Activity</p>
                {activityLoading ? (
                  <div className="flex justify-center py-4 text-ink-faint">
                    <CircleNotch weight="bold" className="size-4 animate-spin" />
                  </div>
                ) : activity.length === 0 ? (
                  <p className="text-sm text-ink-faint">No activity yet</p>
                ) : (
                  <ul className="space-y-2.5">
                    {activity.map((row) => (
                      <li key={row.id} className="flex gap-3 text-sm">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-lane-work" />
                        <div className="min-w-0">
                          <p className="text-ink">
                            <span className="font-medium">{row.actor.name}</span>{" "}
                            <span className="text-ink-muted">
                              {AUDIT_ACTION_LABELS[row.action] ??
                                row.action.replaceAll("_", " ").toLowerCase()}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs text-ink-faint">
                            {row.summary}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                            {new Date(row.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {error ? (
                <p className="text-sm text-danger" role="alert">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-5 py-4 sm:px-7">
              {canDelete ? (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-ink-muted transition-[colors,transform] hover:bg-danger-soft hover:text-danger active:scale-[0.98]"
                >
                  <Trash weight="bold" className="size-3.5" />
                  Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[10px] border border-line px-4 py-2.5 text-sm font-medium text-ink-muted transition-[colors,transform] hover:bg-surface hover:text-ink active:scale-[0.98]"
                >
                  {canEdit ? "Cancel" : "Close"}
                </button>
                {canEdit ? (
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-[transform,opacity] enabled:active:scale-[0.98] disabled:opacity-60"
                  >
                    {saving ? (
                      <CircleNotch
                        weight="bold"
                        className="size-4 animate-spin"
                      />
                    ) : null}
                    Save changes
                  </button>
                ) : null}
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this task?"
        tone="danger"
        description={
          <p>
            <span className="font-medium text-ink">{task.title}</span> will be
            permanently removed. This is logged in Audit.
          </p>
        }
        confirmLabel="Delete task"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        onConfirm={async () => {
          try {
            await deleteTask({
              variables: { input: { taskId: task.id } },
              refetchQueries: [refetchTasks, refetchBoard],
            });
            setDeleteOpen(false);
            onClose();
          } catch {
            /* keep open */
          }
        }}
      />
    </>
  );
}
