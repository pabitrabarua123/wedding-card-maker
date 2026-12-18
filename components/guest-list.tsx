"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Papa from "papaparse"
import { type GuestInfo, type Draft } from "@/lib/studio"
import { Action } from "./studio-ui"
import { Share } from "./website-fields"
import { shareUrl, message, request } from "@/lib/client"
import { bulk, download } from "@/lib/render"
import Link from "next/link"

export function GuestList({
  id,
  slug,
  views,
  plan,
  draft,
  guests,
}: {
  id: string
  slug: string | null
  views: number
  plan: number
  draft: Draft
  guests: GuestInfo[]
}) {
  const router = useRouter()
  const [editing, edit] = useState<GuestInfo>()
  const [selected, select] = useState<string[]>([])
  const [rows, setRows] = useState("")
  const [filter, setFilter] = useState("")
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  const shown = guests.filter((g) =>
    (g.name + " " + g.contact + " " + (g.attendance || "Pending"))
      .toLowerCase()
      .includes(filter.toLowerCase()),
  )
  const yes = guests.filter((g) => g.attendance === "Yes")
  const eventNames = (ids: string[]) =>
    draft.events
      .filter((e) => ids.includes(e.id))
      .map((e) => e.name)
      .join(", ")
  const total = (list: GuestInfo[]) => list.reduce((a, g) => a + g.size, 0)
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setStatus("")
    try {
      await fn()
      setStatus("Done")
    } catch (e) {
      setStatus(message(e))
    } finally {
      setBusy(false)
    }
  }
  function csv() {
    const data = Papa.unparse(
      guests.map((g) => ({
        Name: g.name,
        Contact: g.contact,
        Link: slug ? shareUrl(slug, g.id) : "",
        Invited: eventNames(g.events),
        RSVP: g.attendance || "Pending",
        Attending: eventNames(g.attendingEvents),
        Party: g.attendance ? g.size : "",
        Meal: g.meal,
        Views: g.views,
      })),
      { escapeFormulae: true },
    )
    download(new Blob(["\ufeff", data], { type: "text/csv" }), "guests.csv")
  }
  return (
    <>
      <div className="metrics">
        {[
          [views, "Site views"],
          [guests.length, "Invitations"],
          [guests.filter((g) => g.attendance).length, "Replies"],
          [total(yes), "Confirmed guests"],
        ].map(([value, label]) => (
          <div key={label}>
            <b>{value}</b>
            {label}
          </div>
        ))}
      </div>
      <div className="row">
        {draft.events.map((e) => (
          <span className="tag" key={e.id}>
            {e.name} · {total(yes.filter((g) => g.attendingEvents.includes(e.id)))} attending
          </span>
        ))}
      </div>
      <div className="split">
        <form
          key={editing?.id || "new"}
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const values = new FormData(form)
            void run(async () => {
              const events = values.getAll("events")
              const guests = [{ name: values.get("name"), contact: values.get("contact"), events }]
              if (!editing && rows.trim()) {
                const parsed = Papa.parse<string[]>(rows.trim(), { skipEmptyLines: "greedy", delimiter: "," })
                if (parsed.errors.length || parsed.data.some((r) => r.length > 2))
                  throw Error("Use a CSV with two columns, name and contact.")
                guests.length = 0
                for (const [i, [name, contact = ""]] of parsed.data.entries()) {
                  if (i === 0 && name.trim().toLowerCase() === "name") continue
                  guests.push({ name, contact, events })
                }
              }
              await request(editing ? "editGuest" : "addGuests", { id, guestId: editing?.id, guests })
              form.reset()
              setRows("")
              edit(undefined)
              router.refresh()
            })
          }}
        >
          <h2>{editing ? "Edit guest" : "Invite guests"}</h2>
          {(!rows || editing) && (
            <>
              <label>
                Name
                <input name="name" required maxLength={120} defaultValue={editing?.name} />
              </label>
              <label>
                Email or phone
                <input name="contact" maxLength={160} defaultValue={editing?.contact} />
              </label>
            </>
          )}
          {!editing && (
            <details>
              <summary>Import CSV · up to 500 guests</summary>
              <input
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file && file.size < 200000) setRows(await file.text())
                  else setStatus("Select a CSV below 200 KB.")
                }}
              />
              <textarea
                aria-label="Guest CSV"
                placeholder={"Name,Contact\nMira,mira@example.com"}
                value={rows}
                onChange={(e) => setRows(e.target.value)}
              />
            </details>
          )}
          <h3>Invited events</h3>
          {!draft.events.length && (
            <p>Add events under Website in the editor. Shared pages are always included.</p>
          )}
          {draft.events.map((e) => (
            <label key={e.id}>
              <input
                type="checkbox"
                name="events"
                value={e.id}
                defaultChecked={editing ? editing.events.includes(e.id) : !e.private}
              />{" "}
              {e.name}
              {e.private ? " · Private" : ""}
            </label>
          ))}
          <button className="primary" disabled={busy}>
            {editing ? "Save changes" : rows ? "Import guests" : "Add guest"}
          </button>
          {editing && (
            <button type="button" onClick={() => edit(undefined)}>
              Cancel
            </button>
          )}
        </form>
        <div className="stack min-w-0">
          <h2>Guest list</h2>
          {!slug && <p>Publish in the editor to generate personal RSVP links.</p>}
          <input
            aria-label="Search guests"
            placeholder="Search name, contact or RSVP"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="row">
            <button onClick={csv} disabled={!guests.length}>
              Export CSV
            </button>
            <button onClick={() => select(selected.length ? [] : shown.map((g) => g.id))}>
              {selected.length ? "Clear selection" : "Select all shown"}
            </button>
            {plan >= 3 ? (
              <button
                disabled={!selected.length || busy}
                onClick={() =>
                  run(() =>
                    bulk(
                      draft,
                      guests.filter((g) => selected.includes(g.id)),
                      setStatus,
                    ),
                  )
                }
              >
                Download PDFs ({selected.length})
              </button>
            ) : (
              <Link href="/pricing">Unlock bulk PDFs →</Link>
            )}
          </div>
          <p>
            Use the Guest name field on a shared page to personalize each PDF. Downloads use the saved draft.
            Keep individual links confidential.
          </p>
          {!draft.pages.some((p) => !p.event && p.layers.some((l) => l.text.includes("{{guest}}"))) && (
            <p className="notice">
              Add a guest name field in the editor before generating personalized cards.
            </p>
          )}
          <p role="status">{status}</p>
          {shown.map((g) => (
            <section className="panel stack" key={g.id}>
              <div className="row">
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(g.id)}
                    onChange={(e) =>
                      select(e.target.checked ? [...selected, g.id] : selected.filter((i) => i !== g.id))
                    }
                  />{" "}
                  {g.name}
                </label>
                <span className="tag">
                  {g.attendance || "Pending"} {g.attendance && "· " + g.size}
                </span>
                <small>{g.views} views</small>
              </div>
              <p>{[g.contact, g.meal].filter(Boolean).join(" · ")}</p>
              <p>Invited to {eventNames(g.events) || "shared pages"}</p>
              {g.attendance && <p>Attending {eventNames(g.attendingEvents) || "—"}</p>}
              <div className="row">
                <button
                  onClick={() => {
                    edit(g)
                    window.scrollTo({ top: 240, behavior: "smooth" })
                  }}
                >
                  Edit
                </button>
                <Action
                  action="removeGuest"
                  data={{ id, guestId: g.id }}
                  confirmText="Remove this guest and invalidate their personal link?"
                >
                  Remove
                </Action>
              </div>
              {slug && (
                <details>
                  <summary>Personal invitation & QR</summary>
                  <Share slug={slug} token={g.id} />
                </details>
              )}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
