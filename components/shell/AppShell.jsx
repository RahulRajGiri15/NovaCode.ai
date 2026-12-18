"use client";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { PanelLeft, X } from "lucide-react";
import Sidebar from "./Sidebar";
import ModeSwitch from "./ModeSwitch";
import AccountMenu from "./AccountMenu";
import { useData } from "@/context/DataContext";

const COLLAPSED_KEY = "coid-sidebar-closed";

/**
 * The frame every signed-in screen sits in: history on the left (a drawer on
 * small screens), the Chat | Code switch and the account button on top.
 */
export default function AppShell({ children }) {
  const { base, isLab } = useData();
  const pathname = usePathname();
  const mode = pathname.startsWith(`${base}/code`) ? "code" : pathname.startsWith(`${base}/chat`) ? "chat" : null;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);
  // Moving to another screen closes the drawer.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const toggleSidebar = () => {
    if (window.matchMedia("(min-width: 60rem)").matches) {
      setCollapsed((was) => {
        localStorage.setItem(COLLAPSED_KEY, was ? "0" : "1");
        return !was;
      });
    } else {
      setDrawerOpen(true);
    }
  };

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-paper text-ink">
      {!collapsed && (
        <aside className="hidden w-[--sidebar-width] shrink-0 border-r border-rule wide:block">
          <Sidebar mode={mode || "chat"} />
        </aside>
      )}

      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="anim-fade fixed inset-0 z-modal bg-scrim wide:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="anim-drawer fixed inset-y-0 left-0 z-modal w-[min(20rem,86vw)] border-r border-rule shadow-card outline-none wide:hidden"
          >
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Sidebar mode={mode || "chat"} onNavigate={() => setDrawerOpen(false)} />
            <Dialog.Close className="icon-btn absolute right-2 top-2.5" aria-label="Close menu">
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-rule px-2 xs:px-3">
          <button type="button" className="icon-btn" onClick={toggleSidebar} aria-label="Show or hide your history">
            <PanelLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <ModeSwitch base={base} mode={mode} />
          <div className="ml-auto flex min-w-0 items-center gap-3">
            {isLab && <span className="hidden truncate text-xs text-muted sm:inline">Test page, kept in this browser only</span>}
            <AccountMenu />
          </div>
        </header>
        <main className="relative min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
