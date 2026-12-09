import { describe, it, expect } from "vitest";
import {
  orderSection,
  groupSection,
  workingDaysSince,
  isOverdue,
  compareByWaitStart,
  waitStartIso,
} from "@/lib/orderProduction";

const base = {
  payment_status: "paid",
  payment_provider: "tbc",
  created_at: "2026-12-03T19:00:14Z",
  paid_at: "2026-12-03T19:01:38Z",
};

describe("orderSection", () => {
  it("paid + confirmed after ACK_SINCE → unhandled", () => {
    expect(orderSection({ ...base, status: "confirmed" })).toBe("unhandled");
  });
  it("paid + in_production → production", () => {
    expect(orderSection({ ...base, status: "in_production" })).toBe("production");
  });
  it("delivered → rest", () => {
    expect(orderSection({ ...base, status: "delivered" })).toBe("rest");
  });
  it("old pre-26.11 confirmed order → rest (never pinned)", () => {
    expect(orderSection({ ...base, status: "confirmed", created_at: "2026-11-01T10:00:00Z", paid_at: "2026-11-01T10:01:00Z" })).toBe("rest");
  });
  it("unpaid checkout → rest", () => {
    expect(orderSection({ ...base, status: "pending", payment_status: "failed" })).toBe("rest");
  });
  it("showroom order in production → production", () => {
    expect(orderSection({ ...base, status: "in_production", payment_provider: "showroom" })).toBe("production");
  });
});

describe("groupSection", () => {
  it("a cart with one unaccepted row is unhandled", () => {
    expect(groupSection([{ ...base, status: "in_production" }, { ...base, status: "confirmed" }])).toBe("unhandled");
  });
  it("a cart with one row still in production is in production", () => {
    expect(groupSection([{ ...base, status: "delivered" }, { ...base, status: "in_production" }])).toBe("production");
  });
  it("a fully delivered cart is rest", () => {
    expect(groupSection([{ ...base, status: "delivered" }, { ...base, status: "delivered" }])).toBe("rest");
  });
});

describe("workingDaysSince (Tbilisi, Mon–Fri)", () => {
  // 2026-12-07 is a Monday.
  const monNoon = "2026-12-07T08:00:00Z"; // 12:00 Tbilisi
  it("same day → 0", () => {
    expect(workingDaysSince(monNoon, new Date("2026-12-07T15:00:00Z"))).toBe(0);
  });
  it("Tue → 1, Wed → 2, Thu → 3", () => {
    expect(workingDaysSince(monNoon, new Date("2026-12-08T08:00:00Z"))).toBe(1);
    expect(workingDaysSince(monNoon, new Date("2026-12-09T08:00:00Z"))).toBe(2);
    expect(workingDaysSince(monNoon, new Date("2026-12-10T08:00:00Z"))).toBe(3);
  });
  it("weekend is not counted: Fri → next Mon = 1", () => {
    expect(workingDaysSince("2026-12-04T08:00:00Z", new Date("2026-12-07T08:00:00Z"))).toBe(1);
  });
  it("paid Saturday → Monday = 1", () => {
    expect(workingDaysSince("2026-12-05T08:00:00Z", new Date("2026-12-07T08:00:00Z"))).toBe(1);
  });
  it("uses the Tbilisi day, not UTC: 23:01 Tbilisi Thu (19:01Z) → Fri 10:00 = 1", () => {
    expect(workingDaysSince("2026-12-03T19:01:38Z", new Date("2026-12-04T06:00:00Z"))).toBe(1);
  });
  it("00:20 Tbilisi Thu (Wed 20:20Z) counts from Thursday", () => {
    expect(workingDaysSince("2026-12-02T20:20:10Z", new Date("2026-12-03T10:00:00Z"))).toBe(0);
  });
});

describe("isOverdue", () => {
  const o = { ...base, status: "in_production", paid_at: "2026-12-07T08:00:00Z" }; // Monday
  it("2 working days is still on time", () => {
    expect(isOverdue(o, new Date("2026-12-09T12:00:00Z"))).toBe(false);
  });
  it("3 working days is overdue", () => {
    expect(isOverdue(o, new Date("2026-12-10T08:00:00Z"))).toBe(true);
  });
  it("the two 3.12 orders were overdue by 9.12", () => {
    expect(isOverdue({ ...base, status: "in_production" }, new Date("2026-12-09T12:00:00Z"))).toBe(true);
  });
});

describe("ordering", () => {
  it("waitStartIso prefers paid_at, falls back to created_at", () => {
    expect(waitStartIso({ ...base, status: "x" })).toBe(base.paid_at);
    expect(waitStartIso({ ...base, status: "x", paid_at: null })).toBe(base.created_at);
  });
  it("oldest wait first", () => {
    const a = { ...base, status: "in_production", paid_at: "2026-12-01T10:00:00Z" };
    const b = { ...base, status: "in_production", paid_at: "2026-12-05T10:00:00Z" };
    expect([b, a].sort(compareByWaitStart)).toEqual([a, b]);
  });
});
