import test from "node:test";
import assert from "node:assert/strict";
import { forgetPath, isAppPath, rememberPath, returnPath, shouldAskToSignIn } from "../lib/client/returnPath.mjs";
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

test("return path: blocked storage does not break the page", () => {
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  rememberPath("/code", broken);
  assert.equal(returnPath(broken), "/chat");
  assert.equal(shouldAskToSignIn(broken), false);
  forgetPath(broken);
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
