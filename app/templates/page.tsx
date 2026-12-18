import { account, catalog } from "@/lib/access"
import { Shell } from "@/components/studio-ui"
import { Gallery } from "@/components/gallery"
export const dynamic = "force-dynamic"
export default async function Templates({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const user = await account()
  const { designs, groups } = await catalog()
  const requested = (await searchParams).category
  return (
    <Shell plan={user?.plan} admin={user?.admin}>
      <Gallery
        designs={designs}
        favorites={user?.favorites}
        start={groups.find((g) => g.name.toLowerCase() === requested?.toLowerCase())?.name || "All"}
      />
    </Shell>
  )
}
