"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import {
  MY_ORGANIZATIONS,
  WORKSPACE,
  type MyOrganizationsQuery,
  type WorkspaceQuery,
} from "@/features/organizations/graphql/operations";
import {
  ARCHIVE_PROJECT,
  RESTORE_PROJECT,
  WORKSPACE_PROJECTS,
  type WorkspaceProjectsQuery,
} from "@/features/projects/graphql/operations";
import { CreateProjectForm } from "@/features/projects/components/create-project-form";
import { AppPageShell, WorkspaceMonogram } from "@/features/app/components/app-page-shell";
import { ConfirmDialog } from "@/features/app/components/confirm-dialog";
import { cn } from "@/lib/utils";

export default function WorkspaceProjectsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const { data: orgData } = useQuery<MyOrganizationsQuery>(MY_ORGANIZATIONS);
  const org = orgData?.myOrganizations?.find((o) => o.slug === params.orgSlug);

  const { data: wsData, loading: wsLoading } = useQuery<WorkspaceQuery>(
    WORKSPACE,
    {
      variables: {
        orgSlug: params.orgSlug,
        workspaceSlug: params.workspaceSlug,
      },
    },
  );
  const workspace = wsData?.workspace;
  const canAdmin =
    workspace?.myRole === "OWNER" || workspace?.myRole === "ADMIN";

  const { data, loading, refetch } = useQuery<WorkspaceProjectsQuery>(
    WORKSPACE_PROJECTS,
    {
      variables: {
        workspaceId: workspace?.id ?? "",
        includeArchived: showArchived,
      },
      skip: !workspace?.id || Boolean(workspace.archivedAt),
    },
  );

  const [archiveProject, { loading: archiving }] = useMutation(ARCHIVE_PROJECT);
  const [restoreProject, { loading: restoring }] = useMutation(RESTORE_PROJECT);

  const projects = data?.workspaceProjects ?? [];
  const active = projects.filter((p) => !p.deletedAt);
  const archived = projects.filter((p) => p.deletedAt);
  const archiveTarget = projects.find((p) => p.id === archiveId);
  const restoreTarget = projects.find((p) => p.id === restoreId);

  if (wsLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-[10px] bg-line" />
        <div className="h-40 animate-pulse rounded-[10px] bg-line" />
      </div>
    );
  }

  if (!workspace || workspace.archivedAt) {
    return (
      <p className="text-ink-muted">
        Workspace not available.{" "}
        <Link
          href={`/app/${params.orgSlug}/workspaces`}
          className="text-brand hover:underline"
        >
          Back to workspaces
        </Link>
      </p>
    );
  }

  return (
    <>
      <AppPageShell
        accent="work"
        meta={`${org?.name ?? params.orgSlug} / ${workspace.name}`}
        title="Projects"
        description="Containers for tasks in this workspace. Create a project, then track work in its list."
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-[transform,opacity] enabled:hover:opacity-90 enabled:active:scale-[0.98]"
          >
            {showCreate ? "Close" : "New project"}
          </button>
        }
      >
        <div className="mx-auto max-w-5xl space-y-6">
          {showCreate ? (
            <div className="rounded-[10px] border border-line bg-surface p-5 shadow-(--shadow-soft) md:p-6">
              <h2 className="font-display text-lg tracking-[-0.03em] text-ink">
                Create project
              </h2>
              <div className="mt-4">
                <CreateProjectForm
                  workspaceId={workspace.id}
                  onCreated={(project) => {
                    setShowCreate(false);
                    router.push(
                      `/app/${params.orgSlug}/${params.workspaceSlug}/projects/${project.slug}`,
                    );
                  }}
                />
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              {active.length} active
              {showArchived ? `, ${archived.length} archived` : ""}
            </p>
            {canAdmin ? (
              <label className="flex items-center gap-2 text-sm text-ink-muted">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="rounded border-line-strong"
                />
                Show archived
              </label>
            ) : null}
          </div>

          {loading ? (
            <div className="h-32 animate-pulse rounded-[10px] bg-line" />
          ) : active.length === 0 && !showArchived ? (
            <div className="rounded-[10px] border border-dashed border-line bg-surface px-5 py-10 text-center">
              <p className="font-display text-xl tracking-[-0.03em] text-ink">
                No projects yet
              </p>
              <p className="mx-auto mt-2 max-w-[40ch] text-sm text-ink-muted">
                Create a project to start tracking tasks and assignees in this
                workspace.
              </p>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-[10px] border border-line bg-surface shadow-(--shadow-soft)">
              {projects.map((project, i) => {
                const archivedRow = Boolean(project.deletedAt);
                return (
                  <li
                    key={project.id}
                    className={cn(
                      "flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between",
                      i > 0 && "border-t border-line",
                      archivedRow && "opacity-70",
                    )}
                  >
                    <Link
                      href={`/app/${params.orgSlug}/${params.workspaceSlug}/projects/${project.slug}`}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <WorkspaceMonogram name={project.name} muted={archivedRow} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {project.name}
                          {archivedRow ? (
                            <span className="ml-2 font-normal text-ink-faint">
                              archived
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-faint">
                          {project.taskCount ?? 0} open tasks
                          {typeof project.memberCount === "number"
                            ? ` · ${project.memberCount} members`
                            : ""}
                          {project.description
                            ? ` - ${project.description.slice(0, 60)}`
                            : ""}
                        </span>
                      </span>
                    </Link>
                    {canAdmin ? (
                      <div className="flex shrink-0 gap-2">
                        {archivedRow ? (
                          <button
                            type="button"
                            onClick={() => setRestoreId(project.id)}
                            className="rounded-[10px] border border-line px-3 py-1.5 text-xs font-medium text-ink transition-[transform,colors] hover:border-line-strong enabled:active:scale-[0.98]"
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setArchiveId(project.id)}
                            className="rounded-[10px] border border-line px-3 py-1.5 text-xs font-medium text-ink-muted transition-[transform,colors] hover:border-line-strong enabled:active:scale-[0.98]"
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </AppPageShell>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive this project?"
        tone="danger"
        description={
          <p>
            <span className="font-medium text-ink">{archiveTarget?.name}</span>{" "}
            will be hidden from the default list. Tasks stay in the database.
            This is logged in Audit.
          </p>
        }
        confirmLabel="Archive project"
        loading={archiving}
        onCancel={() => {
          if (!archiving) setArchiveId(null);
        }}
        onConfirm={async () => {
          if (!archiveTarget) return;
          try {
            await archiveProject({
              variables: { input: { projectId: archiveTarget.id } },
            });
            setArchiveId(null);
            await refetch();
          } catch {
            /* keep open */
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore this project?"
        tone="neutral"
        description={
          <p>
            <span className="font-medium text-ink">{restoreTarget?.name}</span>{" "}
            will return to the active list. This is logged in Audit.
          </p>
        }
        confirmLabel="Restore project"
        loading={restoring}
        onCancel={() => {
          if (!restoring) setRestoreId(null);
        }}
        onConfirm={async () => {
          if (!restoreTarget) return;
          try {
            await restoreProject({
              variables: { input: { projectId: restoreTarget.id } },
            });
            setRestoreId(null);
            await refetch();
          } catch {
            /* keep open */
          }
        }}
      />
    </>
  );
}
