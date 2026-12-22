import { NextRequest } from "next/server"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { account, publicSite, catalog } from "@/lib/access"
import { draftSchema, pageSchema } from "@/lib/studio"
import { Problem, checkout, reconcile } from "@/lib/billing"

const id = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/)
const title = z.string().trim().min(1).max(120)
const slug = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
const events = z.array(id).max(20)
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{1,35}$/)
const guestInput = z.object({ name: title, contact: z.string().trim().max(160), events })
function fail(error: string, status = 400) {
  return Response.json({ error }, { status })
}
const ok = (data: unknown = { ok: true }) => Response.json(data)
const counts = new Map<string, { until: number; n: number }>()
function limit(key: string, max: number) {
  const now = Date.now()
  if (counts.size > 10000) counts.clear()
  const item = counts.get(key)
  if (!item || item.until < now) counts.set(key, { until: now + 60000, n: 1 })
  else if (++item.n > max) throw new Problem("Please wait a minute before trying again.")
}
export async function POST(req: NextRequest) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL || req.url).origin
  )
    return fail("Invalid origin", 403)
  try {
    if (Number(req.headers.get("content-length")) > 4000000) return fail("Please use fewer photos.", 413)
    const raw = await req.text()
    if (Buffer.byteLength(raw) > 4000000) return fail("Please use fewer photos.", 413)
    const b = JSON.parse(raw)
    const action = z.string().parse(b.action)
    if (action === "contact") {
      limit("contact", 30)
      const data = z
        .object({
          name: title,
          email: z.string().email().max(254),
          subject: title,
          message: z.string().trim().min(1).max(4000),
        })
        .parse(b)
      await prisma.inquiry.create({ data })
      return ok()
    }
    if (action === "visit" || action === "rsvp") {
      const site = await publicSite(slug.parse(b.slug), id.optional().parse(b.token))
      if (!site) return fail("This invitation is unavailable.", 404)
      const { guest, draft } = site
      if (action === "visit") {
        limit("visit" + site.id, 240)
        await prisma.$transaction([
          prisma.invitation.update({ where: { id: site.id }, data: { views: { increment: 1 } } }),
          ...(guest
            ? [prisma.guest.update({ where: { id: guest.id }, data: { views: { increment: 1 } } })]
            : []),
        ])
        return ok()
      }
      if (!guest && !draft.openRsvp) return fail("Please use your personal invitation.", 403)
      limit("rsvp" + site.id, 60)
      const attendance = z.enum(["Yes", "No", "Maybe"]).parse(b.attendance)
      const attendingEvents = attendance === "No" ? [] : Array.from(new Set(events.parse(b.events)))
      if (attendingEvents.some((i) => !draft.events.some((e) => e.id === i)))
        return fail("Please choose only your invited events.")
      const data = {
        attendance,
        attendingEvents,
        size: attendance === "No" ? 0 : z.number().int().min(1).max(20).parse(b.size),
        meal: attendance === "No" ? "" : z.string().trim().max(150).parse(b.meal),
        responded: new Date(),
      }
      if (guest) await prisma.guest.update({ where: { id: guest.id }, data })
      else
        await prisma.guest.create({
          data: {
            ...data,
            invitationId: site.id,
            name: title.parse(b.name),
            events: draft.events.map((e) => e.id),
          },
        })
      return ok()
    }
    const user = await account()
    if (!user) return fail("Please sign in again.", 401)
    const ownerId = user.id
    switch (action) {
      case "profile":
        await prisma.user.update({ where: { id: ownerId }, data: { name: title.parse(b.name) } })
        return ok()
      case "favorite": {
        const key = id.parse(b.key)
        const favorites = user.favorites.includes(key)
          ? user.favorites.filter((t) => t !== key)
          : [...user.favorites, key]
        await prisma.user.update({ where: { id: ownerId }, data: { favorites } })
        return ok(favorites)
      }
      case "checkout": {
        limit("checkout" + ownerId, 8)
        const plan = z.number().int().min(1).max(3).parse(b.plan)
        if (plan <= user.plan) return fail("This plan is already included.")
        return ok(await checkout(user, plan, b.code ? code.parse(b.code) : ""))
      }
      case "sync": {
        const order = await prisma.purchase.findFirst({
          where: { id: id.parse(b.id), ...(!user.admin ? { userId: ownerId } : {}) },
        })
        if (!order) return fail("Order unavailable.", 404)
        const status = await reconcile(order)
        if (status === "pending") return fail("Payment is still pending. Check again later.")
        return ok({ status })
      }
      case "save": {
        const draft = draftSchema.parse(b.draft)
        const templateId = id.parse(b.templateId)
        const data = { title: draft.title, draft }
        if (!b.id) {
          const item = await prisma.invitation.create({
            data: { ...data, templateId, ownerId },
            select: { id: true, revision: true },
          })
          return ok(item)
        }
        const revision = z.number().int().positive().parse(b.revision)
        const result = await prisma.invitation.updateMany({
          where: { id: id.parse(b.id), ownerId, revision },
          data: { ...data, revision: { increment: 1 } },
        })
        if (!result.count) return fail("This draft changed elsewhere. Reload before editing further.", 409)
        return ok({ id: b.id, revision: revision + 1 })
      }
      case "delete": {
        await prisma.invitation.deleteMany({ where: { id: id.parse(b.id), ownerId } })
        return ok()
      }
      case "unpublish": {
        await prisma.invitation.updateMany({
          where: { id: id.parse(b.id), ownerId },
          data: { published: Prisma.DbNull },
        })
        return ok()
      }
      case "publish": {
        if (user.plan < 2) return fail("Royal is required to publish.", 403)
        const item = await prisma.invitation.findFirst({
          where: { id: id.parse(b.id), ownerId, revision: z.number().int().positive().parse(b.revision) },
        })
        if (!item) return fail("Save the latest version first.")
        const draft = draftSchema.parse(item.draft)
        if (draft.animated && user.plan < 3) return fail("Ultimate is required for animated openings.", 403)
        if (!draft.pages.some((p) => !p.event)) return fail("Keep a shared page for your cover.")
        if (draft.pages.some((p) => p.event && !draft.events.some((e) => e.id === p.event)))
          return fail("An event is missing from a page.")
        await prisma.invitation.update({
          where: { id: item.id },
          data: { slug: slug.parse(b.slug), published: draft },
        })
        return ok()
      }
      case "addGuests":
      case "editGuest":
      case "removeGuest": {
        if (user.plan < 2) return fail("Royal is required for guest management.", 403)
        const item = await prisma.invitation.findFirst({
          where: { id: id.parse(b.id), ownerId },
          select: { id: true, draft: true },
        })
        if (!item) return fail("Invitation unavailable.", 404)
        const invitationId = item.id
        if (action === "removeGuest")
          await prisma.guest.deleteMany({ where: { invitationId, id: id.parse(b.guestId) } })
        else {
          const guests = z.array(guestInput).min(1).max(500).parse(b.guests)
          const draft = draftSchema.parse(item.draft)
          if (guests.some((g) => g.events.some((i) => !draft.events.some((e) => e.id === i))))
            return fail("Check your event selections.")
          if (action === "editGuest")
            await prisma.guest.updateMany({
              where: { id: id.parse(b.guestId), invitationId },
              data: guests[0],
            })
          else await prisma.guest.createMany({ data: guests.map((g) => ({ ...g, invitationId })) })
        }
        return ok()
      }
    }
    if (!user.admin) return fail("Administrator access required.", 403)
    switch (action) {
      case "aiSettings": {
        const freeLifetimeLimit = z.number().int().min(0).max(2147483647).parse(b.freeLifetimeLimit)
        await prisma.aISettings.update({ where: { id: "global" }, data: { freeLifetimeLimit } })
        break
      }
      case "block": {
        const target = id.parse(b.id)
        if (target === ownerId) return fail("You cannot block yourself.")
        await prisma.user.update({ where: { id: target }, data: { blocked: z.boolean().parse(b.blocked) } })
        break
      }
      case "close":
        await prisma.inquiry.update({
          where: { id: id.parse(b.id) },
          data: { closed: z.boolean().parse(b.closed) },
        })
        break
      case "coupon": {
        const data = z
          .object({ code, percent: z.number().int().min(1).max(100), active: z.boolean() })
          .parse(b)
        await prisma.coupon.upsert({ where: { code: data.code }, create: data, update: data })
        break
      }
      case "category": {
        const data = z.object({ name: title, active: z.boolean() }).parse(b)
        await prisma.category.upsert({ where: { name: data.name }, create: data, update: data })
        break
      }
      case "visibility":
      case "design": {
        const key = id.parse(b.id)
        const existing = (await catalog(true)).designs.find((d) => d.id === key)
        const data =
          action === "visibility" && existing
            ? { ...existing, active: z.boolean().parse(b.active) }
            : z
                .object({
                  id: z.string().regex(/^[a-z0-9-]+$/),
                  name: title,
                  category: title,
                  premium: z.boolean(),
                  active: z.boolean(),
                  page: pageSchema,
                })
                .parse(b)
        if (data.page.background === "/api/art/" + key) {
          const prev = await prisma.design.findUnique({ where: { id: key } })
          if (prev) data.page.background = pageSchema.parse(prev.page).background
        }
        await prisma.design.upsert({ where: { id: key }, create: data, update: data })
        break
      }
      default:
        return fail("Unknown operation.")
    }
    return ok()
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return fail("Check all fields and image sizes.")
    if (error instanceof Problem) return fail(error.message)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return fail("That address is already in use.", 409)
    return fail("Could not save your changes. Please try again.", 500)
  }
}
