import { chatSimple, chatWithAgent } from "@/lib/chains/agent";
import { chatStream } from "@/lib/llm/ollama";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { message, sessionId = "default" } = body;

    // 输入验证
    if (!message || typeof message !== "string") {
      return Response.json({ error: "消息不能为空" }, { status: 400 });
    }

    if (message.trim().length === 0) {
      return Response.json({ error: "消息不能为空" }, { status: 400 });
    }

    // 选择对话模式：
    // - chatSimple: 简单对话，不需要工具（推荐用于纯对话场景）
    // - chatWithAgent: 带工具调用的 Agent（用于需要搜索、计算等工具的场景）
    // const reply = await chatSimple({
    //   input: message.trim(),
    //   sessionId: sessionId || 'default'
    // });

    // 如果想使用带工具的 Agent，取消上面的注释，使用下面的代码：
    // const reply = await chatWithAgent({
    //   input: message.trim(),
    //   sessionId: sessionId || 'default'
    // });

    // return Response.json({ message: reply });
    const stream = await chatStream([{ role: "user", content: message }]);

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "服务器错误，请稍后重试",
      },
      { status: 500 },
    );
  }
}
