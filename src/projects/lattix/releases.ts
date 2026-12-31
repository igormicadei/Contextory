import { z } from "zod";
import { t } from "./i18n";

export function githubRepository(source: string): string | undefined {
  const match =
    /^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([a-z0-9_.-]+)\/([a-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(
      source,
    );
  if (
    match &&
    ![match[1], match[2]].some((part) => part === "." || part === "..")
  )
    return match[1] + "/" + match[2];
}

const assetSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(255)
    .refine(
      (name) => !/[\\/\x00-\x1f]/.test(name) && name !== "." && name !== "..",
    ),
  size: z.number().int().nonnegative(),
  state: z.string(),
});
const releaseSchema = z.object({
  tag_name: z
    .string()
    .min(1)
    .max(255)
    .refine((tag) => tag !== "." && tag !== ".."),
  name: z.string().nullable(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  assets: z.array(z.unknown()),
});
export type ReleaseAsset = Pick<z.infer<typeof assetSchema>, "name" | "size">;
export type Release = {
  tag: string;
  name: string;
  prerelease: boolean;
  assets: ReleaseAsset[];
};
export type ReleaseSelection = "latest" | "list" | { tag: string };

function parseRelease(raw: unknown): Release[] {
  const release = releaseSchema.safeParse(raw).data;
  if (!release || release.draft) return [];
  const assets = release.assets.flatMap((value) => {
    const asset = assetSchema.safeParse(value).data;
    return asset?.state === "uploaded"
      ? [{ name: asset.name, size: asset.size }]
      : [];
  });
  return [
    {
      tag: release.tag_name,
      name: release.name || release.tag_name,
      prerelease: release.prerelease,
      assets,
    },
  ];
}

export class GitHubReleases {
  private token?: string;

  constructor(
    private readonly repository: string,
    private readonly authorize: () => Promise<string | undefined>,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async get(selection: ReleaseSelection): Promise<Release[]> {
    const endpoint =
      selection === "latest"
        ? "/latest"
        : selection === "list"
          ? "?per_page=50"
          : "/tags/" +
            encodeURIComponent(
              releaseSchema.shape.tag_name.parse(selection.tag),
            );
    const url =
      "https://api.github.com/repos/" +
      this.repository +
      "/releases" +
      endpoint;
    const request = () =>
      this.fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(12_000),
        headers: {
          Accept: "application/vnd.github+json",
          ...(this.token ? { Authorization: "Bearer " + this.token } : {}),
        },
      });
    let response = await request();
    if (!this.token && [401, 403, 404].includes(response.status)) {
      this.token = await this.authorize();
      if (this.token) response = await request();
    }
    if (response.status === 404) return [];
    if (!response.ok)
      throw new Error(
        t("GitHub could not load releases (HTTP {0}).", response.status),
      );
    const data: unknown = await response.json();
    return selection === "list" && Array.isArray(data)
      ? data.flatMap(parseRelease)
      : parseRelease(data);
  }

  downloadUrl(release: Release, asset: ReleaseAsset): string {
    return (
      "https://github.com/" +
      this.repository +
      "/releases/download/" +
      encodeURIComponent(release.tag) +
      "/" +
      encodeURIComponent(asset.name)
    );
  }
}
