// The agent loop.
//
// One round is: ask the model what to do -> run the tools it asked for ->
// give it the results -> ask again. The loop ends when the model answers
// without asking for a tool, and the project passes the automatic check.

import { createVfs } from "./vfs.mjs";
import { TOOL_SPECS, executeTool } from "./tools.mjs";
import { checkProject, formatProblems } from "./check.mjs";
import { buildSystemPrompt, describeFiles } from "./prompt.mjs";

const HISTORY_LIMIT = 20;
// A model can ask for many tools in one reply. More than this are answered
// with an error instead of being run, so one reply cannot stall the server.
export const MAX_TOOL_CALLS_PER_REPLY = 16;

// Turns the chat the app stores ({ role: "user" | "ai" | "preview", content })
// into the neutral conversation every model connection understands.
function toConversation(messages, vfs) {
  const convo = [];
  for (const message of (messages || []).slice(-HISTORY_LIMIT)) {
    const text = String(message?.content ?? "").trim();
    if (!text) continue;
    const role =
      message.role === "ai" || message.role === "assistant"
        ? "assistant"
        : message.role === "user" || message.role === "preview"
          ? "user"
          : null;
    if (!role) continue;
    const last = convo[convo.length - 1];
    if (last && last.role === role) last.text += "\n\n" + text;
    else if (role === "assistant") convo.push({ role, text, toolCalls: [] });
    else convo.push({ role, text });
  }
  while (convo.length && convo[0].role !== "user") convo.shift();
  const last = convo[convo.length - 1];
  if (!last || last.role !== "user") {
    throw new Error("The conversation must end with a message from the user.");
  }
  last.text += "\n\n" + describeFiles(vfs);
  return convo;
}

/**
 * @param provider   a model connection: { generate({ system, messages, tools, signal }) }
 * @param files      the project's files, Sandpack shape
 * @param messages   the chat so far; the last one is the user's request
 * @param deadline   a clock time (ms) after which no new step is started
 * @param onEvent    called with progress events for the screen
 * @returns { text, files, changed, deleted, steps, usage, stopReason, problems }
 */
export async function runAgent({
  provider,
  files,
  messages,
  packages = [],
  knownExports = {},
  maxSteps = 24,
  maxAutoChecks = 2,
  deadline = Infinity,
  hardDeadline = Infinity,
  onEvent = () => {},
  signal,
}) {
  const vfs = createVfs(files);
  const checkOptions = { packages, knownExports };
  const system = buildSystemPrompt({ packages });
  const convo = toConversation(messages, vfs);
  const usage = { inputTokens: 0, outputTokens: 0 };

  // The file version that last passed the check, so a clean project is not
  // checked twice.
  let cleanVersion = vfs.version;
  let lastCheck = null;
  let lastCheckVersion = -1;
  const ctx = {
    vfs,
    checkOptions,
    // Unchanged files give the same result, so the check is not run again.
    check: () => {
      if (lastCheck && lastCheckVersion === vfs.version) return lastCheck;
      lastCheck = checkProject(vfs.toObject(), checkOptions);
      lastCheckVersion = vfs.version;
      if (lastCheck.ok) cleanVersion = vfs.version;
      return lastCheck;
    },
  };

  let autoChecks = 0;
  let emptyReplies = 0;
  let text = "";
  let stopReason = "max_steps";
  let modelError = null;
  let step = 0;

  // `deadline` only stops new steps. `hardDeadline` also gives up on a model
  // call that is still waiting, so the work done so far can be returned
  // before the server cuts the request off.
  const callSignal = () => {
    if (hardDeadline === Infinity) return signal;
    const stop = AbortSignal.timeout(Math.max(1000, hardDeadline - Date.now()));
    return signal ? AbortSignal.any([signal, stop]) : stop;
  };

  while (step < maxSteps) {
    signal?.throwIfAborted();
    if (step > 0 && Date.now() > deadline) {
      stopReason = "out_of_time";
      break;
    }
    step += 1;
    onEvent({ type: "thinking", step });

    let reply;
    try {
      reply = await provider.generate({ system, messages: convo, tools: TOOL_SPECS, signal: callSignal() });
    } catch (error) {
      // The model dropped out mid-way. If files were already written, keep
      // them and stop politely rather than throwing the work away.
      const hasWork = vfs.changedPaths().length || vfs.deletedPaths().length;
      if (signal?.aborted || !hasWork) throw error;
      modelError = error;
      stopReason = "model_error";
      break;
    }
    usage.inputTokens += reply.usage?.inputTokens || 0;
    usage.outputTokens += reply.usage?.outputTokens || 0;
    const { message } = reply;
    const toolCalls = message.toolCalls || [];
    const replyText = (message.text || "").trim();

    if (toolCalls.length) {
      convo.push(message);
      if (replyText) onEvent({ type: "note", text: replyText });
      const results = [];
      for (const [index, call] of toolCalls.entries()) {
        // Every call needs an answer, even the ones that are not run.
        let skipped = null;
        if (index >= MAX_TOOL_CALLS_PER_REPLY) {
          skipped = `Not run: at most ${MAX_TOOL_CALLS_PER_REPLY} tools can be used in one reply. Ask for the rest in your next reply.`;
        } else if (signal?.aborted || Date.now() > hardDeadline) {
          skipped = "Not run: the time for this request is up.";
        }
        if (skipped) {
          results.push({ id: call.id, name: call.name, content: `Error: ${skipped}`, isError: true });
          continue;
        }
        const result = executeTool(call, ctx);
        onEvent(result.event);
        results.push({ id: call.id, name: call.name, content: result.content, isError: result.isError });
      }
      convo.push({ role: "tool", results });
      continue;
    }

    // Some models occasionally return nothing at all. Ask again instead of
    // treating silence as "done".
    if (!replyText) {
      emptyReplies += 1;
      if (emptyReplies > 2) {
        stopReason = "empty_reply";
        break;
      }
      convo.push({
        role: "user",
        text: "Your last reply was empty. Continue the task: call a tool, or give your final answer.",
      });
      continue;
    }

    // The model says it is done. Do not take its word for it: check the files
    // it changed, and send it back to fix what the check finds.
    if (vfs.version !== cleanVersion) {
      const result = ctx.check();
      onEvent({ type: "tool", name: "check_project", path: null, ok: true, problems: result.total, automatic: true });
      if (!result.ok && autoChecks < maxAutoChecks) {
        autoChecks += 1;
        convo.push(message);
        convo.push({
          role: "user",
          text: `Before you finish: an automatic check of the project found problems.\n\n${formatProblems(result)}\n\nFix them, run check_project, then give your final answer.`,
        });
        continue;
      }
    }

    text = replyText;
    stopReason = "done";
    break;
  }

  // If the run stopped early, the last changes were never checked.
  if (stopReason !== "done" && vfs.version !== cleanVersion) {
    ctx.check();
  }
  const problems = vfs.version === cleanVersion ? [] : lastCheck?.problems || [];
  if (stopReason === "max_steps" || stopReason === "out_of_time") {
    const what = stopReason === "max_steps" ? "steps" : "time";
    text = `I ran out of ${what} before finishing. What is done so far is saved. Send another message to continue.`;
  } else if (stopReason === "model_error") {
    text = "The AI service stopped answering before I finished. What is done so far is saved. Send a message such as \"continue\" to carry on.";
  } else if (stopReason === "empty_reply") {
    text = "The AI stopped answering before the work was finished. Please try again.";
  }

  return {
    text,
    files: vfs.toObject(),
    changed: vfs.changedPaths(),
    deleted: vfs.deletedPaths(),
    steps: step,
    usage,
    stopReason,
    problems,
    ...(modelError ? { modelError: modelError.message } : {}),
  };
}
