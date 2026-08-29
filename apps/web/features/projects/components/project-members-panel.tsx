"use client";

import { useMutation, useQuery } from "@apollo/client/react";
import { CircleNotch, UserPlus, X } from "@phosphor-icons/react";
import { useState } from "react";
import {
  ADD_PROJECT_MEMBER,
  PROJECT_MEMBERS,
  REMOVE_PROJECT_MEMBER,
  type ProjectMembersQuery,
} from "@/features/projects/graphql/operations";
import {
  WORKSPACE_MEMBERS,
  type WorkspaceMembersQuery,
} from "@/features/teams/graphql/operations";
import { apolloErrorMessage } from "@/lib/apollo-errors";
import { cn } from "@/lib/utils";

export function ProjectMembersPanel({
  projectId,
  workspaceId,
  createdById,
  currentUserId,
  canManage,
}: {
  projectId: string;
  workspaceId: string;
  createdById: string;
  currentUserId: string | null;
  canManage: boolean;
}) {
  const [error, setError] = useState<string | null>(null);

  const { data, loading } = useQuery<ProjectMembersQuery>(PROJECT_MEMBERS, {
    variables: { projectId },
  });
  const { data: wsData } = useQuery<WorkspaceMembersQuery>(WORKSPACE_MEMBERS, {
    variables: { workspaceId },
    skip: !canManage,
  });

  const [addMember, { loading: adding }] = useMutation(ADD_PROJECT_MEMBER);
  const [removeMember, { loading: removing }] =
    useMutation(REMOVE_PROJECT_MEMBER);

  const members = data?.projectMembers ?? [];
  const memberIds = new Set(members.map((m) => m.userId));
  const candidates = (wsData?.workspaceMembers ?? []).filter(
    (m) => !memberIds.has(m.user.id),
  );

  return (
    <section className="rounded-[10px] border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base tracking-[-0.03em] text-ink">
            Project members
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Only these people can work in this project. Assignees must be
            members.
          </p>
        </div>
        <span className="font-mono text-[11px] text-ink-faint">
          {members.length}
        </span>
      </div>

      {loading ? (
        <div className="mt-4 flex justify-center py-6 text-ink-faint">
          <CircleNotch weight="bold" className="size-4 animate-spin" />
        </div>
      ) : (
        <ul className="mt-4 space-y-1.5">
          {members.map((m) => {
            const isYou = currentUserId === m.userId;
            const isCreator = m.userId === createdById;
            return (
              <li
                key={m.id}
                className="flex items-center gap-2.5 rounded-[10px] px-2 py-1.5"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-[10px] font-medium text-ink">
                  {m.user.name
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? "")
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {m.user.name}
                    {isYou ? (
                      <span className="ml-1.5 font-mono text-[10px] font-normal text-brand">
                        You
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-ink-faint">
                    {isCreator ? "Creator · " : ""}
                    {m.user.email}
                  </p>
                </div>
                {canManage && !isCreator ? (
                  <button
                    type="button"
                    disabled={removing}
                    onClick={async () => {
                      setError(null);
                      try {
                        await removeMember({
                          variables: {
                            input: { projectId, userId: m.userId },
                          },
                          refetchQueries: [
                            { query: PROJECT_MEMBERS, variables: { projectId } },
                          ],
                        });
                      } catch (err) {
                        setError(
                          apolloErrorMessage(err, "Unable to remove member."),
                        );
                      }
                    }}
                    className="rounded-full p-1.5 text-ink-faint transition-colors hover:bg-canvas hover:text-ink disabled:opacity-60"
                    aria-label={`Remove ${m.user.name}`}
                  >
                    <X weight="bold" className="size-3.5" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {canManage && candidates.length > 0 ? (
        <label className="relative mt-4 block max-w-sm">
          <span className="sr-only">Add project member</span>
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
                await addMember({
                  variables: { input: { projectId, userId } },
                  refetchQueries: [
                    { query: PROJECT_MEMBERS, variables: { projectId } },
                  ],
                });
              } catch (err) {
                setError(apolloErrorMessage(err, "Unable to add member."));
              }
            }}
            className={cn(
              "w-full appearance-none rounded-[10px] border border-line-strong bg-canvas py-2.5 pr-3 pl-9 text-sm text-ink outline-none transition-colors focus:border-brand disabled:opacity-60",
            )}
          >
            <option value="" disabled>
              Add member…
            </option>
            {candidates.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {error ? (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
