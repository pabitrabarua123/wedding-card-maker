"use client"
import { useState, useEffect } from "react"
import { QRCodeSVG } from "qrcode.react"
import { Upload } from "./studio-ui"
import { type Draft } from "@/lib/studio"
import { shareUrl } from "@/lib/client"
import { download } from "@/lib/render"
export function WebsiteFields({
  draft,
  change,
  plan,
}: {
  draft: Draft
  change: (p: Partial<Draft>) => void
  plan: number
}) {
  return (
    <>
      <h2>Wedding website</h2>
      <p>The invitation title becomes your headline. Dates use India Standard Time.</p>
      <label>
        Introduction
        <textarea value={draft.intro} maxLength={600} onChange={(e) => change({ intro: e.target.value })} />
      </label>
      <label>
        Our story
        <textarea
          rows={4}
          value={draft.story}
          maxLength={3000}
          onChange={(e) => change({ story: e.target.value })}
        />
      </label>
      <div className="row">
        {draft.gallery.map((src, i) => (
          <button
            key={i}
            aria-label="Remove photo"
            onClick={() => change({ gallery: draft.gallery.filter((_, k) => k !== i) })}
          >
            <img src={src} width={54} alt="Gallery" /> ×
          </button>
        ))}
      </div>
      {draft.gallery.length < 8 && (
        <Upload onImage={(src) => change({ gallery: [...draft.gallery, src] })}>Add gallery photo</Upload>
      )}
      <h3>Schedule</h3>
      <p>Private events appear only on assigned guest links. Assign a card page to its event under Design.</p>
      {draft.events.map((ev, i) => {
        function set(p: Partial<typeof ev>) {
          change({ events: draft.events.map((e, j) => (j === i ? { ...ev, ...p } : e)) })
        }
        return (
          <div key={ev.id} className="panel stack">
            <label>
              Event name
              <input
                list="occasions"
                maxLength={90}
                value={ev.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </label>
            <label>
              Date and time
              <input
                type="datetime-local"
                value={ev.start}
                onChange={(e) => set({ start: e.target.value })}
              />
            </label>
            <label>
              Venue and address
              <input value={ev.venue} maxLength={250} onChange={(e) => set({ venue: e.target.value })} />
            </label>
            <label>
              <input
                type="checkbox"
                checked={ev.private}
                onChange={(e) => set({ private: e.target.checked })}
              />{" "}
              Private event
            </label>
            <button
              onClick={() => {
                if (draft.pages.some((p) => p.event === ev.id))
                  return alert("Reassign or remove the linked card pages first.")
                change({ events: draft.events.filter((e) => e.id !== ev.id) })
              }}
            >
              Remove event
            </button>
          </div>
        )
      })}
      <datalist id="occasions">
        {["Engagement", "Haldi", "Mehndi", "Sangeet", "Wedding", "Reception"].map((e) => (
          <option key={e}>{e}</option>
        ))}
      </datalist>
      <button
        disabled={draft.events.length >= 20}
        onClick={() =>
          change({
            events: [
              ...draft.events,
              {
                id: crypto.randomUUID(),
                name: "Wedding",
                venue: "",
                private: false,
                start: new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10) + "T18:00",
              },
            ],
          })
        }
      >
        + Add event
      </button>
      <label>
        <input
          type="checkbox"
          checked={draft.openRsvp}
          onChange={(e) => change({ openRsvp: e.target.checked })}
        />{" "}
        Allow RSVP on the public link
      </label>
      <label>
        <input
          disabled={plan < 3}
          type="checkbox"
          checked={draft.animated}
          onChange={(e) => change({ animated: e.target.checked })}
        />{" "}
        Animated opening · Ultimate
      </label>
    </>
  )
}
export function Share({ slug, token }: { slug: string; token?: string }) {
  const [url, set] = useState("")
  const [copied, copy] = useState(false)
  useEffect(() => {
    set(shareUrl(slug, token))
  }, [slug, token])
  if (!url) return null
  return (
    <div className="stack share">
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
      <div className="row">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              copy(true)
              setTimeout(() => copy(false), 1800)
            } catch {
              prompt("Copy this invitation", url)
            }
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <a
          className="btn"
          href={"https://wa.me/?text=" + encodeURIComponent("You're invited! " + url)}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
        <a className="btn" href={"mailto:?subject=You're%20invited&body=" + encodeURIComponent(url)}>
          Email
        </a>
      </div>
      <QRCodeSVG value={url} size={150} marginSize={4} />
      <button
        onClick={(e) => {
          const svg = e.currentTarget.previousElementSibling!
          download(
            new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }),
            "invitation-qr.svg",
          )
        }}
      >
        Save QR code
      </button>
    </div>
  )
}
