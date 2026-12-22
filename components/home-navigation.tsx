"use client"

import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowRight, ArrowUpRight, Menu, X } from "lucide-react"
import { Lotus } from "./site-footer"
import styles from "@/app/home.module.css"

export function HomeNavigation() {
  const { data: session } = useSession()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <header
      className={styles.header}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <div className={styles.shell}>
        <Link href="/" className={styles.wordmark} aria-label="Wedify home">
          <Lotus />
          Wedify
        </Link>
        <button
          ref={toggle}
          type="button"
          className={styles.menu}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-controls="home-navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="home-navigation"
          className={styles.navigation}
          data-open={open}
          aria-label="Main navigation"
          onClick={() => setOpen(false)}
        >
          <Link href="/templates">Templates</Link>
          <Link href="/categories">Occasions</Link>
          <Link href="#how-it-works">How it works</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="#faq">FAQs</Link>
        </nav>
        <div className={styles.account}>
          <Link href={session ? "/dashboard" : "/auth/signin"}>{session ? "Dashboard" : "Sign in"}</Link>
          <Link className={styles.primary} href="/create-with-ai">
            Get started <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    </header>
  )
}

export function Collection({ children }: { children: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null)
  function move(step: number) {
    const el = rail.current!
    const distance = (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft
    const next = el.scrollLeft + step * distance
    const end = el.scrollWidth - el.clientWidth
    el.scrollTo({
      left:
        step > 0 && el.scrollLeft >= end - 2
          ? 0
          : step < 0 && el.scrollLeft <= 2
            ? end
            : Math.max(0, Math.min(end, next)),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    })
  }
  return (
    <section className={styles.collection} aria-labelledby="collection-title">
      <div className={styles.shell}>
        <div className={styles.collectionHeader}>
          <h2 id="collection-title">Featured templates</h2>
          <Link href="/templates">
            View all templates <ArrowUpRight size={17} />
          </Link>
          <div className={styles.controls}>
            <button type="button" onClick={() => move(-1)} aria-label="Previous templates">
              <ArrowLeft size={19} />
            </button>
            <button type="button" onClick={() => move(1)} aria-label="Next templates">
              <ArrowRight size={19} />
            </button>
          </div>
        </div>
        <div className={styles.rail} ref={rail}>
          {children}
        </div>
      </div>
    </section>
  )
}
