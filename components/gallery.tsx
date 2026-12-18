"use client"
import { useState } from "react"
import { Preview } from "./studio-ui"
import { Heart } from "lucide-react"
import Link from "next/link"
import { type Design } from "@/lib/studio"
import { request, message } from "@/lib/client"

export function Gallery({
  designs,
  favorites,
  start,
}: {
  designs: Design[]
  favorites?: string[]
  start: string
}) {
  const [group, setGroup] = useState(start)
  const [liked, setLiked] = useState(favorites || [])
  const [free, setFree] = useState(false)
  const visible = designs.filter((d) => (group === "All" || group === d.category) && (!free || !d.premium))
  return (
    <div className="wrap stack">
      <span className="eyebrow">The Wedify collection</span>
      <h1>Find your invitation</h1>
      <div className="row spread">
        <p>Choose a design to personalize the words, colors and photos.</p>
        <label>
          <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} /> Free designs
          only
        </label>
      </div>
      <div className="row tabs">
        {["All", ...new Set(designs.map((d) => d.category))].map((g) => (
          <button key={g} className={group === g ? "active" : ""} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="gridCards gallery">
        {visible.map((d) => (
          <section key={d.id}>
            <Link href={favorites ? "/editor?template=" + d.id : "/auth/signin?referrer_template=" + d.id}>
              <Preview thumbnail page={d.page} />
              <h3>{d.name}</h3>
              <p>
                {d.category} · {d.premium ? "Premium" : "Free"}
              </p>
            </Link>
            {favorites && (
              <button
                className="heart"
                aria-label={"Favorite " + d.name}
                aria-pressed={liked.includes(d.id)}
                onClick={async () => {
                  try {
                    setLiked(await request<string[]>("favorite", { key: d.id }))
                  } catch (e) {
                    alert(message(e))
                  }
                }}
              >
                <Heart size={17} fill={liked.includes(d.id) ? "currentColor" : "none"} />
              </button>
            )}
          </section>
        ))}
      </div>
      {!visible.length && <p>No matching designs. Try another category or include premium designs.</p>}
    </div>
  )
}
