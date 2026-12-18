import Stripe from "stripe"
import type { Purchase } from "@prisma/client"
import { prisma } from "./prisma"
import { plans, quote } from "./studio"

export class Problem extends Error {}

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Problem("Stripe Checkout is not configured yet.")
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 })
}

export function checkoutParams(
  order: Purchase,
  email: string,
  origin: string,
): Stripe.Checkout.SessionCreateParams {
  const metadata = { wedifyPurchase: order.id, plan: String(order.plan) }
  return {
    mode: "payment",
    client_reference_id: order.id,
    customer_email: email,
    metadata,
    payment_intent_data: { metadata },
    adaptive_pricing: { enabled: false },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "inr",
          unit_amount: order.amount,
          product_data: { name: "Wedify " + plans[order.plan].name },
        },
      },
    ],
    success_url: origin + "/dashboard?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: origin + "/pricing?checkout=cancelled",
  }
}

export async function checkout(user: { id: string; email: string }, plan: number, code: string) {
  const coupon = code ? await prisma.coupon.findUnique({ where: { code } }) : null
  if (code && !coupon?.active) throw new Problem("This discount code is invalid or inactive.")
  const amount = quote(plan, coupon?.percent || 0)
  const data = { userId: user.id, plan, code: code || null, amount }
  if (!amount) {
    await prisma.purchase.create({ data: { ...data, status: "paid" } })
    return { paid: true }
  }

  const stripe = stripeClient()
  if (!process.env.NEXTAUTH_URL || !process.env.STRIPE_WEBHOOK_SECRET)
    throw new Problem("Stripe Checkout is not configured yet.")
  const origin = new URL(process.env.NEXTAUTH_URL).origin
  const order = await prisma.purchase.create({ data })
  try {
    const session = await stripe.checkout.sessions.create(checkoutParams(order, user.email, origin), {
      idempotencyKey: "wedify-checkout-" + order.id,
    })
    if (!session.url) throw new Problem("Missing Checkout URL.")
    await prisma.purchase.update({ where: { id: order.id }, data: { providerId: session.id } })
    return { url: session.url }
  } catch (error) {
    await prisma.purchase.updateMany({
      where: { id: order.id, providerId: null },
      data: { status: "failed" },
    })
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "amount_too_small")
      throw new Problem("The discounted amount is below Stripe’s payment minimum.")
    throw new Problem("Unable to open Stripe Checkout. Please try again.")
  }
}

// Only Stripe's retrieved state can grant access. URL parameters and webhook event order are not proof of payment.
type CheckoutPayment = Pick<
  Stripe.Checkout.Session,
  | "id"
  | "mode"
  | "client_reference_id"
  | "metadata"
  | "currency"
  | "amount_total"
  | "status"
  | "payment_status"
> & {
  payment_intent:
    | string
    | null
    | (Pick<Stripe.PaymentIntent, "id" | "amount_received" | "currency" | "status"> & {
        latest_charge: string | null | Pick<Stripe.Charge, "paid" | "captured" | "refunded">
      })
}
export function paymentState(order: Purchase, session: CheckoutPayment, asyncFailed = false) {
  if (
    !order.providerId?.startsWith("cs_") ||
    session.id !== order.providerId ||
    session.mode !== "payment" ||
    session.client_reference_id !== order.id ||
    session.metadata?.wedifyPurchase !== order.id ||
    session.metadata.plan !== String(order.plan) ||
    session.currency !== "inr" ||
    session.amount_total !== order.amount
  )
    throw new Problem("Checkout does not match this order.")
  if (session.status === "expired") return { status: "expired" as const }
  if (session.status !== "complete" || session.payment_status !== "paid")
    return { status: asyncFailed ? ("failed" as const) : ("pending" as const) }

  const intent = session.payment_intent
  if (
    !intent ||
    typeof intent === "string" ||
    intent.status !== "succeeded" ||
    intent.amount_received !== order.amount ||
    intent.currency !== "inr" ||
    (order.paymentId && intent.id !== order.paymentId)
  )
    throw new Problem("Could not verify the Stripe payment.")
  const charge = intent.latest_charge
  if (!charge || typeof charge === "string" || !charge.paid || !charge.captured)
    throw new Problem("Could not verify the Stripe charge.")
  return { status: charge.refunded ? ("refunded" as const) : ("paid" as const), paymentId: intent.id }
}

export async function reconcile(order: Purchase, asyncFailed = false) {
  if (!order.providerId?.startsWith("cs_")) throw new Problem("This order has no Stripe Checkout Session.")
  const stripe = stripeClient()
  const session = await stripe.checkout.sessions
    .retrieve(order.providerId, { expand: ["payment_intent.latest_charge"] })
    .catch(() => {
      throw new Problem("Unable to check Stripe payment. Try again later.")
    })
  const state = paymentState(order, session, asyncFailed)
  if (state.status === "pending") return state.status
  // A late success must never restore a refunded order. Failure/expiry can only close pending orders.
  await prisma.purchase.updateMany({
    where: {
      id: order.id,
      providerId: session.id,
      status:
        state.status === "refunded"
          ? { not: "refunded" }
          : state.status === "paid"
            ? { in: ["pending", "failed", "expired"] }
            : "pending",
    },
    data: state,
  })
  return state.status
}
