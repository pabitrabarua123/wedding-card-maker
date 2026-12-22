import { test } from "node:test"
import assert from "node:assert/strict"
import { builtins } from "../lib/catalog"
import {
  buildInvitation,
  describeTemplate,
  eligible,
  occasions,
  traditions,
  proposalSchema,
  type Choice,
} from "../lib/ai"
import { isPaidPlan, languages, planFor } from "../lib/studio"

const details = {
  first: "Priya",
  second: "Rahul",
  date: "20 May",
  time: "6 PM",
  venue: "Lotus Hall",
  city: "Puri",
}
const choice: Choice = {
  templateId: "sangeet",
  palette: "Forest",
  typeface: "Script",
  headline: "A wedding",
  wording: "Please celebrate with us",
}

test("AI access follows the highest paid plan, including after refunds", () => {
  const orders = [
    { status: "pending", plan: 3 },
    { status: "refunded", plan: 2 },
  ]
  assert.equal(isPaidPlan(planFor(orders)), false)
  assert.equal(isPaidPlan(99), false)
  for (const plan of [1, 2, 3]) {
    assert.equal(isPaidPlan(planFor([...orders, { status: "paid", plan }])), true)
  }
})

test("all occasions have three accessible options and respect plan, artwork and script", () => {
  const seen = new Set()
  for (const occasion of occasions)
    for (const tradition of traditions)
      for (const language of ["English", "Odia"] as const) {
        const filter = { occasion, tradition, language }
        const free = eligible(builtins, 0, filter)
        assert.ok(free.length >= 3)
        assert.ok(free.every((design) => design.active && !design.premium))
        for (const plan of [1, 2, 3]) assert.ok(eligible(builtins, plan, filter).length >= 3)
        for (const d of eligible(builtins, 1, filter)) {
          seen.add(d.id)
          if (language === "Odia") assert.ok(!d.page.background)
          if (["Christian", "Muslim", "Hindu"].includes(d.category)) assert.equal(d.category, tradition)
          assert.doesNotMatch(JSON.stringify(describeTemplate(d)), /\/api\/art|data:image|Aarav|Mira|layers/)
        }
      }
  assert.equal(seen.size, builtins.length)
})

test("every design creates editable, unpublished content without sample details", () => {
  for (const design of builtins) {
    const original = JSON.stringify(design)
    const selected = { ...choice, templateId: design.id }
    const draft = buildInvitation(design, selected, details)
    assert.equal(draft.pages[0].background, design.page.background)
    assert.equal(draft.openRsvp, false)
    const text = draft.pages[0].layers.map((l) => l.text).join(" ")
    for (const v of [...Object.values(details), choice.wording])
      assert.ok(text.includes(v), design.id + " missing " + v)
    const blank = buildInvitation(design, selected, {
      first: "",
      second: "",
      date: "",
      time: "",
      venue: "",
      city: "",
    })
    assert.ok(
      blank.pages[0].layers.every((l) => ["", choice.headline, choice.wording].includes(l.text)),
      design.id,
    )
    assert.equal(JSON.stringify(design), original)
  }
})

test("Odia uses its own font, and longer wording wraps in the existing canvas", () => {
  const design = builtins.find((d) => d.id === choice.templateId)!
  const draft = buildInvitation(
    design,
    {
      ...choice,
      headline: "ଶୁଭ ବିବାହ",
      wording: "Together with our families we invite you to celebrate with us",
    },
    details,
  )
  const layers = draft.pages[0].layers
  assert.equal(layers.find((l) => l.label === "Title")!.font, languages.Odia[0])
  assert.match(layers.find((l) => l.label === "Invitation")!.text, /\n/)
  assert.doesNotThrow(() =>
    buildInvitation(design, { ...choice, headline: " " }, { ...details, first: " ", second: "" }),
  )
})

test("a response cannot supply its own artwork, duplicate templates or guest placeholders", () => {
  const proposal = {
    details,
    review: "",
    choices: [choice, { ...choice, templateId: "reception" }, { ...choice, templateId: "anniversary" }],
  }
  assert.ok(proposalSchema.safeParse(proposal).success)
  for (const patch of [
    { templateId: "reception" },
    { image: "file" },
    { wording: "{{guest}}" },
    { palette: "url()" },
  ]) {
    assert.ok(
      !proposalSchema.safeParse({
        ...proposal,
        choices: [{ ...choice, ...patch }, ...proposal.choices.slice(1)],
      }).success,
    )
  }
})
