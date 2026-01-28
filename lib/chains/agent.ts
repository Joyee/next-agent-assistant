/**
 * AI Agent 核心模块
 * 提供简单对话和带工具的 Agent 两种模式
 * 
 * 使用 LangChain v1 的 createAgent（替代已废弃的 createReactAgent）
 */

import { ChatOllama } from "@langchain/ollama";
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";
import { RunnableWithMessageHistory } from "@langchain/core/runnables";
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";
import { createAgent, HumanMessage, AIMessage } from "langchain";
import { BaseMessage } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph";
import { getAllTools } from "@/lib/tools";

// ============ 配置 ============

const OLLAMA_CONFIG = {
  baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  model: process.env.OLLAMA_MODEL || "llama3.2",
};

// ============ 会话存储 ============

// 内存中的会话历史存储（生产环境建议使用 Redis/数据库）
const sessionStore = new Map<string, InMemoryChatMessageHistory>();

/**
 * 获取或创建会话历史
 */
function getSessionHistory(sessionId: string): InMemoryChatMessageHistory {
  if (!sessionStore.has(sessionId)) {
    sessionStore.set(sessionId, new InMemoryChatMessageHistory());
  }
  return sessionStore.get(sessionId)!;
}

// ============ LLM 实例 ============

/**
 * 创建 ChatOllama 实例
 */
function createLLM(temperature = 0.7) {
  return new ChatOllama({
    baseUrl: OLLAMA_CONFIG.baseUrl,
    model: OLLAMA_CONFIG.model,
    temperature,
  });
}

// ============ 简单对话模式 ============

/**
 * 简单对话 Prompt 模板
 */
const simpleChatPrompt = ChatPromptTemplate.fromMessages([
  ["system", `你是一个友好、专业的 AI 助手。
请用中文回答用户的问题。
回答要简洁明了，必要时可以使用 markdown 格式。`],
  new MessagesPlaceholder("history"),
  ["human", "{input}"],
]);

/**
 * 简单对话（无工具）
 * 适用于纯对话场景
 * chatSimple({ input: "你好", sessionId: "user-123" })
                    │
                    ▼
    ┌───────────────────────────────────┐
    │  getSessionHistory("user-123")    │
    │  获取历史: [HumanMsg, AIMsg, ...]  │
    └───────────────────────────────────┘
                    │
                    ▼
    ┌───────────────────────────────────┐
    │  ChatPromptTemplate 组装消息       │
    │  [System, ...History, Human]      │
    └───────────────────────────────────┘
                    │
                    ▼
    ┌───────────────────────────────────┐
    │  ChatOllama.invoke()              │
    │  调用 Ollama API                   │
    └───────────────────────────────────┘
                    │
                    ▼
    ┌───────────────────────────────────┐
    │  自动保存到历史                    │
    │  history.addMessage(Human)        │
    │  history.addMessage(AI)           │
    └───────────────────────────────────┘
                    │
                    ▼
              返回 AI 回复
 */
export async function chatSimple({
  input,
  sessionId = "default",
}: {
  input: string;
  sessionId?: string;
}): Promise<string> {
  const llm = createLLM();
  const chain = simpleChatPrompt.pipe(llm);

  // 使用 RunnableWithMessageHistory 包装，实现会话记忆
  // 1. 调用 getSessionHistory 获取该会话的历史
  // 2. 将历史消息注入到 history 占位符
  // 3. 调用 chain
  // 4. 自动将本次对话(输入+输出)保存到历史
  const chainWithHistory = new RunnableWithMessageHistory({
    runnable: chain,
    getMessageHistory: getSessionHistory,
    inputMessagesKey: "input",
    historyMessagesKey: "history",
  });

  const response = await chainWithHistory.invoke(
    { input },
    { configurable: { sessionId } }
  );

  return response.content as string;
}

// ============ Agent 模式（带工具） ============

// Agent 缓存（避免重复创建）
let agentCache: ReturnType<typeof createAgent> | null = null;

// 会话记忆保存器（用于 Agent 的多轮对话）
const memorySaver = new MemorySaver();

/**
 * 获取或创建 Agent
 * 
 * 使用 LangChain v1 的 createAgent（替代已废弃的 createReactAgent）
 * - systemPrompt: 替代原来的 prompt/messageModifier
 * - checkpointSaver: 用于会话记忆持久化
 * 
 * ┌─────────────────────────────────────────────────────────────────┐
│                         createAgent                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   用户: "今天有什么新闻?"                                         │
│            │                                                     │
│            ▼                                                     │
│   ┌─────────────────┐                                           │
│   │   LLM 推理      │  "用户需要最新信息，我应该使用搜索工具"     │
│   └─────────────────┘                                           │
│            │                                                     │
│            ▼                                                     │
│   ┌─────────────────┐                                           │
│   │  工具调用决策    │  tool_calls: [{ name: "serper_search",   │
│   │                 │               args: { query: "今日新闻" }}]│
│   └─────────────────┘                                           │
│            │                                                     │
│            ▼                                                     │
│   ┌─────────────────┐                                           │
│   │  执行工具       │  调用 Serper API 获取搜索结果              │
│   └─────────────────┘                                           │
│            │                                                     │
│            ▼                                                     │
│   ┌─────────────────┐                                           │
│   │  LLM 整合结果   │  根据搜索结果生成最终回答                  │
│   └─────────────────┘                                           │
│            │                                                     │
│            ▼                                                     │
│      返回最终回答                                                 │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
 */
function getAgent() {
  if (agentCache) {
    return agentCache;
  }

  const model = createLLM(0.3); // 低温度：输出更确定性，减少工具调用时的随机性
  const tools = getAllTools();

  // 使用 LangChain v1 的 createAgent
  agentCache = createAgent({
    model,
    tools,
    checkpointer: memorySaver,
    systemPrompt: `你是一个智能助手，可以使用工具来帮助用户。

可用工具：
- serper_search: 搜索网页获取最新信息

使用规则：
1. 如果问题需要最新信息（如新闻、实时数据），使用搜索工具
2. 如果是一般性问题或对话，直接回答即可
3. 回答使用中文，保持友好专业`,
  });

  return agentCache;
}

/**
 * 带工具的 Agent 对话
 * 支持搜索等工具调用
 * 
 * 使用 LangChain v1 的 createAgent
 * - messages: 输入消息数组
 * - configurable.thread_id: 会话标识，用于 checkpointSaver 管理历史
 * 
 * 整体流程
 * 用户输入 → Agent 决策 → 需要工具? → 调用工具 → 整合结果 → 返回响应
                ↑          ↓
           MemorySaver   直接回答
         (自动管理历史)
 */
export async function chatWithAgent({
  input,
  sessionId = "default",
}: {
  input: string;
  sessionId?: string;
}): Promise<string> {
  const agent = getAgent();

  try {
    // createAgent 使用 messages 数组作为输入
    // thread_id 用于标识会话，checkpointSaver 会自动保存和恢复历史
    // 1. 调用 Agent
    const result = await agent.invoke(
      { messages: [new HumanMessage(input)] },
      { configurable: { thread_id: sessionId } }
    );

    // 2. 获取最后一条消息作为回复
    const messages = result.messages;
    // result.messages 的结构如下：
    // result.messages = [
    //     HumanMessage { content: "今天有什么新闻?" },
    //     AIMessage { 
    //         content: "",
    //         tool_calls: [{ name: "serper_search", args: {...} }]
    //     },
    //     ToolMessage { content: "[搜索结果JSON]" },
    //     AIMessage { content: "根据搜索结果，今天的主要新闻有..." }  // ← 最后一条
    // ]
    const lastMessage = messages[messages.length - 1];

    // 3. 处理 content，可能是 string 或 object
    const content = typeof lastMessage.content === "string" 
      ? lastMessage.content 
      : JSON.stringify(lastMessage.content);

    // 4. 同步更新 sessionStore（用于 getChatHistory 接口）
    const history = getSessionHistory(sessionId);
    await history.addMessage(new HumanMessage(input));
    await history.addMessage(new AIMessage(content));

    return content;
  } catch (error) {
    console.error("Agent 执行错误:", error);
    throw new Error(
      `Agent 执行失败: ${error instanceof Error ? error.message : "未知错误"}`
    );
  }
}

// ============ 会话管理 ============

/**
 * 获取会话历史（格式化后）
 */
export async function getChatHistory(
  sessionId: string
): Promise<Array<{ role: string; content: string }>> {
  const history = getSessionHistory(sessionId);
  const messages = await history.getMessages();

  return messages.map((msg: BaseMessage) => ({
    role: msg.type === "human" ? "user" : "assistant",
    content: msg.content as string,
  }));
}

/**
 * 清除会话历史
 */
export function clearChatHistory(sessionId: string): void {
  sessionStore.delete(sessionId);
}

/**
 * 获取所有活跃会话 ID
 */
export function getActiveSessions(): string[] {
  return Array.from(sessionStore.keys());
}

// ============ 导出默认方法 ============

const agentModule = {
  chatSimple,
  chatWithAgent,
  getChatHistory,
  clearChatHistory,
  getActiveSessions,
};

export default agentModule;
