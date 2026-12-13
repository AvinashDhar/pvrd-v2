import { desc } from "drizzle-orm";
import { PostForm } from "@/components/admin/post-form";
import { db } from "@/lib/db";
import { galleryAssets } from "@/lib/db/schema";
import { postLinkOptions } from "@/lib/posts/queries";

export default async function NewPostPage() {
  const [options, gallery] = await Promise.all([
    postLinkOptions(),
    db
      .select({ id: galleryAssets.id, name: galleryAssets.name, url: galleryAssets.url })
      .from(galleryAssets)
      .orderBy(desc(galleryAssets.createdAt)),
  ]);

  return <PostForm {...options} galleryAssets={gallery} />;
}
