import { expect } from "@playwright/test"

export async function testHome({ page, url }) {
  const footer = page.getByRole("contentinfo")
  const home = page.getByRole("main")
  await page.goto(url)
  await expect(footer).toHaveCount(1)
  await expect(home.getByRole("link", { name: "Create with AI" })).toHaveAttribute("href", "/create-with-ai")
  await expect(home.getByRole("link", { name: "Browse templates" })).toHaveAttribute("href", "/templates")
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = "eager"
        return img.decode()
      }),
    )
  })
  await page.screenshot({ path: ".next/home.png", fullPage: true })
  const design = page.getByRole("link", { name: /Mangalam Vivaah/ })
  const left = await design.evaluate((el) => el.getBoundingClientRect().left)
  await page.getByRole("button", { name: "Next templates" }).click()
  await expect.poll(() => design.evaluate((el) => el.getBoundingClientRect().left)).toBeLessThan(left - 50)
  await page.getByRole("button", { name: "Previous templates" }).click()
  await expect.poll(() => design.evaluate((el) => el.getBoundingClientRect().left)).toBeCloseTo(left, 0)
  await expect(design).toHaveAttribute("href", "/editor?template=mangalam-vivaah")
  await page.getByText("What does AI do with my description?").click()
  await expect(home.getByText(/Wedify matches your occasion/)).toBeVisible()
  await page.getByText("What does AI do with my description?").click()
  await page.evaluate(() => window.scrollTo(0, 0))
  for (const width of [320, 768, 1024, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({ path: ".next/home-" + width + ".png", fullPage: width === 390 })
  }
  await page.getByRole("button", { name: "Open menu" }).click()
  await page.getByRole("navigation", { name: "Main navigation" }).getByText("How it works").click()
  await expect(page).toHaveURL(/#how-it-works$/)
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible()
  await footer.getByRole("link", { name: "Privacy Policy" }).click()
  await expect(page).toHaveURL(/privacy$/)
  await expect(footer).toHaveCount(1)
  await page.setViewportSize({ width: 1366, height: 860 })
  console.log("Homepage, mobile navigation, template carousel, FAQs and footer passed")
}
