import test from "node:test";
import assert from "node:assert/strict";
import {
  forgetOthers,
  forgetPath,
  isAppPath,
  forgetLeaving,
  openQuestion,
  rememberLeaving,
  rememberPath,
  returnPath,
  shouldAskToSignIn,
  takeUnsent,
} from "../lib/client/returnPath.mjs";
import { retryList } from "../lib/client/retry.mjs";

const fakeStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
};

test("return path: signing in goes back to the screen that was asked for, once", () => {
  const storage = fakeStorage();
  assert.equal(returnPath(storage), "/chat");
  assert.equal(shouldAskToSignIn(storage), false);
  rememberPath("/code/k17abc", storage);
  assert.equal(shouldAskToSignIn(storage), true);
  assert.equal(shouldAskToSignIn(storage), false, "closing the box and coming back does not open it again");
  assert.equal(returnPath(storage), "/code/k17abc");
  forgetPath(storage);
  assert.equal(returnPath(storage), "/chat");
});

test("return path: only our own signed-in screens are accepted", () => {
  for (const good of ["/chat", "/chat/k1", "/code", "/code/k_1-2", "/settings"]) assert.ok(isAppPath(good), good);
  for (const bad of ["//evil.example", "https://evil.example", "/chatty", "/help", "/chat/a/b", "/chat?x=1", "", null]) {
    assert.ok(!isAppPath(bad), String(bad));
  }
});

test("leaving for Google: an unsent message comes back once, to the same person only", () => {
  const storage = fakeStorage();
  const asked = [{ role: "user", content: "first" }, { role: "ai", content: "answer" }];
  const leave = () => {
    rememberPath("/chat/k1", storage);
    rememberLeaving({ email: "a@example.com", unsent: "my question" }, storage);
  };
  leave();
  forgetOthers("a@example.com", storage);
  assert.equal(returnPath(storage), "/chat/k1");
  assert.equal(takeUnsent(asked, storage), "my question");
  assert.equal(takeUnsent(asked, storage), "");
  leave();
  assert.equal(takeUnsent([...asked, { role: "user", content: "my question" }], storage), "", "it was saved after all");
  leave();
  forgetOthers("b@example.com", storage);
  assert.equal(returnPath(storage), "/chat");
  assert.equal(takeUnsent(asked, storage), "");
  rememberPath("/code", storage);
  rememberLeaving({ email: null, unsent: "" }, storage);
  forgetOthers("b@example.com", storage);
  assert.equal(returnPath(storage), "/code", "a first sign-in still opens the screen that was asked for");
});

test("leaving for Google: cancelling there and leaving again keeps the message and its owner", () => {
  const storage = fakeStorage();
  const leaveTwice = () => {
    rememberPath("/chat/k1", storage);
    rememberLeaving({ email: "a@example.com", unsent: "my question" }, storage);
    rememberLeaving({ email: null, unsent: "" }, storage);
  };
  leaveTwice();
  assert.equal(takeUnsent([], storage), "my question");
  leaveTwice();
  forgetOthers("b@example.com", storage);
  assert.equal(returnPath(storage), "/chat");
  assert.equal(takeUnsent([], storage), "");
  leaveTwice();
  forgetLeaving(storage);
  assert.equal(returnPath(storage), "/chat");
  assert.equal(takeUnsent([], storage), "");
});

test("leaving for Google: only a question without an answer is kept", () => {
  const [question, answer] = [{ role: "user", content: "continue" }, { role: "ai", content: "done" }];
  assert.equal(openQuestion([question]), "continue");
  assert.equal(openQuestion([question, { role: "error", content: "Please sign in again" }]), "continue");
  assert.equal(openQuestion([question, answer]), "");
  assert.equal(openQuestion([question, answer, { role: "preview", content: "error" }]), "");
  assert.equal(openQuestion([]), "");
  const storage = fakeStorage();
  rememberLeaving({ email: "a@example.com", unsent: "continue" }, storage);
  assert.equal(takeUnsent([question, answer], storage), "continue", "the same words were asked a second time");
});

test("return path: blocked storage does not break the page", () => {
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  rememberPath("/code", broken);
  assert.equal(returnPath(broken), "/chat");
  assert.equal(shouldAskToSignIn(broken), false);
  forgetPath(broken);
  rememberLeaving({ email: "a@example.com", unsent: "x" }, broken);
  forgetOthers("b@example.com", broken);
  forgetLeaving(broken);
  assert.equal(takeUnsent([], broken), "");
});

test("return path: a browser that blocks site data entirely does not break the page", () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError");
    },
  });
  try {
    rememberPath("/code");
    assert.equal(returnPath(), "/chat");
    assert.equal(shouldAskToSignIn(), false);
    forgetPath();
  } finally {
    if (before) Object.defineProperty(globalThis, "sessionStorage", before);
    else delete globalThis.sessionStorage;
  }
});

test("try again: a half-written answer is dropped and the question is asked again", () => {
  const user = { role: "user", content: "hi" };
  assert.deepEqual(retryList([user]), [user]);
  assert.deepEqual(retryList([user, { role: "ai", content: "hel", stopped: true }]), [user]);
  assert.equal(retryList([user, { role: "ai", content: "hello" }]), null);
  assert.equal(retryList([]), null);
});
