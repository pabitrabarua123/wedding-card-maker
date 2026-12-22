import fs from "node:fs"
import http from "node:http"
import { spawn } from "node:child_process"
import { expect } from "@playwright/test"
import { randomUUID } from "node:crypto"

const options = ["reception", "anniversary", "sangeet"].map((templateId, i) => ({
  templateId,
  typeface: ["Script", "Classic", "Modern"][i],
  palette: ["Maroon", "Ivory", "Midnight"][i],
  headline: "Our wedding",
  wording: ["With love, we invite you", "Please join us for our celebration", "Celebrate with our families"][
    i
  ],
}))
const details = {
  first: "Rahul",
  second: "Priya",
  date: "20 February 2027",
  time: "6 PM",
  venue: "Rose Garden",
  city: "Bhubaneswar",
}

async function checkFreeLimit({ page, db, url, signIn }) {
  const member = await page.context().browser().newPage()
  const studio = (p, freeLifetimeLimit) =>
    p.request.post(url + "/api/studio", {
      headers: { Origin: url },
      data: { action: "aiSettings", freeLifetimeLimit },
    })
  const generate = () =>
    member.request.post(url + "/api/ai/jobs", {
      headers: { Origin: url },
      data: {
        requestKey: randomUUID(),
        prompt: "A spring wedding",
        language: "English",
        occasion: "Wedding",
        tradition: "Neutral",
        tone: "Warm",
      },
    })
  try {
    await signIn(member, "ai-free")
    expect((await studio(member, 100)).status()).toBe(403)
    expect((await studio(page, -1)).status()).toBe(400)
    await member.goto(url + "/create-with-ai")
    await expect(member.getByText("2 of 2 Free generations left · one-time allowance")).toBeVisible()
    await member.getByRole("button", { name: "Use an example" }).click()
    await member.getByRole("button", { name: "Create three invitations" }).click()
    await expect(member.locator(".ai-option")).toHaveCount(3, { timeout: 20000 })
    const job = new URL(member.url()).searchParams.get("job")
    const result = await (await member.request.get(url + "/api/ai/jobs/" + job)).json()
    expect(result.designs.every((d) => !d.premium)).toBe(true)
    await member.getByRole("checkbox").check()
    await member.getByRole("button", { name: "Open in editor" }).click()
    await expect(member).toHaveURL(/editor\?id=/, { timeout: 15000 })
    const next = await generate()
    expect(next.status()).toBe(202)
    const id = (await next.json()).id
    expect((await generate()).status()).toBe(429)
    await member.goto(url + "/create-with-ai")
    await expect(member.getByText("0 of 2 Free generations left · one-time allowance")).toBeVisible()
    await expect(member.getByRole("link", { name: "Upgrade for 5 generations a day" })).toBeVisible()
    await expect
      .poll(async () => (await (await member.request.get(url + "/api/ai/jobs/" + id)).json()).status, {
        timeout: 20000,
      })
      .toBe("ready")
    await page.goto(url + "/admin")
    const field = page.getByLabel("Lifetime generations per Free account")
    await expect(field).toHaveValue("2")
    async function update(n) {
      await field.fill(String(n))
      await page.getByRole("button", { name: "Save AI limit" }).click()
      await expect(page.getByText("Lifetime limit saved.")).toBeVisible()
      await page.reload()
      await expect(field).toHaveValue(String(n))
    }
    await update(3)
    await member.reload()
    await expect(member.getByText("1 of 3 Free generations left · one-time allowance")).toBeVisible()
    await member.goto(url + "/pricing")
    await expect(member.getByText("3 AI generations total")).toBeVisible()
    await expect(member.getByText("5 AI generations per day")).toHaveCount(3)
    await update(0)
    expect((await generate()).status()).toBe(403)
    expect((await member.request.get(url + "/api/ai/jobs/" + id)).status()).toBe(200)
    await update(2)
    // Neither a new UTC day nor expiring the second preview replenishes Free usage.
    await db.query(`UPDATE "GenerationJob" SET "createdAt"=now()-interval '2 days',
        status=CASE WHEN status='ready' THEN 'expired' ELSE status END, result=NULL
        WHERE "ownerId"='ai-free'`)
    expect((await generate()).status()).toBe(429)
    const purchase = await member.request.post(url + "/api/studio", {
      headers: { Origin: url },
      data: { action: "checkout", plan: 1, code: "TESTONLY" },
    })
    expect(purchase.ok()).toBeTruthy()
    await member.goto(url + "/create-with-ai")
    await expect(member.getByText("5 of 5 generations left today")).toBeVisible()
    await db.query(`UPDATE "Purchase" SET status='refunded' WHERE "userId"='ai-free'`)
    await member.reload()
    await expect(member.getByText("0 of 2 Free generations left")).toBeVisible()
    expect((await generate()).status()).toBe(429)
    console.log(
      "Free lifetime quota persists across expiry and plan changes. Admin settings and pricing passed",
    )
  } finally {
    await member.context().close()
  }
}

async function checkPaidPlans({ page, db, url, signIn }) {
  for (const plan of [1, 2, 3]) {
    const member = await page.context().browser().newPage()
    const userId = "ai-member-" + plan
    try {
      await signIn(member, userId)
      const api = (path, data) => member.request.post(url + path, { headers: { Origin: url }, data })
      expect((await api("/api/studio", { action: "checkout", plan, code: "TESTONLY" })).ok()).toBeTruthy()
      await member.goto(url + "/create-with-ai")
      await expect(member.getByText("5 of 5 generations left today")).toBeVisible()
      // Four current successful requests, plus yesterday’s and a failed request.
      await db.query(
        `INSERT INTO "GenerationJob" (id,"ownerId","requestKey",status,settings)
        SELECT $1::text || '-' || n,$1,n::text,CASE WHEN n=6 THEN 'failed' ELSE 'selected' END,'{}' FROM generate_series(1,6) n`,
        [userId],
      )
      await db.query(
        `UPDATE "GenerationJob" SET "createdAt"=now()-interval '1 day'
          WHERE "ownerId"=$1 AND "requestKey"='5'`,
        [userId],
      )
      await member.reload()
      await expect(member.getByText("1 of 5 generations left today")).toBeVisible()
      await member.getByRole("button", { name: "Use an example" }).click()
      await member.getByLabel("Artwork tradition").selectOption("Hindu")
      await member.getByRole("button", { name: "Create three invitations" }).click()
      await expect(member.locator(".ai-option")).toHaveCount(3, { timeout: 20000 })
      await member.getByRole("button", { name: "Select Mangalam Vivaah" }).click()
      await member.getByRole("checkbox").check()
      await member.getByRole("button", { name: "Open in editor" }).click()
      await expect(member).toHaveURL(/editor\?id=/, { timeout: 15000 })
      const id = new URL(member.url()).searchParams.get("id")
      expect(
        (await db.query('SELECT "ownerId","templateId" FROM "Invitation" WHERE id=$1', [id])).rows[0],
      ).toEqual({ ownerId: userId, templateId: "mangalam-vivaah" })
      await member.goto(url + "/create-with-ai")
      await expect(member.getByText("0 of 5 generations left today")).toBeVisible()
      await expect(member.getByText("Your allowance resets at midnight UTC.")).toBeVisible()
      await expect(member.getByRole("link", { name: /Upgrade for/ })).toHaveCount(0)
      const sixth = () =>
        api("/api/ai/jobs", {
          requestKey: randomUUID(),
          prompt: "A lovely wedding",
          language: "English",
          occasion: "Wedding",
          tradition: "Neutral",
          tone: "Warm",
        })
      expect((await sixth()).status()).toBe(429)
      if (plan === 1) {
        expect(
          (await api("/api/studio", { action: "checkout", plan: 2, code: "TESTONLY" })).ok(),
        ).toBeTruthy()
        expect((await sixth()).status()).toBe(429)
      }
      await db.query(`UPDATE "GenerationJob" SET "createdAt"=now()-interval '1 day' WHERE "ownerId"=$1`, [
        userId,
      ])
      await member.reload()
      await expect(member.getByText("5 of 5 generations left today")).toBeVisible()
      await db.query(`UPDATE "Purchase" SET status='refunded' WHERE "userId"=$1`, [userId])
      await member.reload()
      await expect(member.getByText("2 of 2 Free generations left · one-time allowance")).toBeVisible()
    } finally {
      await member.context().close()
    }
  }
  console.log(
    "All paid tiers allowed the fifth generation, blocked the sixth and reset the following UTC day.",
  )
}

export async function testAI({ page, visitor, db, url, signIn }) {
  await page.goto(url + "/create-with-ai")
  await expect(page.getByText(/The text generator is offline/)).toBeVisible()
  await db.exec("CREATE ROLE wedify_ai LOGIN")
  await db.exec(fs.readFileSync("ai-service/permissions.sql", "utf8"))
  await db.exec(`INSERT INTO "GenerationJob" (id,"ownerId","requestKey",status,settings,input,attempts,"createdAt","leaseUntil") VALUES
 ('late','studio','late','running','{}','{}',1,now()-interval '12 minutes',now()-interval '5 minutes'),
 ('old','studio','old','ready','{}','{}',1,now()-interval '25 hours',null),
 ('stalled','studio','stalled','queued','{}','{}',0,now()-interval '25 hours',null)`)
  const calls = []
  const mock = http.createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString())
    calls.push({ path: req.url, body })
    const request = JSON.parse(body.input)
    const choices =
      request.language === "Odia"
        ? options.map((c) => ({ ...c, headline: "ଶୁଭ ବିବାହ", wording: "ଆପଣଙ୍କୁ ସାଦର ନିମନ୍ତ୍ରଣ" }))
        : request.tradition === "Hindu"
          ? [{ ...options[0], templateId: "mangalam-vivaah" }, ...options.slice(1)]
          : options
    const proposal = { details, choices, review: "" }
    res.writeHead(200, { "Content-Type": "application/json" })
    res.end(
      JSON.stringify({
        id: "resp_test",
        object: "response",
        created_at: 1800000000,
        model: body.model,
        status: "completed",
        error: null,
        output: [
          {
            type: "message",
            id: "msg_test",
            role: "assistant",
            status: "completed",
            content: [{ type: "output_text", annotations: [], text: JSON.stringify(proposal) }],
          },
        ],
        usage: { input_tokens: 350, output_tokens: 200, total_tokens: 550 },
      }),
    )
  })
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve))
  const python =
    process.env.AI_TEST_PYTHON ||
    (process.platform === "win32" ? "ai-service/.venv/Scripts/python.exe" : "ai-service/.venv/bin/python")
  const worker = spawn(python, ["-u", "ai-service/worker.py"], {
    env: {
      ...process.env,
      OPENAI_API_KEY: "local-only",
      OPENAI_BASE_URL: "http://127.0.0.1:" + mock.address().port + "/v1",
      AI_DATABASE_URL: "postgresql://postgres@127.0.0.1:55088/postgres?sslmode=disable",
      AI_DAILY_USD: "1",
      AI_TEXT_MODEL: "gpt-5.4-mini",
    },
    windowsHide: true,
    stdio: ["ignore", "inherit", "inherit"],
  })
  let failed = ""
  worker.on("error", (e) => (failed = e.message))
  try {
    await expect
      .poll(
        async () => {
          if (failed) throw Error(failed)
          return (await db.query('SELECT * FROM "AIWorker"')).rows.length
        },
        { timeout: 20000 },
      )
      .toBe(1)
    await page.goto(url + "/create-with-ai")
    await page.getByRole("button", { name: "Use an example" }).click()
    await expect(page.locator(".loading-art")).toHaveCount(0)
    await page.screenshot({ path: ".next/ai-start.png" })
    expect(
      (
        await db.query(
          `SELECT status,input FROM "GenerationJob" WHERE id IN ('late','old','stalled') ORDER BY id`,
        )
      ).rows,
    ).toEqual([
      { status: "failed", input: null },
      { status: "expired", input: null },
      { status: "failed", input: null },
    ])
    await page.getByRole("button", { name: "Create three invitations" }).click()
    await expect(page.locator(".ai-option")).toHaveCount(3, { timeout: 20000 })
    const job = new URL(page.url()).searchParams.get("job")
    expect((await visitor.request.get(url + "/api/ai/jobs/" + job)).status()).toBe(404)
    await page.reload()
    await expect(page.getByLabel("First name or host")).toHaveValue("Rahul")
    await page.getByLabel("Venue").fill("Lotus Hall")
    await page.locator(".ai-option").nth(1).click()
    await page.getByLabel("Invitation line").fill("Please join our families")
    await expect(page.locator(".loading-art")).toHaveCount(0)
    await page.screenshot({ path: ".next/ai-review.png", fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.screenshot({ path: ".next/ai-mobile.png", fullPage: true })
    await page.setViewportSize({ width: 1366, height: 860 })
    await page.getByRole("checkbox").check()
    const submit = page.waitForRequest((req) => req.url().endsWith("/select"))
    await page.getByRole("button", { name: "Open in editor" }).click()
    await expect(page).toHaveURL(/editor\?id=/, { timeout: 15000 })
    const id = new URL(page.url()).searchParams.get("id")
    const request = await submit
    const replay = await page.request.post(request.url(), {
      headers: { Origin: url },
      data: request.postDataJSON(),
    })
    expect(await replay.json()).toEqual({ id })
    const invitation = (await db.query('SELECT * FROM "Invitation" WHERE id=$1', [id])).rows[0]
    expect(invitation.templateId).toBe("anniversary")
    expect(invitation.published).toBeNull()
    expect(invitation.draft.pages[0].layers.map((l) => l.text)).toContain("Lotus Hall, Bhubaneswar")
    expect(invitation.draft.intro).toBe("Please join our families")
    expect((await db.query('SELECT input,result FROM "GenerationJob" WHERE id=$1', [job])).rows[0]).toEqual({
      input: null,
      result: null,
    })
    const data = {
      requestKey: randomUUID(),
      prompt: "A wedding in Bhubaneswar",
      language: "Odia",
      occasion: "Wedding",
      tradition: "Neutral",
      tone: "Formal",
    }
    const post = () => page.request.post(url + "/api/ai/jobs", { headers: { Origin: url }, data })
    const reference = await (await post()).json()
    expect(reference.id).toBeTruthy()
    expect(await (await post()).json()).toEqual(reference)
    await page.goto(url + "/create-with-ai?job=" + reference.id)
    await expect(page.getByLabel("Heading")).toHaveValue("ଶୁଭ ବିବାହ", { timeout: 20000 })
    await expect(page.getByLabel("Venue")).toHaveValue("")
    await expect(page.getByLabel("First name or host")).toHaveValue("")
    expect(calls.length).toBe(2)
    await checkFreeLimit({ page, db, url, signIn })
    await checkPaidPlans({ page, db, url, signIn })
    expect(calls.length).toBe(7)
    for (const { path, body } of calls) {
      expect(path).toBe("/v1/responses")
      expect(body.store).toBe(false)
      expect(body.tools).toBeUndefined()
      expect(body.input).not.toContain("data:image")
      expect(body.text.format.type).toBe("json_schema")
    }
    const usage = await db.query('SELECT "inputTokens","outputTokens","microUsd" FROM "AIUsage"')
    expect(usage.rows).toEqual(Array(7).fill({ inputTokens: 350, outputTokens: 200, microUsd: 1163 }))
    await db.exec(`INSERT INTO "AIUsage" (id,model,"microUsd") VALUES ('limit','mock',1000000)`)
    data.requestKey = randomUUID()
    const capped = await (await post()).json()
    await expect
      .poll(
        async () =>
          (await db.query('SELECT status FROM "GenerationJob" WHERE id=$1', [capped.id])).rows[0]?.status,
        { timeout: 10000 },
      )
      .toBe("failed")
    expect(calls.length).toBe(7)
    console.log("AI text worker, privacy, three previews, English/Odia, draft replay and editor passed")
  } finally {
    worker.kill()
    mock.closeAllConnections()
    mock.close()
  }
}
