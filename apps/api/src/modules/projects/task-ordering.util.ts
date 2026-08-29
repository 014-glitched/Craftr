import type { Prisma, TaskStatus } from "@craftr/database";

export const POSITION_GAP = 1000;

export function positionBetween(
  before: number | null | undefined,
  after: number | null | undefined,
): number | null {
  if (before == null && after == null) return POSITION_GAP;
  if (before == null) {
    const next = after ?? POSITION_GAP;
    return Math.max(1, next - Math.floor(POSITION_GAP / 2));
  }
  if (after == null) {
    return before + POSITION_GAP;
  }
  if (before >= after) return null;
  const mid = Math.floor((before + after) / 2);
  if (mid <= before || mid >= after) return null;
  return mid;
}

export async function rebalanceStatusColumn(
  tx: Prisma.TransactionClient,
  projectId: string,
  status: TaskStatus,
) {
  const tasks = await tx.task.findMany({
    where: { projectId, status },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });

  for (let i = 0; i < tasks.length; i++) {
    await tx.task.update({
      where: { id: tasks[i].id },
      data: { position: (i + 1) * POSITION_GAP },
    });
  }
}

export async function resolveMovePosition(
  tx: Prisma.TransactionClient,
  projectId: string,
  status: TaskStatus,
  beforeTaskId: string | null | undefined,
  afterTaskId: string | null | undefined,
): Promise<number> {
  const loadPosition = async (taskId: string) => {
    const row = await tx.task.findFirst({
      where: { id: taskId, projectId, status },
      select: { position: true },
    });
    if (!row) {
      throw new Error(`Neighbor task ${taskId} not found in column ${status}`);
    }
    return row.position;
  };

  let beforePos: number | null = null;
  let afterPos: number | null = null;

  if (beforeTaskId) beforePos = await loadPosition(beforeTaskId);
  if (afterTaskId) afterPos = await loadPosition(afterTaskId);

  let next = positionBetween(beforePos, afterPos);
  if (next != null) return next;

  await rebalanceStatusColumn(tx, projectId, status);

  if (beforeTaskId) beforePos = await loadPosition(beforeTaskId);
  if (afterTaskId) afterPos = await loadPosition(afterTaskId);

  next = positionBetween(beforePos, afterPos);
  if (next == null) {
    await rebalanceStatusColumn(tx, projectId, status);
    const count = await tasksCount(tx, projectId, status);
    return (count + 1) * POSITION_GAP;
  }
  return next;
}

async function tasksCount(
  tx: Prisma.TransactionClient,
  projectId: string,
  status: TaskStatus,
) {
  return tx.task.count({ where: { projectId, status } });
}
