# AI Agent Assistant 功能清单

## 项目概述

基于 Next.js + LangChain + Ollama 构建的智能助手系统，支持多种对话模式和工具调用。

---

## 核心功能

### 1. 对话模式

| 模式 | 方法 | 特点 | 适用场景 |
|------|------|------|----------|
| 简单对话 | `chatSimple()` | 无工具，有会话记忆 | 纯聊天 |
| Agent 对话 | `chatWithAgent()` | 支持工具调用 | 需要搜索等能力 |
| 直接调用 | `ollamaService.chat()` | 无记忆，最简单 | 一次性任务 |
| 流式对话 | `ollamaService.chatStream()` | 打字机效果 | 实时响应 |

### 2. 会话记忆

- **简单对话**: `RunnableWithMessageHistory` + `InMemoryChatMessageHistory`
- **Agent 对话**: `MemorySaver` (LangGraph checkpointer)
- **会话隔离**: 通过 `sessionId` 区分不同用户/会话

### 3. 工具系统

| 工具 | 名称 | 功能 |
|------|------|------|
| Web 搜索 | `serper_search` | 使用 Serper API 搜索网页 |

### 4. 流式响应

- 后端解析 Ollama NDJSON 格式
- 前端实时读取 `ReadableStream`
- 打字机效果展示 AI 回复

---

## 技术架构

```
┌─────────────────────────────────────────────────────────────┐
│                         前端 (Next.js)                       │
├─────────────────────────────────────────────────────────────┤
│  components/chat/ChatInterface.tsx                          │
│  - 流式读取响应                                              │
│  - 实时更新 UI                                               │
│  - 会话管理 (localStorage)                                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Routes                              │
├─────────────────────────────────────────────────────────────┤
│  /api/chat          - 聊天接口 (流式)                        │
│  /api/chat/history  - 历史记录接口                           │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                       核心模块                               │
├─────────────────────────────────────────────────────────────┤
│  lib/chains/agent.ts                                        │
│  ├── chatSimple()      - LangChain 简单对话                  │
│  ├── chatWithAgent()   - LangChain Agent                    │
│  ├── getChatHistory()  - 获取历史                            │
│  └── clearChatHistory() - 清除历史                           │
│                                                              │
│  lib/llm/ollama.ts                                          │
│  ├── OllamaService     - Ollama REST API 封装               │
│  ├── chat()            - 非流式聊天                          │
│  ├── chatStream()      - 流式聊天                            │
│  └── NDJSONStreamParser - NDJSON 流解析器                   │
│                                                              │
│  lib/tools/                                                  │
│  ├── index.ts          - 工具注册表                          │
│  └── webSearch.ts      - Serper 搜索工具                     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      外部服务                                │
├─────────────────────────────────────────────────────────────┤
│  Ollama (localhost:11434)  - 本地 LLM 服务                   │
│  Serper API                - Web 搜索服务                    │
└─────────────────────────────────────────────────────────────┘
```

---

## 文件结构

```
next-agent-assistant/
├── app/
│   ├── api/
│   │   └── chat/
│   │       ├── route.ts        # 聊天 API
│   │       └── history/
│   │           └── route.ts    # 历史记录 API
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   └── chat/
│       └── ChatInterface.tsx   # 聊天界面组件
├── lib/
│   ├── chains/
│   │   └── agent.ts            # LangChain Agent 模块
│   ├── llm/
│   │   └── ollama.ts           # Ollama 直接调用模块
│   └── tools/
│       ├── index.ts            # 工具注册
│       └── webSearch.ts        # 搜索工具
└── .env.local                  # 环境变量
```

---

## 环境变量

```bash
# .env.local
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
SERPER_API_KEY=your_serper_api_key
```

---

## 依赖包

| 包名 | 用途 |
|------|------|
| `langchain` | Agent 创建、消息类型 |
| `@langchain/ollama` | Ollama LLM 集成 |
| `@langchain/langgraph` | MemorySaver 会话记忆 |
| `@langchain/core` | Prompt、Runnable、消息历史 |
| `axios` | HTTP 客户端 |
| `zod` | 工具参数 Schema 验证 |
| `uuid` | 生成会话 ID |

---

## 待实现功能

- [ ] 更多工具 (计算器、代码执行等)
- [ ] 会话持久化 (Redis/数据库)
- [ ] 用户认证
- [ ] 多模型切换
- [ ] 对话导出
- [ ] Markdown 渲染
- [ ] 代码高亮
- [ ] 图片/文件上传

---

## 使用方式

### 启动服务

```bash
# 1. 确保 Ollama 运行中
ollama serve

# 2. 启动开发服务器
pnpm dev
```

### API 调用示例

```typescript
// 流式聊天
const response = await fetch('/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: '你好', sessionId: 'user-123' }),
});

const reader = response.body.getReader();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  console.log(new TextDecoder().decode(value));
}

// 获取历史
const history = await fetch('/api/chat/history?sessionId=user-123');
```
