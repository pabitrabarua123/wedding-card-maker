"use client"
import Link from "next/link"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowUpRight, Flower2 } from "lucide-react"
import { plans, type Page, type Layer } from "@/lib/studio"
import { render, height, upload } from "@/lib/render"
import { message, request } from "@/lib/client"
import { useRouter } from "next/navigation"

export function Shell({
  children,
  plan,
  admin = false,
}: {
  children: ReactNode
  plan?: number
  admin?: boolean
}) {
  return (
    <main className="studio">
      <header className="bar">
        <Link href="/" className="wordmark">
          <Flower2 /> Wedify
        </Link>
        <nav>
          <Link href="/templates">Templates</Link>
          <Link href="/create-with-ai">Create with AI</Link>
          <Link href="/dashboard">Dashboard</Link>
          {admin && <Link href="/admin">Admin</Link>}
          <Link href="/pricing">
            {plan ? plans[plan].name : "Plans"} <ArrowUpRight size={14} />
          </Link>
        </nav>
      </header>
      {children}
    </main>
  )
}
export function Action({
  action,
  data,
  children,
  confirmText,
}: {
  action: string
  data: object
  children: ReactNode
  confirmText?: string
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (confirmText && !confirm(confirmText)) return
        setBusy(true)
        try {
          await request(action, data)
          router.refresh()
        } catch (e) {
          alert(message(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? "Working…" : children}
    </button>
  )
}
export function Upload({ children, onImage }: { children: ReactNode; onImage: (src: string) => void }) {
  return (
    <label className="file">
      {children}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file)
            try {
              onImage(await upload(file))
            } catch (err) {
              alert(message(err))
            }
        }}
      />
    </label>
  )
}
export function Preview({
  page,
  thumbnail = false,
  brand = false,
  query = "",
  selected,
  onSelect,
  onMove,
}: {
  page: Page
  thumbnail?: boolean
  brand?: boolean
  query?: string
  selected?: number
  onSelect?: (i: number) => void
  onMove?: (i: number, change: Partial<Layer>, drag?: boolean) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const cache = useRef(new Map<string, Promise<HTMLImageElement>>())
  const [error, setError] = useState(false)
  const [visible, show] = useState(!thumbnail)
  const [ready, loaded] = useState(false)
  useEffect(() => {
    if (!thumbnail || !ref.current) return
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      rootMargin: "350px",
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [thumbnail])
  const drag = useRef<{ i: number; x: number; y: number; first: boolean } | null>(null)
  useEffect(() => {
    if (!visible) {
      cache.current.clear()
      return
    }
    let active = true
    if (cache.current.size > 20) cache.current.clear()
    render(page, thumbnail ? 1 : 2, brand, query, cache.current)
      .then((canvas) => {
        if (active && ref.current) {
          ref.current.getContext("2d")!.drawImage(canvas, 0, 0)
          setError(false)
          loaded(true)
          if (thumbnail) cache.current.clear()
        }
      })
      .catch(() => {
        if (active) {
          cache.current.clear()
          setError(true)
        }
      })
    return () => {
      active = false
    }
  }, [page, brand, query, visible, thumbnail])
  return (
    <div className="artboard">
      <canvas
        ref={ref}
        width={thumbnail ? 600 : 1200}
        height={thumbnail ? 800 : 1600}
        aria-label={page.layers.map((l) => l.text).join(" ")}
      />
      {!ready && !error && <span className="loading-art">Loading design…</span>}
      {error && <span className="notice">Could not load artwork. Please reload.</span>}
      {onSelect &&
        page.layers.map((l, i) => (
          <button
            key={i}
            aria-label={"Move " + l.label}
            className={"handle " + (selected === i ? "chosen" : "")}
            style={{
              left: l.x / 6 + "%",
              top: l.y / 8 + "%",
              width: l.width / 6 + "%",
              height: height(l) / 8 + "%",
            }}
            onPointerDown={(e) => {
              const r = e.currentTarget.parentElement!.getBoundingClientRect()
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {
                i,
                x: e.clientX - (l.x * r.width) / 600,
                y: e.clientY - (l.y * r.height) / 800,
                first: true,
              }
              onSelect(i)
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || d.i !== i) return
              const r = e.currentTarget.parentElement!.getBoundingClientRect()
              onMove?.(
                i,
                {
                  x: Math.max(0, Math.min(600, Math.round(((e.clientX - d.x) * 600) / r.width))),
                  y: Math.max(0, Math.min(800, Math.round(((e.clientY - d.y) * 800) / r.height))),
                },
                !d.first,
              )
              d.first = false
            }}
            onLostPointerCapture={() => {
              drag.current = null
            }}
            onClick={() => onSelect(i)}
            onKeyDown={(e) => {
              if (e.key.startsWith("Arrow")) {
                e.preventDefault()
                onMove?.(i, {
                  x: Math.max(
                    0,
                    Math.min(600, l.x + Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")),
                  ),
                  y: Math.max(
                    0,
                    Math.min(800, l.y + Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")),
                  ),
                })
              }
            }}
          />
        ))}
    </div>
  )
}
