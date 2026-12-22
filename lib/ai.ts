import { z } from "zod"
import {
  isPaidPlan,
  draftSchema,
  fonts,
  initialDraft,
  languages,
  line,
  type Design,
  type Page,
} from "./studio"

export const tones = ["Traditional", "Warm", "Playful", "Minimal", "Formal"] as const
export const occasions = [
  "Wedding",
  "Engagement",
  "Save the Date",
  "Haldi",
  "Mehndi",
  "Sangeet",
  "Reception",
  "Anniversary",
  "Baby shower",
  "Birthday",
  "Housewarming",
] as const
export const traditions = ["Neutral", "Hindu", "Muslim", "Christian"] as const
export const briefSchema = z
  .object({
    requestKey: z.string().uuid(),
    prompt: z.string().trim().min(8).max(1500),
    language: z.enum(["English", "Odia"]),
    tone: z.enum(tones),
    occasion: z.enum(occasions),
    tradition: z.enum(traditions),
  })
  .strict()
const field = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .refine((v) => !/[\r\n\u0000]/.test(v) && !v.includes("{{"))
export const detailsSchema = z
  .object({
    first: field(70),
    second: field(70),
    date: field(64),
    time: field(40),
    venue: field(120),
    city: field(70),
  })
  .strict()
export const copySchema = z
  .object({
    headline: field(42).refine(Boolean),
    wording: field(95).refine(Boolean),
  })
  .strict()
export const choiceSchema = copySchema.extend({
  templateId: z.string().regex(/^[a-z0-9-]{1,80}$/),
  palette: z.enum(["Original", "Maroon", "Forest", "Ivory", "Midnight", "Saffron"]),
  typeface: z.enum(["Classic", "Script", "Modern"]),
})
export const proposalSchema = z
  .object({
    details: detailsSchema,
    review: z.string().max(220),
    choices: z
      .array(choiceSchema)
      .length(3)
      .refine((v) => new Set(v.map((c) => c.templateId)).size === 3),
  })
  .strict()

export type Details = z.infer<typeof detailsSchema>
export type Choice = z.infer<typeof choiceSchema>
export type Brief = z.infer<typeof briefSchema>
export type JobView = {
  id: string
  status: string
  error?: string | null
  invitationId?: string | null
  result?: z.infer<typeof proposalSchema>
  designs?: Design[]
}

const tonesByName = {
  Maroon: ["#5b1e32", "#fff0d0", "#dfb67b"],
  Forest: ["#173e34", "#fff4d5", "#dfb577"],
  Ivory: ["#fff5e2", "#723043", "#a76b39"],
  Midnight: ["#242744", "#ffecca", "#cfa45b"],
  Saffron: ["#ffe29a", "#713612", "#b25621"],
}

// Fixed artwork has its own lettering and whitespace. Only use it for a compatible occasion.
// The last values are the vertical center and available width of the invitation sentence.
const art: Record<string, [string, string, number, number]> = {
  "nikah-royale": ["Wedding", "green botanical wreath, white and gold", 553, 400],
  "noor-palace": ["Wedding", "pink floral border, white", 579, 360],
  "celestial-night": ["Wedding", "blue watercolor flowers, navy", 477, 370],
  "aayat-of-love": ["Wedding", "pastel florals and illustrated couple", 546, 308],
  "blessed-promise": ["Wedding", "pale blue floral, painted couple", 370, 462],
  "barakah-gold": ["Reception", "olive and gold, Walima", 527, 347],
  "mangalam-vivaah": ["Wedding", "maroon and cream floral arch, gold", 488, 340],
  "mehndi-celebration-premium": ["Mehndi", "green and yellow, dancing couple", 261, 353],
  "garden-romance-premium": ["Wedding", "soft peach roses, gold", 530, 402],
  "elegant-couple": ["Wedding", "champagne, illustrated couple", 469, 378],
  "sanskriti-vivah": ["Wedding", "red and gold geometric border", 250, 304],
  "kalyanam-gold": ["Wedding", "saffron mandala and gold", 643, 298],
  engagement: ["Engagement", "watercolor rose wreath", 345, 240],
  "save-the-date": ["Save the Date", "purple curtains and cartoon couple", 377, 354],
  housewarming: ["Housewarming", "orange and gold with flowers", 540, 370],
}
export function eligible(
  designs: Design[],
  plan: number,
  brief: Pick<Brief, "occasion" | "tradition" | "language">,
) {
  const premium = isPaidPlan(plan)
  return designs.filter((d) => {
    if (!d.active || (!premium && d.premium) || !d.page.layers.length || d.page.event) return false
    if (d.page.layers.some((l) => l.image)) return false
    const labels = new Set(d.page.layers.map((l) => l.label))
    if (!["First name", "Couple", "Honouree", "Host"].some((k) => labels.has(k))) return false
    if (!d.page.background) return !!d.page.frame
    const fixed = art[d.id]
    if (!fixed || fixed[0] !== brief.occasion || brief.language === "Odia") return false
    return !traditions.slice(1).some((t) => t === d.category) || d.category === brief.tradition
  })
}
export function describeTemplate(d: Design) {
  return {
    id: d.id,
    name: d.name,
    category: d.category,
    style: d.page.background ? art[d.id]?.[1] : d.page.frame,
    paper: d.page.color,
    flexible: !d.page.background,
  }
}
function textFont(text: string, fallback: string) {
  return /[\u0b00-\u0b7f]/.test(text) ? languages.Odia[0] : fallback
}
// The canvas fits lines individually. Balance long copy on open frames without splitting words.
function twoLines(text: string, threshold: number) {
  if (text.length <= threshold) return text
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index!)
  if (!spaces.length) return text
  const midpoint = text.length / 2
  const at = spaces.reduce((a, b) => (Math.abs(a - midpoint) <= Math.abs(b - midpoint) ? a : b))
  return text.slice(0, at) + "\n" + text.slice(at + 1)
}
function composePage(design: Design, choice: Choice, facts: Details): Page {
  const page = design.page
  const names = [facts.first, facts.second].filter(Boolean).join(" & ")
  const venue = [facts.venue, facts.city].filter(Boolean).join(", ")
  const nameFont =
    choice.typeface === "Script" ? fonts[1] : choice.typeface === "Classic" ? fonts[0] : fonts[3]
  const bodyFont = choice.typeface === "Modern" ? fonts[3] : fonts[0]
  const palette = choice.palette === "Original" ? null : tonesByName[choice.palette]
  if (!page.background) {
    const [color, ink, foil] = palette || [page.color, page.layers[0].color, page.foil || "#a76b39"]
    const title = (label: string, text: string, y: number, size: number, width: number, font = bodyFont) =>
      line(label, text, y, size, ink, textFont(text, font), 300, width)
    const layers = [
      title("Title", choice.headline, 199, 31, 385),
      title("Honouree", names, 308, choice.typeface === "Script" ? 72 : 49, 421, nameFont),
      title("Invitation", twoLines(choice.wording, 36), 400, 25, 421),
      title("Date", facts.date, 508, 29, 412),
      title("Time", facts.time, 552, 23, 410),
      title("Venue", twoLines(venue, 35), 612, 24, 410),
    ]
    return { ...page, color, foil, layers }
  }
  const [, , copyY, copyWidth] = art[design.id]
  const textByLabel: Record<string, string> = {
    "First name": facts.first,
    "Second name": facts.second,
    Couple: names,
    Host: names,
    Honouree: names,
    Title: choice.headline,
    Invitation: choice.wording,
    Date: facts.date,
    Time: facts.time,
    Venue: venue,
    Day: "",
  }
  const layers = page.layers
    .filter((l) => l.label in textByLabel && l.label !== "Day")
    .map((l) => {
      const text = textByLabel[l.label]
      const isName = ["First name", "Second name", "Couple", "Host", "Honouree"].includes(l.label)
      return { ...l, text, font: textFont(text, isName ? nameFont : bodyFont) }
    })
  const ink = layers[0].color
  if (!layers.some((l) => l.label === "Invitation"))
    layers.push(
      line("Invitation", choice.wording, copyY, 20, ink, textFont(choice.wording, bodyFont), 300, copyWidth),
    )
  if (!layers.some((l) => l.label === "Time"))
    layers.push(line("Time", facts.time, 426, 20, ink, textFont(facts.time, bodyFont), 300, 300))
  if (design.id === "save-the-date") {
    const place = layers.find((l) => l.label === "Venue")
    if (place) {
      place.y = 465
      place.width = 320
    }
  }
  if (design.id === "housewarming") {
    for (const l of layers) {
      if (l.label === "Invitation") l.y = 532
      if (l.label === "Date") l.y = 575
      if (l.label === "Time") l.y = 616
      if (l.label === "Venue") l.y = 657
    }
  }
  if (design.id === "noor-palace") {
    const t = layers.find((l) => l.label === "Time")
    if (t) {
      t.x = 300
      t.width = 340
    }
  }
  return { ...page, layers }
}

export function buildInvitation(design: Design, choice: Choice, details: Details) {
  if (design.id !== choice.templateId) throw Error("Wrong design")
  const heading = [details.first, details.second].filter(Boolean).join(" & ")
  return draftSchema.parse({
    ...initialDraft(design),
    title: (heading.trim() || choice.headline.trim() || design.name)
      .slice(0, 120)
      .replace(/[\uD800-\uDBFF]$/, ""),
    intro: choice.wording,
    pages: [composePage(design, choice, details)],
  })
}
