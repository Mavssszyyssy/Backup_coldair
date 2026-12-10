import { formatBusinessDateKey } from "../utils/dateTime";

const DAY_MS = 86_400_000;
export const REVENUE_INTERVALS = ["daily", "monthly", "quarterly"];
const BUCKET_FIELDS = { daily: "date", monthly: "month", quarterly: "quarter" };
const RECENT_BUCKETS = { daily: 14, monthly: 12, quarterly: 8 };
const MAX_BUCKETS = 48;
const dateKey = (date) => date.toISOString().slice(0, 10);
const fromKey = (key) => new Date(`${key}T00:00:00Z`);

const bucketDate = (key, interval) => {
  if (interval === "daily") return fromKey(key);
  if (interval === "monthly") return fromKey(`${key}-01`);
  const [year, quarter] = key.split("-Q");
  return fromKey(`${year}-${String(Number(quarter) * 3 - 2).padStart(2, "0")}-01`);
};

const bucketKey = (date, interval) => {
  if (interval === "daily") return dateKey(date);
  if (interval === "monthly") return dateKey(date).slice(0, 7);
  return `${date.getUTCFullYear()}-Q${Math.floor(date.getUTCMonth() / 3) + 1}`;
};

const shiftBucket = (date, interval, count) => {
  const next = new Date(date);
  if (interval === "daily") next.setUTCDate(next.getUTCDate() + count);
  else next.setUTCMonth(next.getUTCMonth() + count * (interval === "quarterly" ? 3 : 1));
  return next;
};

export const dashboardDatePreset = (preset, today = formatBusinessDateKey()) => {
  if (preset === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (preset === "year") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (preset === "30days") return { from: dateKey(new Date(fromKey(today).getTime() - 29 * DAY_MS)), to: today };
  return null;
};

export const availableRevenueIntervals = (range) => {
  if (!range) return REVENUE_INTERVALS;
  const days = Math.round((fromKey(range.to) - fromKey(range.from)) / DAY_MS) + 1;
  if (days <= 45) return REVENUE_INTERVALS;
  if (days <= 730) return ["monthly", "quarterly"];
  return ["quarterly"];
};

export function buildRevenueTimeline(rows = [], interval = "monthly", range = null) {
  const key = BUCKET_FIELDS[interval];
  const records = new Map(rows.filter((row) => typeof row[key] === "string" && Number.isFinite(bucketDate(row[key], interval).getTime()))
    .map((row) => [row[key], row]));
  const keys = [...records.keys()].sort();
  if (!range && !keys.length) return { rows: [], from: "", to: "" };

  const firstKey = range ? bucketKey(fromKey(range.from), interval) : keys[0];
  const lastKey = range ? bucketKey(fromKey(range.to), interval) : keys.at(-1);
  const last = bucketDate(lastKey, interval);
  const earliestShown = shiftBucket(last, interval, 1 - (range ? MAX_BUCKETS : RECENT_BUCKETS[interval]));
  const first = bucketDate(firstKey, interval);
  const start = first < earliestShown ? earliestShown : first;
  const endOfBucket = new Date(shiftBucket(last, interval, 1).getTime() - DAY_MS);
  const from = range && first >= earliestShown ? range.from : dateKey(start);
  const endKey = dateKey(endOfBucket);
  const today = formatBusinessDateKey();
  const to = range ? range.to : endKey > today && today >= dateKey(last) ? today : endKey;
  const timeline = [];
  for (let cursor = start; cursor <= last; cursor = shiftBucket(cursor, interval, 1)) {
    const identifier = bucketKey(cursor, interval);
    timeline.push(records.get(identifier) || { [key]: identifier, sales: 0, orders: 0 });
  }
  return { rows: timeline, from, to };
}
