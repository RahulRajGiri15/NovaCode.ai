// The tools the model may call, and the code that runs each one.

import { ToolError } from "./vfs.mjs";
import { checkProject, formatProblems } from "./check.mjs";

// Room for a whole file at its largest, so the model never edits one blind.
const MAX_RESULT_CHARS = 70_000;

const pathParam = { type: "string", description: 'File path from the project root, e.g. "/components/Header.js".' };

export const TOOL_SPECS = [
  {
    name: "list_files",
    description: "List every file in the project with its line count.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "read_file",
    description: "Read the full content of one file. Always read a file before you edit it.",
    parameters: { type: "object", properties: { path: pathParam }, required: ["path"] },
  },
  {
    name: "write_file",
    description:
      "Create a new file, or replace the whole content of an existing file. For a small change to an existing file, use edit_file instead.",
    parameters: {
      type: "object",
      properties: {
        path: pathParam,
        content: { type: "string", description: "The complete new content of the file." },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "edit_file",
    description:
      "Replace one exact piece of text in an existing file. old_text must match the file character for character and appear only once.",
    parameters: {
      type: "object",
      properties: {
        path: pathParam,
        old_text: { type: "string", description: "The exact text to replace, copied from the file." },
        new_text: { type: "string", description: "The text to put in its place." },
      },
      required: ["path", "old_text", "new_text"],
    },
  },
  {
    name: "delete_file",
    description: "Delete a file that is no longer needed.",
    parameters: { type: "object", properties: { path: pathParam }, required: ["path"] },
  },
  {
    name: "check_project",
    description:
      "Check the whole project for syntax errors, imports of missing files, packages that are not installed, import/export mix-ups and icon names that do not exist. Run it after your changes and fix everything it reports.",
    parameters: { type: "object", properties: {} },
  },
];

const TOOL_NAMES = TOOL_SPECS.map((t) => t.name);

/**
 * Runs one tool call. Never throws: a failure comes back as an error result
 * the model can read and recover from.
 * @returns { content, isError, event } where event is what the screen shows.
 */
export function executeTool(call, ctx) {
  const { vfs } = ctx;
  const args = call.args && typeof call.args === "object" ? call.args : {};
  const event = { type: "tool", name: call.name, path: typeof args.path === "string" ? args.path : null, ok: true };

  try {
    if (call.argsError) {
      throw new ToolError(`The arguments for ${call.name} were not valid JSON (${call.argsError}). Call the tool again with valid JSON.`);
    }
    let content;
    switch (call.name) {
      case "list_files": {
        const list = vfs.list();
        content = list.length
          ? list.map((f) => `${f.path} (${f.lines} lines)`).join("\n")
          : "The project has no files yet.";
        break;
      }
      case "read_file": {
        content = vfs.read(args.path);
        if (content === "") content = "(this file is empty)";
        break;
      }
      case "write_file": {
        const result = vfs.write(args.path, args.content);
        event.path = result.path;
        event.created = result.created;
        content = `${result.created ? "Created" : "Replaced"} ${result.path} (${result.lines} lines).`;
        break;
      }
      case "edit_file": {
        const result = vfs.edit(args.path, args.old_text, args.new_text);
        event.path = result.path;
        content = `Edited ${result.path} (now ${result.lines} lines).`;
        break;
      }
      case "delete_file": {
        const result = vfs.remove(args.path);
        event.path = result.path;
        content = `Deleted ${result.path}.`;
        break;
      }
      case "check_project": {
        const result = checkProject(vfs.toObject(), ctx.checkOptions);
        ctx.onCheck?.(result);
        event.problems = result.total;
        content = formatProblems(result);
        break;
      }
      default:
        throw new ToolError(`There is no tool called "${call.name}". Available tools: ${TOOL_NAMES.join(", ")}.`);
    }
    if (content.length > MAX_RESULT_CHARS) {
      content = content.slice(0, MAX_RESULT_CHARS) + "\n… (cut off: the file is very long)";
    }
    return { content, isError: false, event };
  } catch (error) {
    if (!(error instanceof ToolError)) throw error;
    event.ok = false;
    event.error = error.message;
    return { content: `Error: ${error.message}`, isError: true, event };
  }
}
