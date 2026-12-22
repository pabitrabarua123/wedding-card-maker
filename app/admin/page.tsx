import { catalog, requireAccount } from "@/lib/access"
import { prisma } from "@/lib/prisma"
import { plans } from "@/lib/studio"
import { Shell, Action } from "@/components/studio-ui"
import { freeLifetimeLimit } from "@/lib/ai-settings"
import { AdminForms, AISettingsForm } from "@/components/admin-forms"
import Link from "next/link"
export const dynamic = "force-dynamic"
export default async function Admin() {
  const admin = await requireAccount("/admin", true)
  const [{ designs, groups }, users, orders, coupons, inbox, usage, ai, freeLimit] = await Promise.all([
    catalog(true),
    prisma.user.findMany({
      select: { email: true, id: true, blocked: true, _count: { select: { invitations: true } } },
    }),
    prisma.purchase.findMany({
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.coupon.findMany(),
    prisma.inquiry.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.invitation.aggregate({ _count: true, _sum: { views: true } }),
    prisma.aIUsage.aggregate({
      where: { createdAt: { gte: new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z") } },
      _sum: { microUsd: true, inputTokens: true, outputTokens: true },
      _count: true,
    }),
    freeLifetimeLimit(),
  ])
  return (
    <Shell admin plan={admin.plan}>
      <div className="wrap stack">
        <h1>Administration</h1>
        <div className="metrics">
          {[
            [users.length, "Accounts"],
            [usage._count, "Invitations"],
            [usage._sum.views || 0, "Views"],
            [
              "₹" + orders.reduce((sum, o) => sum + (o.status === "paid" ? o.amount : 0), 0) / 100,
              "Paid orders · value",
            ],
          ].map(([v, l]) => (
            <div key={l}>
              <b>{v}</b>
              {l}
            </div>
          ))}
        </div>
        <p className="notice">
          AI usage today (UTC) · {ai._count} attempts · {ai._sum.inputTokens || 0} input tokens ·{" "}
          {ai._sum.outputTokens || 0} output tokens · ${((ai._sum.microUsd || 0) / 1000000).toFixed(4)}{" "}
          estimated including reservations
        </p>
        <AISettingsForm limit={freeLimit} />
        <section className="panel stack">
          <div className="row spread">
            <h2>Template library</h2>
            <Link href="/editor?design=new" className="primary">
              Create design
            </Link>
          </div>
          {designs.map((d) => (
            <div className="row spread" key={d.id}>
              <Link href={"/editor?design=" + d.id}>
                {d.name} · {d.category} · {d.premium ? "Premium" : "Free"} ↗
              </Link>
              <Action action="visibility" data={{ id: d.id, active: !d.active }}>
                {d.active ? "Hide" : "Restore"}
              </Action>
            </div>
          ))}
        </section>
        <AdminForms />
        <div className="split">
          <div className="stack panel">
            <h2>Categories</h2>
            {groups.map((g) => (
              <div className="row spread" key={g.name}>
                {g.name}
                <Action action="category" data={{ name: g.name, active: !g.active }}>
                  {g.active ? "Hide" : "Show"}
                </Action>
              </div>
            ))}
          </div>
          <div className="stack panel">
            <h2>Discounts</h2>
            {coupons.map((c) => (
              <div className="row spread" key={c.code}>
                {c.code} · {c.percent}%
                <Action action="coupon" data={{ ...c, active: !c.active }}>
                  {c.active ? "Disable" : "Activate"}
                </Action>
              </div>
            ))}
          </div>
        </div>
        <section className="panel stack">
          <h2>Accounts</h2>
          {users.map((u) => (
            <div className="row spread" key={u.id}>
              {u.email} · {u._count.invitations} invitations{" "}
              {admin.id !== u.id && (
                <Action
                  action="block"
                  data={{ id: u.id, blocked: !u.blocked }}
                  confirmText="Change account and website access?"
                >
                  {u.blocked ? "Restore" : "Block"}
                </Action>
              )}
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h2>Orders</h2>
          {orders.map((o) => (
            <div key={o.id} className="row spread">
              {o.user.email} · {plans[o.plan].name} · ₹{o.amount / 100} · {o.status} ·{" "}
              {o.code || o.providerId || o.id}{" "}
              {o.providerId?.startsWith("cs_") && (
                <Action action="sync" data={{ id: o.id }}>
                  Sync payment
                </Action>
              )}
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h2>Contact inbox</h2>
          {inbox.map((m) => (
            <details key={m.id}>
              <summary>
                {m.closed ? "Closed" : "Open"} · {m.subject} · {m.name}
              </summary>
              <p>{m.email}</p>
              <p>{m.message}</p>
              <Action action="close" data={{ id: m.id, closed: !m.closed }}>
                {m.closed ? "Reopen" : "Close"}
              </Action>
            </details>
          ))}
        </section>
      </div>
    </Shell>
  )
}
