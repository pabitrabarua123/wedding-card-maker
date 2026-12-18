import { Prisma } from "@prisma/client"
import { catalog, requireAccount } from "@/lib/access"
import { prisma } from "@/lib/prisma"
import { Shell, Action } from "@/components/studio-ui"
import { reconcile } from "@/lib/billing"
import { plans } from "@/lib/studio"
import { Profile } from "@/components/account-controls"
import Link from "next/link"
export const dynamic = "force-dynamic"
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>
}) {
  let user = await requireAccount("/dashboard")
  const { session_id } = await searchParams
  const returned =
    typeof session_id === "string" && session_id.startsWith("cs_")
      ? user.orders.find((order) => order.providerId === session_id)
      : undefined
  let notice = ""
  if (returned) {
    if (returned.status === "pending") {
      try {
        await reconcile(returned)
        user = await requireAccount("/dashboard")
      } catch {
        notice = "We couldn’t confirm the payment yet. Check the order below before paying again."
      }
    }
    const status = user.orders.find((order) => order.id === returned.id)?.status
    if (!notice)
      notice =
        status === "paid"
          ? "Payment confirmed. Your " + plans[returned.plan].name + " plan is active."
          : status === "pending"
            ? "Stripe is still processing your payment. Check the order below for updates."
            : "Payment status is " + status + "."
  }
  const items = await prisma.invitation.findMany({
    where: { ownerId: user.id },
    select: {
      id: true,
      title: true,
      slug: true,
      views: true,
      updatedAt: true,
      _count: { select: { guests: true } },
    },
    orderBy: { updatedAt: "desc" },
  })
  const live = await prisma.invitation.findMany({
    where: { ownerId: user.id, published: { not: Prisma.DbNull } },
    select: { id: true },
  })
  const { designs } = await catalog()
  return (
    <Shell admin={user.admin} plan={user.plan}>
      <div className="wrap stack">
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        <span className="eyebrow">Your workspace · {plans[user.plan].name}</span>
        <div className="row spread">
          <h1>{user.name ? "Welcome, " + user.name : "My invitations"}</h1>
          <Link className="primary" href="/templates">
            + Create invitation
          </Link>
        </div>
        <div className="gridCards">
          {!items.length && (
            <Link href="/templates" className="panel">
              Choose your first template →
            </Link>
          )}
          {items.map((item) => {
            const published = live.some((l) => l.id === item.id)
            return (
              <section key={item.id} className="panel stack">
                <div className="row spread">
                  <span className="tag">{published ? "Published" : "Draft"}</span>
                  <small>{item.updatedAt.toLocaleDateString("en-IN")}</small>
                </div>
                <h2>{item.title}</h2>
                <p>
                  {item.views} views · {item._count.guests} guests
                </p>
                <div className="row">
                  <Link className="primary" href={"/editor?id=" + item.id}>
                    Edit
                  </Link>
                  <Link className="btn" href={"/dashboard/" + item.id}>
                    Guests & RSVP
                  </Link>
                  {published && <Link href={"/w/" + item.slug}>Website ↗</Link>}
                </div>
                <div className="row">
                  {published && (
                    <Action
                      action="unpublish"
                      data={{ id: item.id }}
                      confirmText="Turn off the website and guest links?"
                    >
                      Unpublish
                    </Action>
                  )}
                  <Action
                    action="delete"
                    data={{ id: item.id }}
                    confirmText="Permanently delete this invitation, its website, guests and replies?"
                  >
                    Delete
                  </Action>
                </div>
              </section>
            )
          })}
        </div>
        <div className="split">
          <section className="panel stack">
            <h2>Favorites</h2>
            {designs
              .filter((d) => user.favorites.includes(d.id))
              .map((d) => (
                <Link key={d.id} href={"/editor?template=" + d.id}>
                  {d.name} →
                </Link>
              ))}
            <Link href="/templates">Browse templates →</Link>
          </section>
          <section className="panel stack">
            <h2>Purchases & access</h2>
            <p>
              {user.plan > 0
                ? "Your plan includes all premium invitation designs."
                : "You have access to free designs."}
            </p>
            {user.orders.map((o) => (
              <div key={o.id} className="row">
                {plans[o.plan].name} · ₹{o.amount / 100} · {o.status}{" "}
                {o.status === "pending" && o.providerId?.startsWith("cs_") && (
                  <Action action="sync" data={{ id: o.id }}>
                    Check payment
                  </Action>
                )}
              </div>
            ))}
            <Link href="/pricing">View plans →</Link>
          </section>
        </div>
        <Profile name={user.name || ""} email={user.email} />
      </div>
    </Shell>
  )
}
