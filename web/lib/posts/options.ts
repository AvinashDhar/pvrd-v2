import type { FeedPostAudience, FeedPostLinkType } from "@/lib/db/schema";

export const postAudiences = ["all", "trade", "retailer", "contractor", "consumer"] as const;
export const postLinkTypes = ["none", "product", "offer", "catalogue", "url"] as const;
export const maxPostImages = 6;

export const audienceLabels: Record<FeedPostAudience, string> = {
  all: "Everyone",
  trade: "Retailers and contractors",
  retailer: "Retailers",
  contractor: "Contractors",
  consumer: "Consumers",
};

export const defaultCtaLabel: Record<FeedPostLinkType, string> = {
  none: "",
  product: "View product",
  offer: "View products",
  catalogue: "View catalogue",
  url: "Open link",
};

export type PostLinkOption = { id: string; label: string };
