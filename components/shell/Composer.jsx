"use client";
import React, { useEffect, useRef } from "react";
import { ArrowUp, Square } from "lucide-react";
import ModelPicker from "./ModelPicker";

/**
 * The box you type in, in both modes: the message, the model picker and one
 * key that sends, or stops while the AI is working.
 */
export default function Composer({
  mode,
  value,
  onChange,
  onSubmit,
  onStop,
  busy = false,
  disabled = false,
  placeholder,
  autoFocus = false,
  compact = false,
}) {
  const boxRef = useRef(null);

  // Grow with the text, up to a third of the screen.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, Math.max(120, window.innerHeight * 0.33))}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) boxRef.current?.focus();
  }, [autoFocus]);

  const canSend = Boolean(value.trim()) && !busy && !disabled;
  const submit = () => {
    if (canSend) onSubmit(value.trim());
  };
  const onKeyDown = (event) => {
    // Enter sends with a keyboard. On a touch screen Enter makes a new line.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    submit();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="well w-full border-field transition-colors duration-200 focus-within:border-muted"
    >
      <textarea
        ref={boxRef}
        name="message"
        rows={compact ? 1 : 2}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className="scroll-quiet block w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-base text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-55"
      />
      <div className="flex items-center justify-between gap-2 px-2 pb-2">
        <ModelPicker mode={mode} disabled={busy} />
        {busy ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-ink text-paper transition-colors duration-200 hover:bg-ink-2"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-accent text-accent-ink transition-opacity duration-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
