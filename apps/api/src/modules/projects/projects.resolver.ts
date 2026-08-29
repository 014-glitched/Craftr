import { UseGuards } from "@nestjs/common";
import { Args, Mutation, Query, Resolver, Subscription } from "@nestjs/graphql";
import { CurrentUser, type AuthUser } from "../auth/auth.types";
import { GqlAuthGuard } from "../../common/tenancy/gql-auth.guard";
import { WorkspaceMemberGuard } from "../../common/tenancy/workspace-member.guard";
import { AuditLogModel } from "../audit/audit.types";
import { ProjectsService } from "./projects.service";
import {
  AddProjectMemberInput,
  AddTaskAssigneeInput,
  ArchiveProjectInput,
  CreateProjectInput,
  CreateTaskInput,
  DeleteTaskInput,
  MoveTaskInput,
  ProjectBoardModel,
  ProjectMemberModel,
  ProjectModel,
  RemoveProjectMemberInput,
  RemoveTaskAssigneeInput,
  RestoreProjectInput,
  TaskModel,
  TaskPriority,
  TaskStatus,
  UpdateProjectInput,
  UpdateTaskInput,
} from "./projects.types";
import type { TaskUpdatedEvent } from "./projects-pubsub.service";

@Resolver()
export class ProjectsResolver {
  constructor(private readonly projectsService: ProjectsService) {}

  @Query(() => [ProjectModel])
  @UseGuards(GqlAuthGuard, WorkspaceMemberGuard)
  async workspaceProjects(
    @CurrentUser() user: AuthUser,
    @Args("workspaceId", { type: () => String }) workspaceId: string,
    @Args("includeArchived", {
      type: () => Boolean,
      nullable: true,
      defaultValue: false,
    })
    includeArchived?: boolean,
  ) {
    return this.projectsService.listWorkspaceProjects(
      user.id,
      workspaceId,
      includeArchived ?? false,
    );
  }

  @Query(() => ProjectModel)
  @UseGuards(GqlAuthGuard, WorkspaceMemberGuard)
  async project(
    @CurrentUser() user: AuthUser,
    @Args("orgSlug") orgSlug: string,
    @Args("workspaceSlug") workspaceSlug: string,
    @Args("projectSlug") projectSlug: string,
  ) {
    return this.projectsService.getBySlugs(
      user.id,
      orgSlug,
      workspaceSlug,
      projectSlug,
    );
  }

  @Query(() => [ProjectMemberModel])
  @UseGuards(GqlAuthGuard)
  async projectMembers(
    @CurrentUser() user: AuthUser,
    @Args("projectId", { type: () => String }) projectId: string,
  ) {
    return this.projectsService.listProjectMembers(user.id, projectId);
  }

  @Query(() => ProjectBoardModel)
  @UseGuards(GqlAuthGuard)
  async projectBoard(
    @CurrentUser() user: AuthUser,
    @Args("projectId", { type: () => String }) projectId: string,
  ) {
    return this.projectsService.listProjectBoard(user.id, projectId);
  }

  @Query(() => [TaskModel])
  @UseGuards(GqlAuthGuard)
  async projectTasks(
    @CurrentUser() user: AuthUser,
    @Args("projectId", { type: () => String }) projectId: string,
    @Args("status", { type: () => TaskStatus, nullable: true })
    status?: TaskStatus,
    @Args("priority", { type: () => TaskPriority, nullable: true })
    priority?: TaskPriority,
    @Args("assigneeId", { type: () => String, nullable: true })
    assigneeId?: string,
    @Args("search", { type: () => String, nullable: true }) search?: string,
    @Args("includeDone", {
      type: () => Boolean,
      nullable: true,
      defaultValue: false,
    })
    includeDone?: boolean,
  ) {
    return this.projectsService.listProjectTasks(user.id, projectId, {
      status,
      priority,
      assigneeId,
      search,
      includeDone: includeDone ?? false,
    });
  }

  @Query(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async task(
    @CurrentUser() user: AuthUser,
    @Args("taskId", { type: () => String }) taskId: string,
  ) {
    return this.projectsService.getTask(user.id, taskId);
  }

  @Query(() => [AuditLogModel])
  @UseGuards(GqlAuthGuard)
  async taskActivity(
    @CurrentUser() user: AuthUser,
    @Args("taskId", { type: () => String }) taskId: string,
    @Args("limit", { type: () => Number, nullable: true }) limit?: number,
  ) {
    return this.projectsService.listTaskActivity(user.id, taskId, limit ?? 40);
  }

  @Mutation(() => ProjectModel)
  @UseGuards(GqlAuthGuard)
  async createProject(
    @CurrentUser() user: AuthUser,
    @Args("input") input: CreateProjectInput,
  ) {
    return this.projectsService.createProject(user.id, input);
  }

  @Mutation(() => ProjectModel)
  @UseGuards(GqlAuthGuard)
  async updateProject(
    @CurrentUser() user: AuthUser,
    @Args("input") input: UpdateProjectInput,
  ) {
    return this.projectsService.updateProject(user.id, input);
  }

  @Mutation(() => ProjectModel)
  @UseGuards(GqlAuthGuard)
  async archiveProject(
    @CurrentUser() user: AuthUser,
    @Args("input") input: ArchiveProjectInput,
  ) {
    return this.projectsService.archiveProject(user.id, input.projectId);
  }

  @Mutation(() => ProjectModel)
  @UseGuards(GqlAuthGuard)
  async restoreProject(
    @CurrentUser() user: AuthUser,
    @Args("input") input: RestoreProjectInput,
  ) {
    return this.projectsService.restoreProject(user.id, input.projectId);
  }

  @Mutation(() => [ProjectMemberModel])
  @UseGuards(GqlAuthGuard)
  async addProjectMember(
    @CurrentUser() user: AuthUser,
    @Args("input") input: AddProjectMemberInput,
  ) {
    return this.projectsService.addProjectMember(
      user.id,
      input.projectId,
      input.userId,
    );
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async removeProjectMember(
    @CurrentUser() user: AuthUser,
    @Args("input") input: RemoveProjectMemberInput,
  ) {
    return this.projectsService.removeProjectMember(
      user.id,
      input.projectId,
      input.userId,
    );
  }

  @Mutation(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async createTask(
    @CurrentUser() user: AuthUser,
    @Args("input") input: CreateTaskInput,
  ) {
    return this.projectsService.createTask(user.id, input);
  }

  @Mutation(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async moveTask(
    @CurrentUser() user: AuthUser,
    @Args("input") input: MoveTaskInput,
  ) {
    return this.projectsService.moveTask(user.id, input);
  }

  @Mutation(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async updateTask(
    @CurrentUser() user: AuthUser,
    @Args("input") input: UpdateTaskInput,
  ) {
    return this.projectsService.updateTask(user.id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteTask(
    @CurrentUser() user: AuthUser,
    @Args("input") input: DeleteTaskInput,
  ) {
    return this.projectsService.deleteTask(user.id, input.taskId);
  }

  @Mutation(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async addTaskAssignee(
    @CurrentUser() user: AuthUser,
    @Args("input") input: AddTaskAssigneeInput,
  ) {
    return this.projectsService.addAssignee(
      user.id,
      input.taskId,
      input.userId,
    );
  }

  @Mutation(() => TaskModel)
  @UseGuards(GqlAuthGuard)
  async removeTaskAssignee(
    @CurrentUser() user: AuthUser,
    @Args("input") input: RemoveTaskAssigneeInput,
  ) {
    return this.projectsService.removeAssignee(
      user.id,
      input.taskId,
      input.userId,
    );
  }

  @Subscription(() => TaskModel, {
    filter: (
      payload: TaskUpdatedEvent,
      variables: { projectId: string },
    ) => payload.taskUpdated.projectId === variables.projectId,
    resolve: (payload: TaskUpdatedEvent) => payload.taskUpdated,
  })
  @UseGuards(GqlAuthGuard)
  taskUpdated(
    @CurrentUser() user: AuthUser,
    @Args("projectId", { type: () => String }) projectId: string,
  ) {
    return this.projectsService.subscribeTaskUpdated(user.id, projectId);
  }
}
