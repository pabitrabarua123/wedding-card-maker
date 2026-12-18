import type React from "react"
import type { Metadata } from "next"
import "./globals.css"
import Providers from "./providers"

import "@fontsource-variable/cormorant-garamond"
import "@fontsource-variable/inter"
import "@fontsource/great-vibes/400.css"
import "@fontsource/noto-sans-devanagari/400.css"
import "@fontsource/noto-sans-bengali/400.css"
import "@fontsource/noto-sans-oriya/400.css"
import "@fontsource/noto-sans-telugu/400.css"
import "@fontsource/noto-sans-tamil/400.css"
import "@fontsource/noto-sans-gujarati/400.css"
import "@fontsource/noto-nastaliq-urdu/400.css"
import "./studio.css"

export const metadata: Metadata = {
  title: "Wedify - Wedding Invitation Card Maker",
  description:
    "Create beautiful wedding invitations with Wedify - the easiest way to design and share custom wedding cards",
  generator: "v0.app",
  icons: {
    icon: "/favicon.png",
    apple: "/favicon.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
