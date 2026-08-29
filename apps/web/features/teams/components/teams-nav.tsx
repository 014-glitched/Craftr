"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@apollo/client/react";
import { UsersThree } from "@phosphor-icons/react";
import {
  MY_ORGANIZATIONS,
  MY_WORKSPACES,
  type MyOrganizationsQuery,
  type MyWorkspacesQuery,
} from "@/features/organizations/graphql/operations";
import {
  WORKSPACE_TEAMS,
  type WorkspaceTeamsQuery,
} from "@/features/teams/graphql/operations";
import { SidebarAccordion } from "@/features/app/components/sidebar-accordion";
import { useTenancyStore } from "@/features/tenancy/store/workspace-context";
import { cn } from "@/lib/utils";

/**
 * Lists teams for the active workspace.
 * When empty: "Manage teams" stays under this menu.
 * When teams exist: list them here; full manage lives under Manage → Teams.
 */
export function TeamsNav({ orgSlug }: { orgSlug: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedTeamSlug = searchParams.get("team");
  const activeWorkspaceSlug = useTenancyStore((s) => s.activeWorkspaceSlug);
  const teamsHref = `/app/${orgSlug}/teams`;
  const onTeamsRoute = pathname.startsWith(teamsHref);

  const { data: orgData } = useQuery<MyOrganizationsQuery>(MY_ORGANIZATIONS);
  const org = orgData?.myOrganizations?.find((o) => o.slug === orgSlug);

  const { data: wsData } = useQuery<MyWorkspacesQuery>(MY_WORKSPACES, {
    variables: { organizationId: org?.id ?? "", includeArchived: false },
    skip: !org?.id,
  });
  const workspaces = (wsData?.myWorkspaces ?? []).filter((w) => !w.archivedAt);
  const workspace =
    workspaces.find((w) => w.slug === activeWorkspaceSlug) ??
    workspaces[0] ??
    null;

  const { data: teamsData } = useQuery<WorkspaceTeamsQuery>(WORKSPACE_TEAMS, {
    variables: { workspaceId: workspace?.id ?? "" },
    skip: !workspace?.id,
  });
  const teams = teamsData?.workspaceTeams ?? [];

  if (!workspace) {
    return null;
  }

  return (
    <SidebarAccordion id="teams" title="Teams">
      <ul className="space-y-0.5">
        {teams.length === 0 ? (
          <li>
            <Link
              href={teamsHref}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                onTeamsRoute
                  ? "bg-brand-soft font-medium text-ink"
                  : "text-ink-muted hover:bg-canvas hover:text-ink",
              )}
            >
              <UsersThree weight="bold" className="size-4 shrink-0 text-brand" />
              <span>Manage teams</span>
            </Link>
          </li>
        ) : (
          teams.map((team) => {
            const href = `${teamsHref}?team=${team.slug}`;
            const active = onTeamsRoute && selectedTeamSlug === team.slug;
            return (
              <li key={team.id}>
                <Link
                  href={href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                    active
                      ? "bg-brand-soft font-medium text-ink"
                      : "text-ink-muted hover:bg-canvas hover:text-ink",
                  )}
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-lane-docs" />
                  <span className="truncate">{team.name}</span>
                </Link>
              </li>
            );
          })
        )}
      </ul>
      <p className="mt-1 px-2.5 pb-1 text-[11px] text-ink-faint">
        in {workspace.name}
      </p>
    </SidebarAccordion>
  );
}
