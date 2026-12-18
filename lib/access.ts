import { getServerSession } from "next-auth"
import { redirect, notFound } from "next/navigation"
import { prisma } from "./prisma"
import { authOptions } from "./auth"
import { builtins } from "./catalog"
import { categories, planFor, forGuest, type Design, type Draft } from "./studio"

function isAdmin(email: string) {
  return (
    process.env.ADMIN_EMAILS?.toLowerCase()
      .split(",")
      .map((v) => v.trim())
      .includes(email.toLowerCase()) ?? false
  )
}
export async function account() {
  const email = (await getServerSession(authOptions))?.user?.email
  if (!email) return null
  const user = await prisma.user.findUnique({
    where: { email },
    include: { orders: { orderBy: { createdAt: "desc" } } },
  })
  if (!user || user.blocked) return null
  const admin = isAdmin(email)
  return { ...user, admin, plan: admin ? 3 : planFor(user.orders) }
}
export async function requireAccount(path: string, admin = false) {
  const user = await account()
  if (!user)
    redirect(
      "/auth/signin?" +
        (path.startsWith("/editor?template=")
          ? "referrer_template=" + encodeURIComponent(path.slice(17))
          : "returnTo=" + encodeURIComponent(path)),
    )
  if (admin && !user.admin) notFound()
  return user
}

export async function catalog(all = false) {
  const [saved, groups] = await Promise.all([prisma.design.findMany(), prisma.category.findMany()])
  const byId = new Map(builtins.map((d) => [d.id, d]))
  for (const design of saved) {
    const page = design.page as unknown as Design["page"]
    byId.set(design.id, {
      ...design,
      page: {
        ...page,
        background: page.background.startsWith("data:") ? "/api/art/" + design.id : page.background,
      },
    })
  }
  const groupsByName = new Map(categories.map((c) => [c, true]))
  for (const g of groups) groupsByName.set(g.name, g.active)
  return {
    designs: Array.from(byId.values()).filter((d) => all || (d.active && groupsByName.get(d.category))),
    groups: Array.from(groupsByName, ([name, active]) => ({ name, active })).filter((g) => all || g.active),
  }
}

export async function publicSite(slug: string, token?: string) {
  const item = await prisma.invitation.findUnique({
    where: { slug },
    select: {
      id: true,
      published: true,
      owner: { select: { email: true, blocked: true, orders: { select: { status: true, plan: true } } } },
    },
  })
  if (!item?.published || item.owner.blocked) return null
  const admin = isAdmin(item.owner.email)
  const plan = admin ? 3 : planFor(item.owner.orders)
  if (plan < 2) return null
  const guest = token ? await prisma.guest.findFirst({ where: { id: token, invitationId: item.id } }) : null
  if (token && !guest) return null
  const draft = forGuest(item.published as unknown as Draft, guest?.events ?? null)
  return { id: item.id, guest, draft: { ...draft, animated: plan >= 3 && draft.animated } }
}
