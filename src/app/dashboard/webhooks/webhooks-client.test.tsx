import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import WebhooksClient from "./webhooks-client";

const mockFilterOptions = {
  eventTypes: ["pull_request"],
  actions: ["opened", "synchronize", "reopened", "closed"],
  repositories: [
    { id: "repo-1", name: "acme/backend" },
    { id: "repo-2", name: "acme/frontend" },
  ],
};

const mockStats = {
  totalEvents: 42,
  eventsLast24h: 5,
  eventsLast7d: 18,
  deliverySuccessRate: 94,
  uniqueEventTypes: 1,
};

const mockEvents = [
  {
    id: "evt-1",
    deliveryId: "del-abc-123",
    eventType: "pull_request",
    action: "opened",
    repositoryName: "acme/backend",
    pullRequestNumber: 142,
    pullRequestTitle: "Add auth middleware",
    deliveryStatus: "delivered" as const,
    receivedAt: "2026-08-30T10:00:00Z",
    processingDurationMs: 1200,
    payloadPreview: '{"action":"opened","pull_request":{...}}',
  },
  {
    id: "evt-2",
    deliveryId: "del-def-456",
    eventType: "pull_request",
    action: "synchronize",
    repositoryName: "acme/frontend",
    pullRequestNumber: 87,
    pullRequestTitle: "Fix login bug",
    deliveryStatus: "failed" as const,
    receivedAt: "2026-08-30T09:00:00Z",
    processingDurationMs: null,
    payloadPreview: '{"action":"synchronize","pull_request":{...}}',
  },
];

const defaultProps = {
  events: mockEvents,
  total: 42,
  page: 1,
  pageSize: 15,
  totalPages: 3,
  filterOptions: mockFilterOptions,
  stats: mockStats,
};

describe("WebhooksClient", () => {
  it("renders the page title", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Webhook Inspector")).toBeTruthy();
  });

  it("renders all four stat cards", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Total Events")).toBeTruthy();
    expect(screen.getByText("Last 24 Hours")).toBeTruthy();
    expect(screen.getByText("Last 7 Days")).toBeTruthy();
    expect(screen.getByText("Delivery Success")).toBeTruthy();
  });

  it("renders event list items", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Add auth middleware")).toBeTruthy();
    expect(screen.getByText("Fix login bug")).toBeTruthy();
  });

  it("renders PR numbers", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("#142")).toBeTruthy();
    expect(screen.getByText("#87")).toBeTruthy();
  });

  it("renders repository names", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("acme/backend")).toBeTruthy();
    expect(screen.getByText("acme/frontend")).toBeTruthy();
  });

  it("renders delivery status badges", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Delivered")).toBeTruthy();
    expect(screen.getByText("Failed")).toBeTruthy();
  });

  it("renders export and refresh buttons", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Export CSV")).toBeTruthy();
    expect(screen.getByText("Refresh")).toBeTruthy();
  });

  it("renders filter toggle button", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Filters")).toBeTruthy();
  });

  it("renders search input", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByPlaceholderText(/Search by delivery ID/)).toBeTruthy();
  });

  it("shows empty state when no events", () => {
    render(
      <WebhooksClient
        {...defaultProps}
        events={[]}
        total={0}
        totalPages={1}
      />
    );
    expect(screen.getByText("No Webhook Events")).toBeTruthy();
  });

  it("renders pagination when multiple pages", () => {
    render(<WebhooksClient {...defaultProps} />);
    expect(screen.getByText("Previous")).toBeTruthy();
    expect(screen.getByText("Next")).toBeTruthy();
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  });

  it("hides pagination on single page", () => {
    render(
      <WebhooksClient
        {...defaultProps}
        totalPages={1}
      />
    );
    expect(screen.queryByText("Previous")).toBeNull();
  });

  it("disables Previous on first page", () => {
    render(<WebhooksClient {...defaultProps} page={1} />);
    const prevBtn = screen.getByText("Previous");
    expect(prevBtn.closest("button")?.disabled).toBe(true);
  });

  it("disables Next on last page", () => {
    render(<WebhooksClient {...defaultProps} page={3} />);
    const nextBtn = screen.getByText("Next");
    expect(nextBtn.closest("button")?.disabled).toBe(true);
  });
});
