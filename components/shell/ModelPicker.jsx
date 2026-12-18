"use client";
import React from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { useData } from "@/context/DataContext";

const AUTO = { id: "auto", label: "Auto", hint: "The first free model that answers" };

// Picks the model for a mode. "Auto" is the default: models are tried in
// order, and whichever one is free answers.
export default function ModelPicker({ mode, disabled = false }) {
  const { models, chosen, choose } = useData();
  const list = models?.[mode] || [];
  const current = list.find((model) => model.id === chosen?.[mode]) || AUTO;

  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={disabled}
        aria-label={`Model: ${current.label}`}
        className="inline-flex h-9 min-w-0 items-center gap-1.5 rounded-pill px-3 text-sm text-ink-2 transition-colors duration-200 hover:bg-paper-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-55 data-[state=open]:bg-paper-3"
      >
        <span className="truncate">{current.label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" side="top" sideOffset={8} collisionPadding={8} className="menu anim-fade w-72">
          <Menu.Label className="menu-label lowercase">
            {mode === "code" ? "Models that can build apps" : "Models for chat"}
          </Menu.Label>
          <Menu.RadioGroup value={current.id} onValueChange={(id) => choose(mode, id)}>
            {[AUTO, ...list].map((model) => (
              <Menu.RadioItem key={model.id} value={model.id} className="menu-item items-start">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{model.label}</span>
                  <span className="block text-xs text-muted">
                    {model.provider ? `${model.provider}, ${model.hint.charAt(0).toLowerCase()}${model.hint.slice(1)}` : model.hint}
                  </span>
                </span>
                <Menu.ItemIndicator className="mt-0.5 shrink-0">
                  <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          <div className="menu-rule" />
          <p className="px-3 pb-2 pt-1 text-xs text-muted">
            All of these are free. When one is busy or used up for the day, the next one answers.
          </p>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
