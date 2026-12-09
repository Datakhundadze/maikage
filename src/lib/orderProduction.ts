// Production tracking for the admin order list (2026-12-09).
//
// WHY: after „მივიღე" (see orderAck.ts) every order stayed "in_production"
// forever — 45 of 45 since 26.11 — so a finished order and a forgotten one
// looked the same, and two paid orders from 3.12 sat unmade for days. The list
// now has three parts:
//   1. მისაღები     — paid, nobody pressed „მივიღე" yet (orderAck.needsAck)
//   2. წარმოებაში   — accepted, not finished; oldest first, with its age in
//                     working days and a red mark once it is overdue
//   3. დანარჩენი   — finished („მზადაა / გაცემულია" → delivered), old
//                     pre-26.11 orders, unpaid / failed checkouts
// Pure functions only, so they are unit-tested without the component.

import { needsAck, type AckFields } from "./orderAck";

export const PRODUCTION_STATUS = "in_production";
export const DONE_STATUS = "delivered";

// Lead time promised to customers is 1–3 working days; more than 2 working
// days in production gets the red mark and the morning reminder.
export const OVERDUE_WORKING_DAYS = 2;

export type OrderSection = "unhandled" | "production" | "rest";

export interface ProductionFields extends AckFields {
  paid_at?: string | null;
  acked_at?: string | null;
}

export function orderSection(o: ProductionFields): OrderSection {
  if (needsAck(o)) return "unhandled";
  if (o.payment_status === "paid" && o.status === PRODUCTION_STATUS) return "production";
  return "rest";
}

/** A group (one cart) takes the most urgent section of any of its rows. */
export function groupSection(rows: ProductionFields[]): OrderSection {
  const sections = rows.map(orderSection);
  if (sections.includes("unhandled")) return "unhandled";
  if (sections.includes("production")) return "production";
  return "rest";
}

/** When the customer's wait started: payment, else creation. */
export function waitStartIso(o: ProductionFields): string {
  return o.paid_at || o.created_at;
}

// Tbilisi is UTC+4 all year (no DST since 2005), so a fixed offset gives the
// local calendar day without depending on the browser's time zone.
const TBILISI_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function tbilisiDayIndex(ms: number): number {
  return Math.floor((ms + TBILISI_OFFSET_MS) / DAY_MS);
}

function isWeekendDay(dayIndex: number): boolean {
  // Day 0 of the epoch (1970-01-01) was a Thursday.
  const dow = (dayIndex + 4) % 7; // 0 = Sunday … 6 = Saturday
  return dow === 0 || dow === 6;
}

/**
 * Whole working days (Mon–Fri, Tbilisi calendar) that have passed since
 * `fromIso`, not counting the day it started. Paid on Monday → Monday 0,
 * Tuesday 1, Wednesday 2, Thursday 3. Paid on Saturday → Monday 1.
 */
export function workingDaysSince(fromIso: string, now: Date = new Date()): number {
  const start = tbilisiDayIndex(new Date(fromIso).getTime());
  const end = tbilisiDayIndex(now.getTime());
  let count = 0;
  for (let d = start + 1; d <= end; d++) {
    if (!isWeekendDay(d)) count++;
  }
  return count;
}

export function isOverdue(o: ProductionFields, now: Date = new Date()): boolean {
  return workingDaysSince(waitStartIso(o), now) > OVERDUE_WORKING_DAYS;
}

/** Oldest wait first — the order that has waited longest is on top. */
export function compareByWaitStart(a: ProductionFields, b: ProductionFields): number {
  return new Date(waitStartIso(a)).getTime() - new Date(waitStartIso(b)).getTime();
}
