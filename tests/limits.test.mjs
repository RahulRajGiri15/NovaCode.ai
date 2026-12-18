import test from "node:test";
import assert from "node:assert/strict";

import { dailyLimits, dayKey, nextReset, spend, usageSummary } from "../lib/limits.mjs";

test("limits: defaults, and settings that make no sense fall back to them", () => {
  assert.deepEqual(dailyLimits({}), { chat: 30, build: 5, fix: 10 });
  assert.deepEqual(dailyLimits({ DAILY_CHAT_LIMIT: "100", DAILY_BUILD_LIMIT: "0" }), { chat: 100, build: 0, fix: 0 });
  assert.deepEqual(dailyLimits({ DAILY_CHAT_LIMIT: "", DAILY_BUILD_LIMIT: " " }), { chat: 30, build: 5, fix: 10 });
  assert.deepEqual(dailyLimits({ DAILY_CHAT_LIMIT: "lots", DAILY_BUILD_LIMIT: "-3" }), { chat: 30, build: 5, fix: 10 });
});

test("limits: days are counted in UTC", () => {
  const lateEvening = Date.UTC(2026, 11, 18, 23, 59, 59);
  assert.equal(dayKey(lateEvening), "2026-12-18");
  assert.equal(nextReset(lateEvening), Date.UTC(2026, 11, 19));
  assert.equal(dayKey(nextReset(lateEvening)), "2026-12-19");
  assert.equal(nextReset(Date.UTC(2026, 11, 31, 12)), Date.UTC(2027, 0, 1));
});

test("limits: a use is counted until the limit, and a refused use is not counted", () => {
  let counts = { chat: 0, build: 0, fix: 0 };
  for (let i = 1; i <= 3; i += 1) {
    const result = spend(counts, "chat", 3);
    assert.equal(result.allowed, true);
    assert.equal(result.used, i);
    counts = result.counts;
  }
  const refused = spend(counts, "chat", 3);
  assert.equal(refused.allowed, false);
  assert.deepEqual(refused.counts, { chat: 3, build: 0, fix: 0 });
  assert.throws(() => spend(counts, "video", 3));
});

test("limits: the screen is told what is used, the limit and when it resets", () => {
  const now = Date.UTC(2026, 11, 18, 10);
  assert.deepEqual(usageSummary({ chat: 4, build: 1, fix: 2 }, { chat: 30, build: 5, fix: 10 }, now), {
    chat: { used: 4, limit: 30 },
    build: { used: 1, limit: 5 },
    resetAt: Date.UTC(2026, 11, 19),
  });
});
