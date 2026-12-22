"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { paidDailyGenerations } from "@/lib/studio"
import { request, message } from "@/lib/client"
export function AISettingsForm({ limit }: { limit: number }) {
  const router = useRouter()
  const [value, setValue] = useState(String(limit))
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  return (
    <form
      className="panel stack"
      onSubmit={async (event) => {
        event.preventDefault()
        setSaving(true)
        setStatus("")
        try {
          await request("aiSettings", { freeLifetimeLimit: Number(value) })
          setStatus("Lifetime limit saved.")
          router.refresh()
        } catch (err) {
          setStatus(message(err))
        } finally {
          setSaving(false)
        }
      }}
    >
      <h2>AI invitation generator</h2>
      <p>
        Each generation creates three previews. The Free allowance never resets. Enter 0 to pause new Free
        requests. Paid accounts receive {paidDailyGenerations} generations per day, resetting at midnight UTC.
      </p>
      <div className="row">
        <label htmlFor="free-ai-limit">Lifetime generations per Free account</label>
        <input
          id="free-ai-limit"
          className="short"
          type="number"
          min={0}
          max={2147483647}
          step={1}
          required
          value={value}
          disabled={saving}
          onChange={(event) => {
            setValue(event.target.value)
            setStatus("")
          }}
        />
        <button className="primary" disabled={saving}>
          {saving ? "Saving…" : "Save AI limit"}
        </button>
        <span role="status">{status}</span>
      </div>
    </form>
  )
}

export function AdminForms() {
  const router = useRouter()
  return (
    <div className="split">
      {["category", "coupon"].map((action) => (
        <form
          key={action}
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const v = new FormData(form)
            try {
              await request(action, {
                name: v.get("name"),
                code: v.get("code"),
                percent: Number(v.get("percent")),
                active: true,
              })
              form.reset()
              router.refresh()
            } catch (e) {
              alert(message(e))
            }
          }}
        >
          <h3>Add or update {action}</h3>
          {action === "category" ? (
            <input aria-label="Category" name="name" placeholder="Category" required />
          ) : (
            <>
              <input name="code" aria-label="Code" placeholder="Coupon code" required />
              <label>
                Discount percentage
                <input name="percent" type="number" min={1} max={100} defaultValue={10} required />
              </label>
            </>
          )}
          <button>Save {action}</button>
        </form>
      ))}
    </div>
  )
}
