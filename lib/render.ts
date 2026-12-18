import { type Page, type Layer, type Draft, type GuestInfo, forGuest, personalize, fonts } from "./studio"

async function image(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
export async function upload(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 12000000)
    throw Error("Choose a PNG, JPG or WebP up to 12 MB.")
  const url = URL.createObjectURL(file)
  try {
    const img = await image(url)
    const canvas = document.createElement("canvas")
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height))
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = "white"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const src = canvas.toDataURL("image/jpeg", 0.82)
    if (src.length > 950000) throw Error("Choose a smaller photo.")
    return src
  } finally {
    URL.revokeObjectURL(url)
  }
}

const family = (layer: Layer) => [layer.font, ...fonts.slice(3)].map((f) => '"' + f + '"').join(",")
export function height(l: Layer) {
  return l.image ? l.width : Math.max(32, l.size * 1.4 * l.text.split("\n").length)
}
function drawFrame(c: CanvasRenderingContext2D, page: Page) {
  c.save()
  c.strokeStyle = c.fillStyle = page.foil || "#ba8249"
  c.lineWidth = 1.4
  c.strokeRect(25, 25, 550, 750)
  c.strokeRect(31, 31, 538, 738)
  function petals(x: number, y: number, r: number, n: number) {
    c.save()
    c.translate(x, y)
    for (let i = 0; i < n; i++) {
      c.rotate((2 * Math.PI) / n)
      c.beginPath()
      c.ellipse(0, r * 0.55, r * 0.14, r * 0.46, 0, 0, 2 * Math.PI)
      c.stroke()
    }
    c.restore()
  }
  function star(x: number, y: number, r: number) {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.moveTo(0, -r)
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0, 0, r, 0)
      c.rotate(Math.PI / 2)
    }
    c.fill()
    c.restore()
  }
  if (page.frame === "Petals") {
    for (const x of [30, 570])
      for (const y of [30, 770]) {
        petals(x, y, 130, 30)
        petals(x, y, 95, 24)
        petals(x, y, 60, 16)
      }
    petals(300, 111, 42, 16)
    petals(300, 696, 32, 12)
  } else if (page.frame === "Stars") {
    for (let i = 0; i < 100; i++) {
      const x = 45 + ((i * 137) % 510),
        y = 45 + ((i * 89) % 710)
      if (y < 142 || y > 660 || x < 81 || x > 519) star(x, y, i % 5 === 0 ? 16 : 6)
    }
    for (const x of [112, 208, 300, 392, 488]) {
      const y = x === 300 ? 134 : x === 208 || x === 392 ? 81 : 115
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, y)
      c.stroke()
      star(x, y, 20)
    }
  } else {
    for (const offset of [0, 8, 25]) {
      c.beginPath()
      c.moveTo(54 + offset, 742 - offset)
      c.lineTo(54 + offset, 260)
      c.bezierCurveTo(54 + offset, 100 + offset, 232, 126 + offset, 300, 53 + offset)
      c.bezierCurveTo(368, 126 + offset, 546 - offset, 100 + offset, 546 - offset, 260)
      c.lineTo(546 - offset, 742 - offset)
      c.closePath()
      c.stroke()
    }
    petals(300, 665, 23, 12)
  }
  c.beginPath()
  c.moveTo(231, 460)
  c.lineTo(286, 460)
  c.moveTo(314, 460)
  c.lineTo(369, 460)
  c.stroke()
  star(300, 460, 9)
  c.restore()
}
export async function render(
  page: Page,
  scale: number,
  brand: boolean,
  query = "",
  cache = new Map<string, Promise<HTMLImageElement>>(),
) {
  const canvas = document.createElement("canvas")
  canvas.width = 600 * scale
  canvas.height = 800 * scale
  const c = canvas.getContext("2d")!
  c.scale(scale, scale)
  c.fillStyle = page.color
  c.fillRect(0, 0, 600, 800)
  function load(src: string) {
    if (!cache.has(src)) cache.set(src, image(src))
    return cache.get(src)!
  }
  await Promise.all(
    page.layers.map((l) =>
      l.image ? load(l.image) : document.fonts.load(l.size + "px " + family(l), l.text),
    ),
  )
  if (page.background)
    c.drawImage(await load(page.background + (page.background.startsWith("/") ? query : "")), 0, 0, 600, 800)
  if (page.frame) drawFrame(c, page)
  for (const layer of page.layers) {
    const { x, y, width, size, text, color, image: src } = layer
    if (src) {
      const img = await load(src)
      const side = Math.min(img.width, img.height)
      c.drawImage(
        img,
        (img.width - side) / 2,
        (img.height - side) / 2,
        side,
        side,
        x - width / 2,
        y - width / 2,
        width,
        width,
      )
    } else {
      c.fillStyle = color
      c.textAlign = "center"
      c.textBaseline = "middle"
      const lines = text.split("\n")
      lines.forEach((s, i) => {
        c.font = size + "px " + family(layer)
        const fit = Math.min(1, width / Math.max(1, c.measureText(s).width))
        c.font = size * fit + "px " + family(layer)
        c.direction = /[\u0600-\u06FF]/.test(s) ? "rtl" : "ltr"
        c.fillText(s, x, y + (i - (lines.length - 1) / 2) * size * 1.4, width)
      })
    }
  }
  if (brand) {
    c.fillStyle = "#fff9efed"
    c.fillRect(197, 759, 206, 32)
    c.fillStyle = "#6f4134"
    c.font = "16px Georgia"
    c.textAlign = "center"
    c.textBaseline = "middle"
    c.fillText("Made with Wedify", 300, 775)
  }
  return canvas
}
export function download(file: Blob, name: string) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
async function bytes(canvas: HTMLCanvasElement, mime: string) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error("Image export failed."))), mime, 0.95),
  )
  return new Uint8Array(await blob.arrayBuffer())
}
export async function exportCards(
  pages: Page[],
  format: string,
  hd: boolean,
  cache = new Map<string, Promise<HTMLImageElement>>(),
) {
  if (!pages.length) throw Error("No pages available for this guest.")
  const pdf = format === "pdf" ? await (await import("pdf-lib")).PDFDocument.create() : null
  const files: Record<string, Uint8Array> = {}
  for (const [i, p] of pages.entries()) {
    const canvas = await render(p, hd ? 2 : 1, !hd, "", cache)
    const data = await bytes(canvas, format === "jpg" || pdf ? "image/jpeg" : "image/png")
    if (pdf) {
      const img = await pdf.embedJpg(data)
      pdf.addPage([432, 576]).drawImage(img, { x: 0, y: 0, width: 432, height: 576 })
    } else files["invitation-" + (i + 1) + "." + format] = data
  }
  if (pdf) return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" })
  if (pages.length === 1)
    return new Blob([new Uint8Array(Object.values(files)[0])], {
      type: format === "jpg" ? "image/jpeg" : "image/png",
    })
  return new Blob([new Uint8Array((await import("fflate")).zipSync(files, { level: 0 }))], {
    type: "application/zip",
  })
}
export async function bulk(draft: Draft, guests: GuestInfo[], progress: (v: string) => void) {
  const { zipSync } = await import("fflate")
  const cache = new Map<string, Promise<HTMLImageElement>>()
  const files: Record<string, Uint8Array> = {}
  let total = 0
  for (const [i, g] of guests.entries()) {
    progress("Preparing " + (i + 1) + " of " + guests.length)
    const pages = forGuest(draft, g.events).pages.map((p) => personalize(p, g.name))
    const file = await exportCards(pages, "pdf", true, cache)
    total += file.size
    if (total > 180000000) throw Error("Select a smaller batch to keep the ZIP below 180 MB.")
    files[i + 1 + "-" + g.name.replace(/[^\p{L}\p{M}\p{N} -]/gu, "") + ".pdf"] = new Uint8Array(
      await file.arrayBuffer(),
    )
  }
  download(new Blob([new Uint8Array(zipSync(files, { level: 0 }))]), "guest-invitations.zip")
}
