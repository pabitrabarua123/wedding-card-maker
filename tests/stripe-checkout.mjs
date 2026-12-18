import { expect } from "@playwright/test"
import nock from "nock"
import Stripe from "stripe"

// Only Stripe's remote API and checkout page are simulated. Use the actual SDK, app and database.
export async function testStripe({ visitor, db, url }) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
  const sessionId = "cs_test_wedify"
  const hosted = "https://checkout.stripe.com/c/pay/" + sessionId
  const gateway = nock("https://api.stripe.com")
  nock.disableNetConnect()
  nock.enableNetConnect(/^(127\.0\.0\.1|localhost):/)
  try {
    gateway.post("/v1/checkout/sessions").reply(200, { id: sessionId, url: hosted })
    await visitor.route(hosted, (route) =>
      route.fulfill({ contentType: "text/html", body: "Hosted checkout" }),
    )
    await visitor.goto(url + "/pricing?checkout=cancelled")
    await expect(visitor.getByRole("status")).toContainText("cancelled")
    await visitor.getByRole("button", { name: "Get Premium" }).click()
    await expect(visitor).toHaveURL(hosted, { timeout: 15000 })
    const lookup = async () =>
      (await db.query('SELECT * FROM "Purchase" WHERE "providerId"=$1', [sessionId])).rows[0]
    const order = await lookup()
    expect(order.status).toBe("pending")
    expect(order.amount).toBe(19900)
    const metadata = { wedifyPurchase: order.id, plan: "1" }
    const charge = { id: "ch_test_1", paid: true, captured: true, refunded: false, metadata }
    const session = {
      id: sessionId,
      mode: "payment",
      currency: "inr",
      client_reference_id: order.id,
      amount_total: order.amount,
      metadata,
      status: "complete",
      payment_status: "paid",
      payment_intent: {
        id: "pi_test_1",
        status: "succeeded",
        amount_received: order.amount,
        currency: "inr",
        latest_charge: charge,
      },
    }
    const retrieve = () =>
      gateway
        .get("/v1/checkout/sessions/" + sessionId)
        .query(true)
        .reply(200, structuredClone(session))
    const notify = async (type, valid = true) => {
      const payload = JSON.stringify({
        id: "evt_" + type,
        object: "event",
        type,
        data: { object: type === "charge.refunded" ? charge : session },
      })
      const signature = stripe.webhooks.generateTestHeaderString({
        payload,
        secret: valid ? process.env.STRIPE_WEBHOOK_SECRET : "whsec_wrong",
      })
      const result = await visitor.request.post(url + "/api/stripe/webhook", {
        headers: { "stripe-signature": signature, "content-type": "application/json" },
        data: payload,
      })
      expect(result.status()).toBe(valid ? 204 : 400)
    }
    await notify("checkout.session.completed", false)
    expect((await lookup()).status).toBe("pending")
    retrieve()
    await visitor.goto(url + "/dashboard?session_id=" + sessionId)
    await expect(visitor.getByRole("status")).toContainText("Payment confirmed")
    expect((await lookup()).paymentId).toBe("pi_test_1")
    retrieve()
    await notify("checkout.session.completed")
    expect((await lookup()).status).toBe("paid")
    charge.refunded = true
    retrieve()
    await notify("charge.refunded")
    expect((await lookup()).status).toBe("refunded")
    charge.refunded = false
    retrieve()
    await notify("checkout.session.async_payment_succeeded")
    expect((await lookup()).status).toBe("refunded")
    gateway.done()
    console.log("Stripe redirect, return, invalid signature, duplicate event and full refund passed")
  } finally {
    nock.cleanAll()
    nock.enableNetConnect()
  }
}
