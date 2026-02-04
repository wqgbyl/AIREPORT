// api/ai-report.js
// Vercel Serverless Function: POST /api/ai-report
// - CORS enabled (always)
// - Supports BOTH payload shapes:
//   A) { analysis, meta }            (new)
//   B) { report, question, meta? }   (current Q&A panel in your frontend)
// - Calls DeepSeek (OpenAI-compatible) and returns { ok, report, ... }

export default async function handler(req, res) {
  // ✅ Always set CORS headers first (so even errors return CORS)
  res.setHeader("Access-Control-Allow-Origin", "*"); // you can restrict to your GitHub Pages later
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = req.body || {};

    // ✅ Compatibility: accept either `analysis` or `report` as the core payload
    const analysis = body.analysis ?? body.report;
    const meta = body.meta ?? {};
    const question = typeof body.question === "string" ? body.question.trim() : "";

    if (!analysis) {
      return res.status(400).json({ error: "Missing analysis" });
    }

    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "Missing DEEPSEEK_API_KEY on server" });
    }

    // ✅ Upstream timeout to avoid Vercel platform timeout (504) and CORS-missing cases
    const controller = new AbortController();
    const timeoutMs = 20000; // 20s
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const upstream = "https://api.deepseek.com/chat/completions";

    // If user asked a question -> answer based on report
    // else -> generate a full structured report
    const userPrompt = question
      ? [
          `用户问题：${question}`,
          "",
          "请基于以下分析/报告数据回答用户问题，并给出可执行的改进建议。",
          "要求：回答要具体、可操作，必要时用分点与小标题。",
          "",
          `meta=${JSON.stringify(meta)}`,
          `analysis=${JSON.stringify(analysis)}`,
        ].join("\n")
      : [
          "请根据以下分析数据生成一份AI报告（中文，分点输出），包含：",
          "1) 总体摘要",
          "2) 音准（偏差特点与建议）",
          "3) 节奏（稳定性/提前滞后/波动）",
          "4) 音色（明暗/噪声/稳定性）",
          "5) 张力/气息（支撑/起音/连音）",
          "6) 调性/和声倾向（如可推断）",
          "7) 改进建议（可执行）",
          "8) 重点练习清单（3-8条）",
          "",
          `meta=${JSON.stringify(meta)}`,
          `analysis=${JSON.stringify(analysis)}`,
        ].join("\n");

    const resp = await fetch(upstream, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "你是一个双簧管音色、音高、节奏、张力、调性综合分析助手。输出结构化、可操作、可练习的建议。避免空泛。",
          },
          { role: "user", content: userPrompt },
        ],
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
    const msg = e?.name === "AbortError" ? "Upstream timeout" : String(e);
    return res.status(500).json({ error: "Server error", detail: msg });
  }
}
