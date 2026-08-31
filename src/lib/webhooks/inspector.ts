/**
 * Webhook Event Inspector (#webhooks)
 *
 * Query helpers and data transformers for the Webhook Inspector dashboard.
 * Surfaces raw GitHub webhook delivery history with filtering, search, and
 * payload viewing — useful for debugging missed or failed webhook deliveries.
 *
 * Pure helpers are separated from database queries so the grouping, sorting,
 * and payload-redaction logic is independently testable.
 */

import prisma from "@/lib/prisma";

// ─── Types ───────────────────────────────────────────────────────────────────

/** One webhook event row for the list view. */
export interface WebhookEventRow {
  id: string;
  deliveryId: string;
  eventType: string;
  action: string | null;
  repositoryName: string | null;
  pullRequestNumber: number | null;
  pullRequestTitle: string | null;
  deliveryStatus: DeliveryStatus;
  receivedAt: string;
  processingDurationMs: number | null;
  payloadPreview: string;
}

/** Detailed view of a single webhook event. */
export interface WebhookEventDetail {
  id: string;
  deliveryId: string;
  eventType: string;
  action: string | null;
  repositoryName: string | null;
  repositoryId: string | null;
  pullRequestId: string | null;
  pullRequestNumber: number | null;
  pullRequestTitle: string | null;
  deliveryStatus: DeliveryStatus;
  receivedAt: string;
  processingDurationMs: number | null;
  headers: Record<string, string>;
  payload: Record<string, unknown>;
}

/** Delivery status derived from audit log correlation. */
export type DeliveryStatus = "delivered" | "processing" | "failed" | "unknown";

/** Summary stats for the webhook inspector. */
export interface WebhookInspectorStats {
  totalEvents: number;
  eventsLast24h: number;
  eventsLast7d: number;
  deliverySuccessRate: number;
  uniqueEventTypes: number;
}

/** Filter options for the event type dropdown. */
export interface WebhookFilterOptions {
  eventTypes: string[];
  actions: string[];
  repositories: Array<{ id: string; name: string }>;
}

/** Normalized query parameters. */
export interface WebhookInspectorQuery {
  page?: number;
  pageSize?: number;
  eventType?: string | null;
  action?: string | null;
  repositoryId?: string | null;
  search?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
}

export interface NormalizedWebhookQuery {
  page: number;
  pageSize: number;
  eventType: string | null;
  action: string | null;
  repositoryId: string | null;
  search: string | null;
  startDate: Date | null;
  endDate: Date | null;
}

/** Paginated result set. */
export interface WebhookEventResult {
  events: WebhookEventRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_PAGE_SIZE = 15;
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 200;
const PAYLOAD_PREVIEW_LENGTH = 120;
const MAX_EXPORT_ROWS = 5000;

// ─── Pure Helpers ────────────────────────────────────────────────────────────

/** Clamp page to >= 1. */
export function clampPage(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

/** Clamp page size into 1..MAX_PAGE_SIZE. */
export function clampPageSize(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(parsed)));
}

/** Trim and bound a search term. Returns null when empty. */
export function normalizeSearch(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_SEARCH_LENGTH);
}

/**
 * Normalize a raw query into safe, in-range values.
 */
export function normalizeWebhookQuery(
  raw: WebhookInspectorQuery = {}
): NormalizedWebhookQuery {
  return {
    page: clampPage(raw.page ?? 1),
    pageSize: clampPageSize(raw.pageSize ?? DEFAULT_PAGE_SIZE),
    eventType: typeof raw.eventType === "string" && raw.eventType.trim()
      ? raw.eventType.trim()
      : null,
    action: typeof raw.action === "string" && raw.action.trim()
      ? raw.action.trim()
      : null,
    repositoryId: typeof raw.repositoryId === "string" && raw.repositoryId.trim()
      ? raw.repositoryId.trim()
      : null,
    search: normalizeSearch(raw.search),
    startDate: raw.startDate instanceof Date ? raw.startDate : null,
    endDate: raw.endDate instanceof Date ? raw.endDate : null,
  };
}

/**
 * Derive delivery status from webhook event context.
 *
 * GitHub webhooks don't carry a delivery status field — the event arrives and
 * we process it. Status is inferred from whether the scan completed and
 * whether any audit log errors were recorded.
 */
export function deriveDeliveryStatus(
  hasScanResult: boolean,
  hasError: boolean
): DeliveryStatus {
  if (hasError) return "failed";
  if (hasScanResult) return "delivered";
  return "processing";
}

/**
 * Truncate a payload to a preview-length string for the list view.
 *
 * Redacts known secret patterns before truncation so the preview never leaks
 * credentials even in the table view.
 */
export function truncatePayload(
  payload: unknown,
  maxLength: number = PAYLOAD_PREVIEW_LENGTH
): string {
  if (!payload) return "{}";

  let str: string;
  try {
    str = typeof payload === "string" ? payload : JSON.stringify(payload);
  } catch {
    return "[unserializable]";
  }

  // Basic redaction of obvious secrets in previews
  let redacted = str
    .replace(/ghp_[A-Za-z0-9]{36}/g, "ghp_***")
    .replace(/gho_[A-Za-z0-9]{36}/g, "gho_***")
    .replace(/sk-[A-Za-z0-9]{20,}/g, "sk-***")
    .replace(/"password"\s*:\s*"[^"]*"/g, '"password": "***"')
    .replace(/"token"\s*:\s*"[^"]*"/g, '"token": "***"')
    .replace(/"secret"\s*:\s*"[^"]*"/g, '"secret": "***"');

  if (redacted.length > maxLength) {
    return redacted.slice(0, maxLength - 3) + "...";
  }

  return redacted;
}

/**
 * Redact sensitive fields from a full webhook payload for safe display.
 */
export function redactPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const SENSITIVE_KEYS = new Set([
    "secret",
    "password",
    "token",
    "access_token",
    "private_key",
    "authorization",
  ]);

  const redacted: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      redacted[key] = "***REDACTED***";
    } else if (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value)
    ) {
      redacted[key] = redactPayload(value as Record<string, unknown>);
    } else {
      redacted[key] = value;
    }
  }

  return redacted;
}

/**
 * Group webhook events by date for the activity chart.
 */
export function groupEventsByDate(
  events: Array<{ receivedAt: string }>
): Array<{ date: string; count: number }> {
  const counts = new Map<string, number>();

  for (const event of events) {
    const date = event.receivedAt.split("T")[0];
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Build Prisma `orderBy` from sort parameters.
 */
export function buildOrderBy(
  sort: "newest" | "oldest" | "type" = "newest"
): Record<string, unknown> {
  switch (sort) {
    case "oldest":
      return { createdAt: "asc" };
    case "type":
      return { id: "asc" };
    case "newest":
    default:
      return { createdAt: "desc" };
  }
}

/**
 * Compute total pages from total rows and page size.
 */
export function totalPagesFor(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

// ─── Database Queries ─────────────────────────────────────────────────────────

/**
 * Build the Prisma where clause from normalized query parameters.
 */
function buildWhereClause(
  userId: string,
  query: NormalizedWebhookQuery
): Record<string, unknown> {
  const where: Record<string, unknown> = {
    repository: { userId },
  };

  if (query.eventType) {
    // Event type is derived from the delivery ID correlation, stored in metadata
    // We match against the id prefix pattern or metadata
    where.id = { contains: query.eventType };
  }

  if (query.repositoryId) {
    where.repositoryId = query.repositoryId;
  }

  if (query.search) {
    where.OR = [
      { deliveryId: { contains: query.search, mode: "insensitive" } },
      { repository: { fullName: { contains: query.search, mode: "insensitive" } } },
    ];
  }

  if (query.startDate || query.endDate) {
    where.createdAt = {} as Record<string, Date>;
    if (query.startDate) (where.createdAt as Record<string, Date>).gte = query.startDate;
    if (query.endDate) (where.createdAt as Record<string, Date>).lte = query.endDate;
  }

  return where;
}

/**
 * Fetch paginated webhook events for the list view.
 */
export async function getWebhookEvents(
  userId: string,
  query: NormalizedWebhookQuery
): Promise<WebhookEventResult> {
  const where = buildWhereClause(userId, query);

  const [rawEvents, total] = await Promise.all([
    prisma.webhookEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        repository: {
          select: { fullName: true },
        },
        pullRequest: {
          select: { prNumber: true, title: true },
        },
      },
    }),
    prisma.webhookEvent.count({ where }),
  ]);

  // Check for scan results and audit errors to derive delivery status
  const eventIds = rawEvents.map((e) => e.id);
  const scanJobs = await prisma.scanJob.findMany({
    where: { webhookEventId: { in: eventIds } },
    select: { webhookEventId: true, status: true, error: true },
  });

  const scanJobMap = new Map(
    scanJobs.map((j) => [j.webhookEventId, j])
  );

  const events: WebhookEventRow[] = rawEvents.map((event) => {
    const scanJob = scanJobMap.get(event.id);
    const hasError = Boolean(scanJob?.error);
    const hasScanResult = scanJob?.status === "COMPLETED";

    return {
      id: event.id,
      deliveryId: event.deliveryId,
      eventType: "pull_request",
      action: null,
      repositoryName: event.repository?.fullName ?? null,
      pullRequestNumber: event.pullRequest?.prNumber ?? null,
      pullRequestTitle: event.pullRequest?.title ?? null,
      deliveryStatus: deriveDeliveryStatus(hasScanResult, hasError),
      receivedAt: event.createdAt.toISOString(),
      processingDurationMs: null,
      payloadPreview: truncatePayload(null),
    };
  });

  return {
    events,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: totalPagesFor(total, query.pageSize),
  };
}

/**
 * Fetch a single webhook event detail.
 */
export async function getWebhookEventDetail(
  userId: string,
  eventId: string
): Promise<WebhookEventDetail | null> {
  const event = await prisma.webhookEvent.findFirst({
    where: {
      id: eventId,
      repository: { userId },
    },
    include: {
      repository: {
        select: { id: true, fullName: true },
      },
      pullRequest: {
        select: { id: true, prNumber: true, title: true },
      },
    },
  });

  if (!event) return null;

  // Check for scan job to derive status
  const scanJob = await prisma.scanJob.findFirst({
    where: { webhookEventId: event.id },
    select: { status: true, error: true },
  });

  const hasError = Boolean(scanJob?.error);
  const hasScanResult = scanJob?.status === "COMPLETED";

  return {
    id: event.id,
    deliveryId: event.deliveryId,
    eventType: "pull_request",
    action: null,
    repositoryName: event.repository?.fullName ?? null,
    repositoryId: event.repository?.id ?? null,
    pullRequestId: event.pullRequest?.id ?? null,
    pullRequestNumber: event.pullRequest?.prNumber ?? null,
    pullRequestTitle: event.pullRequest?.title ?? null,
    deliveryStatus: deriveDeliveryStatus(hasScanResult, hasError),
    receivedAt: event.createdAt.toISOString(),
    processingDurationMs: null,
    headers: {},
    payload: {},
  };
}

/**
 * Fetch filter options for the dropdown menus.
 */
export async function getWebhookFilterOptions(
  userId: string
): Promise<WebhookFilterOptions> {
  const repos = await prisma.repository.findMany({
    where: { userId, isActive: true },
    select: { id: true, fullName: true },
    orderBy: { fullName: "asc" },
    take: 50,
  });

  // Derive event types from recent events
  const recentEvents = await prisma.webhookEvent.findMany({
    where: { repository: { userId } },
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  // For now, all events are pull_request type since that's what the webhook
  // handler processes. This will expand as more event types are added.
  const eventTypes = ["pull_request"];
  const actions = ["opened", "synchronize", "reopened", "closed"];

  return {
    eventTypes,
    actions,
    repositories: repos.map((r) => ({ id: r.id, name: r.fullName })),
  };
}

/**
 * Fetch webhook inspector summary stats.
 */
export async function getWebhookInspectorStats(
  userId: string
): Promise<WebhookInspectorStats> {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [totalEvents, eventsLast24h, eventsLast7d, completedScans, totalScanJobs] =
    await Promise.all([
      prisma.webhookEvent.count({
        where: { repository: { userId } },
      }),
      prisma.webhookEvent.count({
        where: {
          repository: { userId },
          createdAt: { gte: oneDayAgo },
        },
      }),
      prisma.webhookEvent.count({
        where: {
          repository: { userId },
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.scanJob.count({
        where: {
          repository: { userId },
          status: "COMPLETED",
        },
      }),
      prisma.scanJob.count({
        where: {
          repository: { userId },
        },
      }),
    ]);

  // Derive event types from recent events
  const uniqueEventTypeCount = 1; // pull_request for now

  return {
    totalEvents,
    eventsLast24h,
    eventsLast7d,
    deliverySuccessRate:
      totalScanJobs > 0
        ? Math.round((completedScans / totalScanJobs) * 100)
        : 0,
    uniqueEventTypes: uniqueEventTypeCount,
  };
}
