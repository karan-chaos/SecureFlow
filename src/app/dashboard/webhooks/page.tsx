import WebhooksClient from "./webhooks-client";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import {
  getWebhookEvents,
  getWebhookFilterOptions,
  getWebhookInspectorStats,
  normalizeWebhookQuery,
} from "@/lib/webhooks/inspector";

export const dynamic = "force-dynamic";

/**
 * Webhook Event Inspector (#webhooks)
 *
 * Displays the raw webhook delivery history from GitHub, allowing users to
 * inspect event payloads, filter by type/repository, and debug delivery
 * issues. Each row correlates with scan jobs to show processing status.
 */
export default async function WebhooksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/api/auth/signin");
  }

  const userId = session.user.id;
  const params = await searchParams;

  const single = (v: string | string[] | undefined): string | undefined =>
    Array.isArray(v) ? v[0] : v;

  const query = normalizeWebhookQuery({
    page: Number(single(params.page) ?? 1),
    pageSize: Number(single(params.pageSize) ?? 15),
    eventType: single(params.type),
    action: single(params.action),
    repositoryId: single(params.repo),
    search: single(params.q),
  });

  const [result, filterOptions, stats] = await Promise.all([
    getWebhookEvents(userId, query),
    getWebhookFilterOptions(userId),
    getWebhookInspectorStats(userId),
  ]);

  return (
    <WebhooksClient
      events={result.events}
      total={result.total}
      page={result.page}
      pageSize={result.pageSize}
      totalPages={result.totalPages}
      filterOptions={filterOptions}
      stats={stats}
    />
  );
}
