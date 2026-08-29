"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQuery } from "@apollo/client/react";
import { SquaresFour } from "@phosphor-icons/react";
import {
  MY_ORGANIZATIONS,
  MY_WORKSPACES,
  type MyOrganizationsQuery,
  type MyWorkspacesQuery,
} from "@/features/organizations/graphql/operations";
import { useTenancyStore } from "@/features/tenancy/store/workspace-context";
import { cn } from "@/lib/utils";
import { SidebarAccordion } from "@/features/app/components/sidebar-accordion";

export function WorkspaceSwitcher({ orgSlug }: { orgSlug: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { activeWorkspaceSlug, setActiveWorkspace } = useTenancyStore();

  const { data: orgData } = useQuery<MyOrganizationsQuery>(MY_ORGANIZATIONS);
  const org = orgData?.myOrganizations?.find((o) => o.slug === orgSlug);

  const { data: wsData } = useQuery<MyWorkspacesQuery>(MY_WORKSPACES, {
    variables: { organizationId: org?.id ?? "", includeArchived: false },
    skip: !org?.id,
  });

  const workspaces = (wsData?.myWorkspaces ?? []).filter((w) => !w.archivedAt);

  if (!org) return null;

  return (
    <SidebarAccordion id="workspaces" title="Workspaces">
      <ul className="space-y-0.5">
        {workspaces.map((ws) => {
          const active =
            ws.slug === activeWorkspaceSlug ||
            pathname.startsWith(`/app/${ws.orgSlug}/${ws.slug}`);
          return (
            <li key={ws.id}>
              <button
                type="button"
                onClick={() => {
                  setActiveWorkspace({
                    id: ws.id,
                    slug: ws.slug,
                    orgSlug: ws.orgSlug,
                    organizationId: ws.organizationId,
                  });
                  router.push(`/app/${ws.orgSlug}/${ws.slug}`);
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                  active
                    ? "bg-brand-soft font-medium text-ink"
                    : "text-ink-muted hover:bg-canvas hover:text-ink",
                )}
              >
                <span className="size-1.5 shrink-0 rounded-full bg-lane-work" />
                <span className="truncate">{ws.name}</span>
              </button>
            </li>
          );
        })}
        {workspaces.length === 0 ? (
          <li>
            <p className="px-2.5 py-2 text-sm text-ink-faint">
              No workspaces yet. Use Manage to create one.
            </p>
          </li>
        ) : null}
      </ul>
    </SidebarAccordion>
  );
}

export function LaneNavPlaceholder({ orgSlug }: { orgSlug?: string | null }) {
  const pathname = usePathname();
  const activeWorkspaceSlug = useTenancyStore((s) => s.activeWorkspaceSlug);
  const workHref =
    orgSlug && activeWorkspaceSlug
      ? `/app/${orgSlug}/${activeWorkspaceSlug}/projects`
      : null;
  const workActive = Boolean(workHref && pathname.startsWith(workHref));

  return (
    <SidebarAccordion id="lanes" title="Lanes">
      <ul className="space-y-0.5">
        <li>
          {workHref ? (
            <Link
              href={workHref}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                workActive
                  ? "bg-brand-soft font-medium text-ink"
                  : "text-ink-muted hover:bg-canvas hover:text-ink",
              )}
            >
              <span className="size-1.5 shrink-0 rounded-full bg-lane-work" />
              <span className="min-w-0 flex-1 truncate">Work</span>
              <span className="truncate font-mono text-[10px] text-ink-faint">
                Projects
              </span>
            </Link>
          ) : (
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-faint">
              <span className="size-1.5 shrink-0 rounded-full bg-lane-work" />
              <span className="min-w-0 flex-1 truncate">Work</span>
              <span className="truncate font-mono text-[10px]">
                Pick a workspace
              </span>
            </div>
          )}
        </li>
        {[
          { label: "Context", color: "bg-lane-docs", hint: "Docs & files" },
          { label: "Signal", color: "bg-lane-chat", hint: "Chat & alerts" },
        ].map((lane) => (
          <li key={lane.label}>
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-faint">
              <span className={`size-1.5 shrink-0 rounded-full ${lane.color}`} />
              <span className="min-w-0 flex-1 truncate">{lane.label}</span>
              <span className="truncate font-mono text-[10px]">{lane.hint}</span>
            </div>
          </li>
        ))}
      </ul>
    </SidebarAccordion>
  );
}

export function OrgSwitcher() {
  const router = useRouter();
  const { activeOrgSlug, setActiveOrg } = useTenancyStore();
  const { data } = useQuery<MyOrganizationsQuery>(MY_ORGANIZATIONS);
  const orgs = data?.myOrganizations ?? [];

  if (orgs.length <= 1) {
    const org = orgs[0];
    if (!org) return null;
    return (
      <p className="truncate text-sm font-medium text-ink">{org.name}</p>
    );
  }

  return (
    <select
      value={activeOrgSlug ?? orgs[0]?.slug ?? ""}
      onChange={(e) => {
        const org = orgs.find((o) => o.slug === e.target.value);
        if (!org) return;
        setActiveOrg({ id: org.id, slug: org.slug });
        router.push("/app");
      }}
      className="w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-sm text-ink outline-none focus:border-brand"
    >
      {orgs.map((org) => (
        <option key={org.id} value={org.slug}>
          {org.name}
        </option>
      ))}
    </select>
  );
}

export function HomeNavLink({ href, active }: { href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "mx-2 mb-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-brand-soft text-ink"
          : "text-ink-muted hover:bg-canvas hover:text-ink",
      )}
    >
      <SquaresFour weight="bold" className="size-4 text-brand" />
      Home
    </Link>
  );
}
