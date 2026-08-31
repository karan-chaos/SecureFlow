import { describe, it, expect } from "vitest";
import {
  clampPage,
  clampPageSize,
  normalizeSearch,
  normalizeWebhookQuery,
  deriveDeliveryStatus,
  truncatePayload,
  redactPayload,
  groupEventsByDate,
  buildOrderBy,
  totalPagesFor,
} from "./inspector";

describe("clampPage", () => {
  it("returns 1 for 0", () => expect(clampPage(0)).toBe(1));
  it("returns 1 for negative values", () => expect(clampPage(-5)).toBe(1));
  it("returns the value when positive", () => expect(clampPage(3)).toBe(3));
  it("floors non-integer values", () => expect(clampPage(2.7)).toBe(2));
  it("returns 1 for NaN", () => expect(clampPage(NaN)).toBe(1));
  it("returns 1 for non-numeric strings", () => expect(clampPage("abc")).toBe(1));
  it("parses numeric strings", () => expect(clampPage("5")).toBe(5));
});

describe("clampPageSize", () => {
  it("defaults to 15 for invalid input", () => expect(clampPageSize(NaN)).toBe(15));
  it("clamps to max 100", () => expect(clampPageSize(200)).toBe(100));
  it("clamps to min 1", () => expect(clampPageSize(0)).toBe(1));
  it("returns valid sizes as-is", () => expect(clampPageSize(50)).toBe(50));
});

describe("normalizeSearch", () => {
  it("returns null for undefined", () => expect(normalizeSearch(undefined)).toBeNull());
  it("returns null for empty string", () => expect(normalizeSearch("")).toBeNull());
  it("returns null for whitespace only", () => expect(normalizeSearch("   ")).toBeNull());
  it("trims whitespace", () => expect(normalizeSearch("  hello  ")).toBe("hello"));
  it("truncates long strings", () => {
    const long = "a".repeat(300);
    expect(normalizeSearch(long)).toHaveLength(200);
  });
  it("returns null for non-strings", () => expect(normalizeSearch(42)).toBeNull());
});

describe("normalizeWebhookQuery", () => {
  it("returns defaults for empty input", () => {
    const result = normalizeWebhookQuery({});
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(15);
    expect(result.eventType).toBeNull();
    expect(result.action).toBeNull();
    expect(result.repositoryId).toBeNull();
    expect(result.search).toBeNull();
  });

  it("passes through valid values", () => {
    const result = normalizeWebhookQuery({
      page: 3,
      pageSize: 25,
      eventType: "pull_request",
      action: "opened",
      repositoryId: "repo-123",
      search: "test",
    });
    expect(result.page).toBe(3);
    expect(result.pageSize).toBe(25);
    expect(result.eventType).toBe("pull_request");
    expect(result.action).toBe("opened");
    expect(result.repositoryId).toBe("repo-123");
    expect(result.search).toBe("test");
  });

  it("clamps page and pageSize", () => {
    const result = normalizeWebhookQuery({ page: -1, pageSize: 500 });
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(100);
  });
});

describe("deriveDeliveryStatus", () => {
  it("returns 'failed' when error exists", () => {
    expect(deriveDeliveryStatus(false, true)).toBe("failed");
  });

  it("returns 'delivered' when scan completed", () => {
    expect(deriveDeliveryStatus(true, false)).toBe("delivered");
  });

  it("returns 'processing' when neither", () => {
    expect(deriveDeliveryStatus(false, false)).toBe("processing");
  });

  it("returns 'failed' even when scan completed if error", () => {
    expect(deriveDeliveryStatus(true, true)).toBe("failed");
  });
});

describe("truncatePayload", () => {
  it("returns '{}' for null", () => expect(truncatePayload(null)).toBe("{}"));
  it("returns '{}' for undefined", () => expect(truncatePayload(undefined)).toBe("{}"));
  it("returns the string when short enough", () => {
    expect(truncatePayload({ hello: "world" })).toContain("hello");
  });
  it("truncates long payloads", () => {
    const long = { data: "x".repeat(500) };
    const result = truncatePayload(long, 50);
    expect(result).toHaveLength(50);
    expect(result).toContain("...");
  });
  it("returns '[unserializable]' for circular refs", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(truncatePayload(circular)).toBe("[unserializable]");
  });
  it("redacts GitHub tokens", () => {
    const payload = { token: "ghp_1234567890abcdefghijklmnopqrstuvwx" };
    const result = truncatePayload(payload);
    expect(result).not.toContain("ghp_");
    expect(result).toContain("***");
  });
  it("redacts password fields", () => {
    const payload = { password: "supersecret123" };
    const result = truncatePayload(payload);
    expect(result).not.toContain("supersecret123");
  });
});

describe("redactPayload", () => {
  it("redacts sensitive top-level keys", () => {
    const result = redactPayload({
      name: "test",
      password: "secret123",
      token: "abc",
      secret: "xyz",
    });
    expect(result.name).toBe("test");
    expect(result.password).toBe("***REDACTED***");
    expect(result.token).toBe("***REDACTED***");
    expect(result.secret).toBe("***REDACTED***");
  });

  it("recursively redacts nested objects", () => {
    const result = redactPayload({
      config: {
        name: "test",
        private_key: "key-data",
      },
    });
    expect((result.config as Record<string, unknown>).name).toBe("test");
    expect((result.config as Record<string, unknown>).private_key).toBe("***REDACTED***");
  });

  it("preserves arrays", () => {
    const result = redactPayload({
      tags: ["a", "b", "c"],
    });
    expect(result.tags).toEqual(["a", "b", "c"]);
  });

  it("handles empty objects", () => {
    const result = redactPayload({});
    expect(result).toEqual({});
  });
});

describe("groupEventsByDate", () => {
  it("groups events by date", () => {
    const events = [
      { receivedAt: "2026-08-30T10:00:00Z" },
      { receivedAt: "2026-08-30T14:00:00Z" },
      { receivedAt: "2026-08-31T08:00:00Z" },
    ];
    const result = groupEventsByDate(events);
    expect(result).toEqual([
      { date: "2026-08-30", count: 2 },
      { date: "2026-08-31", count: 1 },
    ]);
  });

  it("returns empty array for no events", () => {
    expect(groupEventsByDate([])).toEqual([]);
  });

  it("sorts by date ascending", () => {
    const events = [
      { receivedAt: "2026-08-31T08:00:00Z" },
      { receivedAt: "2026-08-29T08:00:00Z" },
      { receivedAt: "2026-08-30T08:00:00Z" },
    ];
    const result = groupEventsByDate(events);
    expect(result[0].date).toBe("2026-08-29");
    expect(result[2].date).toBe("2026-08-31");
  });
});

describe("buildOrderBy", () => {
  it("returns descending by default", () => {
    expect(buildOrderBy()).toEqual({ createdAt: "desc" });
  });

  it("returns ascending for oldest", () => {
    expect(buildOrderBy("oldest")).toEqual({ createdAt: "asc" });
  });

  it("returns id ascending for type sort", () => {
    expect(buildOrderBy("type")).toEqual({ id: "asc" });
  });
});

describe("totalPagesFor", () => {
  it("returns 1 for zero total", () => expect(totalPagesFor(0, 10)).toBe(1));
  it("returns 1 when total fits one page", () => expect(totalPagesFor(5, 10)).toBe(1));
  it("returns 2 for 15 items with page size 10", () => expect(totalPagesFor(15, 10)).toBe(2));
  it("returns 3 for 30 items with page size 10", () => expect(totalPagesFor(30, 10)).toBe(3));
  it("floors division", () => expect(totalPagesFor(10, 10)).toBe(1));
});
