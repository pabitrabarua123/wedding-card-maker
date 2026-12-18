import { requireAccount } from "@/lib/access"
import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation"
import { Shell } from "@/components/studio-ui"
import { GuestList } from "@/components/guest-list"
import { draftSchema } from "@/lib/studio"
import Link from "next/link"
export const dynamic = "force-dynamic"
export default async function Guests({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAccount("/dashboard")
  const { id } = await params
  const item = await prisma.invitation.findFirst({
    where: { id, ownerId: user.id },
    include: { guests: { orderBy: { name: "asc" } } },
  })
  if (!item) notFound()
  return (
    <Shell plan={user.plan} admin={user.admin}>
      <div className="wrap stack">
        <Link href="/dashboard">← Dashboard</Link>
        <h1>{item.title}</h1>
        <div className="row">
          <Link className="btn" href={"/editor?id=" + id}>
            Edit invitation
          </Link>
          {item.published && (
            <Link className="btn" href={"/w/" + item.slug}>
              Visit website
            </Link>
          )}
        </div>
        {user.plan < 2 ? (
          <Link href="/pricing">Unlock guest management with Royal →</Link>
        ) : (
          <GuestList
            id={id}
            draft={draftSchema.parse(item.draft)}
            slug={item.published ? item.slug : null}
            views={item.views}
            guests={item.guests}
            plan={user.plan}
          />
        )}
      </div>
    </Shell>
  )
}
