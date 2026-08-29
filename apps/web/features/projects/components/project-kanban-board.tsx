"use client";

import { useMutation, useQuery, useSubscription } from "@apollo/client/react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MOVE_TASK,
  PROJECT_BOARD,
  TASK_UPDATED,
  type ProjectBoardQuery,
  type TaskRow,
  type TaskStatus,
} from "@/features/projects/graphql/operations";
import { TaskDueBadge } from "@/features/projects/components/task-due-badge";
import { apolloErrorMessage } from "@/lib/apollo-errors";
import { cn } from "@/lib/utils";

const COLUMN_ORDER: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE"];

const COLUMN_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

type ColumnMap = Record<TaskStatus, TaskRow[]>;

function emptyColumns(): ColumnMap {
  return { TODO: [], IN_PROGRESS: [], DONE: [] };
}

function boardToColumns(
  board: ProjectBoardQuery["projectBoard"] | undefined,
): ColumnMap {
  const next = emptyColumns();
  if (!board) return next;
  for (const col of board.columns) {
    next[col.status] = [...col.tasks].sort(
      (a, b) =>
        a.position - b.position || a.createdAt.localeCompare(b.createdAt),
    );
  }
  return next;
}

function findColumnForTask(columns: ColumnMap, taskId: string): TaskStatus | null {
  for (const status of COLUMN_ORDER) {
    if (columns[status].some((t) => t.id === taskId)) return status;
  }
  return null;
}

function moveIntent(
  destStatus: TaskStatus,
  destTasks: TaskRow[],
  newIndex: number,
) {
  if (destTasks.length === 0) {
    return { status: destStatus } as const;
  }
  if (newIndex <= 0) {
    return { status: destStatus, afterTaskId: destTasks[0].id } as const;
  }
  if (newIndex >= destTasks.length) {
    return {
      status: destStatus,
      beforeTaskId: destTasks[destTasks.length - 1].id,
    } as const;
  }
  return {
    status: destStatus,
    beforeTaskId: destTasks[newIndex - 1].id,
    afterTaskId: destTasks[newIndex].id,
  } as const;
}

function canMoveTask(
  task: TaskRow,
  currentUserId: string | null,
  canAdmin: boolean,
) {
  if (canAdmin) return true;
  if (!currentUserId) return false;
  if (task.createdById === currentUserId) return true;
  return task.assignees.some((a) => a.userId === currentUserId);
}

function KanbanCard({
  task,
  currentUserId,
  draggable,
  onSelect,
}: {
  task: TaskRow;
  currentUserId: string | null;
  draggable: boolean;
  onSelect: (task: TaskRow) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !draggable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-[10px] border border-line bg-surface p-3 shadow-sm transition-[opacity,box-shadow]",
        isDragging && "opacity-40",
        draggable && "cursor-grab active:cursor-grabbing",
      )}
      {...(draggable ? { ...attributes, ...listeners } : {})}
    >
      <button
        type="button"
        onClick={() => onSelect(task)}
        className="w-full text-left"
      >
        <span className="block text-sm font-medium text-ink">{task.title}</span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5">
          {task.priority !== "NONE" ? (
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 text-[11px]",
                task.priority === "URGENT"
                  ? "bg-danger-soft text-danger"
                  : "bg-canvas text-ink-muted",
              )}
            >
              {task.priority}
            </span>
          ) : null}
          <TaskDueBadge dueAt={task.dueAt} status={task.status} />
        </span>
        <span className="mt-2 flex flex-wrap gap-1">
          {task.assignees.length === 0 ? (
            <span className="text-[11px] text-ink-faint">Unassigned</span>
          ) : (
            task.assignees.slice(0, 3).map((a) => (
              <span
                key={a.id}
                className={cn(
                  "rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink-muted",
                  currentUserId === a.userId &&
                    "border-brand/40 bg-brand-soft text-ink",
                )}
              >
                {currentUserId === a.userId ? "You" : a.user.name.split(" ")[0]}
              </span>
            ))
          )}
        </span>
      </button>
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  currentUserId,
  canAdmin,
  readOnly,
  onSelect,
}: {
  status: TaskStatus;
  tasks: TaskRow[];
  currentUserId: string | null;
  canAdmin: boolean;
  readOnly: boolean;
  onSelect: (task: TaskRow) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-[16rem] min-w-[16rem] flex-1 flex-col rounded-[12px] border border-line bg-canvas/60",
        isOver && "border-brand/40 bg-brand-soft/20",
      )}
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {COLUMN_LABEL[status]}
        </h3>
        <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] text-ink-faint">
          {tasks.length}
        </span>
      </div>
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2 p-2">
          {tasks.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-ink-faint">
              Drop tasks here
            </p>
          ) : (
            tasks.map((task) => (
              <KanbanCard
                key={task.id}
                task={task}
                currentUserId={currentUserId}
                draggable={!readOnly && canMoveTask(task, currentUserId, canAdmin)}
                onSelect={onSelect}
              />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function ProjectKanbanBoard({
  projectId,
  currentUserId,
  canAdmin,
  readOnly = false,
  onSelectTask,
}: {
  projectId: string;
  currentUserId: string | null;
  canAdmin: boolean;
  readOnly?: boolean;
  onSelectTask: (task: TaskRow) => void;
}) {
  const [columns, setColumns] = useState<ColumnMap>(emptyColumns);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [mobileColumn, setMobileColumn] = useState<TaskStatus>("TODO");
  const [subscriptionStale, setSubscriptionStale] = useState(false);

  const {
    data,
    loading,
    error: queryError,
    refetch,
  } = useQuery<ProjectBoardQuery>(PROJECT_BOARD, {
    variables: { projectId },
    fetchPolicy: "cache-and-network",
  });

  useEffect(() => {
    if (data?.projectBoard) {
      setColumns(boardToColumns(data.projectBoard));
    }
  }, [data?.projectBoard]);

  const applyRemoteTask = useCallback((task: TaskRow) => {
    setColumns((prev) => {
      const next = COLUMN_ORDER.reduce((acc, status) => {
        acc[status] = prev[status].filter((t) => t.id !== task.id);
        return acc;
      }, emptyColumns());
      next[task.status] = [...next[task.status], task].sort(
        (a, b) =>
          a.position - b.position || a.createdAt.localeCompare(b.createdAt),
      );
      return next;
    });
  }, []);

  useSubscription<{ taskUpdated: TaskRow }>(TASK_UPDATED, {
    variables: { projectId },
    skip: !projectId,
    onData: ({ data: subData }) => {
      const task = subData.data?.taskUpdated;
      if (task) {
        setSubscriptionStale(false);
        applyRemoteTask(task);
      }
    },
    onError: () => setSubscriptionStale(true),
  });

  useEffect(() => {
    if (!subscriptionStale) return;
    const id = window.setInterval(() => {
      void refetch();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [subscriptionStale, refetch]);

  const [moveTask] = useMutation<{ moveTask: TaskRow }>(MOVE_TASK);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const activeTask = useMemo(() => {
    if (!activeId) return null;
    for (const status of COLUMN_ORDER) {
      const found = columns[status].find((t) => t.id === activeId);
      if (found) return found;
    }
    return null;
  }, [activeId, columns]);

  function handleDragStart(event: DragStartEvent) {
    setMoveError(null);
    setActiveId(String(event.active.id));
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || readOnly) return;

    const activeTaskId = String(active.id);
    const overId = String(over.id);

    const activeColumn = findColumnForTask(columns, activeTaskId);
    const overColumn =
      COLUMN_ORDER.includes(overId as TaskStatus)
        ? (overId as TaskStatus)
        : findColumnForTask(columns, overId);

    if (!activeColumn || !overColumn || activeColumn === overColumn) return;

    setColumns((prev) => {
      const activeItems = [...prev[activeColumn]];
      const overItems = [...prev[overColumn]];
      const activeIndex = activeItems.findIndex((t) => t.id === activeTaskId);
      if (activeIndex === -1) return prev;

      const [moved] = activeItems.splice(activeIndex, 1);
      const overIndex = overItems.findIndex((t) => t.id === overId);
      const insertAt = overIndex >= 0 ? overIndex : overItems.length;
      overItems.splice(insertAt, 0, {
        ...moved,
        status: overColumn,
      });

      return {
        ...prev,
        [activeColumn]: activeItems,
        [overColumn]: overItems,
      };
    });
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    if (!over || readOnly) return;

    const taskId = String(active.id);
    const sourceColumn = findColumnForTask(columns, taskId);
    if (!sourceColumn) return;

    const overId = String(over.id);
    const destColumn =
      COLUMN_ORDER.includes(overId as TaskStatus)
        ? (overId as TaskStatus)
        : findColumnForTask(columns, overId);
    if (!destColumn) return;

    const snapshot = columns;
    let nextColumns = { ...columns };
    let destTasks = nextColumns[destColumn].filter((t) => t.id !== taskId);

    if (sourceColumn === destColumn) {
      const oldIndex = nextColumns[destColumn].findIndex((t) => t.id === taskId);
      const newIndex =
        overId === destColumn
          ? destTasks.length
          : nextColumns[destColumn].findIndex((t) => t.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;
      nextColumns = {
        ...nextColumns,
        [destColumn]: arrayMove(nextColumns[destColumn], oldIndex, newIndex),
      };
      destTasks = nextColumns[destColumn].filter((t) => t.id !== taskId);
      const newIndexInDest = nextColumns[destColumn].findIndex(
        (t) => t.id === taskId,
      );
      setColumns(nextColumns);
      const intent = moveIntent(destColumn, destTasks, newIndexInDest);
      await persistMove(taskId, intent, snapshot);
      return;
    }

    const overIndex = destTasks.findIndex((t) => t.id === overId);
    const insertAt = overIndex >= 0 ? overIndex : destTasks.length;
    const moved = nextColumns[sourceColumn].find((t) => t.id === taskId);
    if (!moved) return;

    nextColumns = {
      ...nextColumns,
      [sourceColumn]: nextColumns[sourceColumn].filter((t) => t.id !== taskId),
      [destColumn]: [
        ...destTasks.slice(0, insertAt),
        { ...moved, status: destColumn },
        ...destTasks.slice(insertAt),
      ],
    };
    setColumns(nextColumns);
    destTasks = nextColumns[destColumn].filter((t) => t.id !== taskId);
    const intent = moveIntent(destColumn, destTasks, insertAt);
    await persistMove(taskId, intent, snapshot);
  }

  async function persistMove(
    taskId: string,
    intent: ReturnType<typeof moveIntent>,
    snapshot: ColumnMap,
  ) {
    const task =
      snapshot[findColumnForTask(snapshot, taskId) ?? "TODO"]?.find(
        (t) => t.id === taskId,
      ) ?? null;
    if (
      task &&
      !canMoveTask(task, currentUserId, canAdmin)
    ) {
      setColumns(snapshot);
      setMoveError("You do not have permission to move this task.");
      return;
    }

    setMoveError(null);
    try {
      const result = await moveTask({
        variables: {
          input: {
            taskId,
            status: intent.status,
            beforeTaskId: intent.beforeTaskId ?? null,
            afterTaskId: intent.afterTaskId ?? null,
          },
        },
      });
      if (result.error) {
        setColumns(snapshot);
        setMoveError(apolloErrorMessage(result.error, "Unable to move task."));
        return;
      }
      const moved = result.data?.moveTask;
      if (moved) applyRemoteTask(moved);
    } catch (err) {
      setColumns(snapshot);
      setMoveError(apolloErrorMessage(err, "Unable to move task."));
    }
  }

  if (loading && !data?.projectBoard) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-muted">
        <CircleNotch weight="bold" className="size-4 animate-spin" />
        Loading board…
      </div>
    );
  }

  if (queryError) {
    return (
      <div className="rounded-[10px] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
        {apolloErrorMessage(queryError, "Unable to load board.")}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {(moveError || subscriptionStale) && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-[10px] border px-3 py-2 text-sm",
            moveError
              ? "border-danger/30 bg-danger-soft text-danger"
              : "border-line bg-surface text-ink-muted",
          )}
          role={moveError ? "alert" : "status"}
        >
          <WarningCircle weight="fill" className="mt-0.5 size-4 shrink-0" />
          <span>
            {moveError ??
              "Live updates unavailable — board refreshes periodically."}
          </span>
        </div>
      )}

      {readOnly ? (
        <p className="text-xs text-ink-faint">
          Board is read-only while this project is archived.
        </p>
      ) : null}

      <div className="flex gap-1 md:hidden">
        {COLUMN_ORDER.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setMobileColumn(status)}
            className={cn(
              "flex-1 rounded-[10px] border px-2 py-1.5 text-xs font-medium transition-colors",
              mobileColumn === status
                ? "border-brand bg-brand-soft text-ink"
                : "border-line bg-surface text-ink-muted",
            )}
          >
            {COLUMN_LABEL[status]} ({columns[status].length})
          </button>
        ))}
      </div>

      <DndContext
        sensors={readOnly ? [] : sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="hidden gap-3 overflow-x-auto pb-2 md:flex">
          {COLUMN_ORDER.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              tasks={columns[status]}
              currentUserId={currentUserId}
              canAdmin={canAdmin}
              readOnly={readOnly}
              onSelect={onSelectTask}
            />
          ))}
        </div>

        <div className="md:hidden">
          <KanbanColumn
            status={mobileColumn}
            tasks={columns[mobileColumn]}
            currentUserId={currentUserId}
            canAdmin={canAdmin}
            readOnly={readOnly}
            onSelect={onSelectTask}
          />
        </div>

        <DragOverlay>
          {activeTask ? (
            <div className="rounded-[10px] border border-brand/30 bg-surface p-3 shadow-lg">
              <span className="block text-sm font-medium text-ink">
                {activeTask.title}
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
