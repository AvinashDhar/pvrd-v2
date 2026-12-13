import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { cataloguePdfHref } from "@/lib/catalogues/links";
import { db } from "@/lib/db";
import {
  catalogues,
  categories,
  feedPostImages,
  feedPosts,
  offers,
  products,
  type FeedPostAudience,
  type FeedPostLinkType,
  type UserType,
} from "@/lib/db/schema";
import { parseDbDate } from "@/lib/format";
import { defaultCtaLabel, postAudiences, type PostLinkOption } from "@/lib/posts/options";

export { audienceLabels, defaultCtaLabel, maxPostImages, postAudiences, postLinkTypes } from "@/lib/posts/options";

export type PostFilters = {
  q?: string;
  status?: string;
  audience?: string;
};

export type PostImage = {
  id: string;
  url: string;
  objectKey: string | null;
  sortOrder: number;
};

export function postTiming(
  post: { status: string; publishAt: Date | string | null; expiresAt: Date | string | null },
  now = new Date(),
) {
  if (post.status !== "published") return post.status;
  const start = parseDbDate(post.publishAt);
  const end = parseDbDate(post.expiresAt);
  if (start && start > now) return "scheduled";
  if (end && end < now) return "ended";
  return "published";
}

export function audiencesFor(userType: UserType | null | undefined) {
  const values: FeedPostAudience[] = ["all"];
  if (userType === "retailer" || userType === "contractor") values.push("trade", userType);
  else if (userType === "consumer") values.push("consumer");
  return values;
}

function likeTerm(value?: string) {
  const q = value?.trim();
  if (!q) return null;
  return `%${q.replace(/[%_]/g, "").toLowerCase()}%`;
}

async function imagesByPost(postIds: string[]) {
  const grouped = new Map<string, PostImage[]>();
  if (postIds.length === 0) return grouped;
  const rows = await db
    .select({
      id: feedPostImages.id,
      postId: feedPostImages.postId,
      url: feedPostImages.url,
      objectKey: feedPostImages.objectKey,
      sortOrder: feedPostImages.sortOrder,
    })
    .from(feedPostImages)
    .where(inArray(feedPostImages.postId, postIds))
    .orderBy(asc(feedPostImages.sortOrder));
  for (const row of rows) {
    const list = grouped.get(row.postId) ?? [];
    list.push({ id: row.id, url: row.url, objectKey: row.objectKey, sortOrder: row.sortOrder });
    grouped.set(row.postId, list);
  }
  return grouped;
}

export async function listAdminPosts(filters: PostFilters = {}) {
  const conditions = [];
  const term = likeTerm(filters.q);
  if (term) {
    conditions.push(sql`(lower(${feedPosts.title}) like ${term} or lower(${feedPosts.body}) like ${term})`);
  }
  if (filters.audience && filters.audience !== "all-audiences" && postAudiences.includes(filters.audience as FeedPostAudience)) {
    conditions.push(eq(feedPosts.audience, filters.audience as FeedPostAudience));
  }
  const status = filters.status ?? "all";
  if (status === "draft" || status === "archived") conditions.push(eq(feedPosts.status, status));
  if (status === "published" || status === "scheduled" || status === "ended") {
    conditions.push(eq(feedPosts.status, "published"));
  }

  const rows = await db
    .select()
    .from(feedPosts)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(feedPosts.pinned), desc(feedPosts.createdAt));

  const visible =
    status === "published" || status === "scheduled" || status === "ended"
      ? rows.filter((row) => postTiming(row) === status)
      : rows;
  const images = await imagesByPost(visible.map((row) => row.id));
  return visible.map((row) => ({
    ...row,
    images: images.get(row.id) ?? [],
    timing: postTiming(row),
  }));
}

export async function postStats() {
  const rows = await db
    .select({
      status: feedPosts.status,
      publishAt: feedPosts.publishAt,
      expiresAt: feedPosts.expiresAt,
    })
    .from(feedPosts);
  return {
    total: rows.length,
    published: rows.filter((row) => postTiming(row) === "published").length,
    scheduled: rows.filter((row) => postTiming(row) === "scheduled").length,
    drafts: rows.filter((row) => row.status === "draft").length,
  };
}

export async function getPost(id: string) {
  const [row] = await db.select().from(feedPosts).where(eq(feedPosts.id, id)).limit(1);
  if (!row) return null;
  const images = await imagesByPost([row.id]);
  return { ...row, images: images.get(row.id) ?? [] };
}

export async function postLinkOptions() {
  const [productRows, offerRows, catalogueRows] = await Promise.all([
    db.select({ id: products.id, name: products.name, sku: products.sku }).from(products).orderBy(products.name),
    db.select({ id: offers.id, name: offers.name }).from(offers).orderBy(offers.name),
    db
      .select({ id: categories.id, name: categories.name, pdfUrl: catalogues.pdfUrl })
      .from(categories)
      .innerJoin(catalogues, eq(catalogues.categoryId, categories.id))
      .orderBy(categories.name),
  ]);
  const cataloguesById = new Map<string, PostLinkOption>();
  for (const row of catalogueRows) {
    if (!row.pdfUrl || cataloguesById.has(row.id)) continue;
    cataloguesById.set(row.id, { id: row.id, label: row.name });
  }
  return {
    products: productRows.map((row) => ({ id: row.id, label: row.sku ? `${row.name} (${row.sku})` : row.name })),
    offers: offerRows.map((row) => ({ id: row.id, label: row.name })),
    catalogues: [...cataloguesById.values()],
  };
}

export type PublicPostCta = { href: string; label: string; external: boolean };

export type PublicFeedPost = {
  id: string;
  title: string | null;
  body: string;
  pinned: boolean;
  publishedAt: Date | string;
  images: { id: string; url: string }[];
  cta: PublicPostCta | null;
  linkType: string;
  linkId: string | null;
};

function safeHttpUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function ctasFor(
  rows: { id: string; linkType: string; linkId: string | null; linkUrl: string | null; ctaLabel: string | null }[],
) {
  const productIds = rows.filter((row) => row.linkType === "product" && row.linkId).map((row) => row.linkId!);
  const offerIds = rows.filter((row) => row.linkType === "offer" && row.linkId).map((row) => row.linkId!);
  const categoryIds = rows.filter((row) => row.linkType === "catalogue" && row.linkId).map((row) => row.linkId!);

  const [productRows, offerRows, categoryRows, catalogueRows] = await Promise.all([
    productIds.length
      ? db
          .select({ id: products.id })
          .from(products)
          .where(and(inArray(products.id, productIds), eq(products.status, "active")))
      : Promise.resolve([]),
    offerIds.length
      ? db.select({ id: offers.id }).from(offers).where(inArray(offers.id, offerIds))
      : Promise.resolve([]),
    categoryIds.length
      ? db
          .select({ id: categories.id, slug: categories.slug, status: categories.status })
          .from(categories)
          .where(inArray(categories.id, categoryIds))
      : Promise.resolve([]),
    categoryIds.length
      ? db
          .select({
            categoryId: catalogues.categoryId,
            pdfUrl: catalogues.pdfUrl,
            generatedAt: catalogues.generatedAt,
          })
          .from(catalogues)
          .where(inArray(catalogues.categoryId, categoryIds))
      : Promise.resolve([]),
  ]);

  const activeProducts = new Set(productRows.map((row) => row.id));
  const knownOffers = new Set(offerRows.map((row) => row.id));
  const categoriesById = new Map(categoryRows.map((row) => [row.id, row]));
  const pdfByCategory = new Map<string, { generatedAt: Date | string | null }>();
  for (const file of catalogueRows) {
    if (!file.pdfUrl) continue;
    const current = pdfByCategory.get(file.categoryId);
    const nextAt = parseDbDate(file.generatedAt)?.getTime() ?? 0;
    const currentAt = current ? (parseDbDate(current.generatedAt)?.getTime() ?? 0) : -1;
    if (!current || nextAt >= currentAt) pdfByCategory.set(file.categoryId, { generatedAt: file.generatedAt });
  }

  const result = new Map<string, PublicPostCta>();
  for (const row of rows) {
    const label = row.ctaLabel?.trim() || defaultCtaLabel[row.linkType as FeedPostLinkType] || "Open";
    if (row.linkType === "product" && row.linkId && activeProducts.has(row.linkId)) {
      result.set(row.id, { href: `/products/${row.linkId}`, label, external: false });
    } else if (row.linkType === "offer" && row.linkId && knownOffers.has(row.linkId)) {
      result.set(row.id, { href: "/products", label, external: false });
    } else if (row.linkType === "catalogue" && row.linkId) {
      const category = categoriesById.get(row.linkId);
      const pdf = pdfByCategory.get(row.linkId);
      if (category?.status === "active" && pdf) {
        result.set(row.id, { href: cataloguePdfHref(row.linkId, pdf.generatedAt, true), label, external: true });
      } else if (category?.status === "active" && category.slug) {
        result.set(row.id, { href: `/products?category=${category.slug}`, label, external: false });
      }
    } else if (row.linkType === "url") {
      const href = safeHttpUrl(row.linkUrl);
      if (href) result.set(row.id, { href, label, external: true });
    }
  }
  return result;
}

export async function listPublicFeedPosts(userType: UserType | null | undefined) {
  const now = new Date();
  const rows = await db
    .select()
    .from(feedPosts)
    .where(
      and(
        eq(feedPosts.status, "published"),
        inArray(feedPosts.audience, audiencesFor(userType)),
        or(isNull(feedPosts.publishAt), lte(feedPosts.publishAt, now)),
        or(isNull(feedPosts.expiresAt), gte(feedPosts.expiresAt, now)),
      ),
    )
    .orderBy(desc(feedPosts.pinned), desc(sql`coalesce(${feedPosts.publishAt}, ${feedPosts.createdAt})`))
    .limit(40);

  const [images, ctas] = await Promise.all([imagesByPost(rows.map((row) => row.id)), ctasFor(rows)]);
  return rows.map((row): PublicFeedPost => ({
    id: row.id,
    title: row.title,
    body: row.body,
    pinned: row.pinned,
    publishedAt: row.publishAt ?? row.createdAt,
    images: (images.get(row.id) ?? []).map((image) => ({ id: image.id, url: image.url })),
    cta: ctas.get(row.id) ?? null,
    linkType: row.linkType,
    linkId: row.linkId,
  }));
}
