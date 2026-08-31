"use client";

import React, { useState, useCallback } from "react";
import CountUp from "react-countup";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Webhook,
  CheckCircle,
  AlertTriangle,
  Clock,
  Search,
  Filter,
  Eye,
  X,
  Download,
  RefreshCw,
  Activity,
  ExternalLink,
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

type DeliveryStatus = "delivered" | "processing" | "failed" | "unknown";

interface WebhookEventRow {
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

interface WebhookEventDetail {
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

interface WebhookFilterOptions {
  eventTypes: string[];
  actions: string[];
  repositories: Array<{ id: string; name: string }>;
}

interface WebhookInspectorStats {
  totalEvents: number;
  eventsLast24h: number;
  eventsLast7d: number;
  deliverySuccessRate: number;
  uniqueEventTypes: number;
}

interface WebhooksClientProps {
  events: WebhookEventRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filterOptions: WebhookFilterOptions;
  stats: WebhookInspectorStats;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  DeliveryStatus,
  { icon: React.ReactNode; className: string; label: string }
> = {
  delivered: {
    icon: <CheckCircle className="w-3.5 h-3.5" />,
    className: "bg-green-500/10 text-green-400 border-green-500/20",
    label: "Delivered",
  },
  processing: {
    icon: <Clock className="w-3.5 h-3.5" />,
    className: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    label: "Processing",
  },
  failed: {
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
    className: "bg-red-500/10 text-red-400 border-red-500/20",
    label: "Failed",
  },
  unknown: {
    icon: <Clock className="w-3.5 h-3.5" />,
    className: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    label: "Unknown",
  },
};

// ─── Client Component ────────────────────────────────────────────────────────

export default function WebhooksClient({
  events,
  total,
  page,
  pageSize,
  totalPages,
  filterOptions,
  stats,
}: WebhooksClientProps) {
  const [selectedEvent, setSelectedEvent] = useState<WebhookEventRow | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 1000);
    window.location.reload();
  }, []);

  const handleViewEvent = useCallback((event: WebhookEventRow) => {
    setSelectedEvent(event);
  }, []);

  const handleExport = useCallback(() => {
    const headers = [
      "Delivery ID",
      "Event Type",
      "Repository",
      "PR Number",
      "PR Title",
      "Status",
      "Received At",
    ];

    const rows = events.map((e) => [
      e.deliveryId,
      e.eventType,
      e.repositoryName ?? "N/A",
      e.pullRequestNumber?.toString() ?? "N/A",
      e.pullRequestTitle ?? "N/A",
      e.deliveryStatus,
      new Date(e.receivedAt).toLocaleString(),
    ]);

    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `webhook-events-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [events]);

  return (
    <div className="space-y-8 w-full animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span className="text-sm font-medium uppercase tracking-widest text-primary">
            Integration Hub
          </span>
          <h1 className="mt-1 font-headline text-4xl font-extrabold tracking-tight">
            Webhook Inspector
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Inspect raw GitHub webhook delivery history, debug processing issues, and view event payloads.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            className="border-white/10 hover:border-primary/40 bg-white/5 cursor-pointer font-mono text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="border-white/10 hover:border-primary/40 bg-white/5 cursor-pointer font-mono text-xs"
          >
            <Download className="w-3.5 h-3.5 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          icon={<Webhook className="w-5 h-5 text-primary" />}
          color="primary"
        />
        <StatCard
          title="Last 24 Hours"
          value={stats.eventsLast24h}
          icon={<Activity className="w-5 h-5 text-blue-400" />}
          color="blue"
        />
        <StatCard
          title="Last 7 Days"
          value={stats.eventsLast7d}
          icon={<Clock className="w-5 h-5 text-orange-400" />}
          color="orange"
        />
        <StatCard
          title="Delivery Success"
          value={stats.deliverySuccessRate}
          suffix="%"
          icon={<CheckCircle className="w-5 h-5 text-green-400" />}
          color="green"
        />
      </div>

      {/* Filters Bar */}
      <Card className="glass-card">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by delivery ID or repository..."
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
              className="border-white/10 hover:border-primary/40 bg-white/5 cursor-pointer font-mono text-xs shrink-0"
            >
              <Filter className="w-3.5 h-3.5 mr-1" />
              Filters
            </Button>
          </div>

          {showFilters && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/10">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                  Event Type
                </label>
                <select className="w-full rounded-lg border border-white/10 bg-white/5 text-sm text-white px-3 py-2 focus:outline-none focus:border-primary/50">
                  <option value="">All Types</option>
                  {filterOptions.eventTypes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                  Action
                </label>
                <select className="w-full rounded-lg border border-white/10 bg-white/5 text-sm text-white px-3 py-2 focus:outline-none focus:border-primary/50">
                  <option value="">All Actions</option>
                  {filterOptions.actions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                  Repository
                </label>
                <select className="w-full rounded-lg border border-white/10 bg-white/5 text-sm text-white px-3 py-2 focus:outline-none focus:border-primary/50">
                  <option value="">All Repositories</option>
                  {filterOptions.repositories.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event List */}
      <Card className="glass-card">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-bold">Webhook Events</CardTitle>
          <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
            {total.toLocaleString()} {total === 1 ? "Event" : "Events"}
          </Badge>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Webhook className="mb-4 h-16 w-16 text-muted-foreground opacity-50" />
              <h3 className="text-xl font-bold">No Webhook Events</h3>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                Events will appear here once GitHub sends webhook payloads to your SecureFlow instance.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((event) => {
                const statusConfig = STATUS_CONFIG[event.deliveryStatus];
                return (
                  <div
                    key={event.id}
                    className="group flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-white/10 bg-foreground/[0.03] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-foreground/[0.06] hover:shadow-lg cursor-pointer"
                    onClick={() => handleViewEvent(event)}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="mt-0.5 w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <Webhook className="w-4 h-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-bold truncate">
                            {event.pullRequestTitle ?? "Webhook Event"}
                          </span>
                          {event.pullRequestNumber && (
                            <Badge variant="secondary" className="shrink-0 py-0 text-[10px]">
                              #{event.pullRequestNumber}
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground font-mono">
                          <span className="max-w-[180px] truncate text-primary">
                            {event.repositoryName ?? "Unknown repo"}
                          </span>
                          <span suppressHydrationWarning>
                            {new Date(event.receivedAt).toLocaleString()}
                          </span>
                          <span className="max-w-[200px] truncate">
                            {event.deliveryId}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-11 sm:pl-0">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold border ${statusConfig.className}`}
                      >
                        {statusConfig.icon}
                        <span className="ml-1">{statusConfig.label}</span>
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="opacity-0 group-hover:opacity-100 transition-opacity h-7 px-2 text-xs text-muted-foreground hover:text-primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewEvent(event);
                        }}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <p className="text-xs text-muted-foreground font-mono">
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  className="border-white/10 hover:border-primary/40 bg-white/5 cursor-pointer text-xs font-mono"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  className="border-white/10 hover:border-primary/40 bg-white/5 cursor-pointer text-xs font-mono"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  );
}

// ─── Sub-Components ──────────────────────────────────────────────────────────

function StatCard({
  title,
  value,
  suffix,
  icon,
  color,
}: {
  title: string;
  value: number;
  suffix?: string;
  icon: React.ReactNode;
  color: "primary" | "blue" | "orange" | "green";
}) {
  const colors = {
    primary: { border: "border-primary/20", bg: "bg-primary/10" },
    blue: { border: "border-blue-500/20", bg: "bg-blue-500/10" },
    orange: { border: "border-orange-500/20", bg: "bg-orange-500/10" },
    green: { border: "border-green-500/20", bg: "bg-green-500/10" },
  };

  const c = colors[color];

  return (
    <Card
      className={`glass-card group overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl hover:border-primary/40 cursor-pointer ${c.border}`}
    >
      <CardContent className="relative p-6">
        <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-primary via-violet-400 to-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <div className="flex items-center justify-between mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </p>
          <div
            className={`rounded-xl ${c.bg} p-3 shadow-lg transition-all duration-300 group-hover:scale-110`}
          >
            {icon}
          </div>
        </div>
        <h3 className="text-5xl font-bold font-headline tracking-tight">
          <CountUp end={value} duration={1.2} />
          {suffix && <span className="text-3xl text-muted-foreground">{suffix}</span>}
        </h3>
      </CardContent>
    </Card>
  );
}

function EventDetailModal({
  event,
  onClose,
}: {
  event: WebhookEventRow;
  onClose: () => void;
}) {
  const statusConfig = STATUS_CONFIG[event.deliveryStatus];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-background border border-white/10 rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-6 border-b border-white/10 bg-background/95 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Webhook className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Event Detail</h2>
              <p className="text-xs text-muted-foreground font-mono">{event.deliveryId}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Status & Metadata */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Status
              </span>
              <Badge
                variant="outline"
                className={`text-xs font-semibold border ${statusConfig.className}`}
              >
                {statusConfig.icon}
                <span className="ml-1">{statusConfig.label}</span>
              </Badge>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Event Type
              </span>
              <p className="text-sm font-mono">{event.eventType}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Repository
              </span>
              <p className="text-sm font-mono text-primary">{event.repositoryName ?? "N/A"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Received At
              </span>
              <p className="text-sm" suppressHydrationWarning>
                {new Date(event.receivedAt).toLocaleString()}
              </p>
            </div>
          </div>

          {/* PR Info */}
          {event.pullRequestNumber && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-3">
                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                <div>
                  <span className="text-sm font-bold">PR #{event.pullRequestNumber}</span>
                  {event.pullRequestTitle && (
                    <span className="text-sm text-muted-foreground ml-2">
                      — {event.pullRequestTitle}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Payload Preview */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
              Payload Preview
            </span>
            <div className="rounded-xl border border-primary/20 bg-black/60 p-4 font-mono text-[11px] text-primary overflow-x-auto whitespace-pre shadow-inner max-h-[300px] overflow-y-auto">
              {event.payloadPreview || "No payload data available"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
