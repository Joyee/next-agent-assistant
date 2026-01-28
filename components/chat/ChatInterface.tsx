'use client'

import { useState, useEffect } from 'react'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid';

// 生成或获取 sessionId（存储在 localStorage）
function getOrCreateSessionId(): string {
    if (typeof window === 'undefined') return 'default';

    const stored = localStorage.getItem('chat_session_id');
    if (stored) return stored;

    // 生成新的 sessionId
    const newSessionId = uuidv4().toString();
    localStorage.setItem('chat_session_id', newSessionId);
    return newSessionId;
}

type Message = {
    role: 'user' | 'assistant';
    content: string;
    id: string;
}

export default function ChatInterface() {
    const [message, setMessage] = useState('')
    const [history, setHistory] = useState<Message[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [sessionId, setSessionId] = useState<string>('')

    // 获取历史对话
    const fetchHistory = async (sid: string) => {
        try {
            const response = await axios.get(`/api/chat/history?sessionId=${sid}`);
            setHistory(response.data.history || []);
        } catch (err) {
            console.error('Failed to fetch history:', err);
        }
    }

    // 组件加载时获取或创建 sessionId，并加载历史记录
    useEffect(() => {
        const sid = getOrCreateSessionId();
        setSessionId(sid);
        fetchHistory(sid);
    }, [])

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (!message.trim() || loading) return

        const userMessage = message.trim();
        const sid = sessionId || getOrCreateSessionId();

        // 立即添加用户消息到历史记录
        const userMsgId = `user_${Date.now()}`;
        const aiMsgId = `ai_${Date.now()}`;
        
        setHistory(prev => [...prev, {
            role: 'user',
            content: userMessage,
            id: userMsgId,
        }]);
        setMessage('')
        setLoading(true)
        setError('')

        try {
            // 使用 fetch 获取流式响应
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userMessage, sessionId: sid }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || '请求失败');
            }

            if (!response.body) {
                throw new Error('响应体为空');
            }

            // 先添加空的 AI 消息
            setHistory(prev => [...prev, {
                role: 'assistant',
                content: '',
                id: aiMsgId,
            }]);

            // 读取流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                // 解码收到的文本片段
                const chunk = decoder.decode(value, { stream: true });
                
                // 实时更新 AI 消息内容
                setHistory(prev => prev.map(msg => 
                    msg.id === aiMsgId 
                        ? { ...msg, content: msg.content + chunk }
                        : msg
                ));
            }
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : '发送失败，请稍后重试';
            setError(errorMessage);
            console.error('Chat error:', err);
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="p-4 max-w-2xl mx-auto">
            {/* 历史对话展示区域 */}
            <div className="mb-4 space-y-4 max-h-96 overflow-y-auto border rounded p-4 bg-gray-50">
                {history.length === 0 ? (
                    <div className="text-gray-500 text-center py-8">
                        还没有对话记录，开始聊天吧！
                    </div>
                ) : (
                    history.map((msg) => (
                        <div
                            key={msg.id}
                            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                            <div
                                className={`max-w-[80%] rounded-lg p-3 ${
                                    msg.role === 'user'
                                        ? 'bg-blue-500 text-white'
                                        : 'bg-white border border-gray-200'
                                }`}
                            >
                                <div className="text-sm font-semibold mb-1">
                                    {msg.role === 'user' ? '你' : 'AI 助手'}
                                </div>
                                <div className="whitespace-pre-wrap">{msg.content}</div>
                            </div>
                        </div>
                    ))
                )}
                {loading && (
                    <div className="flex justify-start">
                        <div className="bg-white border border-gray-200 rounded-lg p-3">
                            <div className="text-sm font-semibold mb-1">AI 助手</div>
                            <div className="text-gray-500">正在思考...</div>
                        </div>
                    </div>
                )}
            </div>

            {/* 输入表单 */}
            <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                    <div className="p-2 bg-red-100 text-red-700 rounded text-sm">
                        {error}
                    </div>
                )}
                <div>
                    <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="输入你的消息..."
                        className="w-full p-2 border rounded"
                        rows={3}
                        disabled={loading}
                    />
                </div>
                <button
                    type="submit"
                    disabled={loading || !message.trim()}
                    className="px-4 py-2 bg-blue-500 text-white rounded disabled:bg-gray-400"
                >
                    {loading ? '发送中...' : '发送'}
                </button>
            </form>
        </div>
    )
}
