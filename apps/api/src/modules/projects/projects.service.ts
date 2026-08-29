import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@craftr/database";
import {
  createProjectSchema,
  createTaskSchema,
  moveTaskSchema,
  slugifyName,
  updateProjectSchema,
  updateTaskSchema,
} from "@craftr/validation";
import { PrismaService } from "../../common/prisma/prisma.service";
import {
  fromPrismaRole,
  hasMinRole,
  MemberRole,
} from "../../common/tenancy/member-role.enum";
import { uniqueProjectSlug } from "../../common/tenancy/slug.util";
import { parseInput } from "../../common/validation/parse-input";
import { AuditService } from "../audit/audit.service";
import { AuditAction } from "../audit/audit.types";
import { WorkspacesService } from "../workspaces/workspaces.service";
import { ProjectsPubSubService } from "./projects-pubsub.service";
import { POSITION_GAP, resolveMovePosition } from "./task-ordering.util";
import {
  TaskPriority,
  TaskStatus,
  type CreateProjectInput,
  type CreateTaskInput,
  type MoveTaskInput,
  type UpdateProjectInput,
  type UpdateTaskInput,
} from "./projects.types";

const BOARD_STATUSES: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.DONE,
];

const assigneeInclude = {
  assignees: {
    include: {
      user: {
        select: { id: true, name: true, email: true, image: true },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.TaskInclude;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
    private readonly auditService: AuditService,
    private readonly pubSub: ProjectsPubSubService,
  ) {}

  private async requireWorkspaceMember(userId: string, workspaceId: string) {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: {
        workspace: {
          include: { organization: { select: { id: true, slug: true } } },
        },
      },
    });
    if (!membership) {
      throw new ForbiddenException("Not a member of this workspace");
    }
    return membership;
  }

  private async requireWorkspaceWrite(userId: string, workspaceId: string) {
    const membership = await this.requireWorkspaceMember(userId, workspaceId);
    this.workspacesService.assertActive(membership.workspace);
    if (!hasMinRole(fromPrismaRole(membership.role), MemberRole.MEMBER)) {
      throw new ForbiddenException("Insufficient workspace permissions");
    }
    return membership;
  }

  private async requireWorkspaceAdmin(userId: string, workspaceId: string) {
    const membership = await this.requireWorkspaceWrite(userId, workspaceId);
    if (!hasMinRole(fromPrismaRole(membership.role), MemberRole.ADMIN)) {
      throw new ForbiddenException("Workspace admin required");
    }
    return membership;
  }

  private isWorkspaceAdmin(role: ReturnType<typeof fromPrismaRole> | string) {
    return hasMinRole(fromPrismaRole(role as "OWNER" | "ADMIN" | "MEMBER" | "GUEST"), MemberRole.ADMIN);
  }

  /** Legacy projects with no members get every workspace member seeded once. */
  private async seedLegacyProjectMembers(workspaceId: string) {
    const empty = await this.prisma.project.findMany({
      where: { workspaceId, members: { none: {} } },
      select: { id: true },
    });
    if (empty.length === 0) return;

    const wsMembers = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      select: { userId: true },
    });
    if (wsMembers.length === 0) return;

    await this.prisma.projectMember.createMany({
      data: empty.flatMap((project) =>
        wsMembers.map((m) => ({
          projectId: project.id,
          userId: m.userId,
        })),
      ),
      skipDuplicates: true,
    });
  }

  private async requireProjectAccess(userId: string, projectId: string) {
    const project = await this.getProjectOrThrow(projectId);
    const membership = await this.requireWorkspaceMember(
      userId,
      project.workspaceId,
    );
    this.workspacesService.assertActive(membership.workspace);

    await this.seedLegacyProjectMembers(project.workspaceId);

    const isAdmin = this.isWorkspaceAdmin(membership.role);
    if (!isAdmin) {
      const projectMember = await this.prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: project.id, userId },
        },
      });
      if (!projectMember) {
        throw new ForbiddenException("Not a member of this project");
      }
    }

    return { project, membership, isAdmin };
  }

  private async requireProjectWrite(userId: string, projectId: string) {
    const access = await this.requireProjectAccess(userId, projectId);
    if (!hasMinRole(fromPrismaRole(access.membership.role), MemberRole.MEMBER)) {
      throw new ForbiddenException("Insufficient workspace permissions");
    }
    if (!access.isAdmin) {
      const projectMember = await this.prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId, userId },
        },
      });
      if (!projectMember) {
        throw new ForbiddenException("Not a member of this project");
      }
    }
    return access;
  }

  /**
   * Edit task fields: workspace ADMIN/OWNER, task creator, or an assignee.
   * Must also have project access.
   */
  private async requireTaskEdit(
    userId: string,
    task: { id: string; projectId: string; createdById: string; workspaceId: string },
  ) {
    const access = await this.requireProjectWrite(userId, task.projectId);
    if (access.isAdmin || task.createdById === userId) {
      return access;
    }
    const assignee = await this.prisma.taskAssignee.findUnique({
      where: {
        taskId_userId: { taskId: task.id, userId },
      },
    });
    if (!assignee) {
      throw new ForbiddenException(
        "Only assignees, the creator, or workspace admins can edit this task",
      );
    }
    return access;
  }

  private async assertUsersAreProjectMembers(
    projectId: string,
    userIds: string[],
  ) {
    for (const uid of userIds) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: uid } },
      });
      if (!member) {
        throw new BadRequestException(
          "Assignees must be members of this project",
        );
      }
    }
  }

  private async getProjectOrThrow(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        workspace: {
          include: { organization: { select: { id: true, slug: true } } },
        },
      },
    });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  private mapProject(
    project: {
      id: string;
      name: string;
      slug: string;
      description: string | null;
      workspaceId: string;
      createdById: string;
      deletedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      workspace: {
        slug: string;
        organization: { slug: string };
      };
      _count?: { tasks: number; members?: number };
    },
  ) {
    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      workspaceId: project.workspaceId,
      workspaceSlug: project.workspace.slug,
      orgSlug: project.workspace.organization.slug,
      createdById: project.createdById,
      deletedAt: project.deletedAt,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      taskCount: project._count?.tasks ?? null,
      memberCount: project._count?.members ?? null,
    };
  }

  private mapTask(
    task: Prisma.TaskGetPayload<{ include: typeof assigneeInclude }>,
  ) {
    return {
      ...task,
      status: task.status as TaskStatus,
      priority: task.priority as TaskPriority,
      assignees: task.assignees.map((a) => ({
        id: a.id,
        userId: a.userId,
        createdAt: a.createdAt,
        user: a.user,
      })),
    };
  }

  async listWorkspaceProjects(
    userId: string,
    workspaceId: string,
    includeArchived = false,
  ) {
    const membership = await this.requireWorkspaceMember(userId, workspaceId);
    await this.seedLegacyProjectMembers(workspaceId);
    const isAdmin = this.isWorkspaceAdmin(membership.role);

    const projects = await this.prisma.project.findMany({
      where: {
        workspaceId,
        ...(includeArchived ? {} : { deletedAt: null }),
        ...(isAdmin
          ? {}
          : { members: { some: { userId } } }),
      },
      include: {
        workspace: {
          include: { organization: { select: { slug: true } } },
        },
        _count: {
          select: {
            tasks: { where: { status: { not: "DONE" } } },
            members: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return projects.map((p) => this.mapProject(p));
  }

  async getBySlugs(
    userId: string,
    orgSlug: string,
    workspaceSlug: string,
    projectSlug: string,
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) throw new NotFoundException("Organization not found");

    const workspace = await this.prisma.workspace.findUnique({
      where: {
        organizationId_slug: {
          organizationId: org.id,
          slug: workspaceSlug,
        },
      },
    });
    if (!workspace) throw new NotFoundException("Workspace not found");

    await this.requireWorkspaceMember(userId, workspace.id);
    await this.seedLegacyProjectMembers(workspace.id);

    const project = await this.prisma.project.findUnique({
      where: {
        workspaceId_slug: {
          workspaceId: workspace.id,
          slug: projectSlug,
        },
      },
      include: {
        workspace: {
          include: { organization: { select: { slug: true } } },
        },
        _count: { select: { tasks: true, members: true } },
      },
    });
    if (!project) throw new NotFoundException("Project not found");

    await this.requireProjectAccess(userId, project.id);
    return this.mapProject(project);
  }

  async createProject(userId: string, input: CreateProjectInput) {
    const membership = await this.requireWorkspaceWrite(
      userId,
      input.workspaceId,
    );
    const parsed = parseInput(createProjectSchema, {
      name: input.name,
      slug: input.slug,
      description: input.description,
      memberUserIds: input.memberUserIds,
    });

    const baseSlug = slugifyName(parsed.slug || parsed.name);
    const slug = await uniqueProjectSlug(
      baseSlug,
      input.workspaceId,
      async (wsId: string, s: string) => {
        const existing = await this.prisma.project.findUnique({
          where: { workspaceId_slug: { workspaceId: wsId, slug: s } },
        });
        return Boolean(existing);
      },
    );

    const organizationId = membership.workspace.organizationId;
    const memberIds = [
      ...new Set([userId, ...(parsed.memberUserIds ?? [])]),
    ];

    for (const uid of memberIds) {
      if (uid === userId) continue;
      const wsMember = await this.prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: input.workspaceId,
            userId: uid,
          },
        },
      });
      if (!wsMember) {
        throw new BadRequestException(
          "Project members must belong to this workspace",
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          workspaceId: input.workspaceId,
          name: parsed.name,
          slug,
          description: parsed.description ?? null,
          createdById: userId,
          members: {
            create: memberIds.map((uid) => ({ userId: uid })),
          },
        },
        include: {
          workspace: {
            include: { organization: { select: { slug: true } } },
          },
          _count: { select: { tasks: true, members: true } },
        },
      });

      await this.auditService.record(
        {
          organizationId,
          workspaceId: input.workspaceId,
          actorUserId: userId,
          action: AuditAction.PROJECT_CREATED,
          entityType: "Project",
          entityId: project.id,
          summary: `Created project "${project.name}"`,
          metadata: { slug: project.slug, memberUserIds: memberIds },
        },
        tx,
      );

      for (const uid of memberIds) {
        await this.auditService.record(
          {
            organizationId,
            workspaceId: input.workspaceId,
            actorUserId: userId,
            action: AuditAction.PROJECT_MEMBER_ADDED,
            entityType: "ProjectMember",
            entityId: project.id,
            summary: `Added project member to "${project.name}"`,
            metadata: { projectId: project.id, userId: uid },
          },
          tx,
        );
      }

      return this.mapProject(project);
    });
  }

  async updateProject(userId: string, input: UpdateProjectInput) {
    const project = await this.getProjectOrThrow(input.projectId);
    if (project.deletedAt) {
      throw new BadRequestException("Project is archived");
    }
    await this.requireProjectWrite(userId, input.projectId);

    const parsed = parseInput(updateProjectSchema, {
      name: input.name,
      slug: input.slug,
      description: input.description,
    });

    const data: Prisma.ProjectUpdateInput = {};
    if (parsed.name !== undefined) data.name = parsed.name;
    if (parsed.description !== undefined) {
      data.description = parsed.description;
    }
    if (parsed.slug !== undefined && parsed.slug) {
      const nextSlug = slugifyName(parsed.slug);
      const conflict = await this.prisma.project.findUnique({
        where: {
          workspaceId_slug: {
            workspaceId: project.workspaceId,
            slug: nextSlug,
          },
        },
      });
      if (conflict && conflict.id !== project.id) {
        throw new BadRequestException("Project slug already in use");
      }
      data.slug = nextSlug;
    }

    const updated = await this.prisma.project.update({
      where: { id: project.id },
      data,
      include: {
        workspace: {
          include: { organization: { select: { slug: true } } },
        },
        _count: { select: { tasks: true } },
      },
    });

    await this.auditService.record({
      organizationId: project.workspace.organizationId,
      workspaceId: project.workspaceId,
      actorUserId: userId,
      action: AuditAction.PROJECT_UPDATED,
      entityType: "Project",
      entityId: project.id,
      summary: `Updated project "${updated.name}"`,
      metadata: data as Record<string, unknown>,
    });

    return this.mapProject(updated);
  }

  async archiveProject(userId: string, projectId: string) {
    const project = await this.getProjectOrThrow(projectId);
    if (project.deletedAt) {
      throw new BadRequestException("Project is already archived");
    }
    await this.requireWorkspaceAdmin(userId, project.workspaceId);

    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: { deletedAt: new Date() },
      include: {
        workspace: {
          include: { organization: { select: { slug: true } } },
        },
        _count: { select: { tasks: true } },
      },
    });

    await this.auditService.record({
      organizationId: project.workspace.organizationId,
      workspaceId: project.workspaceId,
      actorUserId: userId,
      action: AuditAction.PROJECT_ARCHIVED,
      entityType: "Project",
      entityId: project.id,
      summary: `Archived project "${project.name}"`,
      metadata: { slug: project.slug },
    });

    return this.mapProject(updated);
  }

  async restoreProject(userId: string, projectId: string) {
    const project = await this.getProjectOrThrow(projectId);
    if (!project.deletedAt) {
      throw new BadRequestException("Project is not archived");
    }
    await this.requireWorkspaceAdmin(userId, project.workspaceId);

    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: { deletedAt: null },
      include: {
        workspace: {
          include: { organization: { select: { slug: true } } },
        },
        _count: { select: { tasks: true } },
      },
    });

    await this.auditService.record({
      organizationId: project.workspace.organizationId,
      workspaceId: project.workspaceId,
      actorUserId: userId,
      action: AuditAction.PROJECT_RESTORED,
      entityType: "Project",
      entityId: project.id,
      summary: `Restored project "${project.name}"`,
      metadata: { slug: project.slug },
    });

    return this.mapProject(updated);
  }

  async listProjectTasks(
    userId: string,
    projectId: string,
    filters?: {
      status?: TaskStatus;
      priority?: TaskPriority;
      assigneeId?: string;
      search?: string;
      includeDone?: boolean;
    },
  ) {
    await this.requireProjectAccess(userId, projectId);

    const where: Prisma.TaskWhereInput = {
      projectId,
    };

    if (filters?.status) {
      where.status = filters.status;
    } else if (!filters?.includeDone) {
      where.status = { not: "DONE" };
    }

    if (filters?.priority) {
      where.priority = filters.priority;
    }

    if (filters?.assigneeId) {
      where.assignees = { some: { userId: filters.assigneeId } };
    }

    if (filters?.search?.trim()) {
      where.title = {
        contains: filters.search.trim(),
        mode: "insensitive",
      };
    }

    const tasks = await this.prisma.task.findMany({
      where,
      include: assigneeInclude,
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    });

    return tasks.map((t) => this.mapTask(t));
  }

  async getTask(userId: string, taskId: string) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        ...assigneeInclude,
        project: true,
      },
    });
    if (!task) throw new NotFoundException("Task not found");
    await this.requireProjectAccess(userId, task.projectId);
    return this.mapTask(task);
  }

  async listTaskActivity(userId: string, taskId: string, limit = 40) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, projectId: true },
    });
    if (!task) throw new NotFoundException("Task not found");
    await this.requireProjectAccess(userId, task.projectId);
    return this.auditService.listForTaskEntity(taskId, limit);
  }

  async listProjectMembers(userId: string, projectId: string) {
    await this.requireProjectAccess(userId, projectId);
    const members = await this.prisma.projectMember.findMany({
      where: { projectId },
      include: {
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    return members.map((m) => ({
      id: m.id,
      projectId: m.projectId,
      userId: m.userId,
      createdAt: m.createdAt,
      user: m.user,
    }));
  }

  async addProjectMember(userId: string, projectId: string, memberUserId: string) {
    const { project, isAdmin } = await this.requireProjectWrite(userId, projectId);
    if (project.deletedAt) {
      throw new BadRequestException("Project is archived");
    }
    if (!isAdmin && project.createdById !== userId) {
      // Workspace members who are on the project can propose adds; require write already.
      // Keep membership changes to creator or workspace admin for clarity.
      throw new ForbiddenException(
        "Only the project creator or a workspace admin can add members",
      );
    }

    const wsMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: project.workspaceId,
          userId: memberUserId,
        },
      },
    });
    if (!wsMember) {
      throw new BadRequestException(
        "User must be a member of this workspace",
      );
    }

    return this.prisma.$transaction(async (tx) => {
      try {
        await tx.projectMember.create({
          data: { projectId, userId: memberUserId },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          throw new BadRequestException("User is already a project member");
        }
        throw err;
      }

      await this.auditService.record(
        {
          organizationId: project.workspace.organizationId,
          workspaceId: project.workspaceId,
          actorUserId: userId,
          action: AuditAction.PROJECT_MEMBER_ADDED,
          entityType: "ProjectMember",
          entityId: projectId,
          summary: `Added project member to "${project.name}"`,
          metadata: { projectId, userId: memberUserId },
        },
        tx,
      );

      const members = await tx.projectMember.findMany({
        where: { projectId },
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
        orderBy: { createdAt: "asc" },
      });
      return members.map((m) => ({
        id: m.id,
        projectId: m.projectId,
        userId: m.userId,
        createdAt: m.createdAt,
        user: m.user,
      }));
    });
  }

  async removeProjectMember(
    userId: string,
    projectId: string,
    memberUserId: string,
  ) {
    const { project, isAdmin } = await this.requireProjectWrite(
      userId,
      projectId,
    );
    if (!isAdmin && project.createdById !== userId) {
      throw new ForbiddenException(
        "Only the project creator or a workspace admin can remove members",
      );
    }
    if (memberUserId === project.createdById) {
      throw new BadRequestException("Cannot remove the project creator");
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: {
        projectId_userId: { projectId, userId: memberUserId },
      },
    });
    if (!existing) {
      throw new NotFoundException("Project member not found");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.projectMember.delete({
        where: { projectId_userId: { projectId, userId: memberUserId } },
      });
      // Drop task assignees if they leave the project
      await tx.taskAssignee.deleteMany({
        where: {
          userId: memberUserId,
          task: { projectId },
        },
      });

      await this.auditService.record(
        {
          organizationId: project.workspace.organizationId,
          workspaceId: project.workspaceId,
          actorUserId: userId,
          action: AuditAction.PROJECT_MEMBER_REMOVED,
          entityType: "ProjectMember",
          entityId: projectId,
          summary: `Removed project member from "${project.name}"`,
          metadata: { projectId, userId: memberUserId },
        },
        tx,
      );

      return true;
    });
  }

  async createTask(userId: string, input: CreateTaskInput) {
    const project = await this.getProjectOrThrow(input.projectId);
    if (project.deletedAt) {
      throw new BadRequestException("Cannot add tasks to an archived project");
    }
    await this.requireProjectWrite(userId, project.id);

    const parsed = parseInput(createTaskSchema, {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      dueAt: input.dueAt,
      assigneeUserIds: input.assigneeUserIds,
    });

    const assigneeIds = [...new Set(parsed.assigneeUserIds ?? [])];
    await this.assertUsersAreProjectMembers(project.id, assigneeIds);

    const maxPosition = await this.prisma.task.aggregate({
      where: {
        projectId: project.id,
        status: parsed.status ?? "TODO",
      },
      _max: { position: true },
    });

    const initialStatus = parsed.status ?? "TODO";

    return this.prisma.$transaction(async (tx) => {
      const task = await tx.task.create({
        data: {
          projectId: project.id,
          workspaceId: project.workspaceId,
          title: parsed.title,
          description: parsed.description ?? null,
          status: initialStatus,
          priority: parsed.priority ?? "NONE",
          dueAt: parsed.dueAt ?? null,
          position: (maxPosition._max.position ?? 0) + POSITION_GAP,
          createdById: userId,
          assignees: assigneeIds.length
            ? {
                create: assigneeIds.map((uid) => ({ userId: uid })),
              }
            : undefined,
        },
        include: assigneeInclude,
      });

      await this.auditService.record(
        {
          organizationId: project.workspace.organizationId,
          workspaceId: project.workspaceId,
          actorUserId: userId,
          action: AuditAction.TASK_CREATED,
          entityType: "Task",
          entityId: task.id,
          summary: `Created task "${task.title}" in "${project.name}"`,
          metadata: {
            projectId: project.id,
            projectSlug: project.slug,
            status: task.status,
            assigneeUserIds: assigneeIds,
          },
        },
        tx,
      );

      for (const uid of assigneeIds) {
        await this.auditService.record(
          {
            organizationId: project.workspace.organizationId,
            workspaceId: project.workspaceId,
            actorUserId: userId,
            action: AuditAction.TASK_ASSIGNEE_ADDED,
            entityType: "TaskAssignee",
            entityId: task.id,
            summary: `Assigned user to task "${task.title}"`,
            metadata: { taskId: task.id, userId: uid },
          },
          tx,
        );
      }

      return this.mapTask(task);
    }).then(async (mapped) => {
      await this.publishTaskUpdated(mapped);
      return mapped;
    });
  }

  async updateTask(userId: string, input: UpdateTaskInput) {
    const existing = await this.prisma.task.findUnique({
      where: { id: input.taskId },
      include: {
        project: {
          include: {
            workspace: {
              include: { organization: { select: { id: true, slug: true } } },
            },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Task not found");
    if (existing.project.deletedAt) {
      throw new BadRequestException("Project is archived");
    }
    await this.requireTaskEdit(userId, existing);

    const parsed = parseInput(updateTaskSchema, {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      dueAt: input.dueAt,
    });

    const data: Prisma.TaskUpdateInput = {};
    if (parsed.title !== undefined) data.title = parsed.title;
    if (parsed.description !== undefined) {
      data.description = parsed.description;
    }
    if (parsed.status !== undefined) data.status = parsed.status;
    if (parsed.priority !== undefined) data.priority = parsed.priority;
    if (parsed.dueAt !== undefined) data.dueAt = parsed.dueAt;

    const updated = await this.prisma.task.update({
      where: { id: existing.id },
      data,
      include: assigneeInclude,
    });

    await this.auditService.record({
      organizationId: existing.project.workspace.organizationId,
      workspaceId: existing.workspaceId,
      actorUserId: userId,
      action: AuditAction.TASK_UPDATED,
      entityType: "Task",
      entityId: existing.id,
      summary: `Updated task "${updated.title}"`,
      metadata: data as Record<string, unknown>,
    });

    const mapped = this.mapTask(updated);
    await this.publishTaskUpdated(mapped);
    return mapped;
  }

  async deleteTask(userId: string, taskId: string) {
    const existing = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: {
          include: {
            workspace: {
              include: { organization: { select: { id: true, slug: true } } },
            },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Task not found");
    await this.requireWorkspaceAdmin(userId, existing.workspaceId);

    await this.prisma.$transaction(async (tx) => {
      await tx.task.delete({ where: { id: taskId } });
      await this.auditService.record(
        {
          organizationId: existing.project.workspace.organizationId,
          workspaceId: existing.workspaceId,
          actorUserId: userId,
          action: AuditAction.TASK_DELETED,
          entityType: "Task",
          entityId: taskId,
          summary: `Deleted task "${existing.title}" from "${existing.project.name}"`,
          metadata: {
            projectId: existing.projectId,
            projectSlug: existing.project.slug,
          },
        },
        tx,
      );
    });

    return true;
  }

  async addAssignee(userId: string, taskId: string, assigneeUserId: string) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: {
          include: {
            workspace: {
              include: { organization: { select: { id: true, slug: true } } },
            },
          },
        },
      },
    });
    if (!task) throw new NotFoundException("Task not found");
    if (task.project.deletedAt) {
      throw new BadRequestException("Project is archived");
    }
    await this.requireProjectWrite(userId, task.projectId);
    await this.assertUsersAreProjectMembers(task.projectId, [assigneeUserId]);

    return this.prisma.$transaction(async (tx) => {
      try {
        await tx.taskAssignee.create({
          data: { taskId, userId: assigneeUserId },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          throw new BadRequestException("User is already assigned");
        }
        throw err;
      }

      await this.auditService.record(
        {
          organizationId: task.project.workspace.organizationId,
          workspaceId: task.workspaceId,
          actorUserId: userId,
          action: AuditAction.TASK_ASSIGNEE_ADDED,
          entityType: "TaskAssignee",
          entityId: taskId,
          summary: `Assigned user to task "${task.title}"`,
          metadata: { taskId, userId: assigneeUserId },
        },
        tx,
      );

      const refreshed = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: assigneeInclude,
      });
      return this.mapTask(refreshed);
    }).then(async (mapped) => {
      await this.publishTaskUpdated(mapped);
      return mapped;
    });
  }

  async removeAssignee(
    userId: string,
    taskId: string,
    assigneeUserId: string,
  ) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: {
          include: {
            workspace: {
              include: { organization: { select: { id: true, slug: true } } },
            },
          },
        },
      },
    });
    if (!task) throw new NotFoundException("Task not found");
    await this.requireProjectWrite(userId, task.projectId);

    const existing = await this.prisma.taskAssignee.findUnique({
      where: {
        taskId_userId: { taskId, userId: assigneeUserId },
      },
    });
    if (!existing) {
      throw new NotFoundException("Assignee not found on this task");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.taskAssignee.delete({
        where: { taskId_userId: { taskId, userId: assigneeUserId } },
      });

      await this.auditService.record(
        {
          organizationId: task.project.workspace.organizationId,
          workspaceId: task.workspaceId,
          actorUserId: userId,
          action: AuditAction.TASK_ASSIGNEE_REMOVED,
          entityType: "TaskAssignee",
          entityId: taskId,
          summary: `Removed assignee from task "${task.title}"`,
          metadata: { taskId, userId: assigneeUserId },
        },
        tx,
      );

      const refreshed = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: assigneeInclude,
      });
      return this.mapTask(refreshed);
    }).then(async (mapped) => {
      await this.publishTaskUpdated(mapped);
      return mapped;
    });
  }

  async listProjectBoard(userId: string, projectId: string) {
    await this.requireProjectAccess(userId, projectId);

    const tasks = await this.prisma.task.findMany({
      where: { projectId },
      include: assigneeInclude,
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });

    const mapped = tasks.map((t) => this.mapTask(t));

    return {
      projectId,
      columns: BOARD_STATUSES.map((status) => ({
        status,
        tasks: mapped.filter((t) => t.status === status),
      })),
    };
  }

  async moveTask(userId: string, input: MoveTaskInput) {
    const parsed = parseInput(moveTaskSchema, {
      taskId: input.taskId,
      status: input.status,
      beforeTaskId: input.beforeTaskId,
      afterTaskId: input.afterTaskId,
    });

    if (
      parsed.beforeTaskId === parsed.taskId ||
      parsed.afterTaskId === parsed.taskId
    ) {
      throw new BadRequestException("A task cannot be ordered relative to itself");
    }

    const existing = await this.prisma.task.findUnique({
      where: { id: parsed.taskId },
      include: {
        project: {
          include: {
            workspace: {
              include: { organization: { select: { id: true, slug: true } } },
            },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Task not found");
    if (existing.project.deletedAt) {
      throw new BadRequestException("Project is archived");
    }
    await this.requireTaskEdit(userId, existing);

    await this.validateMoveNeighbors(
      existing.projectId,
      parsed.status as TaskStatus,
      parsed.taskId,
      parsed.beforeTaskId,
      parsed.afterTaskId,
    );

    const fromStatus = existing.status;
    const fromPosition = existing.position;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const position = await resolveMovePosition(
          tx,
          existing.projectId,
          parsed.status,
          parsed.beforeTaskId ?? null,
          parsed.afterTaskId ?? null,
        );

        const updated = await tx.task.update({
          where: { id: existing.id },
          data: { status: parsed.status, position },
          include: assigneeInclude,
        });

        const summary =
          fromStatus !== parsed.status
            ? `Moved task "${updated.title}" from ${fromStatus} to ${parsed.status}`
            : `Reordered task "${updated.title}" in ${parsed.status}`;

        await this.auditService.record(
          {
            organizationId: existing.project.workspace.organizationId,
            workspaceId: existing.workspaceId,
            actorUserId: userId,
            action: AuditAction.TASK_UPDATED,
            entityType: "Task",
            entityId: existing.id,
            summary,
            metadata: {
              move: true,
              fromStatus,
              toStatus: parsed.status,
              fromPosition,
              toPosition: position,
              beforeTaskId: parsed.beforeTaskId ?? null,
              afterTaskId: parsed.afterTaskId ?? null,
            },
          },
          tx,
        );

        const mapped = this.mapTask(updated);
        await this.publishTaskUpdated(mapped);
        return mapped;
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes("Neighbor task")) {
        throw new BadRequestException(err.message);
      }
      throw err;
    }
  }

  async subscribeTaskUpdated(userId: string, projectId: string) {
    await this.requireProjectAccess(userId, projectId);
    return this.pubSub.taskUpdatedIterator();
  }

  private async validateMoveNeighbors(
    projectId: string,
    status: TaskStatus,
    taskId: string,
    beforeTaskId?: string | null,
    afterTaskId?: string | null,
  ) {
    const neighborIds = [beforeTaskId, afterTaskId].filter(Boolean) as string[];
    if (neighborIds.length === 0) return;

    const neighbors = await this.prisma.task.findMany({
      where: { id: { in: neighborIds }, projectId, status },
      select: { id: true },
    });
    if (neighbors.length !== neighborIds.length) {
      throw new BadRequestException(
        "Neighbor tasks must belong to the destination column in this project",
      );
    }
    if (neighborIds.includes(taskId)) {
      throw new BadRequestException("Invalid neighbor reference");
    }
  }

  private async publishTaskUpdated(
    task: ReturnType<ProjectsService["mapTask"]>,
  ) {
    await this.pubSub.publishTaskUpdated({
      ...task,
      projectId: task.projectId,
    });
  }
}
