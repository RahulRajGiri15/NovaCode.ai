// Follows the live preview: what it is running, and when the project's own
// app is on screen.

// How long the preview must stay quiet after a build before its result counts.
// Files that arrived during the build start the next one right away.
export const QUIET_MS = 300;

/**
 * Was the preview given these files? `files` is Sandpack's own file object: it
 * makes a new one for every change and passes it on as it is, so comparing the
 * objects is enough.
 */
export const hasFiles = (client, files) => Boolean(client) && client.sandboxSetup?.files === files;

/**
 * Is an error in the preview about the agent's own code? Not when someone is
 * changing the files by hand, or when the preview still runs such a change:
 * the agent never sees those.
 */
export const isAgentsError = (client, { files, editorState }) =>
  editorState !== "dirty" && hasFiles(client, files);

/**
 * The preview announces each build with "start" and ends it with "done", or
 * with "show-error" when the app crashed: both are a result to look at.
 *
 * @param hasProject asked when a build starts: is it building the project's
 * own files, and not the blank page that was there before them?
 * @param onShown called when such a build has ended
 */
export function watchPreview({ hasProject, onShown }) {
  let buildsProject = false;
  let timer;
  return {
    handle(message) {
      const ended = message?.type === "done" || (message?.type === "action" && message.action === "show-error");
      if (message?.type !== "start" && !ended) return;
      clearTimeout(timer);
      if (!ended) buildsProject = hasProject();
      else if (buildsProject) timer = setTimeout(onShown, QUIET_MS);
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
