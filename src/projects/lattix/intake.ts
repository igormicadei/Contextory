import path from "node:path";
import {
  errorMessage,
  initialMetadata,
  projectRepository,
  projectRoot,
  readMetadata,
} from "./host";
import { metadataSchema } from "./model";
import type { Metadata, Project, Summary, Target } from "./model";
import type {
  IntakeFields,
  IntakePreview,
  ProjectDraft,
} from "./intake-contract";
import { locale, locales, t } from "./i18n";
import type { Bilingual } from "./i18n";
import { projectVersion } from "./project-facts";

export async function inspectIntake(
  target: Target,
  projects: Project[],
  fallback?: Metadata,
): Promise<IntakePreview & { manifest?: Metadata }> {
  const existing = projects.find((item) =>
    item.targets.some((location) => location.key === target.key),
  );
  if (existing)
    return {
      target,
      metadata: existing.metadata,
      origin: "suggested",
      alreadyAdded: true,
    };
  const suggested = () => fallback ?? initialMetadata(target);
  if (target.kind === "workspace") {
    return {
      target,
      metadata: await suggested(),
      origin: "suggested",
      alreadyAdded: false,
    };
  }
  const root = await projectRoot(target).catch(() => undefined);
  if (!root)
    return {
      target,
      metadata: await suggested(),
      origin: "suggested",
      alreadyAdded: false,
      issue: t("The selected location changed or is no longer accessible."),
    };
  try {
    const manifest = await readMetadata(root);
    const metadata = manifest ?? (await suggested());
    const [repository, observedVersion] = await Promise.all([
      metadata.repository ? undefined : projectRepository(root),
      projectVersion(root),
    ]);
    return {
      target,
      manifest,
      metadata: repository?.matchesFolder
        ? { ...metadata, repository: { url: repository.url } }
        : metadata,
      origin: manifest ? "manifest" : "suggested",
      repositorySuggestion: repository?.url,
      observedVersion,
      alreadyAdded: false,
      canDraft: true,
    };
  } catch (error) {
    return {
      target,
      metadata: await suggested(),
      origin: "suggested",
      alreadyAdded: false,
      issue: t(
        "The existing Lattix metadata could not be loaded. {0}",
        errorMessage(error),
      ),
    };
  }
}

export function intakeMetadata(base: Metadata, fields: IntakeFields): Metadata {
  let details: unknown;
  try {
    details = fields.details.trim() ? JSON.parse(fields.details) : {};
  } catch {
    throw new Error(t("Custom metadata must be valid JSON."));
  }
  if (!details || typeof details !== "object" || Array.isArray(details))
    throw new Error(t("Custom metadata must be a JSON object."));
  const title = fields.title.trim();
  const titlePt = fields.titlePt.trim();
  const description = fields.description.trim();
  const descriptionPt = fields.descriptionPt.trim();
  const { slug, tags, repository } = fields;
  const extras = { ...details } as Record<string, unknown>;
  for (const key of [
    "schemaVersion",
    "projectId",
    "title",
    "slug",
    "description",
    "translations",
    "tags",
    "repository",
  ])
    delete extras[key];
  return metadataSchema.parse({
    ...extras,
    schemaVersion: base.schemaVersion,
    projectId: base.projectId,
    title: title || titlePt,
    slug,
    description: description || descriptionPt,
    translations: {
      en:
        title || description
          ? { title: title || undefined, description: description || undefined }
          : undefined,
      "pt-BR":
        titlePt || descriptionPt
          ? {
              title: titlePt || undefined,
              description: descriptionPt || undefined,
            }
          : undefined,
    },
    tags: tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    repository: repository.trim() ? { url: repository.trim() } : undefined,
  });
}

export function requireBilingualMetadata(metadata: Metadata): Metadata {
  for (const language of locales) {
    if (
      !metadata.translations?.[language]?.title ||
      !metadata.translations[language]?.description
    ) {
      throw new Error(
        t(
          "Agent metadata must include a title and description in English and Brazilian Portuguese.",
        ),
      );
    }
  }
  return {
    ...metadata,
    title: metadata.translations!.en!.title!,
    description: metadata.translations!.en!.description!,
  };
}

export function validateProjectDraft(
  result: Record<string, unknown>,
  base: Metadata,
): ProjectDraft {
  const draft = requireBilingualMetadata(metadataSchema.parse(result.metadata));
  const summary = result.summary as Partial<Bilingual<unknown>> | undefined;
  const english = summary?.en;
  const portuguese = summary?.["pt-BR"];
  if (
    typeof english !== "string" ||
    typeof portuguese !== "string" ||
    [english, portuguese].some(
      (text) => !text.trim() || text.trim().length > 5000,
    )
  ) {
    throw new Error(
      t(
        "The draft must include a summary in English and Brazilian Portuguese.",
      ),
    );
  }
  const evidence = Array.isArray(result.evidence)
    ? result.evidence
        .filter((item): item is string => typeof item === "string")
        .slice(0, 20)
        .map((item) => item.slice(0, 400))
    : [];
  return {
    metadata: {
      ...base,
      ...draft,
      projectId: base.projectId,
      repository: base.repository ?? draft.repository,
    },
    summary: { en: english.trim(), "pt-BR": portuguese.trim() },
    evidence,
  };
}

export function fillImportMetadata(
  preview: IntakePreview,
  draft: ProjectDraft,
): { metadata: Metadata; summary: Summary } {
  const base = preview.metadata;
  const supplied = Object.fromEntries(
    Object.entries(base).filter(([, value]) => value !== undefined),
  );
  const title =
    preview.origin === "manifest" ||
    base.title !== path.basename(preview.target.label)
      ? base.title
      : undefined;
  const legacy = (
    field: "title" | "description",
    language: (typeof locales)[number],
  ) =>
    language === locale() &&
    !locales.some((key) => base.translations?.[key]?.[field]);
  const translated = (language: (typeof locales)[number]) => {
    const existing = base.translations?.[language];
    const proposed = draft.metadata.translations![language]!;
    return {
      title:
        existing?.title ||
        (legacy("title", language) ? title : undefined) ||
        proposed.title,
      description:
        existing?.description ||
        (legacy("description", language) ? base.description : undefined) ||
        proposed.description,
    };
  };
  const en = translated("en");
  return {
    metadata: {
      ...draft.metadata,
      ...supplied,
      projectId: base.projectId,
      title: title || en.title!,
      description: base.description || en.description!,
      version:
        base.version ??
        (preview.observedVersion ? undefined : draft.metadata.version),
      translations: { en, "pt-BR": translated("pt-BR") },
    },
    summary: {
      text: draft.summary.en,
      translations: draft.summary,
      sources: draft.evidence,
      generatedAt: new Date().toISOString(),
    },
  };
}
