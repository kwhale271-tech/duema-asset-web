/**
 * 写真・レシート認識（OpenAI Vision）。
 * OPENAI_API_KEY が未設定の場合は null を返し、呼び出し側で無効表示にする。
 */
export function visionEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function askVisionJson<T>(imageDataUrl: string, prompt: string): Promise<T> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`画像認識APIに失敗しました (${res.status})`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(content) as T;
}
