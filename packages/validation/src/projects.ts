import { z } from "zod";
import { optionalSlugSchema } from "./tenancy";

export const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Project name is required.")
  .min(2, "Name must be at least 2 characters.")
  .max(80, "Name must be 80 characters or fewer.");

export const taskTitleSchema = z
  .string()
  .trim()
  .min(1, "Task title is required.")
  .max(200, "Title must be 200 characters or fewer.");

export const taskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE"]);

export const taskPrioritySchema = z.enum([
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);

const descriptionSchema = z
  .string()
  .trim()
  .max(4000, "Description must be 4000 characters or fewer.")
  .optional()
  .nullable();

export const createProjectSchema = z.object({
  name: projectNameSchema,
  slug: optionalSlugSchema,
  description: descriptionSchema,
  memberUserIds: z.array(z.string().min(1)).max(50).optional(),
});

export const updateProjectSchema = z
  .object({
    name: projectNameSchema.optional(),
    slug: optionalSlugSchema,
    description: descriptionSchema,
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.slug !== undefined ||
      data.description !== undefined,
    { message: "At least one field is required." },
  );

export const createTaskSchema = z.object({
  title: taskTitleSchema,
  description: descriptionSchema,
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  dueAt: z.coerce.date().optional().nullable(),
  assigneeUserIds: z.array(z.string().min(1)).max(50).optional(),
});

export const updateTaskSchema = z
  .object({
    title: taskTitleSchema.optional(),
    description: descriptionSchema,
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueAt: z.coerce.date().optional().nullable(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.priority !== undefined ||
      data.dueAt !== undefined,
    { message: "At least one field is required." },
  );

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const moveTaskSchema = z.object({
  taskId: z.string().min(1),
  status: taskStatusSchema,
  beforeTaskId: z.string().min(1).optional().nullable(),
  afterTaskId: z.string().min(1).optional().nullable(),
});

export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
