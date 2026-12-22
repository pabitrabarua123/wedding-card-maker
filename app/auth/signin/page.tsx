import SignInForm from "@/components/auth/SignInForm"
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ referrer_template?: string; returnTo?: string }>
}) {
  const { referrer_template, returnTo } = await searchParams
  const next = referrer_template
    ? "/editor?template=" + encodeURIComponent(referrer_template)
    : ["/dashboard", "/pricing", "/admin", "/create-with-ai"].includes(returnTo || "")
      ? returnTo
      : "/dashboard"
  return <SignInForm callbackUrl={next!} />
}
