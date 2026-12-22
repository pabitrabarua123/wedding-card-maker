import { catalog, requireAccount } from "@/lib/access"
import { availability } from "@/lib/ai-jobs"
import { prisma } from "@/lib/prisma"
import { Shell } from "@/components/studio-ui"
import { Generator } from "@/components/generator"
import "./generator.css"
export const dynamic = "force-dynamic"
export const metadata = { title: "Create with AI · Wedify" }

export default async function GeneratorPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const user = await requireAccount("/create-with-ai")
  const { job } = await searchParams
  const [access, { designs }, recent] = await Promise.all([
    availability(user),
    catalog(),
    prisma.generationJob.findMany({
      where: {
        ownerId: user.id,
        status: { in: ["queued", "running", "ready"] },
        createdAt: { gte: new Date(Date.now() - 86400000) },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, createdAt: true, status: true },
    }),
  ])
  const samples = ["engagement", "reception", "anniversary"].flatMap((id) =>
    designs.filter((d) => !d.premium && d.id === id).map((d) => d.page),
  )
  return (
    <Shell plan={user.plan} admin={user.admin}>
      <Generator
        jobId={typeof job === "string" ? job : undefined}
        samples={samples}
        access={access}
        recent={recent}
      />
    </Shell>
  )
}
