import Link from "next/link";
import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { PostForm } from "@/components/admin/post-form";
import { Button } from "@/components/ui/button";
import { deletePost } from "@/lib/actions/posts";
import { db } from "@/lib/db";
import { galleryAssets } from "@/lib/db/schema";
import { getPost, postLinkOptions } from "@/lib/posts/queries";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [post, options, gallery] = await Promise.all([
    getPost(id),
    postLinkOptions(),
    db
      .select({ id: galleryAssets.id, name: galleryAssets.name, url: galleryAssets.url })
      .from(galleryAssets)
      .orderBy(desc(galleryAssets.createdAt)),
  ]);
  if (!post) notFound();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" nativeButton={false} render={<Link href="/admin/posts" />}>
          All posts
        </Button>
        <ConfirmForm action={deletePost} message="Delete this post permanently? This cannot be undone.">
          <input type="hidden" name="id" value={post.id} />
          <Button type="submit" variant="destructive">
            Delete
          </Button>
        </ConfirmForm>
      </div>
      <PostForm post={post} {...options} galleryAssets={gallery} />
    </div>
  );
}
