"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { signOut } from "next-auth/react"
import { message, request } from "@/lib/client"
import { plans, paidDailyGenerations } from "@/lib/studio"
import { Action } from "./studio-ui"
export function Profile({ name, email }: { name: string; email: string }) {
  const [value, set] = useState(name)
  return (
    <section className="panel stack">
      <h2>Profile</h2>
      <p>{email}</p>
      <div className="row">
        <input
          className="grow"
          placeholder="Display name"
          aria-label="Display name"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <Action action="profile" data={{ name: value }}>
          Save profile
        </Action>
        <button onClick={() => signOut({ callbackUrl: "/" })}>Sign out</button>
      </div>
    </section>
  )
}
type Checkout = { paid: true } | { url: string }
export function Pricing({
  plan,
  email,
  cancelled,
  freeLimit,
}: {
  freeLimit: number
  plan: number
  email?: string
  cancelled: boolean
}) {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(cancelled ? "Checkout cancelled. You can choose a plan again." : "")
  async function buy(index: number) {
    setBusy(true)
    setStatus("")
    try {
      const order = await request<Checkout>("checkout", { plan: index, code: code.trim() })
      if ("paid" in order) {
        router.push("/dashboard")
        router.refresh()
        return
      }
      window.location.assign(order.url)
    } catch (e) {
      setStatus(message(e))
      setBusy(false)
    }
  }
  return (
    <div className="wrap stack">
      <span className="eyebrow">One-time purchases · INR</span>
      <h1>Choose a plan</h1>
      <p>
        Each plan covers all your invitations. Review your one-time payment and any discount on Stripe
        Checkout.
      </p>
      <div className="row">
        <input
          className="short"
          aria-label="Discount code"
          placeholder="Discount code"
          maxLength={35}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <span role="status">{status}</span>
      </div>
      <div className="plans">
        {plans.map((p, i) => (
          <section key={p.name} className="panel stack">
            <h2>{p.name}</h2>
            <strong>₹{p.price}</strong>
            {p.features.map((f) => (
              <p key={f}>✓ {f}</p>
            ))}
            {i > 0 ? (
              <p>✓ {paidDailyGenerations} AI generations per day</p>
            ) : freeLimit > 0 ? (
              <p>
                ✓ {freeLimit} AI {freeLimit === 1 ? "generation" : "generations"} total
              </p>
            ) : null}
            {!i ? (
              <Link href="/templates" className="btn">
                Choose a design
              </Link>
            ) : !email ? (
              <Link className="primary" href="/auth/signin?returnTo=/pricing">
                Sign in to buy
              </Link>
            ) : (
              <button disabled={busy || plan >= i} className="primary" onClick={() => buy(i)}>
                {i <= plan ? "Included" : "Get " + p.name}
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
