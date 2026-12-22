import { Prisma } from "@prisma/client"
import { z } from "zod"
import { account, catalog } from "./access"
import {
  briefSchema,
  buildInvitation,
  copySchema,
  describeTemplate,
  detailsSchema,
  eligible,
  proposalSchema,
  type Brief,
  type JobView,
} from "./ai"
import { prisma } from "./prisma"
import { isPaidPlan, paidDailyGenerations } from "./studio"
import { freeLifetimeLimit } from "./ai-settings"

type Owner = NonNullable<Awaited<ReturnType<typeof account>>>
const dayStart = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z")
const alive = async () => {
  const worker = await prisma.aIWorker.findUnique({ where: { id: "text" } })
  return !!worker && worker.lastSeen.getTime() > Date.now() - 150000
}
// Expiring previews removes private content, but the completed generation still counts.
async function quota(db: Prisma.TransactionClient, user: Owner) {
  const freeRequest = !isPaidPlan(user.plan)
  const limit = freeRequest ? await freeLifetimeLimit(db) : paidDailyGenerations
  const used = await db.generationJob.count({
    where: {
      ownerId: user.id,
      freeRequest,
      ...(freeRequest ? {} : { createdAt: { gte: dayStart() } }),
      status: { in: ["queued", "running", "ready", "selected", "expired"] },
    },
  })
  return { freeRequest, limit, remaining: Math.max(0, limit - used) }
}
export async function availability(user: Owner) {
  const [online, allowance] = await Promise.all([alive(), quota(prisma, user)])
  return { online, ...allowance }
}
class Issue extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message)
  }
}
export async function aiRequest(req: Request, run: (user: Owner, body: unknown) => Promise<unknown>) {
  try {
    const user = await account()
    if (!user) throw new Issue("Sign in to create an invitation.", 401)
    let body: unknown
    if (req.method === "POST") {
      if (
        req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL || req.url).origin ||
        !req.headers.get("content-type")?.startsWith("application/json")
      )
        throw new Issue("Invalid request.", 403)
      if (Number(req.headers.get("content-length")) > 12000)
        throw new Issue("Please shorten the description.")
      const raw = await req.text()
      if (Buffer.byteLength(raw) > 12000) throw new Issue("Please shorten the description.")
      body = JSON.parse(raw)
    }
    return Response.json(await run(user, body), {
      status: req.method === "POST" && req.url.endsWith("/jobs") ? 202 : 200,
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (e) {
    if (e instanceof Issue) return Response.json({ error: e.message }, { status: e.status })
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return Response.json({ error: "Please check your invitation details." }, { status: 400 })
    return Response.json({ error: "AI studio is unavailable. Please try again." }, { status: 503 })
  }
}

export async function enqueue(user: Owner, body: unknown) {
  const brief = briefSchema.parse(body)
  const ownerId = user.id
  const { requestKey, ...details } = brief
  const templates = eligible((await catalog()).designs, user.plan, brief)
    .slice(0, 60)
    .map(describeTemplate)
  if (templates.length < 3)
    throw new Issue("There are fewer than three compatible designs. Please browse templates.")
  const input = { ...details, templates, version: 1 }
  if (Buffer.byteLength(JSON.stringify(input)) > 28000) throw new Issue("Please shorten your description.")
  const online = await alive()
  return prisma.$transaction(async (tx) => {
    // Serialize the quota check and reservation across all application instances.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${ownerId}))`
    const existing = await tx.generationJob.findUnique({
      where: { ownerId_requestKey: { ownerId, requestKey } },
      select: { id: true },
    })
    if (existing) return existing
    if (!online) throw new Issue("The AI worker is offline. Browse templates or try again later.", 503)
    const { freeRequest, limit, remaining } = await quota(tx, user)
    if (!limit) throw new Issue("AI generation is currently disabled for Free accounts.", 403)
    if (!remaining)
      throw new Issue(
        freeRequest
          ? "You've used your one-time Free allowance. Upgrade to generate more invitations."
          : "Today's allowance is used up. It resets at midnight UTC.",
        429,
      )
    if (freeRequest) {
      const recent = await tx.generationJob.count({
        where: { ownerId, freeRequest: true, createdAt: { gte: new Date(Date.now() - 60000) } },
      })
      if (recent >= 5) throw new Issue("Please wait a minute before trying again.", 429)
    }
    return tx.generationJob.create({
      data: {
        ownerId,
        freeRequest,
        requestKey,
        input,
        settings: { occasion: brief.occasion, language: brief.language, tradition: brief.tradition },
      },
      select: { id: true },
    })
  })
}
async function owned(user: Owner, id: string) {
  const job = await prisma.generationJob.findFirst({ where: { ownerId: user.id, id } })
  if (!job) throw new Issue("Invitation request not found.", 404)
  if (job.createdAt.getTime() < Date.now() - 86400000 && job.status !== "selected")
    throw new Issue("This preview has expired. Please create a new one.", 410)
  return job
}
async function matching(user: Owner, settings: Prisma.JsonValue) {
  return eligible(
    (await catalog()).designs,
    user.plan,
    settings as Pick<Brief, "occasion" | "language" | "tradition">,
  )
}
export async function inspect(user: Owner, id: string): Promise<JobView> {
  const job = await owned(user, id)
  const { status, invitationId, error } = job
  if (status === "queued" || status === "running") {
    if (Date.now() - job.createdAt.getTime() > 600000) {
      const timeout = await prisma.generationJob.updateMany({
        where: { id, status: { in: ["queued", "running"] } },
        data: {
          status: "failed",
          settings: {},
          input: Prisma.DbNull,
          error: "This request timed out. Please try again.",
        },
      })
      if (timeout.count) return { id, status: "failed", error: "This request timed out. Please try again." }
    }
    if (!(await alive())) throw new Issue("The worker is offline. You can resume this request later.", 503)
  }
  if (status !== "ready") return { id, status, invitationId, error }
  const result = proposalSchema.parse(job.result)
  const designs = (await matching(user, job.settings)).filter((d) =>
    result.choices.some((c) => c.templateId === d.id),
  )
  if (designs.length !== 3)
    throw new Issue("The template selection changed. Please start a new request.", 409)
  return { id, status, result, designs }
}
const selection = z
  .object({ index: z.number().int().min(0).max(2), details: detailsSchema, copy: copySchema })
  .strict()
export async function selectDraft(user: Owner, id: string, body: unknown) {
  const { index, details, copy } = selection.parse(body)
  const job = await owned(user, id)
  if (job.invitationId) return { id: job.invitationId }
  if (job.status !== "ready") throw new Issue("This request is not ready.", 409)
  const choice = { ...proposalSchema.parse(job.result).choices[index], ...copy }
  const design = (await matching(user, job.settings)).find((d) => d.id === choice.templateId)
  if (!design) throw new Issue("This template is no longer available.", 409)
  const draft = buildInvitation(design, choice, details)
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.generationJob.updateMany({
      where: { id, ownerId: user.id, status: "ready" },
      data: { status: "selected", result: Prisma.DbNull, settings: {} },
    })
    if (!claimed.count) {
      const previous = await tx.generationJob.findUnique({ where: { id } })
      if (previous?.invitationId) return { id: previous.invitationId }
      throw new Issue("Please refresh this preview.", 409)
    }
    const created = await tx.invitation.create({
      data: { ownerId: user.id, title: draft.title, templateId: design.id, draft },
      select: { id: true },
    })
    await tx.generationJob.update({ where: { id }, data: { invitationId: created.id } })
    return created
  })
}
