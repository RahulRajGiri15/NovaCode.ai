"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { SandpackProvider, SandpackLayout, SandpackCodeEditor, SandpackFileExplorer } from "@codesandbox/sandpack-react";
import { ExternalLink, Maximize2, Minimize2, Share2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useAgent } from "@/context/AgentContext";
import { STARTER_DEPENDENCIES, isEmptyProject, previewFiles } from "@/data/starter.mjs";
import Spinner from "@/components/shell/Spinner";
import SandpackPreviewClient from "./SandpackPreviewClient";

// Kept outside the component so they are the same objects on every render.
// Sandpack rebuilds its file state whenever these change identity.
const SANDPACK_SETUP = { dependencies: { ...STARTER_DEPENDENCIES } };
// The first load installs the sandbox packages, which can take longer than
// Sandpack's default 40 seconds on a slow connection.
const SANDPACK_OPTIONS = { externalResources: ["https://cdn.tailwindcss.com"], bundlerTimeOut: 120000 };
// The editor wears the site's own colours.
const SANDPACK_THEME = {
  colors: {
    surface1: "var(--color-paper)",
    surface2: "var(--color-rule)",
    surface3: "var(--color-paper-3)",
    clickable: "var(--color-muted)",
    base: "var(--color-ink-2)",
    disabled: "var(--color-rule-2)",
    hover: "var(--color-ink)",
    accent: "var(--color-accent)",
    error: "var(--color-error)",
    errorSurface: "var(--color-paper-2)",
  },
  syntax: {
    plain: "var(--color-ink-2)",
    comment: { color: "var(--color-muted)", fontStyle: "italic" },
    keyword: "var(--color-accent-2)",
    tag: "var(--color-accent)",
    punctuation: "var(--color-muted)",
    definition: "var(--color-ink)",
    property: "var(--color-ink-2)",
    static: "var(--color-accent)",
    string: "var(--color-live)",
  },
  font: { body: "var(--font-body)", mono: "var(--font-outlier)", size: "13px", lineHeight: "20px" },
};

const TABS = [
  { id: "preview", label: "Preview" },
  { id: "code", label: "Code" },
];

/** The right-hand side of Code mode: the running app, and its files. */
export default function WorkspacePanel() {
  const { files, messages, state, running, runCount } = useAgent();
  const [tab, setTab] = useState("preview");
  const [fullScreen, setFullScreen] = useState(false);
  const [phoneWidth, setPhoneWidth] = useState(false);
  const linksRef = useRef(null);
  const registerLinks = useCallback((getLinks) => {
    linksRef.current = getLinks;
  }, []);

  const isEmpty = isEmptyProject(files);
  const sandboxFiles = useMemo(() => previewFiles(files), [files]);

  // The preview needs a while to load an app for the first time. Until the
  // app is on screen it shows a blank page, so it stays covered.
  const [appShown, setAppShown] = useState(false);
  const onAppShown = useCallback(() => setAppShown(true), []);
  const appLoading = !isEmpty && !appShown;

  // A request at the end of the conversation is about to be built.
  const isBuilding = running || messages[messages.length - 1]?.role === "user";
  const onPreview = tab === "preview";
  let overlay = null;
  if (state === "loading") overlay = "Opening your project…";
  else if (isEmpty && isBuilding) overlay = "Building your app…";
  else if (appLoading && onPreview) overlay = runCount > 0 ? "Building your app…" : "Opening your project…";
  const nothingYet = state === "ready" && isEmpty && !overlay && onPreview;

  // Show the result as soon as the agent finishes.
  useEffect(() => {
    if (runCount > 0) setTab("preview");
  }, [runCount]);

  useEffect(() => {
    if (!fullScreen) return;
    const onKey = (event) => {
      // An open menu uses the key first, to close itself.
      if (event.key === "Escape" && !event.defaultPrevented) setFullScreen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fullScreen]);

  // Opens one of the project's CodeSandbox addresses in a new tab. The tab is
  // opened at once, so the browser does not block it as a pop-up.
  const openLink = async (which) => {
    const tabWindow = window.open("", "_blank");
    try {
      let links = null;
      for (let tries = 0; tries < 20 && !links; tries += 1) {
        links = (await linksRef.current?.()) || null;
        if (!links) await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (!links) throw new Error("The preview is not ready yet.");
      if (tabWindow) {
        // The new page must not be able to change this one.
        tabWindow.opener = null;
        tabWindow.location.href = links[which];
      } else window.location.href = links[which];
    } catch (error) {
      tabWindow?.close();
      console.error(error);
      toast("The link could not be made yet. Wait for the preview to load, then try again.");
    }
  };

  return (
    <section
      aria-label="Your app"
      className={`flex min-h-0 flex-col bg-paper ${fullScreen ? "fixed inset-0 z-modal" : "h-full"}`}
    >
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-rule px-2">
        <div role="tablist" aria-label="Show" className="inline-flex rounded-pill bg-paper-2 p-0.5 ring-1 ring-inset ring-rule">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-8 rounded-pill px-3 text-sm lowercase transition-colors duration-200 ${
                tab === id ? "bg-rule-2 text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {tab === "preview" && (
            <button
              type="button"
              className={`icon-btn hidden sm:inline-flex ${phoneWidth ? "bg-rule text-ink" : ""}`}
              aria-pressed={phoneWidth}
              aria-label="Show at phone width"
              onClick={() => setPhoneWidth((on) => !on)}
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <Menu.Root>
            <Menu.Trigger className="icon-btn" aria-label="Share or export" disabled={isEmpty}>
              <Share2 className="h-4 w-4" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content align="end" sideOffset={8} collisionPadding={8} className="menu anim-fade">
                <Menu.Item className="menu-item" onSelect={() => openLink("live")}>
                  <ExternalLink className="h-4 w-4 text-muted" aria-hidden="true" />
                  Open a link you can share
                </Menu.Item>
                <Menu.Item className="menu-item" onSelect={() => openLink("editor")}>
                  <ExternalLink className="h-4 w-4 text-muted" aria-hidden="true" />
                  Open the files in CodeSandbox
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          <button
            type="button"
            className="icon-btn"
            aria-label={fullScreen ? "Leave full screen" : "Full screen"}
            onClick={() => setFullScreen((on) => !on)}
          >
            {fullScreen ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="sandpack-fill relative min-h-0 flex-1">
        <SandpackProvider files={sandboxFiles} template="react" theme={SANDPACK_THEME} customSetup={SANDPACK_SETUP} options={SANDPACK_OPTIONS}>
          <SandpackLayout>
            {tab === "code" && (
              <>
                <SandpackFileExplorer />
                <SandpackCodeEditor showTabs={false} showLineNumbers />
              </>
            )}
            {/* Hidden, not removed: Sandpack does not start again a preview that was taken away. */}
            <div className={tab === "code" ? "hidden" : `h-full w-full ${phoneWidth ? "mx-auto max-w-[390px] border-x border-rule" : ""}`}>
              <SandpackPreviewClient registerLinks={registerLinks} onAppShown={onAppShown} />
            </div>
          </SandpackLayout>
        </SandpackProvider>

        {state === "error" && (
          <div role="alert" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-paper p-4 text-center">
            <p className="text-ink">This project could not be opened.</p>
            <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
        )}
        {overlay && state !== "error" && (
          <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-paper text-ink-2">
            <Spinner className="h-6 w-6" />
            <p>{overlay}</p>
          </div>
        )}
        {nothingYet && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-paper p-4 text-center text-ink-2">
            <p>Your app will show here once it is built.</p>
          </div>
        )}
      </div>
    </section>
  );
}
