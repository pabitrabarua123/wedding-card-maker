import { catalog, requireAccount } from "@/lib/access"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { initialDraft, draftSchema, type Design } from "@/lib/studio"
import { TemplateEditor } from "@/components/template-editor"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"
export default async function Editor({
  searchParams,
}: {
  searchParams: Promise<{ template?: string; id?: string; design?: string }>
}) {
  const { template, id, design } = await searchParams
  if (!template && !id && !design) redirect("/templates")
  const user = await requireAccount(template ? "/editor?template=" + template : "/dashboard", !!design)
  const { designs, groups } = await catalog(!!design || !!id)
  const saved = id ? await prisma.invitation.findFirst({ where: { id, ownerId: user.id } }) : null
  if (id && !saved) notFound()
  const preset: Design | undefined =
    design === "new"
      ? {
          id: crypto.randomUUID(),
          name: "New design",
          active: true,
          category: groups[0].name,
          premium: false,
          page: { background: "", color: "#fff7ef", layers: [] },
        }
      : designs.find((d) => d.id === (design || template || saved?.templateId))
  if (!preset && !saved) notFound()
  return (
    <TemplateEditor
      key={id || design || template}
      initial={saved ? draftSchema.parse(saved.draft) : initialDraft(preset!)}
      meta={{ id: saved?.id, revision: saved?.revision, slug: saved?.slug, published: !!saved?.published }}
      templateId={saved?.templateId || preset!.id}
      plan={user.plan}
      admin={user.admin}
      design={design ? preset : undefined}
      groups={groups.map((g) => g.name)}
      locked={designs.filter((d) => d.premium).map((d) => d.id)}
    />
  )
}
