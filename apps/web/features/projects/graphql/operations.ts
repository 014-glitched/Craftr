import { gql } from "@apollo/client";

export const WORKSPACE_PROJECTS = gql`
  query WorkspaceProjects($workspaceId: String!, $includeArchived: Boolean) {
    workspaceProjects(
      workspaceId: $workspaceId
      includeArchived: $includeArchived
    ) {
      id
      name
      slug
      description
      workspaceId
      workspaceSlug
      orgSlug
      createdById
      deletedAt
      createdAt
      updatedAt
      taskCount
      memberCount
    }
  }
`;

export const PROJECT = gql`
  query Project(
    $orgSlug: String!
    $workspaceSlug: String!
    $projectSlug: String!
  ) {
    project(
      orgSlug: $orgSlug
      workspaceSlug: $workspaceSlug
      projectSlug: $projectSlug
    ) {
      id
      name
      slug
      description
      workspaceId
      workspaceSlug
      orgSlug
      createdById
      deletedAt
      createdAt
      updatedAt
      taskCount
      memberCount
    }
  }
`;

export const PROJECT_MEMBERS = gql`
  query ProjectMembers($projectId: String!) {
    projectMembers(projectId: $projectId) {
      id
      projectId
      userId
      createdAt
      user {
        id
        name
        email
        image
      }
    }
  }
`;

export const ADD_PROJECT_MEMBER = gql`
  mutation AddProjectMember($input: AddProjectMemberInput!) {
    addProjectMember(input: $input) {
      id
      projectId
      userId
      createdAt
      user {
        id
        name
        email
        image
      }
    }
  }
`;

export const REMOVE_PROJECT_MEMBER = gql`
  mutation RemoveProjectMember($input: RemoveProjectMemberInput!) {
    removeProjectMember(input: $input)
  }
`;

export const TASK_ACTIVITY = gql`
  query TaskActivity($taskId: String!, $limit: Int) {
    taskActivity(taskId: $taskId, limit: $limit) {
      id
      action
      summary
      createdAt
      actor {
        id
        name
        email
      }
    }
  }
`;

export const PROJECT_BOARD = gql`
  query ProjectBoard($projectId: String!) {
    projectBoard(projectId: $projectId) {
      projectId
      columns {
        status
        tasks {
          id
          projectId
          workspaceId
          title
          description
          status
          priority
          dueAt
          position
          createdById
          createdAt
          updatedAt
          assignees {
            id
            userId
            createdAt
            user {
              id
              name
              email
              image
            }
          }
        }
      }
    }
  }
`;

export const PROJECT_TASKS = gql`
  query ProjectTasks(
    $projectId: String!
    $status: TaskStatus
    $priority: TaskPriority
    $assigneeId: String
    $search: String
    $includeDone: Boolean
  ) {
    projectTasks(
      projectId: $projectId
      status: $status
      priority: $priority
      assigneeId: $assigneeId
      search: $search
      includeDone: $includeDone
    ) {
      id
      projectId
      workspaceId
      title
      description
      status
      priority
      dueAt
      position
      createdById
      createdAt
      updatedAt
      assignees {
        id
        userId
        createdAt
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const CREATE_PROJECT = gql`
  mutation CreateProject($input: CreateProjectInput!) {
    createProject(input: $input) {
      id
      name
      slug
      description
      workspaceId
      workspaceSlug
      orgSlug
      createdById
      deletedAt
      taskCount
      memberCount
    }
  }
`;

export const UPDATE_PROJECT = gql`
  mutation UpdateProject($input: UpdateProjectInput!) {
    updateProject(input: $input) {
      id
      name
      slug
      description
      deletedAt
      memberCount
    }
  }
`;

export const ARCHIVE_PROJECT = gql`
  mutation ArchiveProject($input: ArchiveProjectInput!) {
    archiveProject(input: $input) {
      id
      deletedAt
    }
  }
`;

export const RESTORE_PROJECT = gql`
  mutation RestoreProject($input: RestoreProjectInput!) {
    restoreProject(input: $input) {
      id
      deletedAt
    }
  }
`;

export const CREATE_TASK = gql`
  mutation CreateTask($input: CreateTaskInput!) {
    createTask(input: $input) {
      id
      title
      status
      priority
      dueAt
      description
      createdById
      assignees {
        id
        userId
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const MOVE_TASK = gql`
  mutation MoveTask($input: MoveTaskInput!) {
    moveTask(input: $input) {
      id
      projectId
      status
      position
      title
      priority
      dueAt
      createdById
      assignees {
        id
        userId
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const TASK_UPDATED = gql`
  subscription TaskUpdated($projectId: String!) {
    taskUpdated(projectId: $projectId) {
      id
      projectId
      workspaceId
      title
      description
      status
      priority
      dueAt
      position
      createdById
      createdAt
      updatedAt
      assignees {
        id
        userId
        createdAt
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const UPDATE_TASK = gql`
  mutation UpdateTask($input: UpdateTaskInput!) {
    updateTask(input: $input) {
      id
      title
      description
      status
      priority
      dueAt
      position
      assignees {
        id
        userId
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const DELETE_TASK = gql`
  mutation DeleteTask($input: DeleteTaskInput!) {
    deleteTask(input: $input)
  }
`;

export const ADD_TASK_ASSIGNEE = gql`
  mutation AddTaskAssignee($input: AddTaskAssigneeInput!) {
    addTaskAssignee(input: $input) {
      id
      assignees {
        id
        userId
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export const REMOVE_TASK_ASSIGNEE = gql`
  mutation RemoveTaskAssignee($input: RemoveTaskAssigneeInput!) {
    removeTaskAssignee(input: $input) {
      id
      assignees {
        id
        userId
        user {
          id
          name
          email
          image
        }
      }
    }
  }
`;

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type ProjectRow = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  workspaceId: string;
  workspaceSlug: string;
  orgSlug: string;
  createdById: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  taskCount?: number | null;
  memberCount?: number | null;
};

export type ProjectMemberRow = {
  id: string;
  projectId: string;
  userId: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
};

export type TaskAssigneeRow = {
  id: string;
  userId: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
};

export type TaskRow = {
  id: string;
  projectId: string;
  workspaceId: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt?: string | null;
  position: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  assignees: TaskAssigneeRow[];
};

export type TaskActivityRow = {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
  };
};

export type ProjectBoardColumn = {
  status: TaskStatus;
  tasks: TaskRow[];
};

export type ProjectBoardQuery = {
  projectBoard: {
    projectId: string;
    columns: ProjectBoardColumn[];
  };
};

export type WorkspaceProjectsQuery = {
  workspaceProjects: ProjectRow[];
};

export type ProjectQuery = {
  project: ProjectRow;
};

export type ProjectMembersQuery = {
  projectMembers: ProjectMemberRow[];
};

export type ProjectTasksQuery = {
  projectTasks: TaskRow[];
};

export type TaskActivityQuery = {
  taskActivity: TaskActivityRow[];
};
