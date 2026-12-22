"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, LoaderCircle, Sparkles } from "lucide-react"
import { Preview } from "./studio-ui"
import { buildInvitation, occasions, tones, traditions, type Details, type JobView } from "@/lib/ai"
import { message } from "@/lib/client"
import { paidDailyGenerations, type Page } from "@/lib/studio"

type Props = {
  jobId?: string
  samples: Page[]
  recent: { id: string; createdAt: Date; status: string }[]
  access: { online: boolean; freeRequest: boolean; remaining: number; limit: number }
}
const fields: [keyof Details, string, number][] = [
  ["first", "First name or host", 70],
  ["second", "Second name", 70],
  ["date", "Date", 64],
  ["time", "Time", 40],
  ["venue", "Venue", 120],
  ["city", "City", 70],
]
const example =
  "Rahul and Priya are getting married on 20 February 2027 at 6 PM at Rose Garden in Bhubaneswar. We'd love a warm invitation with maroon, gold and delicate flowers."
async function jobRequest<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(
    "/api/ai/jobs" + path,
    body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : { cache: "no-store" },
  )
  const result = await res.json().catch(() => null)
  if (!result || !res.ok) throw Error(result?.error || "Could not reach Wedify. Please try again.")
  return result
}
export function Generator({ access, samples, jobId, recent }: Props) {
  const [prompt, setPrompt] = useState("")
  const [jobIdNow, setJobId] = useState(jobId)
  const [job, setJob] = useState<JobView>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [retry, poll] = useState(0)
  const submission = useRef({ key: "", body: "" })
  const [language, setLanguage] = useState("English")
  const [occasion, setOccasion] = useState("Wedding")
  const [tradition, setTradition] = useState("Neutral")
  const [tone, setTone] = useState("Warm")
  const [details, setDetails] = useState<Details>()
  const [selected, select] = useState(0)
  const [review, confirm] = useState(false)
  const options = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const track = options.current
    if (!track) return
    function showSelected() {
      const card = track!.children[selected] as HTMLElement
      if (card && track!.scrollWidth > track!.clientWidth) {
        track!.scrollLeft = card.offsetLeft - (track!.clientWidth - card.offsetWidth) / 2
      }
    }
    showSelected()
    const observer = new ResizeObserver(showSelected)
    observer.observe(track)
    return () => observer.disconnect()
  }, [selected, job?.status])
  useEffect(() => {
    if (!jobIdNow) return
    let active = true,
      timer: ReturnType<typeof setTimeout>
    async function check() {
      try {
        const state = await jobRequest<JobView>("/" + encodeURIComponent(jobIdNow!))
        if (!active) return
        if (state.invitationId) {
          location.replace("/editor?id=" + state.invitationId)
          return
        }
        setJob(state)
        if (state.result) setDetails(state.result.details)
        else if (state.status === "queued" || state.status === "running") timer = setTimeout(check, 1800)
        else setError(state.error || "This preview is no longer available.")
      } catch (e) {
        if (active) setError(message(e))
      }
    }
    void check()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [jobIdNow, retry])
  async function generate() {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const values = {
        prompt,
        language,
        occasion,
        tone,
        tradition: language === "Odia" ? "Neutral" : tradition,
      }
      const body = JSON.stringify(values)
      if (submission.current.body !== body) submission.current = { key: crypto.randomUUID(), body }
      const { id } = await jobRequest<{ id: string }>("", { ...values, requestKey: submission.current.key })
      window.history.replaceState(null, "", "/create-with-ai?job=" + id)
      setJobId(id)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const intro = (
    <div className="row spread">
      <span className="eyebrow">
        <Sparkles size={16} /> AI invitation studio
      </span>
      {jobIdNow ? (
        <a href="/create-with-ai">New invitation</a>
      ) : (
        <span className="tag">
          {access.freeRequest
            ? access.limit === 0
              ? "Free generation paused"
              : `${access.remaining} of ${access.limit} Free generations left · one-time allowance`
            : `${access.remaining} of ${access.limit} generations left today`}
        </span>
      )}
    </div>
  )

  if (!jobIdNow)
    return (
      <div className="wrap generate stack">
        {intro}
        <div className="ai-start">
          <section className="stack">
            <h1>Tell us about your celebration</h1>
            <p>
              Describe the people, place and mood. We’ll match three existing Wedify designs and write a
              different invitation for each.
            </p>
            <form
              className="stack panel"
              onSubmit={(e) => {
                e.preventDefault()
                void generate()
              }}
            >
              <div className="row spread">
                <label htmlFor="brief">Your description</label>
                <button
                  className="example"
                  type="button"
                  onClick={() => {
                    setPrompt(example)
                    setOccasion("Wedding")
                    setTone("Warm")
                  }}
                >
                  Use an example
                </button>
              </div>
              <textarea
                id="brief"
                minLength={8}
                maxLength={1500}
                required
                placeholder={example}
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
              <div className="ai-fields">
                <label>
                  Occasion
                  <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                    {occasions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Wording language
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option>English</option>
                    <option value="Odia">Odia · ଓଡ଼ିଆ</option>
                  </select>
                </label>
                <label>
                  Tone
                  <select value={tone} onChange={(e) => setTone(e.target.value)}>
                    {tones.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Artwork tradition
                  <select
                    disabled={language === "Odia"}
                    value={language === "Odia" ? "Neutral" : tradition}
                    onChange={(e) => setTradition(e.target.value)}
                  >
                    {traditions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </div>
              {language === "Odia" && (
                <p>
                  Odia uses editable frames to avoid English lettering. Please review the wording with a
                  fluent reader.
                </p>
              )}
              <small>
                OpenAI receives this description and template descriptions. Leave out guest lists and private
                contact details. Images stay in Wedify.
              </small>
              {!access.online ? (
                <div className="notice">
                  The text generator is offline. <a href="/create-with-ai">Check again</a> or{" "}
                  <Link href="/templates">browse templates</Link>.
                </div>
              ) : access.remaining === 0 ? (
                <p className="notice">
                  {access.freeRequest ? (
                    <>
                      {access.limit === 0
                        ? "Free AI generation is paused."
                        : "You've used your one-time Free allowance."}{" "}
                      <Link href="/pricing">Upgrade for {paidDailyGenerations} generations a day</Link>
                    </>
                  ) : (
                    "Your allowance resets at midnight UTC."
                  )}
                </p>
              ) : null}
              {error && (
                <p role="alert" className="notice">
                  {error}
                </p>
              )}
              <button
                className="primary create-button"
                disabled={busy || !access.online || access.remaining === 0 || prompt.trim().length < 8}
              >
                {busy ? "Starting…" : "Create three invitations"} <ArrowRight size={17} />
              </button>
            </form>
          </section>
          <aside className="ai-examples">
            {samples.length > 0 && (
              <div className="ai-fan">
                {samples.map((p, i) => (
                  <Preview key={i} thumbnail page={p} />
                ))}
              </div>
            )}
            <h2>One brief, three designs</h2>
            <p>
              Choose a favorite, adjust the details and finish in the editor. Only you can see the draft until
              you publish.
            </p>
          </aside>
        </div>
        {recent.length > 0 && (
          <section className="panel stack">
            <h2>Resume a request</h2>
            {recent.map((r) => (
              <a key={r.id} href={"/create-with-ai?job=" + r.id}>
                {r.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · {r.status} →
              </a>
            ))}
          </section>
        )}
      </div>
    )

  if (!job?.result || !details || !job.designs)
    return (
      <div className="wrap generate stack">
        {intro}
        <section className="panel ai-wait stack">
          {error ? (
            <>
              <h2>We couldn’t prepare your designs</h2>
              <p role="alert">{error}</p>
              {job?.status !== "failed" && (
                <button
                  onClick={() => {
                    setError("")
                    poll(retry + 1)
                  }}
                >
                  Check again
                </button>
              )}
              {prompt && job?.status === "failed" ? (
                <button
                  onClick={() => {
                    submission.current = { key: "", body: "" }
                    window.history.replaceState(null, "", "/create-with-ai")
                    setJobId(undefined)
                    setJob(undefined)
                    setError("")
                  }}
                >
                  Edit description
                </button>
              ) : (
                <a href="/create-with-ai">Start again</a>
              )}
            </>
          ) : (
            <>
              <LoaderCircle className="animate-spin" size={38} />
              <h2>
                {job?.status === "running"
                  ? "Choosing templates and writing your invitations…"
                  : "Waiting for the AI worker…"}
              </h2>
              <p>You can return to this page to check progress.</p>
            </>
          )}
        </section>
      </div>
    )

  const { choices } = job.result
  const choice = choices[selected]
  const chosen = job.designs.find((d) => d.id === choice.templateId)!
  function designName(i: number) {
    const design = job!.designs!.find((d) => d.id === choices[i].templateId)!
    return design.page.background ? design.name : `Option ${i + 1} · ${design.page.frame}`
  }
  function editCopy(patch: Partial<{ headline: string; wording: string }>) {
    setJob({
      ...job!,
      result: { ...job!.result!, choices: choices.map((c, i) => (i === selected ? { ...c, ...patch } : c)) },
    })
    confirm(false)
  }
  async function save() {
    setBusy(true)
    setError("")
    try {
      const result = await jobRequest<{ id: string }>("/" + jobIdNow + "/select", {
        index: selected,
        details,
        copy: { headline: choice.headline, wording: choice.wording },
      })
      location.assign("/editor?id=" + result.id)
    } catch (e) {
      setBusy(false)
      setError(message(e))
    }
  }
  return (
    <div className="wrap generate stack">
      {intro}
      <h1>Choose your invitation</h1>
      <p>Select a design. Changes to your details update all three previews. Blank fields stay empty.</p>
      <div className="ai-options" ref={options}>
        {choices.map((c, i) => {
          const design = job.designs!.find((d) => d.id === c.templateId)!
          const page = buildInvitation(design, c, details).pages[0]
          return (
            <button
              key={c.templateId}
              className="ai-option"
              aria-pressed={selected === i}
              aria-label={"Select " + designName(i)}
              onClick={() => {
                select(i)
                confirm(false)
              }}
            >
              <Preview page={page} brand={access.freeRequest} thumbnail />
              <span className="row spread">
                {designName(i)} {selected === i && <Check size={18} />}
              </span>
              <small>
                {c.typeface} · {page.background ? "Original artwork" : c.palette}
              </small>
            </button>
          )
        })}
      </div>
      {job.result.review && <p className="notice">{job.result.review}</p>}
      <form
        className="ai-review"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <section className="panel stack">
          <h2>Review your details</h2>
          <div className="ai-fields">
            {fields.map(([key, label, max]) => (
              <label key={key}>
                {label}
                <input
                  maxLength={max}
                  placeholder="Add if needed"
                  value={details[key]}
                  onChange={(e) => {
                    setDetails({ ...details, [key]: e.target.value })
                    confirm(false)
                  }}
                />
              </label>
            ))}
          </div>
        </section>
        <section className="panel stack">
          <h2>Wording for {designName(selected)}</h2>
          {(!chosen.page.background || chosen.page.layers.some((l) => l.label === "Title")) && (
            <label>
              Heading
              <input
                required
                maxLength={42}
                value={choice.headline}
                onChange={(e) => editCopy({ headline: e.target.value })}
              />
            </label>
          )}
          <label>
            Invitation line
            <input
              required
              maxLength={95}
              value={choice.wording}
              onChange={(e) => editCopy({ wording: e.target.value })}
            />
          </label>
          <label>
            <input type="checkbox" checked={review} onChange={(e) => confirm(e.target.checked)} /> I’ve
            reviewed the wording, names and event details.
          </label>
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary create-button"
            disabled={!review || busy || !choice.wording.trim() || !choice.headline.trim()}
          >
            {busy ? "Saving…" : "Open in editor"} <ArrowRight size={16} />
          </button>
        </section>
      </form>
      <small>
        Previews expire after 24 hours. Save a private draft to keep your selection. Unsaved corrections are
        local to this page.
      </small>
    </div>
  )
}
