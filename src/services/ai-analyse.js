require("dotenv").config();

const apiKey =
  process.env.GEMINI_KEY ||
  process.env.GEMINI_API_KEY ||
  process.env.API_K;

const main = async (ques, buffer, mime) => {
  if (!apiKey) {
    throw new Error("Gemini API key missing in .env (GEMINI_KEY / GEMINI_API_KEY)");
  }

  const models = [
    process.env.GEMINI_ANALYSE_MODEL,
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
  ].filter((m, i, arr) => m && arr.indexOf(m) === i);

  const isText =
    mime &&
    (mime.startsWith("text/") ||
      mime === "application/json" ||
      mime === "application/xml");

  const parts = isText
    ? [{ text: `${ques}\n\n--- FILE CONTENT ---\n${buffer.toString("utf-8")}` }]
    : [
        { text: ques },
        {
          inline_data: {
            mime_type: mime || "image/png",
            data: buffer.toString("base64"),
          },
        },
      ];

  let lastErr = null;

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        console.error(`Gemini [${model}] HTTP ${res.status}:`, json?.error?.message || json);
        lastErr = new Error(json?.error?.message || `Gemini status ${res.status}`);
        continue;
      }

      const text = json?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim();

      if (text) {
        console.log(`File analysed successfully using ${model}`);
        return text;
      }
    } catch (err) {
      console.error(`Gemini [${model}] request error:`, err.message);
      lastErr = err;
    }
  }

  throw lastErr || new Error("All Gemini models failed to analyse the file.");
};

module.exports = main;