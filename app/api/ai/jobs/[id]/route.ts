import { aiRequest, inspect } from "@/lib/ai-jobs"
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return aiRequest(req, (user) => inspect(user, id))
}
