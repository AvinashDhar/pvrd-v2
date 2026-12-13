import { NextResponse } from "next/server";
import { absoluteUrl, requestAccount } from "@/lib/api/http";
import { getCompanySettings } from "@/lib/db/company";
import { parseDbDate } from "@/lib/format";
import { listPublicFeedPosts } from "@/lib/posts/queries";

function iso(value: Date | string) {
  const date = value instanceof Date ? value : parseDbDate(value);
  return (date ?? new Date()).toISOString();
}

export async function GET(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return access.response;

  const [posts, company] = await Promise.all([
    listPublicFeedPosts(access.account?.userType),
    getCompanySettings(),
  ]);

  return NextResponse.json({
    companyName: company.companyName.trim(),
    logoUrl: absoluteUrl(request, company.logoUrl) ?? absoluteUrl(request, "/logo.png"),
    data: posts.map((post) => ({
      id: post.id,
      title: post.title,
      body: post.body,
      pinned: post.pinned,
      publishedAt: iso(post.publishedAt),
      images: post.images.map((image) => absoluteUrl(request, image.url)).filter((url): url is string => Boolean(url)),
      cta: post.cta
        ? {
            label: post.cta.label,
            kind: post.linkType === "product" || post.linkType === "offer" || post.linkType === "catalogue" || post.linkType === "url"
              ? post.linkType
              : "url",
            href: post.cta.href.startsWith("/") ? absoluteUrl(request, post.cta.href) : post.cta.href,
            productId: post.linkType === "product" ? post.linkId : null,
          }
        : null,
    })),
  });
}
