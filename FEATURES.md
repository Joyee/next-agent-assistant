# 功能清单

## 📋 项目概述
基于 Next.js + LangChain + Ollama 的智能聊天助手系统，支持对话记忆和工具调用。

## ✅ 已实现功能

### 1. 核心对话功能
- [x] **基础对话系统**
  - 使用 Ollama 本地模型（llama3.2）进行对话
  - 支持中文对话
  - 可配置温度、最大输出长度等参数

- [x] **会话记忆管理**
  - 基于 `RunnableWithMessageHistory` 实现对话历史
  - 使用 `InMemoryChatMessageHistory` 存储会话记录
  - 支持多会话隔离（通过 sessionId）
  - 客户端自动生成并持久化 sessionId（localStorage）

- [x] **两种对话模式**
  - **简单对话模式** (`chatSimple`): 纯对话，无需工具调用
  - **Agent 模式** (`chatWithAgent`): 支持工具调用的智能 Agent

### 2. 工具系统
- [x] **工具框架**
  - 基于 `DynamicStructuredTool` 的工具定义
  - 使用 Zod schema 进行参数验证
  - 工具注册表 (`TOOL_REGISTRY`)

- [x] **已实现工具**
  - **网络搜索工具** (`serper_search`)
    - 使用 Serper API 进行网页搜索
    - 支持自定义搜索结果数量
    - API Key 通过环境变量配置

### 3. API 接口
- [x] **聊天接口** (`POST /api/chat`)
  - 接收用户消息和 sessionId
  - 输入验证和错误处理
  - 返回 AI 回复

- [x] **历史记录接口** (`GET /api/chat/history`)
  - 根据 sessionId 获取对话历史
  - 返回格式化的消息列表

### 4. 前端界面
- [x] **聊天界面组件** (`ChatInterface`)
  - 实时消息输入和发送
  - 历史对话展示
  - 用户消息和 AI 消息样式区分
  - 加载状态提示
  - 错误处理和提示
  - 自动滚动到最新消息

- [x] **会话管理**
  - 自动生成唯一 sessionId（UUID）
  - localStorage 持久化 sessionId
  - 页面刷新后保持会话

### 5. 配置和工具
- [x] **环境变量支持**
  - `SERPER_API_KEY`: Serper 搜索 API Key
  - `OLLAMA_BASE_URL`: Ollama 服务地址（可选）

- [x] **代码质量**
  - TypeScript 类型安全
  - ESLint 代码检查
  - Prettier 代码格式化

## 🚧 待实现功能

### 1. 工具扩展
- [ ] 计算器工具（已定义但未注册）
- [ ] 天气查询工具
- [ ] 文件操作工具
- [ ] 数据库查询工具

### 2. 功能增强
- [ ] 流式响应（Streaming）
- [ ] 消息编辑和删除
- [ ] 会话列表管理（多会话切换）
- [ ] 会话重命名和删除
- [ ] 消息导出功能
- [ ] 搜索历史对话

### 3. 持久化存储
- [ ] 数据库存储对话历史（替代内存存储）
- [ ] 用户认证系统
- [ ] 多用户支持

### 4. UI/UX 改进
- [ ] Markdown 渲染支持
- [ ] 代码高亮显示
- [ ] 图片和文件上传
- [ ] 语音输入/输出
- [ ] 暗色模式
- [ ] 响应式设计优化

### 5. 性能优化
- [ ] 消息分页加载
- [ ] 虚拟滚动（大量历史记录）
- [ ] 请求去重和防抖
- [ ] 缓存优化

### 6. 监控和日志
- [ ] 请求日志记录
- [ ] 错误监控和告警
- [ ] 性能指标收集
- [ ] 使用统计

## 📝 技术栈

- **框架**: Next.js 16.1.3
- **UI**: React 19.2.3 + Tailwind CSS 4
- **AI 框架**: LangChain 1.2.11
- **LLM**: Ollama (llama3.2)
- **工具**: 
  - @langchain/core
  - @langchain/ollama
  - @langchain/langgraph
  - @langchain/community
- **其他**: 
  - TypeScript
  - Zod (数据验证)
  - Axios (HTTP 请求)
  - UUID (会话 ID 生成)

## 🔧 配置要求

1. **Ollama 服务**
   - 需要本地运行 Ollama 服务
   - 默认地址: `http://localhost:11434`
   - 需要下载 llama3.2 模型

2. **环境变量**
   - `SERPER_API_KEY`: Serper API Key（用于网络搜索）

## 📚 相关文档

- [LangChain 文档](https://js.langchain.com/)
- [Next.js 文档](https://nextjs.org/docs)
- [Ollama 文档](https://ollama.ai/docs)
