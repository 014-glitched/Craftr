"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@apollo/client/react";
import {
  ArrowRight,
  CheckCircle,
  Flag,
  FolderSimple,
  Plus,
  SquaresFour,
  UsersThree,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  MY_ORGANIZATIONS,
  MY_WORKSPACES,
  ORGANIZATION_MEMBERS,
  type MyOrganizationsQuery,
  type MyWorkspacesQuery,
  type OrganizationMembersQuery,
} from "@/features/organizations/graphql/operations";
import {
  WORKSPACE_TEAMS,
  type WorkspaceTeamsQuery,
} from "@/features/teams/graphql/operations";
import {
  PROJECT_TASKS,
  WORKSPACE_PROJECTS,
  type ProjectTasksQuery,
  type WorkspaceProjectsQuery,
  type TaskRow,
} from "@/features/projects/graphql/operations";
import {
  buildSetupItems,
  phaseCounts,
  ROADMAP_PHASES,
} from "@/features/dashboard/data/phases";
import {
  dueTooltip,
  formatDueLabel,
  getDueState,
} from "@/features/projects/lib/task-due";
import { useTenancyStore } from "@/features/tenancy/store/workspace-context";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function OrgDashboard() {
  const { data: session } = useSession();
  const activeOrgSlug = useTenancyStore((s) => s.activeOrgSlug);
  const firstName = session?.user?.name?.split(" ")[0] ?? "there";
  const userId = session?.user?.id ?? "";

  const { data: orgData, loading: orgLoading } =
    useQuery<MyOrganizationsQuery>(MY_ORGANIZATIONS);
  const orgs = orgData?.myOrganizations ?? [];
  const org =
    orgs.find((o) => o.slug === activeOrgSlug) ?? orgs[0] ?? null;
  const canAdmin = org?.myRole === "OWNER" || org?.myRole === "ADMIN";

  const { data: wsData, loading: wsLoading } = useQuery<MyWorkspacesQuery>(
    MY_WORKSPACES,
    {
      variables: {
        organizationId: org?.id ?? "",
        includeArchived: canAdmin,
      },
      skip: !org?.id,
    },
  );

  const allWorkspaces = wsData?.myWorkspaces ?? [];
  const activeWorkspaces = allWorkspaces.filter((w) => !w.archivedAt);
  const archivedWorkspaces = allWorkspaces.filter((w) => w.archivedAt);
  const primaryWorkspace = activeWorkspaces[0] ?? null;

  const { data: membersData, loading: membersLoading } =
    useQuery<OrganizationMembersQuery>(ORGANIZATION_MEMBERS, {
      variables: { organizationId: org?.id ?? "" },
      skip: !org?.id,
    });
  const members = membersData?.organizationMembers ?? [];

  const { data: teamsData, loading: teamsLoading } =
    useQuery<WorkspaceTeamsQuery>(WORKSPACE_TEAMS, {
      variables: { workspaceId: primaryWorkspace?.id ?? "" },
      skip: !primaryWorkspace?.id,
    });
  const teams = teamsData?.workspaceTeams ?? [];

  const { data: projectsData, loading: projectsLoading } =
    useQuery<WorkspaceProjectsQuery>(WORKSPACE_PROJECTS, {
      variables: {
        workspaceId: primaryWorkspace?.id ?? "",
        includeArchived: false,
      },
      skip: !primaryWorkspace?.id,
    });
  const projects = (projectsData?.workspaceProjects ?? []).filter(
    (p) => !p.deletedAt,
  );
  const focusProject = projects[0] ?? null;

  const { data: myTasksData, loading: myTasksLoading } =
    useQuery<ProjectTasksQuery>(PROJECT_TASKS, {
      variables: {
        projectId: focusProject?.id ?? "",
        assigneeId: userId || undefined,
        includeDone: false,
      },
      skip: !focusProject?.id || !userId,
    });

  const { data: openTasksData } = useQuery<ProjectTasksQuery>(PROJECT_TASKS, {
    variables: {
      projectId: focusProject?.id ?? "",
      includeDone: false,
    },
    skip: !focusProject?.id,
  });

  const myTasks = myTasksData?.projectTasks ?? [];
  const openTasks = openTasksData?.projectTasks ?? [];

  const attentionTasks = useMemo(() => {
    const source = myTasks.length > 0 ? myTasks : openTasks;
    return [...source]
      .sort((a, b) => {
        const ra = dueRank(a);
        const rb = dueRank(b);
        if (ra !== rb) return ra - rb;
        return (a.dueAt ?? "").localeCompare(b.dueAt ?? "");
      })
      .slice(0, 6);
  }, [myTasks, openTasks]);

  const statusBreakdown = useMemo(
    () => ({
      todo: openTasks.filter((t) => t.status === "TODO").length,
      inProgress: openTasks.filter((t) => t.status === "IN_PROGRESS").length,
      total: openTasks.length,
      projects: projects.length,
    }),
    [openTasks, projects.length],
  );

  const loading =
    orgLoading ||
    (Boolean(org) &&
      (wsLoading ||
        membersLoading ||
        teamsLoading ||
        (Boolean(primaryWorkspace) && projectsLoading)));

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-line" />
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-2xl bg-line lg:col-span-4" />
          <div className="h-80 animate-pulse rounded-2xl bg-line lg:col-span-5" />
          <div className="h-80 animate-pulse rounded-2xl bg-line lg:col-span-3" />
        </div>
      </div>
    );
  }

  if (!org) return null;

  const counts = phaseCounts();
  const setup = buildSetupItems({
    orgSlug: org.slug,
    activeWorkspaces: activeWorkspaces.length,
    teamCount: teams.length,
    memberCount: members.length,
    canAdmin,
  });
  const pendingSetup = setup.filter((s) => !s.done);
  const doneSetup = setup.filter((s) => s.done);
  const currentPhase = ROADMAP_PHASES.find((p) => p.status === "current");
  const primaryHref =
    activeWorkspaces.length === 0
      ? `/app/${org.slug}/workspaces`
      : `/app/${org.slug}/${primaryWorkspace!.slug}`;

  const projectsHref = primaryWorkspace
    ? `/app/${org.slug}/${primaryWorkspace.slug}/projects`
    : `/app/${org.slug}/workspaces`;

  return (
    <div className="-mx-6 -my-6 flex min-h-[calc(100dvh-3.5rem)] flex-col md:-mx-10 md:-my-10">
      <header className="relative overflow-hidden border-b border-line bg-surface px-6 py-8 md:px-10 md:py-9">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-lane-work/25 via-transparent to-lane-docs/10"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <p className="text-sm text-ink-faint">{org.name}</p>
            <h1 className="mt-1 font-display text-3xl tracking-[-0.045em] text-ink md:text-4xl lg:text-[2.75rem]">
              Hey {firstName}
            </h1>
            <p className="mt-2 max-w-[48ch] text-sm text-ink-muted">
              Track workspaces, teams, and tasks in one place.
            </p>
          </div>
          <Link
            href={primaryHref}
            className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-[transform,opacity] hover:opacity-90 active:scale-[0.98]"
          >
            {activeWorkspaces.length === 0
              ? "Create workspace"
              : "Open workspace"}
            <ArrowRight weight="bold" className="size-4" />
          </Link>
        </div>
      </header>

      <div className="relative flex-1 px-6 py-8 md:px-10 md:py-10">
        <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-12">
          <section className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft) lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg tracking-[-0.03em] text-ink">
                My tasks
              </h2>
              <Link
                href={
                  focusProject
                    ? `${projectsHref}/${focusProject.slug}`
                    : projectsHref
                }
                className="inline-flex size-8 items-center justify-center rounded-full border border-line text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
                aria-label="Open projects"
              >
                <Plus weight="bold" className="size-3.5" />
              </Link>
            </div>
            <p className="mt-1 text-xs text-ink-faint">
              {myTasks.length > 0
                ? `Assigned to you${focusProject ? ` in ${focusProject.name}` : ""}`
                : focusProject
                  ? `Open work in ${focusProject.name}`
                  : "Create a project to track tasks"}
            </p>

            <div className="mt-4 min-h-0 flex-1 space-y-2">
              {myTasksLoading && focusProject ? (
                <div className="space-y-2">
                  <div className="h-16 animate-pulse rounded-[14px] bg-line" />
                  <div className="h-16 animate-pulse rounded-[14px] bg-line" />
                </div>
              ) : attentionTasks.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-line bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
                  {focusProject
                    ? "No open tasks need attention."
                    : "No projects yet in this workspace."}
                </div>
              ) : (
                attentionTasks.map((task) => (
                  <TaskAttentionCard
                    key={task.id}
                    task={task}
                    href={
                      focusProject
                        ? `${projectsHref}/${focusProject.slug}`
                        : projectsHref
                    }
                  />
                ))
              )}
            </div>
          </section>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft)">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg tracking-[-0.03em] text-ink">
                    Projects overview
                  </h2>
                  <p className="mt-1 text-xs text-ink-faint">
                    {primaryWorkspace
                      ? primaryWorkspace.name
                      : "Pick a workspace to see projects"}
                  </p>
                </div>
                <Link
                  href={projectsHref}
                  className="text-ink-faint transition-colors hover:text-ink"
                  aria-label="Open projects"
                >
                  <ArrowRight weight="bold" className="size-4" />
                </Link>
              </div>

              <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                <PhaseRing
                  done={counts.done}
                  current={counts.current}
                  upcoming={counts.upcoming}
                />
                <ul className="w-full space-y-2.5 text-sm">
                  <LegendRow
                    color="bg-brand"
                    label="Phases done"
                    value={counts.done}
                  />
                  <LegendRow
                    color="bg-lane-chat"
                    label="Building now"
                    value={counts.current}
                  />
                  <LegendRow
                    color="bg-line-strong"
                    label="Upcoming"
                    value={counts.upcoming}
                  />
                  <LegendRow
                    color="bg-ink-muted"
                    label="Active projects"
                    value={statusBreakdown.projects}
                  />
                </ul>
              </div>

              {focusProject ? (
                <p className="mt-5 border-t border-line pt-4 text-xs text-ink-muted">
                  Open in {focusProject.name}: {statusBreakdown.inProgress}{" "}
                  in progress, {statusBreakdown.todo} to do
                  {statusBreakdown.total === 0 ? " (empty board)" : ""}.
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft)">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-lg tracking-[-0.03em] text-ink">
                  Setup progress
                </h2>
                <span className="font-mono text-[11px] text-ink-faint">
                  {doneSetup.length}/{setup.length}
                </span>
              </div>
              <ul className="mt-4 space-y-3">
                {setup.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="block">
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                        <span
                          className={cn(
                            "font-medium",
                            item.done ? "text-ink-muted" : "text-ink",
                          )}
                        >
                          {item.label}
                        </span>
                        <span className="font-mono text-[11px] text-ink-faint">
                          {item.done ? "Done" : "Todo"}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-canvas">
                        <div
                          className={cn(
                            "h-full rounded-full transition-[width]",
                            item.done ? "w-full bg-brand" : "w-1/4 bg-lane-chat",
                          )}
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              {currentPhase ? (
                <p className="mt-4 flex items-start gap-2 text-xs text-ink-muted">
                  <Flag
                    weight="bold"
                    className="mt-0.5 size-3.5 shrink-0 text-brand"
                  />
                  Next product focus: {currentPhase.name}. {currentPhase.blurb}.
                </p>
              ) : null}
            </section>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-3">
            <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft)">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base tracking-[-0.03em] text-ink">
                  Workspaces
                </h2>
                <Link
                  href={`/app/${org.slug}/workspaces`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  All
                </Link>
              </div>
              <ul className="mt-3 space-y-2">
                {activeWorkspaces.slice(0, 4).map((ws) => (
                  <li key={ws.id}>
                    <Link
                      href={`/app/${org.slug}/${ws.slug}`}
                      className="flex items-center gap-2.5 rounded-[12px] border border-line bg-canvas px-3 py-2.5 text-sm transition-[transform,border-color] hover:border-line-strong active:scale-[0.99]"
                    >
                      <SquaresFour
                        weight="bold"
                        className="size-4 shrink-0 text-brand"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">
                        {ws.name}
                      </span>
                    </Link>
                  </li>
                ))}
                {activeWorkspaces.length === 0 ? (
                  <li className="rounded-[12px] border border-dashed border-line px-3 py-4 text-sm text-ink-faint">
                    No workspaces yet
                  </li>
                ) : null}
              </ul>
              {archivedWorkspaces.length > 0 ? (
                <p className="mt-3 text-[11px] text-ink-faint">
                  {archivedWorkspaces.length} archived
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft)">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base tracking-[-0.03em] text-ink">
                  Teams
                </h2>
                <Link
                  href={`/app/${org.slug}/teams`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Manage
                </Link>
              </div>
              <ul className="mt-3 space-y-2">
                {teams.slice(0, 4).map((team) => (
                  <li key={team.id}>
                    <Link
                      href={`/app/${org.slug}/teams?team=${team.slug}`}
                      className="flex items-center gap-2.5 rounded-[12px] border border-line bg-canvas px-3 py-2.5 text-sm transition-[transform,border-color] hover:border-line-strong active:scale-[0.99]"
                    >
                      <UsersThree
                        weight="bold"
                        className="size-4 shrink-0 text-lane-docs"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">
                        {team.name}
                      </span>
                    </Link>
                  </li>
                ))}
                {teams.length === 0 ? (
                  <li className="rounded-[12px] border border-dashed border-line px-3 py-4 text-sm text-ink-faint">
                    {primaryWorkspace
                      ? "No teams in this workspace"
                      : "Needs a workspace first"}
                  </li>
                ) : null}
              </ul>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft)">
              <h2 className="font-display text-base tracking-[-0.03em] text-ink">
                Snapshot
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-2">
                <SnapStat label="People" value={members.length} />
                <SnapStat label="Pending" value={pendingSetup.length} />
                <SnapStat label="Projects" value={projects.length} />
                <SnapStat label="Teams" value={teams.length} />
              </dl>
              <div className="mt-4 grid gap-2">
                <QuickLink
                  href={`/app/${org.slug}/settings`}
                  label="Settings & members"
                />
                <QuickLink href={`/app/${org.slug}/audit`} label="Audit trail" />
                <QuickLink href={projectsHref} label="Projects" />
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-soft) lg:col-span-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg tracking-[-0.03em] text-ink">
                  Product phases
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {counts.done} done - {counts.upcoming} ahead
                </p>
              </div>
            </div>
            <ol className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {ROADMAP_PHASES.map((phase) => {
                const href =
                  phase.href && org
                    ? `/app/${org.slug}/${phase.href}`
                    : undefined;
                const body = (
                  <>
                    <span className="font-mono text-[10px] text-ink-faint">
                      P{phase.id}
                    </span>
                    <span className="mt-1 block truncate text-[11px] font-medium text-ink">
                      {phase.name}
                    </span>
                  </>
                );
                const cls = cn(
                  "flex min-h-[4.25rem] w-[5.5rem] shrink-0 flex-col rounded-[12px] border px-2 py-2",
                  phase.status === "done" && "border-brand/30 bg-brand-soft/70",
                  phase.status === "current" &&
                    "border-lane-chat/40 bg-lane-chat/10 ring-1 ring-lane-chat/25",
                  phase.status === "upcoming" &&
                    "border-line bg-canvas text-ink-muted",
                );
                return (
                  <li key={phase.id}>
                    {href ? (
                      <Link
                        href={href}
                        title={phase.blurb}
                        className={cn(
                          cls,
                          "transition-[transform,border-color] active:scale-[0.98]",
                        )}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div title={phase.blurb} className={cls}>
                        {body}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

function dueRank(task: TaskRow) {
  const state = getDueState(task.dueAt, task.status);
  if (state === "overdue") return 0;
  if (state === "soon") return 1;
  return 2;
}

function TaskAttentionCard({
  task,
  href,
}: {
  task: TaskRow;
  href: string;
}) {
  const state = getDueState(task.dueAt, task.status);
  const tip = dueTooltip(state, task.dueAt);
  const dueLabel = formatDueLabel(task.dueAt);

  return (
    <Link
      href={href}
      title={tip}
      className={cn(
        "flex items-start gap-3 rounded-[14px] border px-3.5 py-3 transition-[transform,border-color] active:scale-[0.99]",
        state === "overdue"
          ? "border-danger/25 bg-danger-soft/60"
          : state === "soon"
            ? "border-brand/25 bg-brand-soft/50"
            : "border-line bg-canvas hover:border-line-strong",
      )}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface">
        {state === "overdue" ? (
          <WarningCircle weight="fill" className="size-4 text-danger" />
        ) : (
          <FolderSimple weight="bold" className="size-4 text-brand" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">
          {task.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-faint">
          <span>{task.status.replace("_", " ")}</span>
          {dueLabel ? (
            <span
              className={cn(
                state === "overdue" && "font-medium text-danger",
                state === "soon" && "font-medium text-brand",
              )}
            >
              {state === "overdue" ? "Overdue - " : "Due - "}
              {dueLabel}
            </span>
          ) : null}
        </span>
      </span>
      <CheckCircle
        weight="bold"
        className="mt-1 size-4 shrink-0 text-ink-faint"
        aria-hidden
      />
    </Link>
  );
}

function PhaseRing({
  done,
  current,
  upcoming,
}: {
  done: number;
  current: number;
  upcoming: number;
}) {
  const total = Math.max(done + current + upcoming, 1);
  const r = 42;
  const c = 2 * Math.PI * r;
  const dLen = (done / total) * c;
  const curLen = (current / total) * c;
  const upLen = (upcoming / total) * c;

  return (
    <div className="relative size-[8.5rem] shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth="10"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="10"
          strokeDasharray={`${dLen} ${c - dLen}`}
          strokeLinecap="round"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--lane-chat)"
          strokeWidth="10"
          strokeDasharray={`${curLen} ${c - curLen}`}
          strokeDashoffset={-dLen}
          strokeLinecap="round"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--ink-faint)"
          strokeWidth="10"
          strokeDasharray={`${upLen} ${c - upLen}`}
          strokeDashoffset={-(dLen + curLen)}
          strokeLinecap="round"
          opacity={0.45}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl tracking-[-0.04em] text-ink">
          {done}
        </span>
        <span className="text-[10px] text-ink-faint">done</span>
      </div>
    </div>
  );
}

function LegendRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-ink-muted">
        <span className={cn("size-2 rounded-full", color)} />
        {label}
      </span>
      <span className="font-mono text-xs text-ink">{value}</span>
    </li>
  );
}

function SnapStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[12px] bg-canvas px-3 py-2.5">
      <dt className="text-[11px] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-display text-xl tracking-[-0.04em] text-ink">
        {value}
      </dd>
    </div>
  );
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-[10px] border border-line px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
    >
      {label}
      <ArrowRight weight="bold" className="size-3.5" />
    </Link>
  );
}
