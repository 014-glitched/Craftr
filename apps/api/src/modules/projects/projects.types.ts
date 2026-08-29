import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";

export enum TaskStatus {
  TODO = "TODO",
  IN_PROGRESS = "IN_PROGRESS",
  DONE = "DONE",
}

export enum TaskPriority {
  NONE = "NONE",
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  URGENT = "URGENT",
}

registerEnumType(TaskStatus, {
  name: "TaskStatus",
  description: "Task workflow status",
});

registerEnumType(TaskPriority, {
  name: "TaskPriority",
  description: "Task priority",
});

@ObjectType()
export class ProjectModel {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  slug!: string;

  @Field(() => String, { nullable: true })
  description?: string | null;

  @Field(() => ID)
  workspaceId!: string;

  @Field()
  workspaceSlug!: string;

  @Field()
  orgSlug!: string;

  @Field(() => ID)
  createdById!: string;

  @Field(() => Date, { nullable: true })
  deletedAt?: Date | null;

  @Field()
  createdAt!: Date;

  @Field()
  updatedAt!: Date;

  @Field(() => Int, { nullable: true })
  taskCount?: number | null;

  @Field(() => Int, { nullable: true })
  memberCount?: number | null;
}

@ObjectType()
export class ProjectBoardColumnModel {
  @Field(() => TaskStatus)
  status!: TaskStatus;

  @Field(() => [TaskModel])
  tasks!: TaskModel[];
}

@ObjectType()
export class ProjectBoardModel {
  @Field(() => ID)
  projectId!: string;

  @Field(() => [ProjectBoardColumnModel])
  columns!: ProjectBoardColumnModel[];
}

@InputType()
export class MoveTaskInput {
  @Field(() => ID)
  taskId!: string;

  @Field(() => TaskStatus)
  status!: TaskStatus;

  @Field(() => ID, { nullable: true })
  beforeTaskId?: string | null;

  @Field(() => ID, { nullable: true })
  afterTaskId?: string | null;
}

@ObjectType()
export class TaskAssigneeUserModel {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  email!: string;

  @Field(() => String, { nullable: true })
  image?: string | null;
}

@ObjectType()
export class TaskAssigneeModel {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  userId!: string;

  @Field()
  createdAt!: Date;

  @Field(() => TaskAssigneeUserModel)
  user!: TaskAssigneeUserModel;
}

@ObjectType()
export class TaskModel {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  projectId!: string;

  @Field(() => ID)
  workspaceId!: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  description?: string | null;

  @Field(() => TaskStatus)
  status!: TaskStatus;

  @Field(() => TaskPriority)
  priority!: TaskPriority;

  @Field(() => Date, { nullable: true })
  dueAt?: Date | null;

  @Field(() => Int)
  position!: number;

  @Field(() => ID)
  createdById!: string;

  @Field()
  createdAt!: Date;

  @Field()
  updatedAt!: Date;

  @Field(() => [TaskAssigneeModel])
  assignees!: TaskAssigneeModel[];
}

@InputType()
export class CreateProjectInput {
  @Field(() => ID)
  workspaceId!: string;

  @Field()
  name!: string;

  @Field({ nullable: true })
  slug?: string;

  @Field({ nullable: true })
  description?: string;

  /** Optional workspace members to add alongside the creator. */
  @Field(() => [ID], { nullable: true })
  memberUserIds?: string[];
}

@InputType()
export class AddProjectMemberInput {
  @Field(() => ID)
  projectId!: string;

  @Field(() => ID)
  userId!: string;
}

@InputType()
export class RemoveProjectMemberInput {
  @Field(() => ID)
  projectId!: string;

  @Field(() => ID)
  userId!: string;
}

@ObjectType()
export class ProjectMemberUserModel {
  @Field(() => ID)
  id!: string;

  @Field()
  name!: string;

  @Field()
  email!: string;

  @Field(() => String, { nullable: true })
  image?: string | null;
}

@ObjectType()
export class ProjectMemberModel {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  projectId!: string;

  @Field(() => ID)
  userId!: string;

  @Field()
  createdAt!: Date;

  @Field(() => ProjectMemberUserModel)
  user!: ProjectMemberUserModel;
}

@InputType()
export class UpdateProjectInput {
  @Field(() => ID)
  projectId!: string;

  @Field({ nullable: true })
  name?: string;

  @Field({ nullable: true })
  slug?: string;

  @Field({ nullable: true })
  description?: string;
}

@InputType()
export class ArchiveProjectInput {
  @Field(() => ID)
  projectId!: string;
}

@InputType()
export class RestoreProjectInput {
  @Field(() => ID)
  projectId!: string;
}

@InputType()
export class CreateTaskInput {
  @Field(() => ID)
  projectId!: string;

  @Field()
  title!: string;

  @Field({ nullable: true })
  description?: string;

  @Field(() => TaskStatus, { nullable: true })
  status?: TaskStatus;

  @Field(() => TaskPriority, { nullable: true })
  priority?: TaskPriority;

  @Field(() => Date, { nullable: true })
  dueAt?: Date;

  @Field(() => [ID], { nullable: true })
  assigneeUserIds?: string[];
}

@InputType()
export class UpdateTaskInput {
  @Field(() => ID)
  taskId!: string;

  @Field({ nullable: true })
  title?: string;

  @Field({ nullable: true })
  description?: string;

  @Field(() => TaskStatus, { nullable: true })
  status?: TaskStatus;

  @Field(() => TaskPriority, { nullable: true })
  priority?: TaskPriority;

  @Field(() => Date, { nullable: true })
  dueAt?: Date;

  /** Position is server-managed via moveTask; not accepted on update. */
}

@InputType()
export class DeleteTaskInput {
  @Field(() => ID)
  taskId!: string;
}

@InputType()
export class AddTaskAssigneeInput {
  @Field(() => ID)
  taskId!: string;

  @Field(() => ID)
  userId!: string;
}

@InputType()
export class RemoveTaskAssigneeInput {
  @Field(() => ID)
  taskId!: string;

  @Field(() => ID)
  userId!: string;
}
