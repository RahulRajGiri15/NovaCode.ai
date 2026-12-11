// A static check of the project, run without a browser.
// It catches the mistakes app generators make most often: code that does not
// parse, imports of files that do not exist, packages that are not installed,
// default/named import mix-ups and icon names that do not exist.

import { parse } from "@babel/parser";

const CODE_EXTENSIONS = [".js", ".jsx", ".ts", ".tsx"];
const RESOLVE_SUFFIXES = ["", ".js", ".jsx", ".ts", ".tsx", ".json", ".css", "/index.js", "/index.jsx"];
// Files the Sandpack React template supplies even when the project has none.
const TEMPLATE_FILES = new Set(["/index.js", "/styles.css", "/package.json", "/public/index.html"]);
const ALWAYS_INSTALLED = ["react", "react-dom"];
const MAX_PROBLEMS = 20;

function isCode(path) {
  return CODE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function resolveRelative(fromPath, specifier, has) {
  const base = specifier.startsWith("/")
    ? []
    : fromPath.split("/").slice(0, -1).filter(Boolean);
  for (const part of specifier.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") base.pop();
    else base.push(part);
  }
  const target = "/" + base.join("/");
  for (const suffix of RESOLVE_SUFFIXES) {
    if (has(target + suffix)) return target + suffix;
  }
  return null;
}

function nameOf(node) {
  return node?.type === "StringLiteral" ? node.value : node?.name;
}

function patternNames(node, out) {
  if (!node) return;
  if (node.type === "Identifier") out.push(node.name);
  else if (node.type === "ObjectPattern") {
    for (const prop of node.properties) patternNames(prop.value ?? prop.argument, out);
  } else if (node.type === "ArrayPattern") {
    for (const el of node.elements) patternNames(el, out);
  } else if (node.type === "AssignmentPattern") patternNames(node.left, out);
  else if (node.type === "RestElement") patternNames(node.argument, out);
}

// Reads one file's imports and exports from its top-level statements.
function analyse(path, code) {
  const info = {
    imports: [],
    exports: new Set(),
    hasDefault: false,
    exportsEverything: false,
    usesCommonJs: /\bmodule\.exports\b|\bexports\.\w+\s*=/.test(code),
    syntaxErrors: [],
  };
  const typed = path.endsWith(".ts") || path.endsWith(".tsx");
  let ast;
  try {
    ast = parse(code, {
      sourceType: "module",
      errorRecovery: true,
      plugins: typed ? ["typescript", "jsx"] : ["jsx"],
    });
  } catch (error) {
    info.syntaxErrors.push({ line: error.loc?.line, message: cleanMessage(error.message) });
    return info;
  }
  for (const error of ast.errors || []) {
    info.syntaxErrors.push({ line: error.loc?.line, message: cleanMessage(error.message) });
  }

  for (const node of ast.program.body) {
    if (node.type === "ImportDeclaration") {
      if (node.importKind === "type") continue;
      const entry = { source: node.source.value, line: node.loc?.start.line, default: false, names: [] };
      for (const spec of node.specifiers) {
        if (spec.type === "ImportDefaultSpecifier") entry.default = true;
        else if (spec.type === "ImportSpecifier") {
          const imported = nameOf(spec.imported);
          if (imported === "default") entry.default = true;
          else entry.names.push(imported);
        }
      }
      info.imports.push(entry);
    } else if (node.type === "ExportDefaultDeclaration") {
      info.hasDefault = true;
    } else if (node.type === "ExportAllDeclaration") {
      info.exportsEverything = true;
      info.imports.push({ source: node.source.value, line: node.loc?.start.line, default: false, names: [] });
    } else if (node.type === "ExportNamedDeclaration") {
      if (node.source) {
        info.imports.push({ source: node.source.value, line: node.loc?.start.line, default: false, names: [] });
      }
      for (const spec of node.specifiers || []) {
        const exported = nameOf(spec.exported);
        if (exported === "default") info.hasDefault = true;
        else info.exports.add(exported);
      }
      const decl = node.declaration;
      if (decl?.id?.name) info.exports.add(decl.id.name);
      if (decl?.type === "VariableDeclaration") {
        const names = [];
        for (const d of decl.declarations) patternNames(d.id, names);
        names.forEach((n) => info.exports.add(n));
      }
    }
  }
  return info;
}

function cleanMessage(message) {
  return String(message || "Syntax error").replace(/\s*\(\d+:\d+\)\s*$/, "");
}

/**
 * @param files        { "/App.js": { code } } or { "/App.js": "code" }
 * @param options.packages      names of the packages installed in the sandbox
 * @param options.knownExports  { "lucide-react": Set<string> } to validate named imports
 * @returns { ok, problems: [{ file, line, message }] }
 */
export function checkProject(files, options = {}) {
  const installed = new Set([...ALWAYS_INSTALLED, ...(options.packages || [])]);
  const knownExports = options.knownExports || {};
  const sources = new Map();
  for (const [path, value] of Object.entries(files || {})) {
    sources.set(path, typeof value === "string" ? value : String(value?.code ?? ""));
  }
  const has = (path) => sources.has(path) || TEMPLATE_FILES.has(path);
  const problems = [];
  const add = (file, line, message) => problems.push({ file, line: line ?? null, message });

  const infos = new Map();
  for (const [path, code] of sources) {
    if (path.endsWith(".json")) {
      try {
        JSON.parse(code);
      } catch (error) {
        add(path, null, `This is not valid JSON: ${error.message}`);
      }
      continue;
    }
    if (!isCode(path)) continue;
    const info = analyse(path, code);
    infos.set(path, info);
    for (const error of info.syntaxErrors) add(path, error.line, `Syntax error: ${error.message}`);
  }

  for (const [path, info] of infos) {
    for (const entry of info.imports) {
      const source = entry.source;
      if (source.startsWith(".") || source.startsWith("/")) {
        const target = resolveRelative(path, source, has);
        if (!target) {
          add(path, entry.line, `Imports "${source}", but that file does not exist. Create it or fix the path.`);
          continue;
        }
        const targetInfo = infos.get(target);
        if (!targetInfo || targetInfo.usesCommonJs || targetInfo.syntaxErrors.length) continue;
        if (entry.default && !targetInfo.hasDefault) {
          add(path, entry.line, `Uses a default import from "${source}", but ${target} has no default export.`);
        }
        if (!targetInfo.exportsEverything) {
          for (const name of entry.names) {
            if (!targetInfo.exports.has(name)) {
              const hint = targetInfo.hasDefault ? " It has a default export, so import it without braces." : "";
              add(path, entry.line, `Imports { ${name} } from "${source}", but ${target} does not export "${name}".${hint}`);
            }
          }
        }
        continue;
      }
      const pkg = packageName(source);
      if (!installed.has(pkg)) {
        add(
          path,
          entry.line,
          `Imports "${source}", which is not installed and cannot be added. Installed packages: ${[...installed].join(", ")}.`
        );
        continue;
      }
      const known = knownExports[source];
      if (known) {
        for (const name of entry.names) {
          if (!known.has(name)) {
            add(path, entry.line, `"${name}" does not exist in "${source}". Use a name that exists, or remove it.`);
          }
        }
      }
    }
  }

  const app = infos.get("/App.js");
  if (!app) {
    add("/App.js", null, "The app needs a /App.js file with a default export. It is the entry point.");
  } else if (!app.hasDefault && !app.usesCommonJs && !app.syntaxErrors.length) {
    add("/App.js", null, "/App.js must have a default export (the root component).");
  }

  return { ok: problems.length === 0, problems: problems.slice(0, MAX_PROBLEMS), total: problems.length };
}

export function formatProblems(result) {
  if (result.ok) return "No problems found.";
  const lines = result.problems.map(
    (p) => `- ${p.file}${p.line ? ` (line ${p.line})` : ""}: ${p.message}`
  );
  const more = result.total > result.problems.length ? `\n(and ${result.total - result.problems.length} more)` : "";
  return `${result.total} problem${result.total === 1 ? "" : "s"} found:\n${lines.join("\n")}${more}`;
}
