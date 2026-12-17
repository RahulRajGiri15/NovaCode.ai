// The project's files, held in memory while the agent works.
// Shape in and out matches Sandpack: { "/App.js": { code: "..." } }.

export class ToolError extends Error {}

export const MAX_FILE_CHARS = 60_000;
export const MAX_FILES = 80;

// Files the sandbox needs as they are (Tailwind is loaded from index.html,
// and packages are fixed by the host app, not by the project).
export const PROTECTED_PATHS = new Set(["/public/index.html", "/package.json"]);

export function normalizePath(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new ToolError('A file path is required, for example "/components/Header.js".');
  }
  let path = input.trim().replace(/\\/g, "/");
  if (path.startsWith("./")) path = path.slice(1);
  if (!path.startsWith("/")) path = "/" + path;
  path = path.replace(/\/{2,}/g, "/");
  if (path.endsWith("/")) throw new ToolError(`"${input}" is a folder, not a file.`);
  if (path.split("/").includes("..")) throw new ToolError('Paths may not contain "..".');
  if (path.length > 200 || !/^[\w\-./@ ()[\]]+$/.test(path)) {
    throw new ToolError(`"${input}" is not a valid file path.`);
  }
  return path;
}

function countLines(text) {
  return text === "" ? 0 : text.split("\n").length;
}

export function createVfs(initial = {}) {
  const files = new Map();
  // Stored files whose names the agent cannot use. The agent does not see
  // them, but they are handed back unchanged, so saving the result keeps them.
  const untouched = new Map();
  for (const [rawPath, value] of Object.entries(initial || {})) {
    const code = typeof value === "string" ? value : String(value?.code ?? "");
    try {
      files.set(normalizePath(rawPath), code);
    } catch {
      if (rawPath !== "__proto__") untouched.set(rawPath, code);
    }
  }

  let version = 0;
  const changed = new Set();
  const deleted = new Set();

  function mustExist(path) {
    if (!files.has(path)) {
      const names = [...files.keys()].sort().join(", ") || "(none)";
      throw new ToolError(`${path} does not exist. Files in the project: ${names}`);
    }
  }

  function guardWrite(path) {
    if (PROTECTED_PATHS.has(path)) {
      throw new ToolError(`${path} is managed by the sandbox and cannot be changed.`);
    }
  }

  return {
    get version() {
      return version;
    },
    has: (rawPath) => files.has(normalizePath(rawPath)),
    paths: () => [...files.keys()].sort(),
    list: () =>
      [...files.keys()].sort().map((path) => ({ path, lines: countLines(files.get(path)) })),

    read(rawPath) {
      const path = normalizePath(rawPath);
      mustExist(path);
      return files.get(path);
    },

    write(rawPath, content) {
      const path = normalizePath(rawPath);
      guardWrite(path);
      if (typeof content !== "string") throw new ToolError("content must be text.");
      if (content.length > MAX_FILE_CHARS) {
        throw new ToolError(`${path} is too large. Split it into smaller files.`);
      }
      const created = !files.has(path);
      if (created && files.size + untouched.size >= MAX_FILES) {
        throw new ToolError(`The project already has ${MAX_FILES} files, which is the limit.`);
      }
      files.set(path, content);
      changed.add(path);
      deleted.delete(path);
      version += 1;
      return { path, created, lines: countLines(content) };
    },

    edit(rawPath, oldText, newText) {
      const path = normalizePath(rawPath);
      guardWrite(path);
      mustExist(path);
      if (typeof oldText !== "string" || oldText === "") {
        throw new ToolError("old_text is required and may not be empty.");
      }
      if (typeof newText !== "string") throw new ToolError("new_text must be text.");
      if (oldText === newText) throw new ToolError("old_text and new_text are the same.");
      const current = files.get(path);
      const count = current.split(oldText).length - 1;
      if (count === 0) {
        throw new ToolError(
          `old_text was not found in ${path}. Read the file again and copy the exact text, including spaces and line breaks.`
        );
      }
      if (count > 1) {
        throw new ToolError(
          `old_text appears ${count} times in ${path}. Include more of the surrounding lines so it matches only one place.`
        );
      }
      const next = current.replace(oldText, () => newText);
      if (next.length > MAX_FILE_CHARS) {
        throw new ToolError(`${path} would become too large. Split it into smaller files.`);
      }
      files.set(path, next);
      changed.add(path);
      version += 1;
      return { path, lines: countLines(next) };
    },

    remove(rawPath) {
      const path = normalizePath(rawPath);
      guardWrite(path);
      mustExist(path);
      files.delete(path);
      changed.delete(path);
      deleted.add(path);
      version += 1;
      return { path };
    },

    changedPaths: () => [...changed].sort(),
    deletedPaths: () => [...deleted].sort(),
    toObject() {
      const out = {};
      for (const [path, code] of untouched) out[path] = { code };
      for (const path of [...files.keys()].sort()) out[path] = { code: files.get(path) };
      return out;
    },
  };
}
