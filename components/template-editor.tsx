"use client"
import { useEffect, useState, useRef } from "react"
import Link from "next/link"
import { Undo2, Redo2, Copy, Plus, Trash2, Download, Check } from "lucide-react"
import { Shell, Preview, Upload } from "./studio-ui"
import {
  fonts,
  languages,
  line,
  draftSchema,
  personalize,
  type Layer,
  type Design,
  type Draft,
  type Page,
} from "@/lib/studio"
import { request, message } from "@/lib/client"
import { exportCards, download } from "@/lib/render"
import { WebsiteFields, Share } from "./website-fields"

type Meta = { id?: string; revision?: number; slug?: string | null; published: boolean }
type Props = {
  initial: Draft
  meta: Meta
  templateId: string
  plan: number
  admin: boolean
  design?: Design
  groups: string[]
  locked: string[]
}
export function TemplateEditor({ initial, meta, templateId, plan, admin, design, groups, locked }: Props) {
  const [draft, setDraft] = useState(initial)
  const [pageIndex, setPage] = useState(0)
  const [index, select] = useState(0)
  const [tab, setTab] = useState("Design")
  const [status, setStatus] = useState(design ? "Template mode" : meta.id ? "Saved" : "Unsaved")
  const [saved, setSaved] = useState(meta)
  const [slug, setSlug] = useState(meta.slug || "")
  const [category, setCategory] = useState(design?.category || "")
  const [premium, setPremium] = useState(design?.premium ?? false)
  const [guestName, setGuestName] = useState("")
  const [format, setFormat] = useState("png")
  const [busy, setBusy] = useState(false)
  const [language, setLanguage] = useState<keyof typeof languages>("English")
  const undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([])
  const current = useRef(meta)
  const queue = useRef(Promise.resolve())
  const last = useRef<Draft | null>(meta.id || design ? initial : null)
  const latest = useRef(draft)
  const page = draft.pages[pageIndex],
    layer = page.layers[index]
  const lockedPage =
    !plan &&
    (locked.includes(templateId) ||
      draft.pages.some((p) => locked.includes(p.background.split("/").pop() || "")))
  function change(patch: Partial<Draft>, merge = false) {
    if (!merge) {
      undo.current = [...undo.current.slice(-39), draft]
      redo.current = []
    }
    const next = { ...draft, ...patch }
    latest.current = next
    setDraft(next)
    setStatus("Unsaved")
  }
  function history(back: boolean) {
    const value = (back ? undo : redo).current.pop()
    if (value) {
      ;(back ? redo : undo).current.push(draft)
      latest.current = value
      setDraft(value)
      setPage(Math.min(pageIndex, value.pages.length - 1))
      select(0)
      setStatus("Unsaved")
    }
  }
  function update(patch: Partial<Page>, merge = false) {
    change({ pages: draft.pages.map((p, i) => (i === pageIndex ? { ...page, ...patch } : p)) }, merge)
  }
  function move(i: number, patch: Partial<Layer>, merge = false) {
    update({ layers: page.layers.map((l, n) => (i === n ? { ...l, ...patch } : l)) }, merge)
  }
  function add(l: Layer) {
    if (page.layers.length >= 40) {
      setStatus("Limit of 40 fields per page.")
      return
    }
    update({ layers: [...page.layers, { ...l, id: crypto.randomUUID() }] })
    select(page.layers.length)
  }
  function save() {
    const data = latest.current
    const task = queue.current.then(async () => {
      if (last.current === data && !design) {
        setStatus("Saved")
        return
      }
      if (!draftSchema.safeParse(data).success) throw Error("Check the title, event details and card fields.")
      if (JSON.stringify(data).length > 3800000)
        throw Error("Use fewer photos to keep this draft below 3.8 MB.")
      setStatus("Saving…")
      if (design) {
        await request("design", {
          id: templateId,
          name: data.title,
          category,
          premium,
          active: design.active,
          page: data.pages[0],
        })
      } else {
        const result = await request<{ id: string; revision: number }>("save", {
          id: current.current.id,
          revision: current.current.revision,
          draft: data,
          templateId,
        })
        if (!current.current.id) window.history.replaceState(null, "", "/editor?id=" + result.id)
        current.current = { ...current.current, ...result }
        setSaved(current.current)
      }
      last.current = data
      setStatus(latest.current === data ? "Saved" : "Unsaved")
    })
    queue.current = task.catch((e) => setStatus(message(e)))
    return task
  }
  useEffect(() => {
    if (design || (draft === initial && !last.current && !current.current.id)) return
    const timer = setTimeout(() => {
      void save().catch(() => {})
    }, 850)
    return () => clearTimeout(timer)
  }, [draft])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current !== last.current && (latest.current !== initial || design)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function navigate(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        !(e.target instanceof Element)
      )
        return
      const link = e.target.closest("a")
      if (
        !link ||
        link.target === "_blank" ||
        link.origin !== location.origin ||
        last.current === latest.current ||
        (!design && latest.current === initial)
      )
        return
      if (design) {
        if (!confirm("Discard unsaved changes to this template?")) {
          e.preventDefault()
          e.stopPropagation()
        }
        return
      }
      e.preventDefault()
      e.stopPropagation()
      void save()
        .then(() => {
          if (last.current === latest.current) location.assign(link.href)
        })
        .catch(() => {})
    }
    document.addEventListener("click", navigate, true)
    window.addEventListener("beforeunload", warn)
    return () => {
      window.removeEventListener("beforeunload", warn)
      document.removeEventListener("click", navigate, true)
    }
  }, [])
  async function run(work: () => Promise<void>) {
    setBusy(true)
    try {
      await work()
    } catch (e) {
      setStatus(message(e))
    } finally {
      setBusy(false)
    }
  }
  function publish(live: boolean) {
    return run(async () => {
      if (live) await save()
      const { id, revision } = current.current
      await request(live ? "publish" : "unpublish", { id, revision, slug })
      current.current = { ...current.current, published: live, slug: live ? slug : current.current.slug }
      setSaved(current.current)
      setStatus(live ? "Published" : "Unpublished")
    })
  }
  return (
    <Shell admin={admin} plan={plan}>
      <div className="toolbar">
        <input
          aria-label="Invitation title"
          className="titleInput"
          value={draft.title}
          maxLength={120}
          onChange={(e) => change({ title: e.target.value })}
        />
        <span role="status">{status}</span>
        <button title="Undo" aria-label="Undo" disabled={!undo.current.length} onClick={() => history(true)}>
          <Undo2 size={17} />
        </button>
        <button title="Redo" aria-label="Redo" disabled={!redo.current.length} onClick={() => history(false)}>
          <Redo2 size={17} />
        </button>
        <button disabled={busy} onClick={() => run(save)}>
          <Check size={16} />
          {design ? "Save template" : "Save"}
        </button>
        {!design && (
          <>
            <select
              aria-label="Export format"
              className="short"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
            >
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
              <option value="pdf">PDF</option>
            </select>
            {lockedPage ? (
              <Link className="primary" href="/pricing">
                Unlock download
              </Link>
            ) : (
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    const file = await exportCards(
                      draft.pages.map((p) => personalize(p, guestName.trim() || "friend")),
                      format,
                      plan > 0,
                    )
                    download(file, "Wedify." + (file.type === "application/zip" ? "zip" : format))
                  })
                }
              >
                <Download size={16} /> Download
              </button>
            )}
          </>
        )}
      </div>
      <div className="workspace">
        <section className="stage">
          <div className="sheet">
            <Preview
              page={page}
              brand={!plan}
              selected={index}
              onSelect={(i) => {
                select(i)
                setTab("Design")
              }}
              onMove={move}
            />
          </div>
          {!design && (
            <div className="row pages">
              {draft.pages.map((_, i) => (
                <button
                  className={i === pageIndex ? "active" : ""}
                  key={i}
                  onClick={() => {
                    setPage(i)
                    select(0)
                  }}
                >
                  {i + 1}
                </button>
              ))}
              <button
                title="Duplicate page"
                disabled={draft.pages.length >= 10}
                onClick={() => {
                  change({ pages: [...draft.pages, page] })
                  setPage(draft.pages.length)
                  select(0)
                }}
              >
                <Copy size={15} /> Duplicate
              </button>
              <button
                title="Add blank page"
                disabled={draft.pages.length >= 10}
                onClick={() => {
                  change({ pages: [...draft.pages, { layers: [], background: "", color: "#fff9ef" }] })
                  setPage(draft.pages.length)
                  select(0)
                }}
              >
                <Plus size={15} /> Page
              </button>
              <button
                aria-label="Remove page"
                disabled={draft.pages.length === 1}
                onClick={() => {
                  change({ pages: draft.pages.filter((_, i) => i !== pageIndex) })
                  setPage(0)
                  select(0)
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}
        </section>
        <aside className="tools stack">
          {design ? (
            <>
              <Link href="/admin">← Template library</Link>
              <label>
                Category
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value)
                    setStatus("Unsaved")
                    last.current = null
                  }}
                >
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={premium}
                  onChange={(e) => {
                    setPremium(e.target.checked)
                    setStatus("Unsaved")
                    last.current = null
                  }}
                />{" "}
                Premium design
              </label>
            </>
          ) : (
            <div className="row tabs">
              {["Design", "Website", "Share"].map((t) => (
                <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
          )}
          {tab === "Design" ? (
            <>
              <h2>Edit page {pageIndex + 1}</h2>
              <p>Drag a field on the card or choose it here. Text shrinks to fit its width.</p>
              <div className="row">
                <button
                  disabled={page.layers.length >= 40}
                  onClick={() => add(line("Text", "Your message", 400))}
                >
                  + Text
                </button>
                <Upload onImage={(image) => add({ ...line("Photo", "", 170), width: 145, image })}>
                  + Photo
                </Upload>
                <button
                  disabled={page.layers.length >= 40}
                  onClick={() => add(line("Guest", "Dear {{guest}}", 82))}
                >
                  + Guest name
                </button>
              </div>
              {page.layers.length > 0 && (
                <select aria-label="Selected field" value={index} onChange={(e) => select(+e.target.value)}>
                  {page.layers.map((l, i) => (
                    <option key={i} value={i}>
                      {l.label} · {l.text.slice(0, 24)}
                    </option>
                  ))}
                </select>
              )}
              {layer && (
                <section className="panel stack">
                  <label>
                    Field label
                    <input
                      maxLength={60}
                      value={layer.label}
                      onChange={(e) => move(index, { label: e.target.value })}
                    />
                  </label>
                  {!layer.image && (
                    <>
                      {layer.label === "Date" && (
                        <label>
                          Pick a date
                          <input
                            type="date"
                            onChange={(e) => {
                              if (e.target.value)
                                move(index, {
                                  text: new Date(e.target.value + "T12:00:00").toLocaleDateString("en-GB", {
                                    day: "numeric",
                                    month: "long",
                                    year: "numeric",
                                  }),
                                })
                            }}
                          />
                        </label>
                      )}
                      <label>
                        Card text
                        <textarea
                          dir="auto"
                          rows={2}
                          maxLength={500}
                          value={layer.text}
                          onChange={(e) => move(index, { text: e.target.value })}
                        />
                      </label>
                      <div className="row">
                        <select
                          aria-label="Typeface"
                          className="grow"
                          value={layer.font}
                          onChange={(e) => move(index, { font: e.target.value })}
                        >
                          {fonts.map((f) => (
                            <option key={f} value={f}>
                              {f.replace(" Variable", "")}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Text color"
                          type="color"
                          value={layer.color}
                          onChange={(e) => move(index, { color: e.target.value })}
                        />
                      </div>
                      <label>
                        Text size · {layer.size}px
                        <input
                          type="range"
                          min={10}
                          max={110}
                          value={layer.size}
                          onChange={(e) => move(index, { size: +e.target.value })}
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Width · {layer.width}px
                    <input
                      type="range"
                      min={30}
                      max={600}
                      value={layer.width}
                      onChange={(e) => move(index, { width: +e.target.value })}
                    />
                  </label>
                  <button
                    onClick={() => {
                      update({ layers: page.layers.filter((_, i) => i !== index) })
                      select(0)
                    }}
                  >
                    Remove field
                  </button>
                </section>
              )}
              {!design && draft.pages.some((p) => p.layers.some((l) => l.text.includes("{{guest}}"))) && (
                <label>
                  Guest for this download
                  <input
                    placeholder="friend"
                    maxLength={120}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                  />
                  <small>Personal links and bulk PDFs use the guest list.</small>
                </label>
              )}
              <h3>Bilingual wording</h3>
              <div className="row">
                <select
                  className="grow"
                  aria-label="Language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as keyof typeof languages)}
                >
                  {Object.keys(languages).map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <button
                  disabled={page.layers.length >= 40}
                  onClick={() =>
                    add(line(language, languages[language][1], 115, 22, "#693b32", languages[language][0]))
                  }
                >
                  Add line
                </button>
              </div>
              <p dir="auto">{languages[language][1]}</p>
              <h3>Background</h3>
              <div className="row">
                <select
                  className="grow"
                  aria-label="Ornament"
                  value={page.frame || ""}
                  onChange={(e) => update({ frame: (e.target.value as Page["frame"]) || undefined })}
                >
                  <option value="">No ornament</option>
                  <option>Petals</option>
                  <option>Stars</option>
                  <option>Arches</option>
                </select>
                <input
                  aria-label="Ornament color"
                  type="color"
                  value={page.foil || "#ba8249"}
                  onChange={(e) => update({ foil: e.target.value })}
                />
              </div>
              <div className="row">
                <Upload onImage={(background) => update({ background })}>Upload image</Upload>
                <input
                  aria-label="Background color"
                  type="color"
                  value={page.color}
                  onChange={(e) => update({ color: e.target.value, background: "" })}
                />
                <button onClick={() => update({ background: "", frame: undefined })}>Clear</button>
              </div>
              {!design && draft.events.length > 0 && (
                <label>
                  Show this page to
                  <select
                    value={page.event || ""}
                    onChange={(e) => update({ event: e.target.value || undefined })}
                  >
                    <option value="">Everyone</option>
                    {draft.events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} guests
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!design && <Link href="/templates">Start another design →</Link>}
            </>
          ) : tab === "Website" ? (
            <WebsiteFields draft={draft} change={change} plan={plan} />
          ) : (
            <>
              <h2>Publish your site</h2>
              {plan < 2 ? (
                <Link className="primary" href="/pricing">
                  Unlock websites with Royal
                </Link>
              ) : (
                <>
                  <p>
                    Anyone with the link can view shared pages, photos and public events. Publish again to
                    share new edits.
                  </p>
                  <label>
                    Address · /w/
                    <input
                      placeholder="aarav-and-mira"
                      value={slug}
                      maxLength={64}
                      onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={busy || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3}
                    onClick={() => publish(true)}
                  >
                    {saved.published ? "Publish changes" : "Publish"}
                  </button>
                  {saved.published && saved.slug && (
                    <>
                      <Share slug={saved.slug} />
                      <button onClick={() => publish(false)}>Unpublish</button>
                    </>
                  )}
                  {saved.id ? (
                    <Link href={"/dashboard/" + saved.id}>Manage guests & RSVPs →</Link>
                  ) : (
                    <p>Save your draft to manage guests.</p>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </Shell>
  )
}
