import { aiRequest, enqueue } from "@/lib/ai-jobs"
export async function POST(req: Request) {
  return aiRequest(req, enqueue)
}
