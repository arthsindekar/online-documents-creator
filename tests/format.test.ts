import { describe, expect, it } from "vitest";
import { formatRelative } from "@/lib/format";

const now = new Date("2026-12-18T12:00:00Z");
const ago = (s: number) => new Date(now.getTime() - s * 1000);

describe("formatRelative", () => {
  it.each([
    [10, "just now"],
    [5 * 60, "5 minutes ago"],
    [3 * 3600, "3 hours ago"],
    [24 * 3600, "yesterday"],
    [14 * 24 * 3600, "2 weeks ago"],
  ])("%i seconds ago → %s", (s, expected) => {
    expect(formatRelative(ago(s), now)).toBe(expected);
  });
});
