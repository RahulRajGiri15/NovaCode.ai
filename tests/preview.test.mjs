import test from "node:test";
import assert from "node:assert/strict";
import { QUIET_MS, hasFiles, isAgentsError, watchPreview } from "../lib/client/previewWatch.mjs";
import { STARTER_FILES, isEmptyProject, previewFiles } from "../data/starter.mjs";

const START = { type: "start" };
const DONE = { type: "done", compilatonError: false };
const CRASH = { type: "action", action: "show-error", title: "TypeError", message: "x is undefined" };

const APP = { code: "export default function App() { return <h1>Tips</h1>; }" };

function watch(t, { hasProject = () => true } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen = { shown: 0 };
  const watcher = watchPreview({ hasProject, onShown: () => (seen.shown += 1) });
  const send = (...messages) => messages.forEach((message) => watcher.handle(message));
  return { seen, send, watcher, wait: (ms) => t.mock.timers.tick(ms) };
}

test("preview: the project counts as shown once its build has ended", (t) => {
  const { seen, send, wait } = watch(t);
  send(START, { type: "status", status: "transpiling" });
  wait(60_000);
  assert.equal(seen.shown, 0, "still building");
  send(DONE);
  wait(QUIET_MS - 1);
  assert.equal(seen.shown, 0);
  wait(1);
  assert.equal(seen.shown, 1);
});

test("preview: the blank page built before the project does not count", (t) => {
  let given = false;
  const { seen, send, wait } = watch(t, { hasProject: () => given });
  send(START, DONE);
  wait(5000);
  assert.equal(seen.shown, 0);
  // The files arrive while the blank page is still being built.
  send(START);
  given = true;
  send(DONE);
  wait(5000);
  assert.equal(seen.shown, 0);
  send(START, DONE);
  wait(QUIET_MS);
  assert.equal(seen.shown, 1);
});

test("preview: a build that is followed at once by another waits for that one", (t) => {
  const { seen, send, wait } = watch(t);
  send(START, DONE);
  wait(50);
  send(START);
  wait(5000);
  assert.equal(seen.shown, 0);
  send(DONE);
  wait(QUIET_MS);
  assert.equal(seen.shown, 1);
});

test("preview: an app that crashes is shown too, so its error is seen", (t) => {
  const { seen, send, wait } = watch(t);
  send(START, DONE, CRASH);
  wait(QUIET_MS);
  assert.equal(seen.shown, 1, "crashed while running");
  send(START, CRASH);
  wait(QUIET_MS);
  assert.equal(seen.shown, 2, "stopped before the build could end");
});

test("preview: other messages change nothing, and nothing happens after it is closed", (t) => {
  const { seen, send, wait, watcher } = watch(t);
  send(null, { type: "resize" }, { type: "console" }, { type: "action", action: "notification" });
  wait(5000);
  assert.equal(seen.shown, 0);
  send(START, DONE);
  watcher.stop();
  wait(5000);
  assert.equal(seen.shown, 0);
});

test("preview: knows whether it was given the newest files", () => {
  const files = { "/App.js": APP };
  const preview = (given) => ({ status: "done", sandboxSetup: { files: given } });
  assert.equal(hasFiles(preview(files), files), true);
  assert.equal(hasFiles(preview({ "/App.js": APP }), files), false, "an earlier version, though its text is the same");
  assert.equal(hasFiles(null, files), false, "no preview yet");
  assert.equal(hasFiles(null, undefined), false);
});

test("preview: only errors in the agent's own code are sent to it", () => {
  const files = { "/App.js": APP };
  const typed = { "/App.js": { code: "oops" } };
  const preview = (given) => ({ status: "done", sandboxSetup: { files: given } });
  assert.equal(isAgentsError(preview(files), { files, editorState: "pristine" }), true);
  assert.equal(isAgentsError(preview(typed), { files: typed, editorState: "dirty" }), false, "typed by hand");
  assert.equal(isAgentsError(preview(typed), { files, editorState: "pristine" }), false, "typed, and just undone");
  assert.equal(isAgentsError(null, { files, editorState: "pristine" }), false);
});

test("preview: a project with no app yet gets a blank page, never the sandbox's own example", () => {
  assert.equal(isEmptyProject(STARTER_FILES), true);
  const blank = previewFiles(STARTER_FILES);
  assert.match(blank["/App.js"].code, /export default function App/);
  assert.match(blank["/App.js"].code, /return null/);
  assert.equal("/App.js" in STARTER_FILES, false, "the agent must not be told there is an app already");

  const built = { ...STARTER_FILES, "/App.js": APP };
  assert.equal(isEmptyProject(built), false);
  assert.equal(previewFiles(built), built);
});
