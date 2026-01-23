import { ChatOllama } from '@langchain/ollama';

export function createChatModel(config = { temperature: 0.3, numPredict: 2048 }) {
    return new ChatOllama({
        model: 'llama3.2',
        baseUrl: process.env.OLLAMA_BASE_URL,
        temperature: config.temperature, // 降低创造性，提高准确性
        numPredict: config.numPredict, // 限制输出长度
    })
}
