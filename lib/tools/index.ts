
import { realWebSearchTool } from "./webSearch"

// 工具注册表
export const TOOL_REGISTRY = {
    search: realWebSearchTool,
} as const

export const getAllTools = () => {
    return Object.values(TOOL_REGISTRY)
}
