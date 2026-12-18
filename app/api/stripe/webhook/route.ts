import type Stripe from "stripe"
import { reconcile, stripeClient } from "@/lib/billing"
import { prisma } from "@/lib/prisma"

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !process.env.STRIPE_SECRET_KEY) return new Response(null, { status: 503 })
  const signature = req.headers.get("stripe-signature")
  if (!signature) return new Response(null, { status: 400 })
  let event: Stripe.Event
  try {
    event = stripeClient().webhooks.constructEvent(await req.text(), signature, secret)
  } catch {
    return new Response("Invalid webhook signature", { status: 400 })
  }

  let purchaseId: string | undefined
  let sessionId: string | undefined
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      sessionId = event.data.object.id
      purchaseId = event.data.object.metadata?.wedifyPurchase
      break
    case "charge.refunded":
      // PaymentIntent metadata is copied to the charge, even if the refund arrives before the checkout event.
      purchaseId = event.data.object.metadata?.wedifyPurchase
      break
    default:
      return new Response(null, { status: 204 })
  }
  if (!purchaseId) return new Response(null, { status: 204 })
  const order = await prisma.purchase.findUnique({ where: { id: purchaseId } })
  if (!order || (sessionId && sessionId !== order.providerId) || !order.providerId?.startsWith("cs_"))
    return new Response(null, { status: 204 })

  try {
    await reconcile(order, event.type === "checkout.session.async_payment_failed")
    return new Response(null, { status: 204 })
  } catch {
    return new Response("Payment reconciliation failed", { status: 502 })
  }
}
