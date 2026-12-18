"use client";
import { createContext, useContext } from "react";

/**
 * Everything the signed-in screens read and save, behind one interface, so
 * the same screens work with the real database and with the local test
 * pages under /lab.
 *
 *   base            "" on the site, "/lab" on the test pages
 *   user            { email, name, picture } or null while loading
 *   conversations   [{ id, title, updatedAt }], undefined while loading
 *   workspaces      the same, for Code mode projects
 *   models          { chat: [...], code: [...] }: what can be picked
 *   chosen          { chat, code }: the picked model id, or "auto"
 *   choose(mode, id)
 *   usage           { chat: { used, limit }, build: { used, limit }, resetAt } or null
 *   setUsage(usage)
 *   loadConversation(id)  saveConversation({ id?, messages, model })  removeConversation(id)
 *   createWorkspace(messages)  loadWorkspace(id)  saveWorkspace(id, { messages, files })  removeWorkspace(id)
 */
export const DataContext = createContext(null);
export const useData = () => useContext(DataContext);
