"use client";
import React from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { HelpCircle, LogOut, Settings } from "lucide-react";
import Avatar from "./Avatar";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export default function AccountMenu() {
  const { user, base, isLab } = useData();
  const { signOut } = useAuth();
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Account"
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-pill after:absolute after:-inset-1 hover:ring-2 hover:ring-rule-2 data-[state=open]:ring-2 data-[state=open]:ring-rule-2"
      >
        <Avatar user={user} size={32} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} collisionPadding={8} className="menu anim-fade">
          <div className="px-3 pb-2 pt-2">
            <p className="truncate text-sm font-medium text-ink">{user?.name || "Your account"}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
          <div className="menu-rule" />
          <Menu.Item asChild>
            <Link href={`${base}/settings`} className="menu-item lowercase no-underline">
              <Settings className="h-4 w-4 text-muted" aria-hidden="true" />
              Settings
            </Link>
          </Menu.Item>
          <Menu.Item asChild>
            <Link href="/help" className="menu-item lowercase no-underline">
              <HelpCircle className="h-4 w-4 text-muted" aria-hidden="true" />
              Help
            </Link>
          </Menu.Item>
          {!isLab && (
            <>
              <div className="menu-rule" />
              <Menu.Item className="menu-item lowercase" onSelect={() => signOut()}>
                <LogOut className="h-4 w-4 text-muted" aria-hidden="true" />
                Sign out
              </Menu.Item>
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
