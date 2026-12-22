import Link from "next/link"
import Image from "next/image"
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  LayoutGrid,
  MailCheck,
  Paintbrush,
  Plus,
  Sparkles,
  Star,
} from "lucide-react"
import { Collection, HomeNavigation } from "@/components/home-navigation"
import { Lotus } from "@/components/site-footer"
import { artwork, builtins } from "@/lib/catalog"
import { paidDailyGenerations } from "@/lib/studio"
import "@fontsource-variable/cormorant-garamond/wght-italic.css"
import styles from "./home.module.css"

export const metadata = {
  title: "Wedify | AI Wedding Invitation Maker",
  description:
    "Design a wedding invitation with AI or start with a template. Personalize your wording, download your card, share a wedding website and manage RSVPs.",
}

const featured = [
  "mangalam-vivaah",
  "nikah-royale",
  "celestial-night",
  "mehndi-celebration-premium",
  "aayat-of-love",
  "blessed-promise",
  "barakah-gold",
  "garden-romance-premium",
  "engagement",
  "elegant-couple",
]

const steps = [
  {
    icon: Sparkles,
    title: "Describe your day",
    text: "Tell us your names, venue and the mood you have in mind. AI selects three templates and suggests wording in English or Odia.",
  },
  {
    icon: Paintbrush,
    title: "Make it yours",
    text: "Pick a design and check the details. Edit the text, change fonts and colors, add photos or include a second language.",
  },
  {
    icon: MailCheck,
    title: "Invite your guests",
    text: "Download a PDF for print or share an image on WhatsApp. With Royal or Ultimate, publish a wedding website and collect RSVPs.",
  },
]

const reviews = [
  [
    "Priya & Rahul",
    "The templates are absolutely stunning! We created our dream wedding invitation in just 10 minutes.",
  ],
  [
    "Sarah & Michael",
    "So easy to use and customize. Our guests loved the personalized touch on our invitations.",
  ],
  [
    "Anjali & Arjun",
    "Perfect blend of traditional and modern designs. Highly recommend for Indian weddings!",
  ],
]

const questions = [
  [
    "What does AI do with my description?",
    "Wedify matches your occasion and preferences to three existing templates. It suggests wording, fonts and colors, then shows editable previews. You can correct every event detail before saving a private draft. Your description is shared with OpenAI, so leave out guest lists and private contact details.",
  ],
  [
    "Can I create an invitation for free?",
    `Yes. You can edit free templates and download watermarked invitations. The Free AI allowance is a one-time offer. Check pricing for the current amount. Each paid plan includes ${paidDailyGenerations} AI generations per day, premium designs and unbranded HD downloads.`,
  ],
  [
    "Can I design my invitation without AI?",
    "Yes. Choose a template, then edit the text, fonts, colors and photos yourself. Some designs have fixed artwork or lettering. Using the editor does not count toward your AI allowance.",
  ],
  [
    "Do you have templates for Indian weddings?",
    "Yes. Explore designs for Hindu, Muslim and Christian weddings, along with invitations for your engagement, Haldi, Mehndi, Sangeet and reception.",
  ],
  [
    "Can I save my invitation and edit it later?",
    "The editor saves changes to your account automatically. Open your dashboard to continue editing. AI previews expire after 24 hours, so open your favorite in the editor to keep it.",
  ],
  [
    "How can I share my invitation and track RSVPs?",
    "Download a PNG or JPG to share by message or email, or a PDF to print. Royal and Ultimate also include a wedding website, a QR code, personal guest links and RSVP tracking.",
  ],
]

export default function Home() {
  return (
    <div className={styles.home}>
      <HomeNavigation />
      <main>
        <section className={styles.hero}>
          <div className={styles.heroArt}>
            <Image
              src="/images/wedify-invitation.webp"
              width={1402}
              height={1122}
              priority
              alt="An ivory wedding invitation for Aarav and Meera with a painted Udaipur palace and burgundy envelope"
            />
          </div>
          <div className={styles.shell}>
            <div className={styles.intro}>
              <span className={styles.eyebrow}>
                <Sparkles size={18} strokeWidth={1.6} /> AI invitation studio
              </span>
              <h1>
                Wedding invitations,
                <br />
                <em>made personal.</em>
              </h1>
              <p>
                Tell us about your celebration. Wedify’s AI selects three templates and suggests wording,
                fonts and colors for each. You choose what to keep.
              </p>
              <div className={styles.actions}>
                <Link href="/create-with-ai" className={styles.primary}>
                  <Sparkles size={19} /> Create with AI
                </Link>
                <Link href="/templates" className={styles.secondary}>
                  <LayoutGrid size={18} /> Browse templates
                </Link>
              </div>
              <div className={styles.benefits}>
                <span>
                  <Check />
                  Free to start
                </span>
                <span>
                  <Check />
                  No credit card required
                </span>
              </div>
            </div>
          </div>
        </section>
        <Collection>
          {featured.map((id) => {
            const d = builtins.find((design) => design.id === id)!
            return (
              <Link href={"/editor?template=" + id} key={id} className={styles.design}>
                <div>
                  <Image width={360} height={480} src={"/images/premium" + artwork[id] + ".jpg"} alt="" />
                  <span className={styles.view}>
                    Personalize <ArrowUpRight size={16} />
                  </span>
                </div>
                <h3>{d.name}</h3>
                <p>
                  {d.category} · {d.premium ? "Premium" : "Free"}
                </p>
              </Link>
            )
          })}
        </Collection>
        <section id="how-it-works" className={styles.steps}>
          <div className={styles.shell}>
            <div className={styles.divider}>
              <Lotus />
            </div>
            <h2>How it works</h2>
            <ol className={styles.three}>
              {steps.map(({ icon: Icon, title, text }, index) => (
                <li key={title}>
                  <span className={styles.stepIcon}>
                    <Icon strokeWidth={1.4} />
                  </span>
                  <h3>
                    {index + 1}. {title}
                  </h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
            <Link className={styles.primary} href="/create-with-ai">
              Create my invitation <ArrowRight size={18} />
            </Link>
          </div>
        </section>
        <section className={styles.reviews}>
          <div className={styles.shell}>
            <h2>From our couples</h2>
            <div className={styles.three}>
              {reviews.map(([name, quote]) => (
                <figure key={name}>
                  <div aria-label="5 out of 5 stars" role="img">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} size={15} fill="currentColor" />
                    ))}
                  </div>
                  <blockquote>“{quote}”</blockquote>
                  <figcaption>{name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
        <section className={styles.faq} id="faq">
          <div className={styles.shell}>
            <div>
              <span className={styles.eyebrow}>FAQs</span>
              <h2>Frequently asked questions</h2>
              <Link href="/contact">
                Contact support <ArrowUpRight size={17} />
              </Link>
            </div>
            <div>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>
                    {question} <Plus size={20} />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
