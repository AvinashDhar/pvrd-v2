import Link from "next/link";
import { Globe, Pin } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import type { PublicFeedPost, PublicPostCta } from "@/lib/posts/queries";
import { cn } from "@/lib/utils";

function Photo({
  image,
  alt,
  frameClassName,
  imageClassName,
  overlay,
}: {
  image: { id: string; url: string };
  alt: string;
  frameClassName?: string;
  imageClassName: string;
  overlay?: string;
}) {
  return (
    <div className={cn("relative min-h-0 overflow-hidden bg-[#e4e6eb]", frameClassName)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.url} alt={alt} className={cn("block w-full object-cover", imageClassName)} />
      {overlay ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-3xl font-semibold text-white">
          {overlay}
        </span>
      ) : null}
    </div>
  );
}

function PhotoGrid({ images, title }: { images: { id: string; url: string }[]; title: string }) {
  const shown = images.slice(0, 4);
  const extra = images.length - shown.length;
  const alt = (index: number) => (title ? `${title} photo ${index + 1}` : `Post photo ${index + 1}`);
  const overlay = extra > 0 ? `+${extra}` : undefined;

  if (shown.length === 1) {
    return <Photo image={shown[0]} alt={alt(0)} imageClassName="aspect-[3/2] max-h-[32rem]" />;
  }

  if (shown.length === 3) {
    const photoStyle = { height: "100%", width: "100%", objectFit: "cover" as const };
    return (
      <div className="grid grid-cols-2 gap-0.5 bg-[#f0f2f5]" style={{ gridTemplateRows: "9.5rem 9.5rem" }}>
        <div className="relative overflow-hidden bg-[#e4e6eb]" style={{ gridRow: "1 / span 2" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown[0].url} alt={alt(0)} style={photoStyle} />
        </div>
        <div className="relative overflow-hidden bg-[#e4e6eb]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown[1].url} alt={alt(1)} style={photoStyle} />
        </div>
        <div className="relative overflow-hidden bg-[#e4e6eb]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown[2].url} alt={alt(2)} style={photoStyle} />
          {overlay ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-3xl font-semibold text-white">
              {overlay}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-0.5 bg-[#f0f2f5]">
      {shown.map((image, index) => (
        <Photo
          key={image.id}
          image={image}
          alt={alt(index)}
          imageClassName="aspect-square"
          overlay={index === shown.length - 1 ? overlay : undefined}
        />
      ))}
    </div>
  );
}

function PostLink({ cta }: { cta: PublicPostCta }) {
  const className = "block bg-[#f0f2f5] px-4 py-3 no-underline transition-colors hover:bg-[#e4e6eb]";
  const body = (
    <>
      <p className="text-[11px] font-medium tracking-wide text-[#65676b] uppercase">OM PVRD</p>
      <p className="mt-0.5 text-[15px] font-semibold text-[#050505]">{cta.label}</p>
    </>
  );
  if (cta.external) {
    return (
      <a href={cta.href} target="_blank" rel="noreferrer" className={className}>
        {body}
      </a>
    );
  }
  return (
    <Link href={cta.href} className={className}>
      {body}
    </Link>
  );
}

export function FeedPostCard({
  post,
  companyName,
}: {
  post: PublicFeedPost;
  companyName: string;
}) {
  return (
    <article className="overflow-hidden bg-white shadow-[0_1px_2px_rgba(0,0,0,0.1)] md:rounded-xl">
      {post.pinned ? (
        <p className="flex items-center gap-1.5 px-4 pt-3 text-[13px] font-semibold text-[#65676b]">
          <Pin className="size-3.5" aria-hidden="true" />
          Pinned post
        </p>
      ) : null}
      <header className={cn("flex items-center gap-2.5 px-4", post.pinned ? "pt-2" : "pt-3")}>
        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-black/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-6 w-auto object-contain" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-5 font-semibold text-[#050505]">{companyName.trim()}</p>
          <p className="flex items-center gap-1 text-[13px] leading-4 text-[#65676b]">
            <span>{formatRelativeTime(post.publishedAt)}</span>
            <span aria-hidden="true">·</span>
            <Globe className="size-3" aria-label="Public" />
          </p>
        </div>
      </header>
      <div className="px-4 pt-2 pb-3 text-[15px] leading-snug whitespace-pre-wrap text-[#050505]">
        {post.title ? <p className="mb-1 font-semibold">{post.title}</p> : null}
        {post.body}
      </div>
      {post.images.length > 0 ? <PhotoGrid images={post.images} title={post.title ?? ""} /> : null}
      {post.cta ? <PostLink cta={post.cta} /> : null}
    </article>
  );
}
