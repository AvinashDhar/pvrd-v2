import Link from "next/link";
import { Newspaper, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/admin/stat-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatDateTime } from "@/lib/format";
import { audienceLabels, listAdminPosts, postStats } from "@/lib/posts/queries";
import type { FeedPostAudience } from "@/lib/db/schema";

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; audience?: string }>;
}) {
  const filters = await searchParams;
  const [items, stats] = await Promise.all([listAdminPosts(filters), postStats()]);

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Posts" value={stats.total} icon={Newspaper} tone="blue" />
        <StatCard label="On the feed" value={stats.published} icon={Newspaper} tone="green" />
        <StatCard label="Scheduled" value={stats.scheduled} icon={Newspaper} tone="purple" />
        <StatCard label="Drafts" value={stats.drafts} icon={Newspaper} tone="orange" />
      </section>

      <form action="/admin/posts" className="pvrd-card grid min-w-0 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="grid min-w-0 gap-1.5 lg:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">Search</span>
          <Input name="q" defaultValue={filters.q} placeholder="Title or post text" />
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Status</span>
          <select name="status" defaultValue={filters.status ?? "all"} className="pvrd-select">
            <option value="all">All</option>
            <option value="published">On the feed</option>
            <option value="scheduled">Scheduled</option>
            <option value="draft">Draft</option>
            <option value="ended">Ended</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Audience</span>
          <select name="audience" defaultValue={filters.audience ?? "all-audiences"} className="pvrd-select">
            <option value="all-audiences">All audiences</option>
            {Object.entries(audienceLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex min-w-0 flex-wrap items-end gap-2 lg:col-span-2">
          <Button type="submit">Search</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/admin/posts" />}>
            Reset
          </Button>
          <Button className="ml-auto" nativeButton={false} render={<Link href="/admin/posts/new" />}>
            <Plus data-icon="inline-start" />
            New post
          </Button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="pvrd-card p-6 text-sm text-muted-foreground">No posts match this search.</div>
      ) : (
        <div className="grid gap-3">
          {items.map((post) => {
            const cover = post.images[0];
            const label = post.title?.trim() || post.body.replace(/\s+/g, " ").slice(0, 90);
            return (
              <Link
                key={post.id}
                href={`/admin/posts/${post.id}`}
                className="pvrd-card flex flex-col gap-4 p-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between sm:p-4"
              >
                <div className="flex min-w-0 items-center gap-4">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover.url} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Newspaper className="size-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate font-heading font-semibold">{label}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {audienceLabels[post.audience as FeedPostAudience] ?? post.audience}
                      {post.pinned ? " · Pinned" : ""}
                      {post.images.length > 0 ? ` · ${post.images.length} ${post.images.length === 1 ? "photo" : "photos"}` : ""}
                      {post.publishAt ? ` · ${formatDateTime(post.publishAt)}` : ""}
                    </p>
                  </div>
                </div>
                <StatusBadge value={post.timing} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
