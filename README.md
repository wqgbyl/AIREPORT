# ai-report-backend-vercel

这是一个用于 **Vercel** 部署的最小后端，用来提供：

- `POST /api/ai-report`：给你的 GitHub Pages 前端提供 AI 报告服务（调用 DeepSeek）。

## 1) 本地准备

1. 把整个文件夹上传到 GitHub（新建一个仓库即可）。
2. 在 Vercel 导入该仓库并部署。

## 2) 在 Vercel 配置环境变量

Vercel 项目 -> Settings -> Environment Variables：

- `DEEPSEEK_API_KEY` = 你的 DeepSeek API Key

保存后重新部署（Redeploy）。

## 3) 测试接口（curl）

> 注意：接口只接受 POST

```bash
curl -X POST https://<你的vercel域名>/api/ai-report \
  -H "Content-Type: application/json" \
  -d '{"analysis":{"test":"ok"},"meta":{"from":"curl"}}'
```

## 4) 前端怎么调用

GitHub Pages 不能用相对路径 `/api/ai-report`（因为它没有后端）。
请把请求改成指向 Vercel：

```js
const AI_BASE = window.AI_BASE_URL || "https://<你的vercel域名>";

fetch(`${AI_BASE}/api/ai-report`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ analysis, meta }),
});
```

如果你想不改 JS 源码，也可以在 HTML 里加：

```html
<script>
  window.AI_BASE_URL = "https://<你的vercel域名>";
</script>
```

## 5) 安全建议（可选）

目前 CORS 是 `*`。上线后你可以把 `Access-Control-Allow-Origin` 改成你的 GitHub Pages 域名，防止别人盗用接口。
