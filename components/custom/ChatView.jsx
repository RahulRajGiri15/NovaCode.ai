"use client";
import { MessagesContext } from "@/context/MessagesContext";
import { UserDetailContext } from "@/context/UserDetailContext";
import { useAgent } from "@/context/AgentContext";
import Colors from "@/data/Colors";
import Lookup from "@/data/Lookup";
import { ArrowRight, Link, TriangleAlert, Wrench } from "lucide-react";
import Image from "next/image";
import React, { useContext, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useSidebar } from "../ui/sidebar";
import { toast } from "sonner";
import AgentSteps from "./AgentSteps";
import SignInDialog from "./SignInDialog";
import { Button } from "../ui/button";

export const countToken = (inputText) => {
  return inputText
    .trim()
    .split(/\s+/)
    .filter((word) => word).length;
};

const bubbleStyle = { backgroundColor: Colors.CHAT_BACKGROUND };

function ChatView() {
  const { messages } = useContext(MessagesContext);
  const { userDetail } = useContext(UserDetailContext);
  const { running, loaded, steps, send, retry, needsSignIn, setNeedsSignIn } = useAgent();
  const [userInput, setUserInput] = useState("");
  const { toggleSidebar } = useSidebar();
  const scrollRef = useRef(null);
  const list = Array.isArray(messages) ? messages : [];

  // Keep the newest message in view.
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [list.length, running, steps.length]);

  const onGenerate = (input) => {
    if (running || !loaded) return;
    if (userDetail && userDetail.token < 10) {
      toast("You don't have enough token to generate code");
      return;
    }
    send(input);
    setUserInput("");
  };

  return (
    <div className="relative h-[83vh] flex flex-col min-w-0">
      <div ref={scrollRef} className="flex-1 overflow-y-scroll scrollbar-hide pl-2 lg:pl-4 xl:pl-10">
        {list.map((msg, index) => {
          if (msg?.role === "preview") {
            return (
              <div
                key={index}
                className="p-3 rounded-lg mb-2 flex gap-2 items-start text-sm text-amber-200"
                style={bubbleStyle}
              >
                <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>The preview showed an error, so I went back to fix it.</p>
              </div>
            );
          }
          if (msg?.role === "error") {
            return (
              <div
                key={index}
                className="p-3 rounded-lg mb-2 border border-red-500/40 text-sm"
                style={bubbleStyle}
                role="alert"
              >
                <div className="flex gap-2 items-start text-red-300">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="min-w-0 break-words">{msg.content}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {needsSignIn ? (
                    <Button size="sm" onClick={() => setNeedsSignIn("open")}>
                      Sign in
                    </Button>
                  ) : (
                    <Button size="sm" onClick={retry} disabled={running}>
                      Try again
                    </Button>
                  )}
                </div>
              </div>
            );
          }
          return (
            <div
              key={index}
              className="p-3 rounded-lg mb-2 flex gap-2 items-center justify-start leading-7"
              style={bubbleStyle}
            >
              {msg?.role == "user" && userDetail?.picture && (
                <Image
                  src={userDetail.picture}
                  alt="userImage"
                  width={35}
                  height={35}
                  className="rounded-full"
                />
              )}
              <ReactMarkdown className="flex flex-col min-w-0 break-words">{msg?.content}</ReactMarkdown>
            </div>
          );
        })}
        {running && (
          <div className="p-3 rounded-lg mb-2 flex gap-2 items-start justify-start" style={bubbleStyle}>
            <AgentSteps steps={steps} />
          </div>
        )}
      </div>

      {/* Input Section */}
      <div className="flex gap-2 items-end ">
        {userDetail?.picture && (
          <Image
            onClick={toggleSidebar}
            src={userDetail.picture}
            alt="userImage"
            width={30}
            height={30}
            className="rounded-full cursor-pointer"
          />
        )}
        <div
          className="p-5 border rounded-xl max-w-2xl w-full mt-3"
          style={{
            backgroundColor: Colors.BACKGROUND,
          }}
        >
          <div className="flex gap-2">
            <textarea
              placeholder={Lookup.INPUT_PLACEHOLDER}
              aria-label={Lookup.INPUT_PLACEHOLDER}
              className="outline-none bg-transparent w-full h-32 max-h-56 resize-none"
              onChange={(event) => setUserInput(event.target.value)}
              value={userInput}
            />
            {userInput.trim() && !running && loaded && (
              <button type="button" aria-label="Send" onClick={() => onGenerate(userInput)} className="shrink-0 self-start">
                <ArrowRight className="bg-gradient-to-r from-blue-500 to-pink-500 p-2 w-10 h-10 rounded-md cursor-pointer" />
              </button>
            )}
          </div>
          <div>
            <Link className="h-5 w-5" />
          </div>
        </div>
      </div>

      <SignInDialog
        openDialog={needsSignIn === "open"}
        closeDialog={(open, result) => {
          if (result?.signedIn) {
            setNeedsSignIn(false);
            retry();
          } else {
            // Closed without signing in: the message keeps its Sign in button.
            setNeedsSignIn(true);
          }
        }}
      />
    </div>
  );
}

export default ChatView;
