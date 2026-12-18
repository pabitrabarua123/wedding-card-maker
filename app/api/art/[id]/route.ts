import { NextRequest } from "next/server"
import sharp from "sharp"
import path from "node:path"
import { account, publicSite } from "@/lib/access"
import { prisma } from "@/lib/prisma"
import { artwork, builtins } from "@/lib/catalog"
import type { Page } from "@/lib/studio"

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const saved = await prisma.design.findUnique({ where: { id } })
  const design = saved ?? builtins.find((d) => d.id === id)
  if (!design) return new Response(null, { status: 404 })
  const bg = (design.page as unknown as Page).background
  const source = bg.startsWith("data:")
    ? Buffer.from(bg.split(",")[1], "base64")
    : artwork[id]
      ? path.join(process.cwd(), "artwork", artwork[id] + ".png")
      : null
  if (!source) return new Response(null, { status: 404 })
  const slug = req.nextUrl.searchParams.get("site")
  const full =
    !design.premium ||
    (slug
      ? (await publicSite(slug, req.nextUrl.searchParams.get("guest") || undefined))?.draft.pages.some(
          (p) => p.background === "/api/art/" + id,
        )
      : (await account())?.plan)
  const w = full ? 1200 : 540
  const art = sharp(source, { limitInputPixels: 25000000 }).resize(w, (w * 4) / 3, { fit: "fill" })
  if (!full) {
    const svg =
      '<svg width="540" height="720" xmlns="http://www.w3.org/2000/svg"><pattern id="brand" patternUnits="userSpaceOnUse" width="165" height="120" patternTransform="rotate(-28)"><text x="20" y="55" font-size="22" fill="#705449" stroke="white" stroke-width=".5" opacity=".35">Wedify</text></pattern><rect width="100%" height="100%" fill="url(#brand)"/></svg>'
    art.composite([{ input: Buffer.from(svg) }])
  }
  return new Response(new Uint8Array(await art.jpeg({ quality: 93 }).toBuffer()), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  })
}
