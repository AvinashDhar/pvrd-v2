"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  activityLogs,
  catalogues,
  categories,
  feedPostAudiences,
  feedPostImages,
  feedPostLinkTypes,
  feedPostStatuses,
  feedPosts,
  galleryAssets,
  newId,
  offers,
  products,
  type FeedPostAudience,
  type FeedPostLinkType,
  type FeedPostStatus,
} from "@/lib/db/schema";
import { parseDbDate } from "@/lib/format";
import { flash } from "@/lib/flash";
import { formError } from "@/lib/forms";
import { maxPostImages } from "@/lib/posts/options";
import { getPost } from "@/lib/posts/queries";
import { readIstDateTime } from "@/lib/posts/time";
import { removeStoredImage, storeImage } from "@/lib/storage/images";

function refresh(id?: string) {
  revalidatePath("/admin/posts");
  revalidatePath("/news");
  if (id) revalidatePath(`/admin/posts/${id}`);
}

function ownedKey(key: string | null | undefined) {
  return Boolean(key && key.startsWith("posts/"));
}

export async function savePost(_previous: { error: string; field?: string } | null, formData: FormData) {
  const session = await getAdminSession();
  if (!session) return formError("Sign in again.");

  const id = String(formData.get("id") ?? "");
  const current = id ? await getPost(id) : null;
  if (id && !current) return formError("That post was not found.");

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audience = String(formData.get("audience") ?? "");
  const status = String(formData.get("status") ?? "draft");
  const linkType = String(formData.get("linkType") ?? "none");
  const linkId = String(formData.get("linkId") ?? "").trim();
  const linkUrl = String(formData.get("linkUrl") ?? "").trim();
  const ctaLabel = String(formData.get("ctaLabel") ?? "").trim();
  const pinned = formData.get("pinned") === "on";
  const publishAt = readIstDateTime(formData.get("publishAt"));
  const expiresAt = readIstDateTime(formData.get("expiresAt"));

  if (title.length > 200) return formError("Title must be 200 characters or fewer.", "title");
  if (!body) return formError("Write the post.", "body");
  if (body.length > 4000) return formError("Post must be 4000 characters or fewer.", "body");
  if (!feedPostAudiences.includes(audience as FeedPostAudience)) return formError("Choose who can see this post.", "audience");
  if (!feedPostStatuses.includes(status as FeedPostStatus)) return formError("Choose a valid status.", "status");
  if (!feedPostLinkTypes.includes(linkType as FeedPostLinkType)) return formError("Choose a valid button.", "linkType");
  if (formData.get("publishAt") && !publishAt) return formError("Enter a valid publish time.", "publishAt");
  if (formData.get("expiresAt") && !expiresAt) return formError("Enter a valid end time.", "expiresAt");
  if (publishAt && expiresAt && expiresAt <= publishAt) return formError("End time must be after the publish time.", "expiresAt");
  if (ctaLabel.length > 80) return formError("Button label must be 80 characters or fewer.", "ctaLabel");

  let resolvedLinkId: string | null = null;
  let resolvedUrl: string | null = null;
  if (linkType === "product") {
    if (!linkId) return formError("Choose the product this post opens.", "linkId");
    const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, linkId)).limit(1);
    if (!product) return formError("That product is no longer available.", "linkId");
    resolvedLinkId = product.id;
  } else if (linkType === "offer") {
    if (!linkId) return formError("Choose the offer this post opens.", "linkId");
    const [offer] = await db.select({ id: offers.id }).from(offers).where(eq(offers.id, linkId)).limit(1);
    if (!offer) return formError("That offer is no longer available.", "linkId");
    resolvedLinkId = offer.id;
  } else if (linkType === "catalogue") {
    if (!linkId) return formError("Choose the catalogue this post opens.", "linkId");
    const [category] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, linkId)).limit(1);
    const files = await db
      .select({ pdfUrl: catalogues.pdfUrl })
      .from(catalogues)
      .where(eq(catalogues.categoryId, linkId));
    if (!category || !files.some((file) => file.pdfUrl)) return formError("That catalogue does not have a PDF yet.", "linkId");
    resolvedLinkId = category.id;
  } else if (linkType === "url") {
    if (!linkUrl) return formError("Add the link this button opens.", "linkUrl");
    if (linkUrl.length > 500) return formError("Link must be 500 characters or fewer.", "linkUrl");
    let parsed: URL;
    try {
      parsed = new URL(linkUrl);
    } catch {
      return formError("Enter a full link starting with https://.", "linkUrl");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return formError("Enter a full link starting with https://.", "linkUrl");
    }
    resolvedUrl = parsed.toString();
  }

  const refs = formData.getAll("imageRef").map((value) => String(value));
  const uploads = formData.getAll("images").filter((file): file is File => file instanceof File && file.size > 0);
  if (refs.length + uploads.length > maxPostImages) {
    return formError(`A post can include up to ${maxPostImages} photos.`, "images");
  }

  const currentById = new Map((current?.images ?? []).map((image) => [image.id, image]));
  const galleryIds = refs
    .filter((ref) => ref.startsWith("gallery:"))
    .map((ref) => ref.slice("gallery:".length));
  const galleryRows = galleryIds.length
    ? await db
        .select({ id: galleryAssets.id, url: galleryAssets.url, objectKey: galleryAssets.objectKey })
        .from(galleryAssets)
        .where(inArray(galleryAssets.id, galleryIds))
    : [];
  const galleryById = new Map(galleryRows.map((row) => [row.id, row]));

  const ordered: { url: string; objectKey: string | null }[] = [];
  const seenUrls = new Set<string>();
  for (const ref of refs) {
    const splitAt = ref.indexOf(":");
    const source = splitAt === -1 ? "" : ref.slice(0, splitAt);
    const refId = splitAt === -1 ? "" : ref.slice(splitAt + 1);
    if (source === "existing") {
      const image = currentById.get(refId);
      if (!image) return formError("One of the photos is no longer on this post.", "images");
      if (seenUrls.has(image.url)) continue;
      seenUrls.add(image.url);
      ordered.push({ url: image.url, objectKey: image.objectKey });
    } else if (source === "gallery") {
      const asset = galleryById.get(refId);
      if (!asset) return formError("Choose photos from the gallery.", "images");
      if (seenUrls.has(asset.url)) continue;
      seenUrls.add(asset.url);
      ordered.push({ url: asset.url, objectKey: asset.objectKey });
    } else {
      return formError("One of the photos could not be saved.", "images");
    }
  }

  const postId = current?.id ?? newId();
  const uploaded: { url: string; objectKey: string }[] = [];
  try {
    for (const file of uploads) {
      const stored = await storeImage(file, { folder: "posts", id: postId });
      if (seenUrls.has(stored.url)) {
        await removeStoredImage(stored.url, stored.key);
        continue;
      }
      seenUrls.add(stored.url);
      uploaded.push({ url: stored.url, objectKey: stored.key });
      ordered.push({ url: stored.url, objectKey: stored.key });
    }
  } catch (error) {
    await Promise.all(uploaded.map((image) => removeStoredImage(image.url, image.objectKey)));
    return formError(error instanceof Error ? error.message : "Image upload failed.", "images");
  }

  const liveAt = status === "published" ? (publishAt ?? parseDbDate(current?.publishAt) ?? new Date()) : publishAt;
  const values = {
    title: title || null,
    body,
    audience: audience as FeedPostAudience,
    status: status as FeedPostStatus,
    pinned,
    linkType: linkType as FeedPostLinkType,
    linkId: resolvedLinkId,
    linkUrl: resolvedUrl,
    ctaLabel: ctaLabel || null,
    publishAt: liveAt,
    expiresAt,
    updatedAt: new Date(),
  };

  try {
    await db.transaction(async (tx) => {
      if (current) {
        await tx.update(feedPosts).set(values).where(eq(feedPosts.id, postId));
      } else {
        await tx.insert(feedPosts).values({ id: postId, authorAdminId: session.id, ...values });
      }
      await tx.delete(feedPostImages).where(eq(feedPostImages.postId, postId));
      if (ordered.length > 0) {
        await tx.insert(feedPostImages).values(
          ordered.map((image, index) => ({
            postId,
            url: image.url,
            objectKey: image.objectKey,
            sortOrder: index,
          })),
        );
      }
    });
  } catch (error) {
    await Promise.all(uploaded.map((image) => removeStoredImage(image.url, image.objectKey)));
    return formError(error instanceof Error ? error.message : "The post could not be saved.");
  }

  const keptKeys = new Set(ordered.map((image) => image.objectKey).filter(Boolean));
  const removed = (current?.images ?? []).filter((image) => ownedKey(image.objectKey) && !keptKeys.has(image.objectKey));
  await Promise.all(removed.map((image) => removeStoredImage(image.url, image.objectKey)));

  await db.insert(activityLogs).values({
    title: `${session.name} ${current ? "updated" : "added"} post ${title || body.slice(0, 80)}`,
    entityType: "post",
    entityId: postId,
  });
  refresh(postId);
  await flash("success", current ? "Post updated." : "Post added.");
  redirect(`/admin/posts/${postId}`);
}

export async function deletePost(formData: FormData) {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  const id = String(formData.get("id") ?? "");
  const post = await getPost(id);
  if (!post) {
    await flash("error", "That post is no longer available.");
    redirect("/admin/posts");
  }

  const owned = post.images.filter((image) => ownedKey(image.objectKey));
  await Promise.all(owned.map((image) => removeStoredImage(image.url, image.objectKey)));
  await db.delete(feedPosts).where(eq(feedPosts.id, id));
  await db.insert(activityLogs).values({
    title: `${session.name} deleted post ${post.title || post.body.slice(0, 80)}`,
    entityType: "post",
    entityId: id,
  });
  refresh();
  await flash("success", "Post deleted.");
  redirect("/admin/posts");
}
