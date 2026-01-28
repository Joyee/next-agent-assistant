/**
 * 直接调用 Ollama REST API的工具类
 * 完全绕过LangChain框架，直接调用Ollama API
 */

export interface OllamaMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

// 聊天选项
export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
}

const OLLAMA_CONFIG = {
  baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  model: process.env.OLLAMA_MODEL || "llama3.2",
};

// 健康检查结果
export interface HealthCheckResult {
  healthy: boolean;
  models?: { name: string; size?: number }[];
  error?: string;
}

/**
 * NDJSON 流解析器
 * 处理 Ollama 返回的换行分隔 JSON 格式
 * 
 * 解决的问题：
 * 1. 一次 read() 可能包含多行 JSON
 * 2. 一次 read() 可能返回不完整的 JSON（被网络截断）
 */
class NDJSONStreamParser {
  private buffer = "";
  private decoder = new TextDecoder();

  /**
   * 解析收到的数据块
   * @returns { contents: 解析出的内容数组, done: 是否结束 }
   */
  parse(chunk: Uint8Array): { contents: string[]; done: boolean } {
    // 将新数据追加到 buffer
    this.buffer += this.decoder.decode(chunk, { stream: true });
    
    // 按换行符分割
    const lines = this.buffer.split("\n");
    
    // 最后一行可能不完整，保留到下次
    this.buffer = lines.pop() || "";
    
    const contents: string[] = [];
    let done = false;

    for (const line of lines) {
      if (!line.trim()) continue;
      
      try {
        const json = JSON.parse(line);
        
        // 提取内容
        if (json.message?.content) {
          contents.push(json.message.content);
        }
        
        // 检查是否结束
        if (json.done) {
          done = true;
          break;
        }
      } catch {
        // 解析失败，跳过（理论上不应该发生，因为完整行应该是有效 JSON）
      }
    }

    return { contents, done };
  }
}

export class OllamaService {
  private baseUrl: string;
  private model: string;

  constructor(baseUrl = "http://localhost:11434", model = "llamma3.2") {
    this.baseUrl = baseUrl;
    this.model = model;
  }

  async checkHealth(): Promise<HealthCheckResult> {
    try {
      const response = await fetch(`${this.baseUrl}/api/health`);
      if (!response.ok) {
        return {
          healthy: false,
          error: `健康检查失败: ${response.status} ${response.statusText}`,
          models: [],
        };
      }
      const data = await response.json();

      return {
        healthy: true,
        models: data.models || [],
      };
    } catch (error) {
      return {
        healthy: false,
        error: error instanceof Error ? error.message : "未知错误",
        models: [],
      };
    }
  }

  /**
   * 非流式聊天(简单调用)
   */
  async chat(
    messages: OllamaMessage[],
    options?: ChatOptions,
  ): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          options: {
            temperature: options?.temperature || 0.7,
            max_tokens: options?.maxTokens || 2048,
            top_p: options?.topP || 0.9,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Ollama API错误: (${response.status}): ${errorText}`);
      }

      const data = await response.json();
      return data.message?.content || "";
    } catch (error) {
      throw new Error(
        `聊天失败: ${error instanceof Error ? error.message : "未知错误"}`,
      );
    }
  }

  /**
   * 流式聊天（返回ReadableStream）
   */
  async chatStream(
    messages: OllamaMessage[],
    options?: ChatOptions,
  ): Promise<ReadableStream<string>> {
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: true,
          options: {
            temperature: options?.temperature || 0.7,
            max_tokens: options?.maxTokens || 2048,
            top_p: options?.topP || 0.9,
          },
        }),
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Ollama API错误: (${response.status}): ${errorText}`);
      }

      if (!response.body) {
        throw new Error("响应体为空");
      }
      
      const reader = response.body.getReader();
      const parser = new NDJSONStreamParser();

      return new ReadableStream<string>({
        async pull(controller) {
          const { done, value } = await reader.read();

          // 源流结束
          if (done) {
            controller.close();
            return;
          }

          // 解析 NDJSON 数据
          const { contents, done: streamDone } = parser.parse(value);

          // 推送所有解析出的内容
          for (const content of contents) {
            controller.enqueue(content);
          }

          // Ollama 返回 done:true 表示生成完成
          if (streamDone) {
            controller.close();
          }
        },
        
        cancel() {
          reader.cancel();
        },
      });
    } catch (error) {
      throw new Error(
        `流式聊天失败: ${error instanceof Error ? error.message : "未知错误"}`,
      );
    }
  }
}

export const ollamaService = new OllamaService(
  OLLAMA_CONFIG.baseUrl,
  OLLAMA_CONFIG.model,
);

export const chat = (messages: OllamaMessage[], options?: ChatOptions) =>
  ollamaService.chat(messages, options);

export const chatStream = (messages: OllamaMessage[], options?: ChatOptions) =>
  ollamaService.chatStream(messages, options);
