import Link from "next/link";
import { FeedPostCard } from "@/components/catalogue/feed-post-card";
import { SiteShell } from "@/components/catalogue/site-shell";
import { getUserSession } from "@/lib/auth/session";
import { getCompanySettings } from "@/lib/db/company";
import { formatDate } from "@/lib/format";
import { listInbox } from "@/lib/notifications/inbox";
import { listPublicFeedPosts } from "@/lib/posts/queries";
import { listOfferRows, offerIsCurrent } from "@/lib/records";

export default async function NewsFeedPage() {
  const account = await getUserSession();
  const [notifications, offers, posts, company] = await Promise.all([
    account ? listInbox(account) : Promise.resolve([]),
    listOfferRows(),
    listPublicFeedPosts(account?.userType),
    getCompanySettings(),
  ]);
  const coveredOffers = new Set(posts.filter((post) => post.linkType === "offer" && post.linkId).map((post) => post.linkId));
  const liveOffers = offers.filter(offerIsCurrent).filter((offer) => !coveredOffers.has(offer.id));

  return (
    <SiteShell>
      <main className="bg-[#f0f2f5] pb-28 md:pb-10">
        <div className="safe-gutter mx-auto max-w-[680px] pt-5 md:pt-8">
          <h1 className="font-heading text-2xl font-semibold text-[#050505]">News Feed</h1>
          <p className="mt-1 text-sm text-[#65676b]">Updates from {company.companyName.trim()}.</p>
        </div>

        <div className="mx-auto mt-4 flex max-w-[680px] flex-col gap-2 md:px-6">
          {liveOffers.length > 0
            ? liveOffers.map((offer) => (
                <Link
                  key={offer.id}
                  href="/products"
                  className="bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-colors hover:bg-[#f7f8fa] md:rounded-xl"
                >
                  <p className="text-[11px] font-medium tracking-wide text-[#65676b] uppercase">{offer.type}</p>
                  <p className="mt-0.5 text-[15px] font-semibold text-[#050505]">{offer.name}</p>
                  <p className="mt-0.5 text-sm text-[#65676b]">{offer.scope}</p>
                </Link>
              ))
            : null}

          {posts.length === 0 ? (
            <p className="bg-white px-4 py-5 text-sm text-[#65676b] md:rounded-xl">No posts yet.</p>
          ) : (
            posts.map((post) => <FeedPostCard key={post.id} post={post} companyName={company.companyName} />)
          )}

          <section className="mt-2 bg-white px-4 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.1)] md:rounded-xl">
            <h2 className="text-[15px] font-semibold text-[#050505]">For you</h2>
            {!account ? (
              <p className="mt-2 text-sm text-[#65676b]">
                <Link href="/login" className="font-semibold text-[#003c6c] underline-offset-2 hover:underline">
                  Sign in
                </Link>{" "}
                to see personalised notifications.
              </p>
            ) : notifications.length === 0 ? (
              <p className="mt-2 text-sm text-[#65676b]">No notifications yet.</p>
            ) : (
              <div className="mt-3 grid gap-3">
                {notifications.slice(0, 30).map((item) => (
                  <article key={item.id}>
                    <p className="text-[15px] font-semibold text-[#050505]">{item.title}</p>
                    {item.message ? <p className="mt-0.5 text-sm text-[#65676b]">{item.message}</p> : null}
                    <p className="mt-1 text-xs text-[#65676b]">{formatDate(item.createdAt)}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </SiteShell>
  );
}
