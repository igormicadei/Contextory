import {
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rmdir,
  unlink,
} from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";

export async function plainPath(path) {
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (info.isSymbolicLink() || relative(path, await realpath(path)))
    throw new Error(`Refusing linked output path: ${path}`);
  return info;
}

export async function outputDirectory(path) {
  const existing = await plainPath(path);
  if (!existing) {
    await outputDirectory(dirname(path));
    await mkdir(path).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
  }
  if (!(await plainPath(path))?.isDirectory())
    throw new Error(`Expected an output directory: ${path}`);
  return path;
}

export async function pythonCaches(root, files) {
  const modules = new Map();
  for (const file of files.filter((path) => path.endsWith(".py"))) {
    const directory = join(dirname(file), "__pycache__");
    if (!modules.has(directory)) modules.set(directory, new Set());
    modules.get(directory).add(basename(file, ".py"));
  }
  const caches = [];
  for (const [directory, names] of modules) {
    const path = join(root, directory);
    if (!(await plainPath(path))?.isDirectory()) continue;
    for (const file of await readdir(path)) {
      const match = /^(.+)\.(?:cpython|pypy)-\d+(?:\.opt-[12])?\.pyc$/.exec(
        file,
      );
      if (match && names.has(match[1])) caches.push(join(directory, file));
    }
  }
  return caches;
}

export async function removeOutputs(root, files) {
  const directories = new Set([root]);
  const paths = files.map((file) => join(root, file));
  for (const path of paths)
    for (let dir = dirname(path); dir !== root; dir = dirname(dir))
      directories.add(dir);
  for (const dir of directories) {
    if (
      (await plainPath(dir))?.isDirectory() &&
      (await plainPath(join(dir, ".git")))
    )
      throw new Error(`Build output contains a Git checkout: ${dir}`);
  }
  for (const path of paths) {
    if ((await plainPath(path))?.isFile()) await unlink(path);
  }
  for (const dir of [...directories].sort((a, b) => b.length - a.length)) {
    if (!(await plainPath(dir))?.isDirectory()) continue;
    await rmdir(dir).catch((error) => {
      if (!["ENOTEMPTY", "EEXIST", "ENOENT"].includes(error.code)) throw error;
    });
  }
}

export async function withOutputLock(path, run) {
  const lock = await open(path, "wx");
  try {
    await lock.writeFile(`${process.pid}\n`);
    return await run();
  } finally {
    await lock.close();
    await unlink(path);
  }
}
