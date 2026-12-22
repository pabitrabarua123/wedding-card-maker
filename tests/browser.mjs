// Runs the production build against a disposable, loopback-only database.
import { PGlite } from "@electric-sql/pglite"
import { PGLiteSocketServer } from "@electric-sql/pglite-socket"
import { chromium, expect } from "@playwright/test"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import next from "next"
import { encode } from "next-auth/jwt"
import { testHome } from "./home-browser.mjs"
import { testAI } from "./ai-browser.mjs"
import { testStripe } from "./stripe-checkout.mjs"

const url = "http://127.0.0.1:3506"
const secret = randomUUID()
const db = await PGlite.create()
for (const folder of fs
  .readdirSync("prisma/migrations")
  .filter((f) => f.startsWith("20"))
  .sort()) {
  await db.exec(fs.readFileSync("prisma/migrations/" + folder + "/migration.sql", "utf8"))
}
const pg = new PGLiteSocketServer({ db, port: 55088, host: "127.0.0.1", maxConnections: 12 })
await pg.start()
Object.assign(process.env, {
  DATABASE_URL:
    "postgresql://postgres@127.0.0.1:55088/postgres?connection_limit=1&pgbouncer=true&statement_cache_size=0",
  NEXTAUTH_SECRET: secret,
  NEXTAUTH_URL: url,
  ADMIN_EMAILS: "studio@example.test",
  NODE_ENV: "production",
  STRIPE_SECRET_KEY: "sk_test_local_only",
  STRIPE_WEBHOOK_SECRET: "whsec_" + randomUUID(),
  BREVO_SMTP_HOST: "127.0.0.1",
  BREVO_SMTP_USER: "",
  BREVO_SMTP_PASS: "",
})
const app = next({ dev: false, hostname: "127.0.0.1", port: 3506 })
let server, browser
const errors = []
async function signIn(page, id) {
  const email = id + "@example.test"
  await db.query('INSERT INTO "User" (id,email) VALUES ($1,$2)', [id, email])
  const value = await encode({ token: { email, sub: id }, secret })
  await page.context().addCookies([{ name: "next-auth.session-token", url, value }])
}
try {
  await app.prepare()
  server = http.createServer(app.getRequestHandler())
  await new Promise((resolve, reject) => server.on("error", reject).listen(3506, "127.0.0.1", resolve))
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome", headless: true })
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } })
  page.on("pageerror", (e) => errors.push([page.url(), e.message]))
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text().slice(0, 250))
  })
  page.on("response", async (res) => {
    if (res.status() >= 400) errors.push([res.status(), res.url().slice(0, 100)])
  })
  const button = (name) => page.getByRole("button", { name, exact: true })
  const shot = async (name) => {
    await page.screenshot({ path: ".next/" + name + ".png" })
  }
  await testHome({ page, url })
  await page.goto(url + "/editor?template=nikah-royale")
  await expect(page).toHaveURL(/signin.*nikah-royale/)
  await signIn(page, "studio")
  await page.goto(url + "/templates?category=hindu")
  await expect(page.locator(".gallery section")).toHaveCount(4)
  await page.goto(url + "/editor?template=nikah-royale")
  await page.getByLabel("Invitation title").fill("Aarav and Mira")
  await page.getByLabel("Card text").fill("Arjun")
  await button("+ Guest name").click()
  await expect(page.getByRole("status")).toHaveText("Saved", { timeout: 15000 })
  const id = new URL(page.url()).searchParams.get("id")
  expect(id).toBeTruthy()
  await page.reload()
  await expect(page.getByLabel("Card text")).toHaveValue("Arjun")
  await expect
    .poll(() => page.locator("canvas").evaluate((c) => c.getContext("2d").getImageData(10, 10, 1, 1).data[3]))
    .toBe(255)
  await expect(page.getByRole("contentinfo")).toHaveCount(1)
  await shot("editor")
  await expect(page.getByText(/Could not load artwork/)).toHaveCount(0)
  for (const format of ["png", "jpg", "pdf"]) {
    await page.getByLabel("Export format").selectOption(format)
    const file = page.waitForEvent("download", { timeout: 12000 })
    await button("Download").click()
    const download = await file
    expect(download.suggestedFilename()).toBe("Wedify." + format)
    expect(fs.statSync(await download.path()).size).toBeGreaterThan(30000)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await shot("mobile")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.setViewportSize({ width: 1366, height: 860 })
  console.log("Gallery, authentication, autosave, reload, mobile and three downloads passed")
  await button("Website").click()
  await button("+ Add event").click()
  await page.getByLabel("Event name").fill("Sangeet")
  await page.getByLabel("Private event").check()
  await page.getByLabel("Animated opening").check()
  await button("Share").click()
  await page.getByPlaceholder("aarav-and-mira").fill("aarav-and-mira")
  await button("Publish").click()
  await expect(page.getByRole("status")).toHaveText("Published", { timeout: 15000 })
  await page.goto(url + "/dashboard/" + id)
  await page.getByLabel("Name", { exact: true }).fill("Nina")
  await page.getByLabel("Sangeet").check()
  await button("Add guest").click()
  await expect(page.getByText("Nina", { exact: true })).toBeVisible()
  await page.getByText("Personal invitation & QR").click()
  const guestLink = await page.locator(".share a").first().getAttribute("href")
  await button("Select all shown").click()
  const zip = page.waitForEvent("download")
  await button("Download PDFs (1)").click()
  expect((await zip).suggestedFilename()).toMatch(/zip$/)
  const visitor = await browser.newPage()
  const publicResponse = await visitor.goto(url + "/w/aarav-and-mira")
  expect(await publicResponse.text()).not.toContain("Sangeet")
  await visitor.goto(guestLink)
  await visitor.getByText("Open invitation").click()
  await expect(visitor.getByRole("contentinfo")).toHaveCount(1)
  await expect(visitor.getByRole("contentinfo").getByRole("navigation")).toHaveCount(0)
  await expect(visitor.getByRole("heading", { name: "Sangeet" })).toBeVisible()
  await visitor.getByLabel("Party size").fill("3")
  await visitor.getByText("Send RSVP").click()
  await expect(visitor.getByRole("status")).toHaveText("Thank you!")
  await page.reload()
  await expect(page.getByText("Sangeet · 3 attending")).toBeVisible()
  await page.getByText("Import CSV", { exact: false }).click()
  await page.getByLabel("Guest CSV").fill("Name,Contact\nDev,dev@example.test\nTara,tara@example.test")
  await button("Import guests").click()
  await expect(page.getByText("Tara", { exact: true })).toBeVisible()
  await page.goto(url + "/admin")
  await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible()
  await page.getByLabel("Code", { exact: true }).fill("TESTONLY")
  await page.getByLabel("Discount percentage").fill("100")
  await button("Save coupon").click()
  await expect(page.getByText(/TESTONLY · 100%/)).toBeVisible()
  await page.getByLabel("Category", { exact: true }).fill("Celebration")
  await button("Save category").click()
  await expect(page.getByText(/^Celebration/)).toBeVisible()
  await page.getByText("Create design", { exact: true }).click()
  await page.getByLabel("Invitation title").fill("Evening rose")
  await button("+ Text").click()
  await page.getByLabel("Card text").fill("Hello")
  await button("Save template").click()
  await expect(page.getByRole("status")).toHaveText("Saved")
  console.log("Publishing, privacy, guest links, CSV, bulk ZIP, RSVP and admin passed")
  await signIn(visitor, "member")
  const api = async (action, data = {}) =>
    visitor.request.post(url + "/api/studio", { headers: { Origin: url }, data: { action, ...data } })
  expect((await api("publish", { id, revision: 1, slug: "other" })).status()).toBe(403)
  expect((await api("category", { name: "Other", active: true })).status()).toBe(403)
  expect((await api("addGuests", { id })).status()).toBe(403)
  await visitor.goto(url + "/editor?template=mangalam-vivaah")
  await expect(visitor.getByRole("link", { name: "Unlock download" })).toBeVisible()
  await visitor.goto(url + "/editor?template=nikah-royale")
  await expect(visitor.getByRole("button", { name: "Download", exact: true })).toBeVisible()
  await testStripe({ visitor, db, url })
  expect((await api("checkout", { plan: 2, code: "TESTONLY" })).ok()).toBeTruthy()
  expect((await api("publish", { id, revision: 1, slug: "other" })).ok()).toBeFalsy()
  await visitor.goto(url + "/editor?template=mangalam-vivaah")
  await expect(visitor.getByRole("button", { name: "Download", exact: true })).toBeVisible()
  await page.goto(url + "/dashboard")
  await expect(page.getByRole("heading", { name: "Aarav and Mira" })).toBeVisible()
  await page.goto(url + "/editor?id=" + id)
  await page.getByLabel("Language").selectOption("Odia")
  await button("Add line").click()
  await expect(page.getByLabel("Card text")).toHaveValue(/ଆପଣ/)
  await button("Duplicate").click()
  await expect(page.getByRole("heading", { name: "Edit page 2" })).toBeVisible()
  await button("Undo").click()
  await expect(page.getByRole("heading", { name: "Edit page 1" })).toBeVisible()
  await button("Redo").click()
  await page.getByLabel("Invitation title").fill("New draft title")
  await page.getByRole("link", { name: "Dashboard" }).click()
  await expect(page.getByRole("heading", { name: "New draft title" })).toBeVisible()
  await visitor.goto(url + "/w/aarav-and-mira")
  await expect(visitor.getByText("Open invitation")).toContainText("Aarav and Mira")
  await page.goto(url + "/templates?category=haldi")
  await expect(page.getByRole("heading", { name: "Golden morning" })).toBeVisible()
  await expect(page.locator(".loading-art")).toHaveCount(0)
  await shot("occasion")
  await page.goto(url + "/contact")
  await page.locator("#name").fill("Test visitor")
  await page.locator("#email").fill("visitor@example.test")
  await page.locator("#subject").fill("Test question")
  await page.locator("#message").fill("Test contact submission")
  await button("Send Message").click()
  await expect(page.getByRole("status")).toContainText("inbox")
  await page.goto(url + "/admin")
  await expect(page.getByText(/Open · Test question/)).toBeVisible()
  if (process.env.TEST_AI === "1") await testAI({ page, visitor, db, url, signIn })
  expect(errors).toEqual([])
  console.log("Free account, billing restrictions and dashboard passed")
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await browser?.close()
  server?.closeAllConnections()
  server?.close()
  await app.close()
  await pg.stop()
  await db.close()
}
