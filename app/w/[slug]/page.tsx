import { publicSite } from "@/lib/access"
import { notFound } from "next/navigation"
import { WeddingSite } from "@/components/wedding-site"
import { personalize } from "@/lib/studio"
export const dynamic = "force-dynamic"
export const metadata = {
  title: "You're invited · Wedify",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
}
export default async function Wedding({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ guest?: string }>
}) {
  const { slug } = await params
  const { guest: token } = await searchParams
  const result = await publicSite(slug, token)
  if (!result) notFound()
  const { guest, draft } = result
  return (
    <WeddingSite
      slug={slug}
      token={token}
      name={guest?.name || ""}
      draft={{ ...draft, pages: draft.pages.map((p) => personalize(p, guest?.name || "friend")) }}
    />
  )
}
