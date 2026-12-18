"use client"
import { useEffect, useState } from "react"
import { Flower2 } from "lucide-react"
import { calendarLink, localDate, type Draft } from "@/lib/studio"
import { message, request } from "@/lib/client"
import { Preview } from "./studio-ui"

export function WeddingSite({
  draft,
  slug,
  token,
  name,
}: {
  draft: Draft
  slug: string
  token?: string
  name: string
}) {
  const [open, setOpen] = useState(!draft.animated)
  const [now, setNow] = useState(0)
  const [response, setResponse] = useState("")
  const [attendance, setAttendance] = useState("Yes")
  const events = [...draft.events].sort((a, b) => a.start.localeCompare(b.start))
  const next = events.find((e) => +localDate(e.start) > now)
  const seconds = next ? Math.ceil((+localDate(next.start) - now) / 1000) : 0
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    void request("visit", { slug, token }).catch(() => {})
    return () => clearInterval(timer)
  }, [slug, token])
  return (
    <main className="studio wedding">
      {!open ? (
        <button className="envelope" onClick={() => setOpen(true)}>
          <Flower2 size={50} />
          <strong>{draft.title}</strong>Open invitation
        </button>
      ) : (
        <article className={draft.animated ? "unfold" : ""}>
          <Flower2 size={38} />
          <p className="eyebrow">{name ? "Dear " + name : "You’re invited"}</p>
          <h1>{draft.title}</h1>
          <p>{draft.intro}</p>
          {now > 0 && next && (
            <div className="count">
              {Math.floor(seconds / 86400)}d · {Math.floor(seconds / 3600) % 24}h ·{" "}
              {Math.floor(seconds / 60) % 60}m · {seconds % 60}s <small>until {next.name}</small>
            </div>
          )}
          {draft.pages.map((p, i) => (
            <div key={i} className="sheet">
              <Preview page={p} query={"?site=" + slug + (token ? "&guest=" + token : "")} />
            </div>
          ))}
          {draft.story && (
            <>
              <h2>Our story</h2>
              <p>{draft.story}</p>
            </>
          )}
          <div className="photos">
            {draft.gallery.map((src, i) => (
              <img key={i} alt={"Celebration photo " + (i + 1)} src={src} />
            ))}
          </div>
          {events.length > 0 && <h2>Join us</h2>}
          {events.map((ev) => (
            <section className="panel stack" key={ev.id}>
              <h3>{ev.name}</h3>
              <p>
                {localDate(ev.start).toLocaleString("en-IN", {
                  dateStyle: "full",
                  timeStyle: "short",
                  timeZone: "Asia/Kolkata",
                })}{" "}
                IST
              </p>
              <p>{ev.venue}</p>
              <div className="row">
                {ev.venue && (
                  <a
                    className="btn"
                    target="_blank"
                    rel="noreferrer"
                    href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(ev.venue)}
                  >
                    Directions
                  </a>
                )}
                <a className="btn" target="_blank" rel="noreferrer" href={calendarLink(ev)}>
                  Add to calendar
                </a>
              </div>
            </section>
          ))}
          {(token || draft.openRsvp) && (
            <section className="panel stack">
              <h2>RSVP</h2>
              {response !== "Thank you!" && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const data = new FormData(e.currentTarget)
                    setResponse("Sending…")
                    try {
                      await request("rsvp", {
                        slug,
                        token,
                        name: name || data.get("name"),
                        attendance,
                        events: data.getAll("events"),
                        size: Number(data.get("size")),
                        meal: data.get("meal") || "",
                      })
                      setResponse("Thank you!")
                    } catch (e) {
                      setResponse(message(e))
                    }
                  }}
                >
                  {!name && (
                    <label>
                      Your name
                      <input name="name" required maxLength={120} />
                    </label>
                  )}
                  <label>
                    Can you join us?
                    <select value={attendance} onChange={(e) => setAttendance(e.target.value)}>
                      <option>Yes</option>
                      <option>Maybe</option>
                      <option>No</option>
                    </select>
                  </label>
                  {attendance !== "No" && (
                    <>
                      {events.map((ev) => (
                        <label key={ev.id}>
                          <input name="events" value={ev.id} defaultChecked type="checkbox" /> {ev.name}
                        </label>
                      ))}
                      <label>
                        Party size
                        <input required type="number" name="size" min={1} max={20} defaultValue={1} />
                      </label>
                      <label>
                        Meal preferences
                        <input name="meal" maxLength={150} placeholder="Vegetarian, allergies, etc." />
                      </label>
                    </>
                  )}
                  <button className="primary" disabled={response === "Sending…"}>
                    Send RSVP
                  </button>
                </form>
              )}
              <p role="status">{response}</p>
            </section>
          )}
          <a href="/">Made with Wedify</a>
        </article>
      )}
    </main>
  )
}
