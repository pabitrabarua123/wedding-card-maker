import { z } from "zod"

export const plans = [
  {
    name: "Free",
    price: 0,
    features: ["Free designs & custom photos", "Watermarked PNG, JPG & PDF", "Drafts and bilingual cards"],
  },
  {
    name: "Premium",
    price: 199,
    features: ["Everything in Free", "All premium designs", "HD exports without branding"],
  },
  {
    name: "Royal",
    price: 499,
    features: ["Everything in Premium", "Wedding website, QR & schedule", "Guest links, RSVPs & analytics"],
  },
  {
    name: "Ultimate",
    price: 999,
    features: ["Everything in Royal", "Animated invitation opening", "Personalized cards in bulk"],
  },
]
export const paidDailyGenerations = 5

export function isPaidPlan(plan: number) {
  return plan > 0 && !!plans[plan]
}

export const categories = [
  "Hindu",
  "Muslim",
  "Christian",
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
]
export const languages = {
  English: ["Inter Variable", "Together with our families, we invite you"],
  Hindi: ["Noto Sans Devanagari", "आप सपरिवार सादर आमंत्रित हैं"],
  Bengali: ["Noto Sans Bengali", "আপনাদের সপরিবারে সাদর আমন্ত্রণ"],
  Odia: ["Noto Sans Oriya", "ଆପଣଙ୍କୁ ସପରିବାରେ ସାଦର ନିମନ୍ତ୍ରଣ"],
  Telugu: ["Noto Sans Telugu", "మీకు, మీ కుటుంబ సభ్యులకు సాదర ఆహ్వానం"],
  Tamil: ["Noto Sans Tamil", "தங்கள் குடும்பத்தினருடன் வருக வருக"],
  Marathi: ["Noto Sans Devanagari", "आपण सहकुटुंब उपस्थित राहावे ही नम्र विनंती"],
  Gujarati: ["Noto Sans Gujarati", "આપને સહપરિવાર હાર્દિક આમંત્રણ"],
  Urdu: ["Noto Nastaliq Urdu", "آپ کو اہل خانہ سمیت شرکت کی دعوت ہے"],
}
export const fonts = Array.from(
  new Set([
    "Cormorant Garamond Variable",
    "Great Vibes",
    "Georgia",
    ...Object.values(languages).map((x) => x[0]),
  ]),
)
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/)
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const photo = z
  .string()
  .max(950000)
  .regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/)
const layer = z.object({
  id: key,
  label: z.string().max(60),
  text: z.string().max(500),
  font: z.string().refine((x) => fonts.includes(x)),
  x: z.number().min(0).max(600),
  y: z.number().min(0).max(800),
  size: z.number().min(10).max(110),
  width: z.number().min(30).max(600),
  color,
  image: photo.optional(),
})
export const pageSchema = z.object({
  background: z.union([photo, z.string().regex(/^\/api\/art\/[a-z0-9-]{1,80}$/), z.literal("")]),
  color,
  frame: z.enum(["Petals", "Stars", "Arches"]).optional(),
  foil: color.optional(),
  layers: z.array(layer).max(40),
  event: key.optional(),
})
export const eventSchema = z.object({
  id: key,
  name: z.string().trim().min(1).max(90),
  start: z
    .string()
    .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    .refine((v) => Number.isFinite(Date.parse(v + "+05:30"))),
  venue: z.string().max(250),
  private: z.boolean(),
})
export const draftSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    pages: z.array(pageSchema).min(1).max(10),
    intro: z.string().max(600),
    story: z.string().max(3000),
    gallery: z.array(photo).max(8),
    events: z.array(eventSchema).max(20),
    animated: z.boolean(),
    openRsvp: z.boolean(),
  })
  .refine((d) => new Set(d.events.map((e) => e.id)).size === d.events.length)
export type Draft = z.infer<typeof draftSchema>
export type Page = z.infer<typeof pageSchema>
export type Layer = z.infer<typeof layer>
export type Celebration = z.infer<typeof eventSchema>
export type Design = {
  id: string
  name: string
  category: string
  premium: boolean
  active: boolean
  page: Page
}
export type GuestInfo = {
  id: string
  name: string
  contact: string
  events: string[]
  views: number
  attendance: string | null
  size: number
  meal: string
  attendingEvents: string[]
}
export function line(
  label: string,
  text: string,
  y: number,
  size = 24,
  color = "#753640",
  font = fonts[0],
  x = 300,
  width = 510,
): Layer {
  return { id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label, text, x, y, size, width, color, font }
}
export function initialDraft(design: Design): Draft {
  return {
    title: design.name,
    pages: [design.page],
    intro: "",
    story: "",
    gallery: [],
    events: [],
    animated: false,
    openRsvp: false,
  }
}
export function forGuest(draft: Draft, allowed: string[] | null) {
  const events = draft.events.filter((e) => (allowed ? allowed.includes(e.id) : !e.private))
  const pages = draft.pages.filter((p) => !p.event || events.some((e) => e.id === p.event))
  return { ...draft, events, pages }
}
export function personalize(page: Page, name: string): Page {
  return {
    ...page,
    layers: page.layers.map((l) => ({ ...l, text: l.text.replaceAll("{{guest}}", () => name) })),
  }
}
export const localDate = (start: string) => new Date(start + "+05:30")
export function calendarLink(event: Celebration) {
  const date = localDate(event.start)
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z"
  return (
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: event.name,
      location: event.venue,
      dates: fmt(date) + "/" + fmt(new Date(+date + 7200000)),
    })
  )
}
export function planFor(orders: { status: string; plan: number }[]) {
  return Math.max(0, ...orders.filter((o) => o.status === "paid").map((o) => o.plan))
}
export function quote(plan: number, percent: number) {
  return plans[plan].price * (100 - percent)
}
