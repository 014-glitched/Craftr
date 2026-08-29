"use client";

import { useMutation } from "@apollo/client/react";
import { FormEvent, useState } from "react";
import { CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { AuthField } from "@/features/auth/components/auth-field";
import {
  CREATE_PROJECT,
  WORKSPACE_PROJECTS,
  type ProjectRow,
} from "@/features/projects/graphql/operations";
import { apolloErrorMessage } from "@/lib/apollo-errors";
import {
  createProjectSchema,
  safeParseFields,
  slugifyName,
} from "@/lib/tenancy-validation";

export function CreateProjectForm({
  workspaceId,
  onCreated,
}: {
  workspaceId: string;
  onCreated?: (project: ProjectRow) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    slug?: string;
    description?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [createProject, { loading }] = useMutation<{
    createProject: ProjectRow;
  }>(CREATE_PROJECT);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = safeParseFields<"name" | "slug" | "description">(
      createProjectSchema,
      {
        name,
        slug: slug.trim() || undefined,
        description: description.trim() || undefined,
      },
    );
    if (!parsed.success) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});

    try {
      const result = await createProject({
        variables: {
          input: {
            workspaceId,
            name: parsed.data.name,
            slug: parsed.data.slug || undefined,
            description: parsed.data.description || undefined,
          },
        },
        refetchQueries: [
          {
            query: WORKSPACE_PROJECTS,
            variables: { workspaceId, includeArchived: false },
          },
        ],
      });

      if (result.error) {
        setFormError(
          apolloErrorMessage(result.error, "Unable to create project."),
        );
        return;
      }

      const project = result.data?.createProject;
      if (!project) {
        setFormError("Unable to create project.");
        return;
      }

      setName("");
      setSlug("");
      setDescription("");
      setSlugTouched(false);
      onCreated?.(project);
    } catch (error) {
      setFormError(
        apolloErrorMessage(error, "Unable to create project."),
      );
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <AuthField
        id="project-name"
        label="Project name"
        name="projectName"
        value={name}
        onChange={(ev) => {
          const v = ev.target.value;
          setName(v);
          if (!slugTouched) setSlug(slugifyName(v));
        }}
        error={errors.name}
        autoComplete="off"
      />
      <AuthField
        id="project-slug"
        label="Slug"
        name="projectSlug"
        value={slug}
        onChange={(ev) => {
          setSlugTouched(true);
          setSlug(ev.target.value);
        }}
        error={errors.slug}
        hint="URL-safe id inside this workspace"
        autoComplete="off"
      />
      <div className="space-y-1.5">
        <label
          htmlFor="projectDescription"
          className="block text-sm font-medium text-ink"
        >
          Description
        </label>
        <textarea
          id="projectDescription"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-[10px] border border-line-strong bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-brand"
        />
        {errors.description ? (
          <p className="text-xs text-red-600">{errors.description}</p>
        ) : null}
      </div>

      {formError ? (
        <p className="flex items-start gap-2 text-sm text-red-700">
          <WarningCircle weight="bold" className="mt-0.5 size-4 shrink-0" />
          {formError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-[transform,opacity] enabled:hover:opacity-90 enabled:active:scale-[0.98] disabled:opacity-60"
      >
        {loading ? (
          <CircleNotch weight="bold" className="size-4 animate-spin" />
        ) : null}
        Create project
      </button>
    </form>
  );
}
