'use client';
import { ActionContext } from '@/context/ActionContext';
import { useAgent } from '@/context/AgentContext';
import { SandpackPreview, useSandpack } from '@codesandbox/sandpack-react';
import React, { useContext, useEffect, useRef, useState } from 'react';

// How long an error must stay on screen before it is reported. Right after
// new files arrive the preview briefly still shows the previous result.
const SETTLE_MS = 2500;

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

function SandpackPreviewClient() {
  const previewRef = useRef();
  const { sandpack, listen } = useSandpack();
  const { action, setAction } = useContext(ActionContext);
  const agent = useAgent();

  useEffect(() => {
    GetSandpackCleint();
  }, [sandpack && action]);
  const GetSandpackCleint = async () => {
    const client = previewRef.current?.getClient();
    if (client) {
      const result = await client.getCodeSandboxURL();
      if (action?.actionType == 'deploy') {
        window.open('https://' + result?.sandboxId + '.csb.app/');
      } else if (action?.actionType == 'export') {
        window?.open(result?.editorUrl);
      }
    }
  };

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
  const latest = useRef({});
  latest.current = { errorText, report: agent?.reportPreviewError, sandpack };
  const runCount = agent?.runCount;
  const agentRunning = agent?.running;

  // When the agent changes the files while the preview is open, hand them to
  // the running preview ourselves: Sandpack's own file watcher does not
  // reliably rebuild it.
  const agentFiles = agent?.files;
  const isFirstFiles = useRef(true);
  useEffect(() => {
    if (isFirstFiles.current) {
      isFirstFiles.current = false;
      return;
    }
    let tries = 0;
    let timer;
    const push = () => {
      const current = latest.current.sandpack;
      const clients = Object.values(current.clients || {});
      // A preview that is still building would ignore the update: wait for it.
      const busy = clients.some((client) => client.status !== 'done');
      if (busy && tries < 20) {
        tries += 1;
        timer = setTimeout(push, 500);
        return;
      }
      clients.forEach((client) => client.updateSandbox?.({ files: current.files }));
    };
    timer = setTimeout(push, 300);
    return () => clearTimeout(timer);
  }, [agentFiles]);

  // An error from before the agent's latest work says nothing about the new
  // files. Forget it; the rebuild reports it again if it is still there.
  useEffect(() => {
    setErrorText(null);
  }, [runCount]);

  useEffect(() => {
    if (!errorText) return;
    const timer = setTimeout(() => {
      const { errorText: current, report } = latest.current;
      if (current) report?.(current);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
    // A report made while the run is still saving is refused, so look again
    // once it has finished.
  }, [errorText, runCount, agentRunning]);

  return (
    <SandpackPreview
      ref={previewRef}
      showNavigator={true}
      style={{ height: '80vh' }}
    />
  );
}

export default SandpackPreviewClient;
