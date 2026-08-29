import { Field, ID, ObjectType, registerEnumType } from "@nestjs/graphql";

export enum AuditAction {
  TEAM_CREATED = "TEAM_CREATED",
  TEAM_UPDATED = "TEAM_UPDATED",
  TEAM_MEMBER_ADDED = "TEAM_MEMBER_ADDED",
  TEAM_MEMBER_REMOVED = "TEAM_MEMBER_REMOVED",
  OWNERSHIP_OFFERED = "OWNERSHIP_OFFERED",
  OWNERSHIP_REQUESTED = "OWNERSHIP_REQUESTED",
  OWNERSHIP_ACCEPTED = "OWNERSHIP_ACCEPTED",
  OWNERSHIP_DECLINED = "OWNERSHIP_DECLINED",
  OWNERSHIP_CANCELLED = "OWNERSHIP_CANCELLED",
  WORKSPACE_CREATED = "WORKSPACE_CREATED",
  WORKSPACE_UPDATED = "WORKSPACE_UPDATED",
  WORKSPACE_ARCHIVED = "WORKSPACE_ARCHIVED",
  WORKSPACE_RESTORED = "WORKSPACE_RESTORED",
  WORKSPACE_MEMBER_ADDED = "WORKSPACE_MEMBER_ADDED",
  INVITATION_CREATED = "INVITATION_CREATED",
  ORG_MEMBER_REMOVED = "ORG_MEMBER_REMOVED",
  PROJECT_CREATED = "PROJECT_CREATED",
  PROJECT_UPDATED = "PROJECT_UPDATED",
  PROJECT_ARCHIVED = "PROJECT_ARCHIVED",
  PROJECT_RESTORED = "PROJECT_RESTORED",
  PROJECT_MEMBER_ADDED = "PROJECT_MEMBER_ADDED",
  PROJECT_MEMBER_REMOVED = "PROJECT_MEMBER_REMOVED",
  TASK_CREATED = "TASK_CREATED",
  TASK_UPDATED = "TASK_UPDATED",
  TASK_DELETED = "TASK_DELETED",
  TASK_ASSIGNEE_ADDED = "TASK_ASSIGNEE_ADDED",
  TASK_ASSIGNEE_REMOVED = "TASK_ASSIGNEE_REMOVED",
}

registerEnumType(AuditAction, {
  name: "AuditAction",
  description: "Append-only audit event kinds for tenancy, teams, and work",
});

@ObjectType()
export class AuditActorModel {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  email!: string;
}

@ObjectType()
export class AuditLogModel {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  organizationId!: string;

  @Field(() => ID, { nullable: true })
  workspaceId?: string | null;

  @Field(() => AuditAction)
  action!: AuditAction;

  @Field()
  entityType!: string;

  @Field(() => ID, { nullable: true })
  entityId?: string | null;

  @Field()
  summary!: string;

  /** JSON string of optional structured metadata */
  @Field(() => String, { nullable: true })
  metadata?: string | null;

  @Field()
  createdAt!: Date;

  @Field(() => AuditActorModel)
  actor!: AuditActorModel;
}

export type RecordAuditInput = {
  organizationId: string;
  workspaceId?: string | null;
  actorUserId: string;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
};
