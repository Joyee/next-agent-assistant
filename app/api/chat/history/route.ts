import { getChatHistory } from "@/lib/chains/agent";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId') || 'default';

    const history = await getChatHistory(sessionId);

    return Response.json({ history });
  } catch (error) {
    console.error('Get history error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : '获取历史记录失败' },
      { status: 500 }
    );
  }
}
