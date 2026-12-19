import { test } from "node:test";
import assert from "node:assert/strict";
import { addInterval, countdownLabel, getStatus, humanDays, stageToNotify, todayIn, type Schedule } from "./due.ts";

const item = (over: Partial<Schedule> = {}): Schedule => ({
  last_done_at: "2026-01-01",
  interval_value: 10,
  interval_unit: "day",
  remind_days_before: 3,
  ...over,
});

test("addInterval handles days, weeks, months, years and month-end clamping", () => {
  assert.equal(addInterval("2026-01-01", 10, "day"), "2026-01-11");
  assert.equal(addInterval("2026-12-25", 2, "week"), "2027-01-08");
  assert.equal(addInterval("2026-01-31", 1, "month"), "2026-02-28");
  assert.equal(addInterval("2028-01-31", 1, "month"), "2028-02-29");
  assert.equal(addInterval("2026-11-15", 3, "month"), "2027-02-15");
  assert.equal(addInterval("2028-02-29", 1, "year"), "2029-02-28");
});

test("getStatus moves through ok -> soon -> due -> overdue", () => {
  assert.equal(getStatus(item(), "2026-01-07").state, "ok");
  assert.equal(getStatus(item(), "2026-01-08").state, "soon");
  assert.equal(getStatus(item(), "2026-01-11").state, "due");
  const late = getStatus(item(), "2026-01-23");
  assert.equal(late.state, "overdue");
  assert.equal(late.daysLeft, -12);
  assert.equal(late.progress, 1);
  assert.equal(getStatus(item({ remind_days_before: 0 }), "2026-01-10").state, "ok");
});

test("countdown labels count down, then count up when overdue", () => {
  assert.equal(countdownLabel(5), "in 5 days");
  assert.equal(countdownLabel(1), "in 1 day");
  assert.equal(countdownLabel(0), "due today");
  assert.equal(countdownLabel(-12), "overdue 12 days");
  assert.equal(humanDays(100), "3 mo 9 d");
  assert.equal(humanDays(400), "1 yr 1 mo");
});

test("stageToNotify sends each stage once and repeats overdue weekly", () => {
  const n = (today: string, last: "soon" | "due" | "overdue" | null, on: string | null) =>
    stageToNotify({ ...item(), last_notified_stage: last, last_notified_on: on }, today);
  assert.equal(n("2026-01-05", null, null), null);
  assert.equal(n("2026-01-08", null, null), "soon");
  assert.equal(n("2026-01-09", "soon", "2026-01-08"), null);
  assert.equal(n("2026-01-11", "soon", "2026-01-08"), "due");
  assert.equal(n("2026-01-11", "due", "2026-01-11"), null);
  assert.equal(n("2026-01-12", "due", "2026-01-11"), "overdue");
  assert.equal(n("2026-01-18", "overdue", "2026-01-12"), null);
  assert.equal(n("2026-01-19", "overdue", "2026-01-12"), "overdue");
  // Created already overdue (cron never ran before): notify straight away.
  assert.equal(n("2026-03-01", null, null), "overdue");
});

test("todayIn uses the requested time zone", () => {
  const now = new Date("2026-06-30T22:30:00Z");
  assert.equal(todayIn("UTC", now), "2026-06-30");
  assert.equal(todayIn("Europe/Tallinn", now), "2026-07-01");
});
