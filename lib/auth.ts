import type { NextAuthOptions } from "next-auth"

import EmailProvider from "next-auth/providers/email"
import { PrismaAdapter } from "@next-auth/prisma-adapter"
import { prisma } from "@/lib/prisma"
import { sendEmailCustomer } from "@/lib/emailService"

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma), // runtime only
  providers: [
    EmailProvider({
      maxAge: 600,
      from: process.env.EMAIL_FROM!,
      async sendVerificationRequest({ identifier, url }) {
        await sendEmailCustomer({ identifier, url })
      },
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false
      const existing = await prisma.user.findUnique({
        where: { email: user.email },
        select: { blocked: true },
      })
      return !existing?.blocked
    },
  },
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET!,
  pages: {
    signIn: "/auth/signin",
    verifyRequest: "/auth/check-email", // optional: custom verify page
  },
}
