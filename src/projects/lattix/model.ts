import { z } from "zod";
import type { Localized } from "./i18n";
import type { GroupColor } from "./group-colors";
import type { CollectionLayout } from "./collection";

export const metadataPath = ".lattix/project.json";
const text = z.string().trim().min(1).max(2048);
export const slugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100)
  .refine(
    (value) => !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(value),
    "Choose a non-reserved folder name.",
  );
export const localPath = z
  .string()
  .min(1)
  .max(512)
  .refine(
    (value) =>
      value
        .split("/")
        .every(
          (part) =>
            part &&
            part !== "." &&
            part !== ".." &&
            !/[:\\\x00-\x1f]/.test(part),
        ),
    "Use a project-relative path with forward slashes.",
  );
export const httpsUrl = z
  .string()
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use an HTTPS URL without credentials.");
export const gitUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/^git@[a-z0-9.-]+:[a-z0-9_.\/-]+$/i.test(value)) return true;
    try {
      const url = new URL(value);
      return (
        ["https:", "ssh:", "file:"].includes(url.protocol) &&
        !url.password &&
        (!url.username || (url.protocol === "ssh:" && url.username === "git"))
      );
    } catch {
      return false;
    }
  }, "Use an HTTPS, Git SSH, or file URL.");
const refValue = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/)
  .max(180)
  .refine(
    (value) =>
      !value.includes("..") && !value.endsWith("/") && !value.endsWith(".lock"),
    "Use a valid Git reference.",
  );
export const gitRef = z
  .object({ kind: z.enum(["branch", "tag", "commit"]), value: refValue })
  .refine(
    (ref) =>
      ref.kind !== "commit" ||
      /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(ref.value),
    "Supply the full commit ID.",
  );
export const sourceSchema = z.discriminatedUnion("manager", [
  z.object({
    manager: z.literal("npm"),
    name: z
      .string()
      .regex(/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/)
      .max(214),
    registry: httpsUrl.optional(),
  }),
  z.object({
    manager: z.literal("pip"),
    name: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .max(214),
    index: httpsUrl.optional(),
  }),
  z.object({ manager: z.literal("git"), url: gitUrl, ref: gitRef.optional() }),
]);
export const versionValue = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[\da-zA-Z][\da-zA-Z+._!-]*$/);
export const projectIconSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("material"),
    name: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9_]+$/),
  }),
  z.object({
    type: z.literal("svg"),
    markup: z
      .string()
      .trim()
      .min(1)
      .max(8192)
      .refine(
        (value) => /^<svg\b[\s\S]*<\/svg\s*>$/i.test(value),
        "Supply inline SVG markup.",
      ),
  }),
]);
const descriptionText = z.string().trim().max(12000);
const translatedMetadata = z.object({
  title: text.optional(),
  description: descriptionText.optional(),
});
const doc = z
  .object({
    label: text,
    format: z.enum(["markdown", "text"]),
    locale: z.string().min(2).max(30).optional(),
    path: localPath.optional(),
    url: httpsUrl.optional(),
  })
  .refine(
    (entry) => Boolean(entry.path) !== Boolean(entry.url),
    "Supply exactly one path or URL.",
  );
const link = z.object({
  label: text,
  url: httpsUrl,
  locale: z.string().min(2).max(30).optional(),
});
export const localPackageSchema = z.object({
  manager: z.string().trim().min(1).max(80),
  language: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(1).max(214),
  path: z.union([z.literal("."), localPath]),
  version: versionValue.optional(),
  artifact: localPath.optional(),
  instructions: z.string().trim().min(1).max(4000).optional(),
});
export const metadataSchema = z
  .looseObject({
    schemaVersion: z.literal(1),
    projectId: z.uuid().optional(),
    slug: slugSchema,
    title: text,
    description: descriptionText,
    translations: z
      .object({
        en: translatedMetadata.optional(),
        "pt-BR": translatedMetadata.optional(),
      })
      .optional(),
    version: versionValue.optional(),
    icon: projectIconSchema.optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
    repository: z.object({ url: gitUrl }),
    documentation: z.array(doc).max(30).optional(),
    links: z.array(link).max(30).optional(),
    install: z.array(sourceSchema).max(30).optional(),
    localPackages: z.array(localPackageSchema).max(30).optional(),
    extension: z
      .object({
        vsix: z
          .array(localPath.refine((path) => /\.vsix$/i.test(path)))
          .max(50),
      })
      .optional(),
    changelog: z.union([httpsUrl, localPath]).optional(),
  })
  .partial({ repository: true });

export type Metadata = z.infer<typeof metadataSchema>;
export type ProjectIcon = z.infer<typeof projectIconSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type GitRef = z.infer<typeof gitRef>;
export type Target = {
  id: string;
  kind: "folder" | "workspace";
  uri: string;
  key: string;
  label: string;
};
export type Summary = {
  text: string;
  translations?: Localized<string>;
  sources: string[];
  generatedAt: string;
};
export type Project = {
  id: string;
  metadata: Metadata;
  targets: Target[];
  defaultTarget?: string;
  metadataTarget?: string;
  summary?: Summary;
};
export function projectMetadataTarget(project: Project): Target | undefined {
  return (
    project.targets.find(
      (item) => item.kind === "folder" && item.id === project.metadataTarget,
    ) ?? project.targets.find((item) => item.kind === "folder")
  );
}
export type Group = {
  id: string;
  name: string;
  parent?: string;
  color?: GroupColor;
};
export type Placement = { projectId: string; groupId: string };
export type Candidate = { target: Target; marker: string };
export type ChangeEvidence = { label: string; url?: string; excerpt?: string };
export type VersionState = "current" | "available" | "unknown" | "failed";
export type Dependency = {
  id: string;
  providerId: string;
  consumerId?: string;
  root: string;
  resource: string;
  source: Source;
  interpreter?: string;
  destination?: string;
  declared?: string;
  locked?: string;
  installed?: string;
  previous?: string;
  available?: string;
  requiresRangeChange?: boolean;
  status: VersionState;
  operations: {
    at: string;
    from?: string;
    to?: string;
    requested?: string;
    result: "running" | "succeeded" | "failed";
    error?: string;
  }[];
  checkedAt?: string;
  changes: ChangeEvidence[];
};
export type CatalogData = {
  version: 1;
  projects: Project[];
  groups: Group[];
  placements: Placement[];
  dependencies: Dependency[];
  layout?: CollectionLayout;
  discovery: { folder?: string; ignored: string[]; seen: string[] };
  creations?: { root: string; metadata: Metadata }[];
};

export function slugify(value: string): string {
  const name = value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/, "");
  return name && slugSchema.safeParse(name).success ? name : "project";
}

export function projectById(data: CatalogData, id: string): Project {
  const project = data.projects.find((candidate) => candidate.id === id);
  if (!project) throw new Error("This project is no longer in the collection.");
  return project;
}

export function cleanTags(tags: string[]): string[] {
  return [
    ...new Map(
      tags
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => [tag.toLowerCase(), tag]),
    ).values(),
  ];
}
