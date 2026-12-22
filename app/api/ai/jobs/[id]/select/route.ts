import { aiRequest, selectDraft } from "@/lib/ai-jobs"
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return aiRequest(req, (user, body) => selectDraft(user, id, body))
}
