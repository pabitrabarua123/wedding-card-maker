import Link from "next/link"
import { account, catalog } from "@/lib/access"
import { Shell } from "@/components/studio-ui"
export const dynamic = "force-dynamic"
export default async function Categories() {
  const { groups, designs } = await catalog()
  const user = await account()
  return (
    <Shell plan={user?.plan} admin={user?.admin}>
      <div className="wrap stack">
        <span className="eyebrow">All occasions</span>
        <h1>What are you celebrating?</h1>
        <div className="gridCards">
          {groups.map((g) => {
            const count = designs.filter((d) => d.category === g.name).length
            return count ? (
              <Link
                className="panel stack"
                key={g.name}
                href={"/templates?category=" + encodeURIComponent(g.name)}
              >
                <h2>{g.name}</h2>
                <p>
                  {count} {count === 1 ? "design" : "designs"} →
                </p>
              </Link>
            ) : null
          })}
        </div>
      </div>
    </Shell>
  )
}
