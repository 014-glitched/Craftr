"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "@apollo/client/react";
import { FormEvent, useMemo, useState } from "react";
import { CircleNotch, Kanban, ListBullets, Plus } from "@phosphor-icons/react";
import {
  PROJECT,
  PROJECT_BOARD,
  PROJECT_MEMBERS,
  PROJECT_TASKS,
  CREATE_TASK,
  type ProjectMembersQuery,
  type ProjectQuery,
  type ProjectTasksQuery,
  type TaskPriority,
  type TaskRow,
  type TaskStatus,
} from "@/features/projects/graphql/operations";
import {
  WORKSPACE,
  type WorkspaceQuery,
} from "@/features/organizations/graphql/operations";
import { TaskDetailPanel } from "@/features/projects/components/task-detail-panel";
import { TaskDueBadge } from "@/features/projects/components/task-due-badge";
import { ProjectMembersPanel } from "@/features/projects/components/project-members-panel";
import { ProjectKanbanBoard } from "@/features/projects/components/project-kanban-board";
import { AppPageShell } from "@/features/app/components/app-page-shell";
import { apolloErrorMessage } from "@/lib/apollo-errors";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

export default function ProjectDetailPage() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    projectSlug: string;
  }>();

  const [status, setStatus] = useState<TaskStatus | "">("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [assigneeId, setAssigneeId] = useState("");
  const [search, setSearch] = useState("");
  const [includeDone, setIncludeDone] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<TaskRow | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "board">("board");
  const [newTitle, setNewTitle] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const { data: projectData, loading: projectLoading } = useQuery<ProjectQuery>(
    PROJECT,
    {
      variables: {
        orgSlug: params.orgSlug,
        workspaceSlug: params.workspaceSlug,
        projectSlug: params.projectSlug,
      },
    },
  );
  const project = projectData?.project;

  const { data: wsData } = useQuery<WorkspaceQuery>(WORKSPACE, {
    variables: {
      orgSlug: params.orgSlug,
      workspaceSlug: params.workspaceSlug,
    },
  });
  const { data: session } = useSession();
  const currentUserId = session?.user?.id ?? null;

  const canAdmin =
    wsData?.workspace?.myRole === "OWNER" ||
    wsData?.workspace?.myRole === "ADMIN";
  const canDeleteTask = canAdmin;
  const canAssign =
    Boolean(wsData?.workspace?.myRole) &&
    wsData?.workspace?.myRole !== "GUEST";
  const canManageMembers =
    canAdmin ||
    (Boolean(currentUserId) && project?.createdById === currentUserId);

  const filterVars = useMemo(
    () => ({
      status: status || undefined,
      priority: priority || undefined,
      assigneeId: assigneeId || undefined,
      search: search.trim() || undefined,
      includeDone,
    }),
    [status, priority, assigneeId, search, includeDone],
  );

  const { data: tasksData, loading: tasksLoading } =
    useQuery<ProjectTasksQuery>(PROJECT_TASKS, {
      variables: {
        projectId: project?.id ?? "",
        ...filterVars,
      },
      skip: !project?.id,
    });

  const { data: membersData } = useQuery<ProjectMembersQuery>(PROJECT_MEMBERS, {
    variables: { projectId: project?.id ?? "" },
    skip: !project?.id,
  });
  const projectMembers = membersData?.projectMembers ?? [];

  const [createTask, { loading: creating }] = useMutation<{
    createTask: TaskRow;
  }>(CREATE_TASK);

  const tasks = tasksData?.projectTasks ?? [];
  const listSelectedTask =
    tasks.find((t) => t.id === selectedTaskId) ?? null;
  const detailTask = selectedTask ?? listSelectedTask;

  const selectedCanEdit =
    Boolean(detailTask) &&
    (canAdmin ||
      detailTask!.createdById === currentUserId ||
      detailTask!.assignees.some((a) => a.userId === currentUserId));

  function openTask(task: TaskRow) {
    setSelectedTaskId(task.id);
    setSelectedTask(task);
  }

  function closeTask() {
    setSelectedTaskId(null);
    setSelectedTask(null);
  }

  async function onCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!project || !newTitle.trim()) return;
    setCreateError(null);
    try {
      const result = await createTask({
        variables: {
          input: {
            projectId: project.id,
            title: newTitle.trim(),
          },
        },
        refetchQueries: [
          {
            query: PROJECT_TASKS,
            variables: { projectId: project.id, ...filterVars },
          },
          { query: PROJECT_BOARD, variables: { projectId: project.id } },
        ],
        awaitRefetchQueries: true,
      });
      if (result.error) {
        setCreateError(
          apolloErrorMessage(result.error, "Unable to create task."),
        );
        return;
      }
      setNewTitle("");
      const created = result.data?.createTask;
      if (created) openTask(created as TaskRow);
    } catch (err) {
      setCreateError(apolloErrorMessage(err, "Unable to create task."));
    }
  }

  if (projectLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-[10px] bg-line" />
        <div className="h-48 animate-pulse rounded-[10px] bg-line" />
      </div>
    );
  }

  if (!project) {
    return (
      <p className="text-ink-muted">
        Project not found.{" "}
        <Link
          href={`/app/${params.orgSlug}/${params.workspaceSlug}/projects`}
          className="text-brand hover:underline"
        >
          Back to projects
        </Link>
      </p>
    );
  }

  const projectsHref = `/app/${params.orgSlug}/${params.workspaceSlug}/projects`;

  return (
    <>
      <AppPageShell
        accent="work"
        meta={
          <Link href={projectsHref} className="hover:text-ink">
            Projects
          </Link>
        }
        title={project.name}
        description={
          project.description ||
          "Board or list view — open a task for details and assign project members."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!project.deletedAt ? (
              <div
                className="inline-flex rounded-[10px] border border-line bg-surface p-0.5"
                role="tablist"
                aria-label="Task view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "board"}
                  onClick={() => setViewMode("board")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors",
                    viewMode === "board"
                      ? "bg-brand-soft text-ink"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  <Kanban weight="bold" className="size-3.5" />
                  Board
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors",
                    viewMode === "list"
                      ? "bg-brand-soft text-ink"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  <ListBullets weight="bold" className="size-3.5" />
                  List
                </button>
              </div>
            ) : null}
            {project.deletedAt ? (
              <span className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink-faint">
                Archived
              </span>
            ) : null}
          </div>
        }
      >
        <div className="mx-auto max-w-5xl space-y-6">
          <ProjectMembersPanel
            projectId={project.id}
            workspaceId={project.workspaceId}
            createdById={project.createdById}
            currentUserId={currentUserId}
            canManage={Boolean(canManageMembers) && !project.deletedAt}
          />

          {!project.deletedAt ? (
            <form
              onSubmit={onCreateTask}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <label htmlFor="new-task-title" className="sr-only">
                New task
              </label>
              <input
                id="new-task-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="What needs doing?"
                className="min-w-0 flex-1 rounded-[10px] border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-brand"
              />
              <button
                type="submit"
                disabled={creating || !newTitle.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-[transform,opacity] enabled:active:scale-[0.98] disabled:opacity-60"
              >
                {creating ? (
                  <CircleNotch weight="bold" className="size-4 animate-spin" />
                ) : (
                  <Plus weight="bold" className="size-4" />
                )}
                Add
              </button>
            </form>
          ) : null}
          {createError ? (
            <p className="text-sm text-danger" role="alert">
              {createError}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 border-y border-line py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
            {viewMode === "list" ? (
              <>
            <label className="min-w-0 flex-1 sm:max-w-[14rem]">
              <span className="sr-only">Search</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title…"
                className="w-full rounded-[10px] border border-line bg-canvas px-2.5 py-2 text-sm text-ink outline-none transition-colors focus:border-brand"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-ink-faint">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus | "")}
                className="rounded-[10px] border border-line bg-canvas px-2 py-1.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Any</option>
                <option value="TODO">To do</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="DONE">Done</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-ink-faint">
              Priority
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as TaskPriority | "")
                }
                className="rounded-[10px] border border-line bg-canvas px-2 py-1.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Any</option>
                <option value="NONE">None</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-ink-faint">
              Assignee
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="max-w-[10rem] rounded-[10px] border border-line bg-canvas px-2 py-1.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Anyone</option>
                {currentUserId ? (
                  <option value={currentUserId}>Assigned to me</option>
                ) : null}
                {projectMembers.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.name}
                    {currentUserId === m.user.id ? " (You)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-muted sm:ml-auto">
              <input
                type="checkbox"
                checked={includeDone}
                onChange={(e) => setIncludeDone(e.target.checked)}
                className="rounded border-line-strong"
              />
              Include done
            </label>
              </>
            ) : (
              <p className="text-sm text-ink-muted">
                Drag cards between columns to update status and order.
              </p>
            )}
          </div>

          {viewMode === "board" ? (
            <ProjectKanbanBoard
              projectId={project.id}
              currentUserId={currentUserId}
              canAdmin={canAdmin}
              readOnly={Boolean(project.deletedAt)}
              onSelectTask={openTask}
            />
          ) : tasksLoading ? (
            <div className="space-y-2">
              <div className="h-14 animate-pulse rounded-[10px] bg-line" />
              <div className="h-14 animate-pulse rounded-[10px] bg-line" />
              <div className="h-14 animate-pulse rounded-[10px] bg-line" />
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-line bg-surface px-5 py-12 text-center">
              <p className="text-sm font-medium text-ink">No matching tasks</p>
              <p className="mt-1 text-sm text-ink-muted">
                Adjust filters or add a task above.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {tasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => openTask(task)}
                    className={cn(
                      "flex w-full flex-col gap-2.5 px-1 py-3.5 text-left transition-[colors,transform] hover:bg-canvas/80 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-2 enabled:active:scale-[0.995]",
                      selectedTaskId === task.id && "bg-brand-soft/50",
                    )}
                  >
                    <span className="flex min-w-0 items-start gap-3">
                      <span
                        className={cn(
                          "mt-1.5 size-1.5 shrink-0 rounded-full",
                          task.status === "DONE"
                            ? "bg-ink-faint"
                            : task.status === "IN_PROGRESS"
                              ? "bg-brand"
                              : "bg-line-strong",
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {task.title}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] text-ink-muted">
                            {STATUS_LABEL[task.status]}
                          </span>
                          {task.priority !== "NONE" ? (
                            <span
                              className={cn(
                                "rounded-md px-1.5 py-0.5 text-[11px]",
                                task.priority === "URGENT"
                                  ? "bg-danger-soft text-danger"
                                  : "bg-canvas text-ink-muted",
                              )}
                            >
                              {task.priority}
                            </span>
                          ) : null}
                          <TaskDueBadge
                            dueAt={task.dueAt}
                            status={task.status}
                          />
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap gap-1 pl-4 sm:pl-0">
                      {task.assignees.length === 0 ? (
                        <span className="text-xs text-ink-faint">
                          Unassigned
                        </span>
                      ) : (
                        task.assignees.slice(0, 3).map((a) => (
                          <span
                            key={a.id}
                            className={cn(
                              "rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] text-ink-muted",
                              currentUserId === a.userId &&
                                "border-brand/40 bg-brand-soft text-ink",
                            )}
                            title={a.user.email}
                          >
                            {currentUserId === a.userId
                              ? "You"
                              : a.user.name.split(" ")[0]}
                          </span>
                        ))
                      )}
                      {task.assignees.length > 3 ? (
                        <span className="text-[11px] text-ink-faint">
                          +{task.assignees.length - 3}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AppPageShell>

      {detailTask && project ? (
        <TaskDetailPanel
          task={detailTask}
          projectId={project.id}
          filterVars={filterVars}
          currentUserId={currentUserId}
          canEdit={selectedCanEdit}
          canAssign={canAssign && !project.deletedAt}
          canDelete={canDeleteTask}
          onClose={closeTask}
        />
      ) : null}
    </>
  );
}
