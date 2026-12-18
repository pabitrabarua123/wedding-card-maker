import { test } from "node:test"
import assert from "node:assert/strict"
import {
  draftSchema,
  initialDraft,
  planFor,
  forGuest,
  personalize,
  quote,
  calendarLink,
  line,
} from "../lib/studio"
import { builtins } from "../lib/catalog"
import { checkoutParams, paymentState } from "../lib/billing"
import type { Purchase } from "@prisma/client"
import { existsSync } from "node:fs"
import { artwork } from "../lib/catalog"

test("all templates are editable and have local artwork", () => {
  assert.equal(builtins.length, new Set(builtins.map((d) => d.id)).size)
  for (const d of builtins) {
    assert.ok(d.page.frame || existsSync("artwork/" + artwork[d.id] + ".png"))
    draftSchema.parse(initialDraft(d))
  }
})
test("scope events and pages before serializing a public invitation", () => {
  const draft = initialDraft(builtins[0])
  const party = {
    name: "Sangeet",
    id: "music",
    private: true,
    start: "2027-06-20T19:30",
    venue: "Park & Hall",
  }
  draft.events = [party, { ...party, id: "public", private: false }]
  draft.pages.push({ ...draft.pages[0], event: "music" })
  assert.equal(forGuest(draft, null).pages.length, 1)
  assert.equal(forGuest(draft, ["music"]).pages.length, 2)
  assert.equal(forGuest(draft, []).events.length, 0)
  assert.deepEqual(forGuest(draft, ["music"]).events, [party])
  assert.match(calendarLink(party), /20270620T140000Z/)
})
test("personalization leaves the master intact", () => {
  const page = { ...builtins[0].page, layers: [line("Guest", "Dear {{guest}}", 60)] }
  assert.equal(personalize(page, "$&").layers[0].text, "Dear $&")
  assert.equal(page.layers[0].text, "Dear {{guest}}")
})
test("prevent remote image loads", () => {
  const draft = initialDraft(builtins[0])
  assert.equal(
    draftSchema.safeParse({
      ...draft,
      pages: [{ ...draft.pages[0], background: "https://example.com/a.png" }],
    }).success,
    false,
  )
})
test("plan pricing uses paise and excludes pending and refunded orders", () => {
  assert.equal(quote(1, 25), 14925)
  assert.equal(
    planFor([
      { plan: 1, status: "paid" },
      { plan: 2, status: "pending" },
      { plan: 3, status: "refunded" },
    ]),
    1,
  )
})
const order: Purchase = {
  id: "order1",
  userId: "u1",
  plan: 1,
  code: "SAVE25",
  amount: 14925,
  status: "pending",
  providerId: "cs_test_1",
  paymentId: null,
  createdAt: new Date(),
}
const session = {
  id: "cs_test_1",
  mode: "payment",
  client_reference_id: order.id,
  metadata: { wedifyPurchase: order.id, plan: "1" },
  currency: "inr",
  amount_total: order.amount,
  status: "complete",
  payment_status: "paid",
  payment_intent: {
    id: "pi_1",
    amount_received: order.amount,
    currency: "inr",
    status: "succeeded",
    latest_charge: { paid: true, captured: true, refunded: false },
  },
} as const

test("hosted Stripe Checkout uses the discounted server price and binds the session to the order", () => {
  const params = checkoutParams(order, "user@example.test", "https://wedify.example")
  assert.equal(params.mode, "payment")
  assert.equal(params.line_items?.[0].price_data?.unit_amount, 14925)
  assert.equal(params.line_items?.[0].price_data?.currency, "inr")
  assert.equal(params.payment_intent_data?.metadata?.wedifyPurchase, order.id)
  assert.equal(params.success_url, "https://wedify.example/dashboard?session_id={CHECKOUT_SESSION_ID}")
  assert.equal(params.cancel_url, "https://wedify.example/pricing?checkout=cancelled")
})

test("Stripe reconciliation rejects mismatched or unconfirmed payments", () => {
  assert.deepEqual(paymentState(order, session), { status: "paid", paymentId: "pi_1" })
  for (const patch of [
    { id: "cs_other" },
    { client_reference_id: "other" },
    { currency: "usd" },
    { amount_total: 1 },
    { payment_intent: null },
    { metadata: null },
  ]) {
    assert.throws(() => paymentState(order, { ...session, ...patch }))
  }
  assert.throws(() => paymentState({ ...order, paymentId: "pi_other" }, session))
  assert.throws(() => paymentState({ ...order, providerId: "old_order" }, session))
})

test("unpaid, expired and failed sessions never unlock plans", () => {
  const unpaid = { ...session, payment_status: "unpaid" as const }
  assert.equal(paymentState(order, unpaid).status, "pending")
  assert.equal(paymentState(order, unpaid, true).status, "failed")
  assert.equal(paymentState(order, { ...unpaid, status: "expired" }).status, "expired")
  assert.equal(paymentState(order, session, true).status, "paid")
})
