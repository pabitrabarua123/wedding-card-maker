"use client"
import { useRouter } from "next/navigation"
import { request, message } from "@/lib/client"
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
