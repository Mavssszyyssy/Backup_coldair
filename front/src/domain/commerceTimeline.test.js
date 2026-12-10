import { availableRevenueIntervals, buildRevenueTimeline, dashboardDatePreset } from "./commerceTimeline";

test("adds an empty calendar month without changing the recorded sales", () => {
  const result = buildRevenueTimeline([
    { month: "2025-12", sales: 1234.56, orders: 2 },
    { month: "2026-02", sales: 700, orders: 1 },
  ], "monthly");
  expect(result.rows).toEqual([
    { month: "2025-12", sales: 1234.56, orders: 2 },
    { month: "2026-01", sales: 0, orders: 0 },
    { month: "2026-02", sales: 700, orders: 1 },
  ]);
});

test("uses exactly the selected daily dates, including leap days and empty endpoints", () => {
  const range = { from: "2024-02-28", to: "2024-03-01" };
  const result = buildRevenueTimeline([{ date: "2024-02-29", sales: 2, orders: 1 }], "daily", range);
  expect(result).toEqual({ ...range, rows: [
    { date: "2024-02-28", sales: 0, orders: 0 },
    { date: "2024-02-29", sales: 2, orders: 1 },
    { date: "2024-03-01", sales: 0, orders: 0 },
  ] });
  expect(dashboardDatePreset("30days", "2024-03-01")).toEqual({ from: "2024-02-01", to: "2024-03-01" });
});

test("keeps long windows bounded and labels the first period actually displayed", () => {
  const range = { from: "2000-01-01", to: "2026-06-10" };
  expect(availableRevenueIntervals(range)).toEqual(["quarterly"]);
  const timeline = buildRevenueTimeline([], "quarterly", range);
  expect(timeline.rows).toHaveLength(48);
  expect(timeline.rows.at(-1).quarter).toBe("2026-Q2");
  expect(timeline.from).toBe("2014-07-01");
  expect(timeline.to).toBe(range.to);
});
