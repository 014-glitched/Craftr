"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@apollo/client/react";
import {
  GearSix,
  Scroll,
  SquaresFour,
  UsersThree,
} from "@phosphor-icons/react";
import { SidebarAccordion } from "@/features/app/components/sidebar-accordion";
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
import { useTenancyStore } from "@/features/tenancy/store/workspace-context";
import { cn } from "@/lib/utils";

/**
 * Admin links for workspaces, teams, members, audit.
 * "Teams" appears here only when the active workspace already has teams;
 * when empty, "Manage teams" lives under the Teams nav instead.
 */
export function ManageNav({ orgSlug }: { orgSlug: string }) {
  const pathname = usePathname();
  const activeWorkspaceSlug = useTenancyStore((s) => s.activeWorkspaceSlug);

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
  const hasTeams = (teamsData?.workspaceTeams ?? []).length > 0;

  const items = [
    {
      href: `/app/${orgSlug}/workspaces`,
      label: "Workspaces",
      Icon: SquaresFour,
    },
    ...(hasTeams
      ? [
          {
            href: `/app/${orgSlug}/teams`,
            label: "Teams",
            Icon: UsersThree,
          } as const,
        ]
      : []),
    {
      href: `/app/${orgSlug}/settings`,
      label: "Settings & members",
      Icon: GearSix,
    },
    {
      href: `/app/${orgSlug}/audit`,
      label: "Audit",
      Icon: Scroll,
    },
  ] as const;

  return (
    <SidebarAccordion id="manage" title="Manage">
      <ul className="space-y-0.5">
        {items.map(({ href, label, Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-brand-soft font-medium text-ink"
                    : "text-ink-muted hover:bg-canvas hover:text-ink",
                )}
              >
                <Icon weight="bold" className="size-4 shrink-0 text-brand" />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </SidebarAccordion>
  );
}
