import { NextRequest, NextResponse } from "next/server";
import { askVisionJson, visionEnabled } from "@/lib/vision";
import { fetchCardrush } from "@/lib/cardrush";
import { createServerSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Identified = { cardName?: string; modelNumber?: string; confidence?: string };

/** POST { imageDataUrl } → カード名・型番を読み取り、買取表候補を返す */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  if (!visionEnabled()) {
    return NextResponse.json(
      { error: "写真認識は未設定です（OPENAI_API_KEY を設定すると有効になります）" },
      { status: 501 },
    );
  }
  const { imageDataUrl } = (await req.json()) as { imageDataUrl?: string };
  if (!imageDataUrl) return NextResponse.json({ error: "画像がありません" }, { status: 400 });

  const identified = await askVisionJson<Identified>(
    imageDataUrl,
    "これはデュエル・マスターズのカード写真です。カード名と型番（例: 26RP4S11/S11）を読み取り、" +
      '{"cardName":"...","modelNumber":"...","confidence":"high|medium|low"} のJSONだけで答えてください。' +
      "読めない項目は空文字にしてください。",
  );

  let candidates = identified.cardName
    ? await fetchCardrush({ name: identified.cardName, limit: 100 }).catch(() => [])
    : [];
  if (identified.modelNumber) {
    const norm = (s: string) => s.replace(/[\s\-/]/g, "").toLowerCase();
    candidates.sort((a, b) => {
      const am = norm(a.modelNumber) === norm(identified.modelNumber!) ? 0 : 1;
      const bm = norm(b.modelNumber) === norm(identified.modelNumber!) ? 0 : 1;
      return am - bm || b.price - a.price;
    });
  }
  return NextResponse.json({ identified, candidates: candidates.slice(0, 12) });
}
