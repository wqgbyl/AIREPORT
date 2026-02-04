// api/ai-report.js
export default async function handler(req, res) {
  // ✅ 强制 CORS：无论成功/失败都要先写头
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { analysis, meta } = req.body || {};
    if (!analysis) return res.status(400).json({ error: "Missing analysis" });

    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) return res.status(500).json({ error: "Missing DEEPSEEK_API_KEY on server" });

    // ✅ 给上游请求加超时，避免 Vercel 卡到 504
    const controller = new AbortController();
    const timeoutMs = 20000; // 20 秒
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const upstream = "https://api.deepseek.com/chat/completions";
    const resp = await fetch(upstream, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          {
            role: "system",
            content:
              "你是一个双簧管音色、音高、节奏、张力、调性综合分析助手。输出结构化、可操作的练习建议。",
          },
          {
            role: "user",
            content:
              "请根据以下分析数据生成一份AI报告（中文，分点输出），包含：\n" +
              "1) 总体摘要\n2) 音准\n3) 节奏\n4) 音色\n5) 张力/气息\n" +
              "6) 调性/和声倾向（如可推断）\n7) 改进建议\n8) 重点练习清单\n\n" +
              `meta=${JSON.stringify(meta || {})}\n` +
              `analysis=${JSON.stringify(analysis)}`,
          },
        ],
        temperature: 0.4,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!resp.ok) {
      const t = await resp.text();
      return res.status(502).json({ error: "DeepSeek upstream error", detail: t });
    }

    const data = await resp.json();
    const reportText = data?.choices?.[0]?.message?.content ?? "";

    return res.status(200).json({
      ok: true,
      report: reportText,
      usage: data?.usage,
      model: data?.model,
    });
  } catch (e) {
    // ✅ 即使异常也会带 CORS（因为头已经先 set 了）
    const msg = String(e?.name === "AbortError" ? "Upstream timeout" : e);
    return res.status(500).json({ error: "Server error", detail: msg });
  }
}
