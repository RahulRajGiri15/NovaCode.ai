"use client";
import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const plugins = [remarkGfm];

// Links in an answer open in a new tab and never hand over this page.
const components = {
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer nofollow" />,
};

// Models sometimes write a bare <br> where they mean a line break.
const tidy = (text) => String(text || "").replace(/<br\s*\/?>/gi, "\n");

export default function Markdown({ children }) {
  return (
    <ReactMarkdown className="prose-chat" components={components} remarkPlugins={plugins}>
      {tidy(children)}
    </ReactMarkdown>
  );
}
