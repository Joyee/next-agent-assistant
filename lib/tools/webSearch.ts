import axios from "axios";
import { z } from "zod";
import { DynamicStructuredTool } from "@langchain/core/tools";

const SERPER_API_KEY = process.env.SERPER_API_KEY || '';

export const realWebSearchTool = new DynamicStructuredTool({
    name: 'serper_search',
    description: '使用Serper API搜索最新网页内容',
    schema: z.object({
        query: z.string().describe('搜索关键词'),
        num_results: z.number().optional().default(10).describe('搜索结果数量'),
    }),
    func: async (input: { query: string; num_results?: number }) => {
        try {
            if (!SERPER_API_KEY) {
                throw new Error('SERPER_API_KEY 未配置');
            }

            const config = {
                method: 'post',
                maxBodyLength: Infinity,
                url: 'https://google.serper.dev/search',
                headers: {
                    'X-API-KEY': SERPER_API_KEY,
                    'Content-Type': 'application/json'
                },
                data: JSON.stringify({
                    q: input.query,
                    num: input.num_results || 10
                })
            };
            const response = await axios.request(config);

            return JSON.stringify(response.data.organic || []);
        } catch (error) {
            console.error('Web search error:', error);
            return JSON.stringify({ error: '搜索失败，请稍后重试' });
        }
    },
});