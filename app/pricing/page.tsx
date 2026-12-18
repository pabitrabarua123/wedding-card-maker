import { account } from "@/lib/access"
import { Pricing } from "@/components/account-controls"
import { Shell } from "@/components/studio-ui"
export const dynamic = "force-dynamic"
export default async function Plans({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const cancelled = (await searchParams).checkout === "cancelled"
  const user = await account()
  return (
    <Shell plan={user?.plan} admin={user?.admin}>
      <Pricing cancelled={cancelled} plan={user?.plan || 0} email={user?.email} />
    </Shell>
  )
}
