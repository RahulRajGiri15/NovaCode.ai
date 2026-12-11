"use client";
import React, { useContext, useMemo, useRef } from "react";
import { useConvex, useMutation } from "convex/react";
import { useParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { AgentProvider } from "@/context/AgentContext";
import { UserDetailContext } from "@/context/UserDetailContext";
import { countToken } from "./ChatView";

// Connects the agent to a saved workspace: where it loads from, where it
// saves to, and how the user's token balance is charged.
function WorkspaceAgent({ children }) {
  const { id } = useParams();
  const convex = useConvex();
  const UpdateMessages = useMutation(api.workspace.UpdateMessages);
  const UpdateFiles = useMutation(api.workspace.UpdateFiles);
  const UpdateToken = useMutation(api.users.UpdateToken);
  const { userDetail, setUserDetail } = useContext(UserDetailContext);
  // Kept current during render, so the agent's own effects read the newest
  // balance.
  const userRef = useRef(userDetail);
  userRef.current = userDetail;

  const store = useMemo(
    () => ({
      async load() {
        const workspace = await convex.query(api.workspace.GetWorkspace, { workspaceId: id });
        return { messages: workspace?.messages, files: workspace?.fileData };
      },
      // A signed-in user needs at least 10 tokens to start a run.
      canRun() {
        const user = userRef.current;
        return !user?._id || Number(user.token || 0) >= 10;
      },
      async save({ messages, files, result }) {
        await UpdateMessages({ workspaceId: id, messages });
        await UpdateFiles({ workspaceId: id, files });
        // Charged by the words in the answer and in the code that was written.
        const user = userRef.current;
        if (!user?._id) return;
        const written = result.changed.map((path) => result.files[path]?.code || "").join(" ");
        const cost = countToken(`${result.text} ${written}`);
        const token = Math.max(0, Number(user.token || 0) - cost);
        setUserDetail((prev) => ({ ...prev, token }));
        await UpdateToken({ token, userId: user._id });
      },
    }),
    [id, convex, UpdateMessages, UpdateFiles, UpdateToken, setUserDetail]
  );

  return (
    <AgentProvider key={id} store={store}>
      {children}
    </AgentProvider>
  );
}

export default WorkspaceAgent;
