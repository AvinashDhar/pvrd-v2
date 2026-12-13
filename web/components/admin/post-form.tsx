"use client";

import { useActionState, useMemo, useState } from "react";
import { ActionForm, FieldIssue, FormBanner, FormField } from "@/components/action-form";
import { GalleryPicker, type GalleryPick } from "@/components/admin/gallery-picker";
import { ImageDropzone } from "@/components/admin/image-dropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { savePost } from "@/lib/actions/posts";
import { audienceLabels, defaultCtaLabel, maxPostImages, type PostLinkOption } from "@/lib/posts/options";
import { formatIstDateTimeInput } from "@/lib/posts/time";

type ChosenImage = { key: string; source: "existing" | "gallery"; id: string; url: string };

export function PostForm({
  post,
  products,
  offers,
  catalogues,
  galleryAssets,
}: {
  post?: {
    id: string;
    title: string | null;
    body: string;
    audience: string;
    status: string;
    pinned: boolean;
    linkType: string;
    linkId: string | null;
    linkUrl: string | null;
    ctaLabel: string | null;
    publishAt: Date | string | null;
    expiresAt: Date | string | null;
    images: { id: string; url: string }[];
  };
  products: PostLinkOption[];
  offers: PostLinkOption[];
  catalogues: PostLinkOption[];
  galleryAssets: GalleryPick[];
}) {
  const [state, action] = useActionState(savePost, null);
  const [linkType, setLinkType] = useState(post?.linkType ?? "none");
  const [linkId, setLinkId] = useState(post?.linkId ?? "");
  const [images, setImages] = useState<ChosenImage[]>(
    () => post?.images.map((image) => ({ key: image.id, source: "existing" as const, id: image.id, url: image.url })) ?? [],
  );

  const linkOptions = useMemo(() => {
    if (linkType === "product") return products;
    if (linkType === "offer") return offers;
    if (linkType === "catalogue") return catalogues;
    return [];
  }, [catalogues, linkType, offers, products]);

  function moveImage(index: number, direction: -1 | 1) {
    setImages((current) => {
      const next = index + direction;
      if (next < 0 || next >= current.length) return current;
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }

  return (
    <ActionForm action={action} state={state} className="pvrd-card max-w-3xl space-y-5 p-4 sm:p-6">
      {post ? <input type="hidden" name="id" value={post.id} /> : null}
      {images.map((image) => (
        <input key={image.key} type="hidden" name="imageRef" value={`${image.source}:${image.id}`} />
      ))}
      <FormBanner state={state} />
      <FormField label="Title" name="title" state={state} hint="Optional. The post text is what people read first.">
        <Input name="title" defaultValue={post?.title ?? ""} maxLength={200} placeholder="New collection, scheme, or update" />
      </FormField>
      <FormField label="Post" name="body" state={state} required hint="Shown on the news feed the way a company page shows an update.">
        <Textarea name="body" defaultValue={post?.body ?? ""} maxLength={4000} rows={6} required />
      </FormField>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-sm font-medium">Photos</p>
          <p className="text-xs text-muted-foreground">Up to {maxPostImages}. New uploads are added after these.</p>
        </div>
        {images.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((image, index) => (
              <div key={image.key} className="min-w-0 space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" className="aspect-[3/2] w-full rounded-lg border border-border object-cover" />
                <div className="grid grid-cols-2 gap-1">
                  <Button type="button" variant="outline" size="sm" className="w-full px-1" onClick={() => moveImage(index, -1)} disabled={index === 0}>
                    Up
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="w-full px-1" onClick={() => moveImage(index, 1)} disabled={index === images.length - 1}>
                    Down
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="col-span-2 w-full px-1"
                    onClick={() => setImages((current) => current.filter((item) => item.key !== image.key))}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No photos yet. A text-only post is fine.</p>
        )}
        <ImageDropzone name="images" multiple label={post ? "Add photos" : "Upload photos"} invalid={state?.field === "images"} />
        <GalleryPicker
          assets={galleryAssets}
          onPick={(asset) => {
            setImages((current) => {
              if (current.length >= maxPostImages) return current;
              if (current.some((item) => item.url === asset.url || (item.source === "gallery" && item.id === asset.id))) return current;
              return [...current, { key: `gallery:${asset.id}`, source: "gallery", id: asset.id, url: asset.url }];
            });
          }}
        />
        <FieldIssue state={state} name="images" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Who can see it" name="audience" state={state} required>
          <select name="audience" defaultValue={post?.audience ?? "all"} className="pvrd-select">
            {Object.entries(audienceLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Status" name="status" state={state} required hint="Drafts stay in admin. Published posts appear when their time window is open.">
          <select name="status" defaultValue={post?.status ?? "draft"} className="pvrd-select">
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </FormField>
        <FormField label="Publish time" name="publishAt" state={state} hint="India time. Leave empty to publish immediately.">
          <Input name="publishAt" type="datetime-local" defaultValue={formatIstDateTimeInput(post?.publishAt)} />
        </FormField>
        <FormField label="End time" name="expiresAt" state={state} hint="Optional. The post leaves the feed after this time.">
          <Input name="expiresAt" type="datetime-local" defaultValue={formatIstDateTimeInput(post?.expiresAt)} />
        </FormField>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="pinned" defaultChecked={post?.pinned} className="size-4 accent-primary" />
        Pin to the top of the news feed
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Button" name="linkType" state={state} hint="Optional. Sends people to a product, offer, catalogue, or link.">
          <select
            name="linkType"
            value={linkType}
            className="pvrd-select"
            onChange={(event) => {
              setLinkType(event.target.value);
              setLinkId("");
            }}
          >
            <option value="none">No button</option>
            <option value="product">Product</option>
            <option value="offer">Offer</option>
            <option value="catalogue">Catalogue</option>
            <option value="url">Web link</option>
          </select>
        </FormField>
        {linkType === "url" ? (
          <FormField label="Link" name="linkUrl" state={state} required>
            <Input name="linkUrl" type="url" defaultValue={post?.linkUrl ?? ""} placeholder="https://" maxLength={500} />
          </FormField>
        ) : linkType !== "none" ? (
          <FormField label="Opens" name="linkId" state={state} required>
            <select name="linkId" value={linkId} className="pvrd-select" onChange={(event) => setLinkId(event.target.value)}>
              <option value="">Choose</option>
              {linkOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>
        ) : (
          <input type="hidden" name="linkId" value="" />
        )}
        {linkType !== "none" ? (
          <FormField
            label="Button label"
            name="ctaLabel"
            state={state}
            hint={`Leave empty to use “${defaultCtaLabel[linkType as keyof typeof defaultCtaLabel] || "Open"}”.`}
            className="sm:col-span-2"
          >
            <Input name="ctaLabel" defaultValue={post?.ctaLabel ?? ""} maxLength={80} placeholder={defaultCtaLabel[linkType as keyof typeof defaultCtaLabel]} />
          </FormField>
        ) : null}
      </div>

      <div className="flex justify-end">
        <Button type="submit">{post ? "Save post" : "Create post"}</Button>
      </div>
    </ActionForm>
  );
}
