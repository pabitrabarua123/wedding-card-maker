import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import styles from "./site-footer.module.css"

export function Lotus() {
  return (
    <svg
      viewBox="0 0 54 44"
      width="46"
      height="38"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M27 35C15 26 20 14 27 5c7 9 12 21 0 30Z" />
      <path d="M27 35C12 34 9 20 10 11c5 2 8 5 10 8M27 35c15-1 18-15 17-24-5 2-8 5-10 8" />
      <path d="M27 35C13 41 6 31 2 21c4 0 7 1 10 3m15 11c14 6 21-4 25-14-4 0-7 1-10 3M15 41q7 0 12-6 5 6 12 6" />
      <path d="M27 16q-5 10 0 15 5-5 0-15Z" stroke="none" fill="currentColor" />
      <circle cx="27" cy="1.8" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.links}>
          <div>
            <Link className={styles.logo} href="/" aria-label="Wedify home">
              <Lotus />
              Wedify
            </Link>
            <p>Invitations, wedding websites and guest replies, all in one place.</p>
          </div>
          <nav aria-label="Create">
            <h2>Create</h2>
            <Link href="/create-with-ai">
              Create with AI <ArrowUpRight size={14} />
            </Link>
            <Link href="/templates">Invitation templates</Link>
            <Link href="/categories">All occasions</Link>
          </nav>
          <nav aria-label="Explore">
            <h2>Explore</h2>
            <Link href="/#how-it-works">How it works</Link>
            <Link href="/pricing">Plans & pricing</Link>
            <Link href="/dashboard">My invitations</Link>
          </nav>
          <nav aria-label="Support">
            <h2>Support</h2>
            <Link href="/#faq">FAQs</Link>
            <Link href="/contact">Contact us</Link>
          </nav>
        </div>
        <div className={styles.legal}>
          <span>© {new Date().getFullYear()} Wedify. All rights reserved.</span>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
        </div>
      </div>
    </footer>
  )
}
