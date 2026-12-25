"use client";
import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const plugins = [remarkGfm];

// Links in an answer open in a new tab and never hand over this page.
const components = {
  // A picture used as a link becomes the link's text, unless there is other text.
  a: ({ node, children, ...props }) => {
    const inside = node?.children ?? [];
    const picture = inside.find((child) => child.tagName === "img");
    const label = inside.map((child) => (child.type === "text" ? child.value : "")).join("").trim();
    return (
      <a {...props} target="_blank" rel="noopener noreferrer nofollow">
        {picture ? label || picture.properties?.alt || "Open the link" : children}
      </a>
    );
  },
  // A picture would be fetched from any address the text names, without a
  // click, and could carry parts of the conversation there. Show a link.
  img: ({ src, alt }) =>
    src ? (
      <a href={src} target="_blank" rel="noopener noreferrer nofollow">
        {alt || "Open the picture"}
      </a>
    ) : null,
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
