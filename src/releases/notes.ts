import type { ReleaseGit } from "./git";

export interface ReleaseNotes {
  path: string;
  markdown: string;
  truncated: boolean;
}

const noteLimit = 12_000;

export async function releaseNotes(
  git: ReleaseGit,
  release: { version: string; tag: string; commit: string },
  changelogPath: string,
): Promise<ReleaseNotes | undefined> {
  const read = (path: string) => git.textAt(release.commit, path);
  const pack = (path: string, markdown: string) => ({
    path,
    markdown: markdown.slice(0, noteLimit),
    truncated: markdown.length > noteLimit,
  });
  const notePath = `docs/releases/${release.tag}.md`;
  const authored = await read(notePath);
  if (authored?.trim()) return pack(notePath, authored);

  const changelog = await read(changelogPath);
  if (!changelog) return;
  const headings = [...changelog.matchAll(/^##[ \t]+([^\r\n]+)\r?$/gm)];
  const version = headings.findIndex(([, title]) => {
    const match =
      /^(?:\[v?(\d+\.\d+\.\d+)\]|v?(\d+\.\d+\.\d+))(?=$|[ \t:(–—-])/.exec(
        title,
      );
    return (match?.[1] ?? match?.[2]) === release.version;
  });
  if (version < 0) return;
  const heading = headings[version];
  const markdown = changelog
    .slice(heading.index + heading[0].length, headings[version + 1]?.index)
    .trim();
  if (markdown) return pack(changelogPath, markdown);
}
