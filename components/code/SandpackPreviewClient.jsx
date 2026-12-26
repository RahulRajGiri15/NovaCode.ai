'use client';
import { useAgent } from '@/context/AgentContext';
import { isEmptyProject } from '@/data/starter.mjs';
import { hasFiles, isAgentsError, watchPreview } from '@/lib/client/previewWatch.mjs';
import { SandpackPreview, useSandpack } from '@codesandbox/sandpack-react';
import React, { useEffect, useRef, useState } from 'react';

// How long an error must stay on screen before it is reported. Right after
// new files arrive the preview briefly still shows the previous result.
const SETTLE_MS = 2500;

// Handing new files to the preview: how often to look whether it can take
// them, and how many times. A preview that is not there yet gets longer, since
// it is only made once it comes on screen.
const RETRY_MS = 500;
const MAX_TRIES = { missing: 240, building: 20 };

// The longest to wait for the app to show, once the preview has started. After
// that people see whatever the preview shows.
const SHOW_LIMIT_MS = 60000;

// The preview reports a crash (while building or while running) as a message
// carrying the error's name, text, file and line.
function describeError(message) {
  const isError =
    message?.action === 'show-error' ||
    (typeof message?.title === 'string' && typeof message?.message === 'string');
  if (!isError || !message.message) return null;
  const where = message.path
    ? ` (in ${message.path}${message.line ? `, line ${message.line}` : ''})`
    : '';
  return `${message.title ? `${message.title}: ` : ''}${message.message}${where}`;
}

// `registerLinks` receives a function that returns this project's two
// CodeSandbox addresses: { editor, live }. `onAppShown` is called when the
// project's own app is on screen, or an error in its place, or when it is time
// to stop waiting for that.
function SandpackPreviewClient({ registerLinks, onAppShown }) {
  const previewRef = useRef();
  const { sandpack, listen } = useSandpack();
  const agent = useAgent();

  useEffect(() => {
    registerLinks?.(async () => {
      const client = previewRef.current?.getClient();
      // Until it has the project's files, the link would lead to an empty page.
      if (!hasFiles(client, latest.current.sandpack.files)) return null;
      const result = await client.getCodeSandboxURL();
      if (!result?.sandboxId) return null;
      return { editor: result.editorUrl, live: `https://${result.sandboxId}.csb.app/` };
    });
    return () => registerLinks?.(null);
  }, [registerLinks]);

  // When the built app crashes in the preview, tell the agent so it can go
  // back and fix it without the user having to describe the error.
  const [errorText, setErrorText] = useState(null);
  useEffect(
    () =>
      listen((message) => {
        // A fresh build starts with a clean slate.
        if (message.type === 'start') setErrorText(null);
        const text = describeError(message);
        if (text) setErrorText(text);
      }),
    [listen]
  );
  const isEmpty = isEmptyProject(agent?.files || {});
  const latest = useRef({});
  latest.current = { errorText, report: agent?.reportPreviewError, sandpack, isEmpty, onAppShown };
  const runCount = agent?.runCount;
  const agentRunning = agent?.running;

  // `listen` is a new function on every render, so the watcher is kept apart
  // from it: it has to remember which build it is following.
  const [watcher] = useState(() =>
    watchPreview({
      hasProject: () => {
        const { sandpack: current, isEmpty: empty } = latest.current;
        return !empty && hasFiles(previewRef.current?.getClient(), current.files);
      },
      onShown: () => latest.current.onAppShown?.(),
    })
  );
  useEffect(() => listen(watcher.handle), [listen, watcher]);
  useEffect(() => () => watcher.stop(), [watcher]);

  const { status } = sandpack;
  useEffect(() => {
    // The preview gave up loading: its own message, with a button to try
    // again, must be visible.
    if (status === 'timeout') onAppShown?.();
    if (status !== 'running' || isEmpty) return;
    const timer = setTimeout(() => onAppShown?.(), SHOW_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [status, isEmpty, onAppShown]);

  // Hand changed files to the running preview ourselves: Sandpack's own file
  // watcher skips a change that comes while the preview is building.
  // The agent's files are handed over even when Sandpack already did: after a
  // crash the preview needs one more build to reload itself, and is then ready
  // for the repair.
  const agentFiles = agent?.files;
  const sandboxFiles = sandpack.files;
  const handedOver = useRef(agentFiles);
  useEffect(() => {
    const tries = { missing: 0, building: 0 };
    let timer;
    const update = () => {
      const client = previewRef.current?.getClient();
      if (hasFiles(client, sandboxFiles) && handedOver.current === agentFiles) return;
      const reason = !client ? 'missing' : client.status !== 'done' ? 'building' : null;
      if (reason && tries[reason] < MAX_TRIES[reason]) {
        tries[reason] += 1;
        timer = setTimeout(update, RETRY_MS);
        return;
      }
      handedOver.current = agentFiles;
      client?.updateSandbox({ files: sandboxFiles });
    };
    timer = setTimeout(update, 300);
    return () => clearTimeout(timer);
  }, [agentFiles, sandboxFiles]);

  // An error from before the agent's latest work says nothing about the new
  // files. Forget it; the rebuild reports it again if it is still there.
  useEffect(() => {
    setErrorText(null);
  }, [runCount]);

  useEffect(() => {
    if (!errorText) return;
    const timer = setTimeout(() => {
      const { errorText: current, report, sandpack: now } = latest.current;
      if (current && isAgentsError(previewRef.current?.getClient(), now)) report?.(current);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
    // A report made while the run is still saving is refused, so look again
    // once it has finished.
  }, [errorText, runCount, agentRunning]);

  return (
    <SandpackPreview
      ref={previewRef}
      showNavigator={true}
      showOpenInCodeSandbox={false}
      style={{ height: '100%' }}
    />
  );
}

export default SandpackPreviewClient;
