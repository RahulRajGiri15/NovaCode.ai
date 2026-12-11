"use client";

import React, { useContext, useEffect, useState } from "react";
import { useAgent } from "@/context/AgentContext";
import {
  SandpackProvider,
  SandpackLayout,
  SandpackCodeEditor,
  SandpackPreview,
  SandpackFileExplorer,
} from "@codesandbox/sandpack-react";
import Lookup from "@/data/Lookup";
import {
  Loader2Icon,
  SmartphoneIcon,
  Maximize2 as Maximize2Icon,
  Minimize2 as MinimizeIcon,
} from "lucide-react";
import SandpackPreviewClient from "./SandpackPreviewClient";
import { ActionContext } from "@/context/ActionContext";

// Kept outside the component so they are the same objects on every render.
// Sandpack rebuilds its file state whenever these change identity.
const SANDPACK_SETUP = { dependencies: { ...Lookup.DEPENDANCY } };
// The first load installs the sandbox packages, which can take longer than
// Sandpack's default 40 seconds on a slow connection.
const SANDPACK_OPTIONS = {
  externalResources: ["https://cdn.tailwindcss.com"],
  bundlerTimeOut: 120000,
};

function CodeView() {
  const [activeTab, setActiveTab] = useState("code");
  const { files, loaded, loadError, running, runCount } = useAgent();
  const { action } = useContext(ActionContext);

  const [isFullScreen, setIsFullScreen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);

  // Nothing has been built yet: only the starter files are there.
  const isEmptyProject = !Object.keys(files).some((path) => !(path in Lookup.DEFAULT_FILE));
  const overlayText = !loaded ? "Opening your workspace..." : running && isEmptyProject ? "Building your app..." : null;

  useEffect(() => {
    (action?.actionType === "deploy" || action?.actionType === "export") &&
      setActiveTab("preview");
  }, [action]);

  // Show the result as soon as the agent finishes. The preview also has to
  // be on screen for its errors to be noticed and sent back for fixing.
  useEffect(() => {
    if (runCount > 0) setActiveTab("preview");
  }, [runCount]);

  useEffect(() => {
    const handleEscKey = (event) => {
      if (event.key === "Escape" && isFullScreen) {
        setIsFullScreen(false);
      }
    };

    document.addEventListener("keydown", handleEscKey);

    if (isFullScreen) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      document.body.style.margin = "0";
      document.body.style.padding = "0";
    } else {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      document.body.style.margin = "";
      document.body.style.padding = "";
    }

    return () => {
      document.removeEventListener("keydown", handleEscKey);
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      document.body.style.margin = "";
      document.body.style.padding = "";
    };
  }, [isFullScreen]);

  return (
    <div
      className={`bg-black ${
        isFullScreen
          ? "fixed inset-0 w-screen h-screen z-50 overflow-hidden"
          : "relative"
      }`}
    >
      {/* Topbar */}
      <div className="bg-[#181818] w-full p-2 border flex justify-between items-center">
        {/* Tabs */}
        <div className="flex items-center flex-wrap shrink-0 bg-black p-1 w-[140px] gap-3 justify-center rounded-full">
          <h2
            onClick={() => setActiveTab("code")}
            className={`text-sm cursor-pointer ${
              activeTab === "code"
                ? "bg-gradient-to-r text-white from-blue-500 to-pink-500 hover:from-blue-600 hover:to-pink-600 transition duration-300 p-1 px-2 rounded-full"
                : "text-gray-300 p-1 px-2"
            }`}
          >
            Code
          </h2>
          <h2
            onClick={() => setActiveTab("preview")}
            className={`text-sm cursor-pointer ${
              activeTab === "preview"
                ? "bg-gradient-to-r text-white from-blue-500 to-pink-500 hover:from-blue-600 hover:to-pink-600 transition duration-300 p-1 px-2 rounded-full"
                : "text-gray-300 p-1 px-2"
            }`}
          >
            Preview
          </h2>
        </div>

        {/* Right side buttons */}
        <div className="flex items-center gap-2">
          {/* Mobile View Toggle */}
          <button
            onClick={() => setIsMobileView(!isMobileView)}
            className="text-white p-2 rounded-full transition-all duration-300 hover:bg-gradient-to-r hover:from-blue-500 hover:to-pink-500"
            title={isMobileView ? "Desktop view" : "Mobile view"}
          >
            <SmartphoneIcon className="w-5 h-5" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="text-white p-2 rounded-full transition-all duration-300 hover:bg-gradient-to-r hover:from-blue-500 hover:to-pink-500"
            title={isFullScreen ? "Exit full screen" : "Enter full screen"}
          >
            {isFullScreen ? (
              <MinimizeIcon className="w-5 h-5" />
            ) : (
              <Maximize2Icon className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Sandpack Section */}
      <SandpackProvider
        files={files}
        template="react"
        theme="dark"
        customSetup={SANDPACK_SETUP}
        options={SANDPACK_OPTIONS}
      >
        <SandpackLayout
          style={{
            height: isFullScreen ? "calc(100vh - 56px)" : "80vh",
            width: "100%",
            minHeight: 0,
          }}
        >
          {activeTab === "code" ? (
            <>
              <SandpackFileExplorer style={{ height: "100%" }} />
              <SandpackCodeEditor style={{ height: "100%" }} />
            </>
          ) : (
            <div
              className={`${
                isMobileView
                  ? "w-[320px] h-[637px] border rounded-md shadow-lg overflow-hidden mx-auto"
                  : "w-full h-full"
              }`}
              style={{
                height: isFullScreen ? "calc(100vh - 56px)" : "100%",
                boxShadow: isMobileView
                  ? "0 10px 30px rgba(0,0,0,0.7)"
                  : undefined,
              }}
            >
              <SandpackPreviewClient />
            </div>
          )}
        </SandpackLayout>
      </SandpackProvider>

      {/* Loading Overlay */}
      {loadError && (
        <div
          className="absolute inset-0 bg-gray-900 bg-opacity-90 flex flex-col justify-center items-center gap-4 z-50 p-4 text-center"
          role="alert"
        >
          <h2 className="text-white">This workspace could not be opened.</h2>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-white px-4 py-2 text-sm font-medium text-black"
          >
            Reload the page
          </button>
        </div>
      )}
      {overlayText && !loadError && (
        <div
          className="absolute inset-0 bg-gray-900 bg-opacity-80 flex flex-col justify-center items-center gap-3 z-50"
          role="status"
        >
          <Loader2Icon className="animate-spin w-10 h-10 text-white" />
          <h2 className="text-white">{overlayText}</h2>
        </div>
      )}
    </div>
  );
}

export default CodeView;
