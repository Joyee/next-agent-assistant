import { createChatModel } from "@/lib/llm/ollama";
import { getAllTools } from "@/lib/tools";
import { createAgent, HumanMessage } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";
import { RunnableWithMessageHistory } from "@langchain/core/runnables";
import { InMemoryChatMessageHistory } from "@langchain/core/chat_history";

export type AgentInput = { input: string; sessionId?: string }

// ========== 方式 1: 简单对话（不需要工具）==========
// 使用 RunnableWithMessageHistory + 模型，适合纯对话场景
const sessionStore = new Map<string, InMemoryChatMessageHistory>();

// 导出函数：获取指定会话的历史对话
export async function getChatHistory(sessionId: string) {
    const history = sessionStore.get(sessionId);
    if (!history) {
        return [];
    }
    
    // 获取所有消息
    const messages = await history.getMessages();
    
    // 转换为简单的格式
    return messages.map((msg: any) => {
        const role = msg.constructor.name === 'HumanMessage' ? 'user' : 'assistant';
        const content = typeof msg.content === 'string' 
            ? msg.content 
            : JSON.stringify(msg.content);
        
        return {
            role,
            content,
            id: msg.id || `${Date.now()}_${Math.random()}`,
        };
    });
}

function getSimpleChatChain() {
    const model = createChatModel({ temperature: 0.7, numPredict: 2048 });

    // ChatPromptTemplate.fromMessages() 方法用于创建一个提示模板，它接受一个数组作为参数，数组中的每个元素都是一个消息对象。
    const prompt = ChatPromptTemplate.fromMessages([
        [
            "system",
            "你是一个友善、专业的中文智能助手。请用简洁、清晰的方式回答问题。",
        ],
        new MessagesPlaceholder("history"), // 历史消息占位符，每次调用时会将之前的对话历史插入这里
        ["human", "{input}"], // 用户输入 角色“human” 内容为 "{input}"
    ]);

    const chain = prompt.pipe(model);

    return new RunnableWithMessageHistory({
        runnable: chain,
        getMessageHistory: (sessionId: string) => {
            if (!sessionStore.has(sessionId)) {
                sessionStore.set(sessionId, new InMemoryChatMessageHistory());
            }

            return sessionStore.get(sessionId)!;
        },
        inputMessagesKey: "input",
        historyMessagesKey: "history",
    });
}

// ========== 方式 2: 带工具调用的 Agent ==========
// 使用 createAgent，适合需要调用工具的场景
let agentInstance: ReturnType<typeof createAgent> | null = null;
let memoryInstance: MemorySaver | null = null;

function getAgentExecutor() {
    if (!agentInstance || !memoryInstance) {
        const model = createChatModel();
        const tools = getAllTools();
        memoryInstance = new MemorySaver();
        agentInstance = createAgent({
            model,
            tools,
        });
    }
    return { agent: agentInstance, memory: memoryInstance };
}

// 简单对话模式（推荐用于纯对话场景）
export async function chatSimple(params: AgentInput) {
    const { input, sessionId = 'default' } = params;

    try {
        const chain = getSimpleChatChain();
        const result = await chain.invoke(
            { input },
            { configurable: { sessionId } }
        );
        return typeof result.content === 'string'
            ? result.content
            : JSON.stringify(result.content);
    } catch (error) {
        throw error;
    }
}

// 带工具调用的 Agent 模式（用于需要工具的场景）
export async function chatWithAgent(params: AgentInput) {
    const { input, sessionId = 'default' } = params;

    try {
        const { agent } = getAgentExecutor();

        // createAgent 会自动处理工具调用循环，直到返回最终答案
        const result = await agent.invoke(
            {
                messages: [new HumanMessage(input)],
            },
            {
                configurable: { thread_id: sessionId },
            }
        );



        // 查找最后一条有内容的 AIMessage
        // 因为工具调用时，AIMessage 的 content 可能是空的
        let lastMessage = result.messages[result.messages.length - 1];

        // 如果最后一条消息 content 为空但有 tool_calls，说明还在执行工具
        // 继续查找有内容的最后一条消息
        const lastMsg = lastMessage as any;
        if (!lastMsg.content && 'tool_calls' in lastMsg && Array.isArray(lastMsg.tool_calls) && lastMsg.tool_calls.length > 0) {
            // 查找最后一条有内容的 AIMessage
            for (let i = result.messages.length - 1; i >= 0; i--) {
                const msg = result.messages[i] as any;
                if (msg.constructor.name === 'AIMessage' && msg.content) {
                    lastMessage = msg;
                    break;
                }
            }
        }

        // 返回消息内容
        const msg = lastMessage as any;
        if (typeof msg.content === 'string' && msg.content) {
            return msg.content;
        } else if (msg.content) {
            return JSON.stringify(msg.content);
        } else if ('tool_calls' in msg && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
            // 如果只有工具调用没有内容，返回提示信息
            return `正在执行工具调用: ${msg.tool_calls.map((tc: any) => tc.name).join(', ')}`;
        } else {
            return '抱歉，没有收到有效回复。';
        }
    } catch (error) {

        throw error;
    }
}

// 默认导出：可以根据需要切换模式
// 如果想使用简单对话（不需要工具），在 API 路由中调用 chatSimple
// 如果想使用带工具的 Agent，调用 chatWithAgent