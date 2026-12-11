export const supportedProjectDocumentationSchemaVersions = [1, 2] as const;

export type ProjectDocumentationSchemaVersion =
  (typeof supportedProjectDocumentationSchemaVersions)[number];

export function isProjectDocumentationSchemaVersion(
  value: unknown,
): value is ProjectDocumentationSchemaVersion {
  return supportedProjectDocumentationSchemaVersions.some(
    (version) => version === value,
  );
}
