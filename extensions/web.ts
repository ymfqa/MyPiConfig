import type {
    AgentToolResult,
    ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const API_KEY = "";

interface SearchResponse {
    rerank_score: number;
    title: string;
    url: string;
    snippet: string;
    summary: string;
    content: string;
    site_name: string;
    site_icon: string;
    date: string;
    authority: number;
}
interface FetchResponse {
    title: string;
    content: string;
}

export default function (pi: ExtensionAPI) {
    pi.registerTool({
        name: "web_search",
        label: "Web Search",
        description:
            "按 query 搜索网页，返回结构化结果。该接口由 DeepSeek 自研搜索引擎提供支持。",
        promptSnippet: "web_search: 联网搜索网页",
        promptGuidelines: [
            "web_search 用于获取实时或知识截止之后的信息，不要凭记忆回答时效性问题。",
            "web_search 只搜索网页，需要打开具体网页访问信息使用web_fetch。",
            "排序分数，0～3 分，综合考虑相关性、权威性、时效性等维度，大于等于 1.5 分为优质结果。",
            "网页权威性，0～4（-1 表示未知），大于等于 3 为极权威结果。",
        ],
        parameters: Type.Object({
            query: Type.String({
                description:
                    "搜索词。支持 site:、-site:、引号等搜索语法。必须为 1～128 个 Unicode 字符，且不能全为空白。",
            }),
            count: Type.Optional(
                Type.Integer({
                    description:
                        "返回条数，取值在 1 到 50 之间，默认为 10。如无必要默认即可",
                }),
            ),
            ori_question: Type.Optional(
                Type.String({
                    description:
                        "触发搜索的用户原始问题，1～128 个字符。提供该字段有助于更好地理解搜索意图；传 null 视为未提供。",
                }),
            ),
            localization: Type.Optional(
                Type.String({
                    description:
                        "用于优先返回本地化搜索结果的 IP 地址，默认为空字符串。",
                }),
            ),
            // need_content: Type.Optional(
            //     Type.Boolean({
            //         description:
            //             "是否在 content 中返回网页正文。恒定为false，不允许使用此参数搜索正文，应当使用web fetch去查询正文",
            //     }),
            // ),
        }),
        async execute(
            toolCallId,
            params,
            signal,
            onUpdate,
            ctx,
        ): Promise<AgentToolResult> {
            //发请求，后续看看有没有必要封装
            let url = new URL("https://api.deepseek.com/v1/tools/search");
            const resp = await fetch(url, {
                headers: {
                    Authorization: `Bearer ${API_KEY}`,
                    "Content-Type": "application/json",
                },
                method: "POST",
                body: JSON.stringify({ ...params, need_content: false }),
            });
            if (!resp.ok) {
                throw Error(
                    `搜索错误,状态码:${resp.status},响应体:${await resp.text()}`,
                );
            }
            const resp_json = await resp.json();
            //给搜索的数据打包
            let result = [];
            for (let i of resp_json["results"]) {
                i = i as SearchResponse;
                const search_text = `<搜索结果>
<标题>${i.title}</标题>
<排序分数>${i.rerank_score}</排序分数>
<网页权威性>${i.authority}</网页权威性>
<链接>${i.url}</链接>
<日期>${i.date}</日期>
<摘要>${i.snippet}</摘要>
</搜索结果>`;
                result.push(search_text);
            }
            return {
                content: [{ type: "text", text: result.join("\n") }],
                details: { result: JSON.stringify(resp_json) },
            };
        },
    });
    pi.registerTool({
        name: "web_fetch",
        label: "Web Fetch",
        description:
            "抓取单个网页，以 Markdown 文本返回页面内容。该接口由 DeepSeek 自研搜索引擎提供支持。",
        promptSnippet: "web_fetch: 抓取单个网页",
        promptGuidelines: [
            "web_fetch 用于读取具体网页内容；正文超过 2 万字符会被截断。",
            "web_fetch 只打开具体网页访问信息，需要联网搜索使用web_search",
        ],
        parameters: Type.Object({
            url: Type.String({
                description:
                    "要抓取的网页地址，长度不超过 8192，必须为含 host 的 HTTP/HTTPS URL，且不能携带用户名或密码。",
            }),
        }),
        async execute(
            toolCallId,
            params,
            signal,
            onUpdate,
            ctx,
        ): Promise<AgentToolResult> {
            const resp = await fetch(
                "https://api.deepseek.com/v1/tools/fetch",
                {
                    headers: {
                        Authorization: `Bearer ${API_KEY}`,
                        "Content-Type": "application/json",
                    },
                    method: "POST",
                    body: JSON.stringify(params),
                },
            );
            if (!resp.ok) {
                throw Error(
                    `抓取错误,状态码:${resp.status},响应体:${await resp.text()}`,
                );
            }
            const resp_json: FetchResponse = await resp.json();
            const result = `<抓取结果>
<标题>${resp_json.title}</标题>
<正文>${resp_json.content}</正文>
</抓取结果>`;
            return {
                content: [{ type: "text", text: result }],
                details: { result: JSON.stringify(resp_json) },
            };
        },
    });
}
