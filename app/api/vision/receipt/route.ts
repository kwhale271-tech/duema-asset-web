import { NextRequest, NextResponse } from "next/server";
import { askVisionJson, visionEnabled } from "@/lib/vision";
import { fetchCardrush } from "@/lib/cardrush";
import { normalizeText } from "@/lib/normalize";
import { createServerSupabase } from "@/lib/supabase-server";
import type { CardCandidate } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ReceiptLine = {
  cardName?: string;
  modelNumber?: string;
  quantity?: number;
  unitPrice?: number;
  isCard?: boolean;
};
type Receipt = {
  storeName?: string;
  purchaseDate?: string;
  total?: number;
  lines?: ReceiptLine[];
};

/** POST { imageDataUrl } → レシート明細を読み取り、各行に買取表候補を付けて返す。写真は保存しない。 */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  if (!visionEnabled()) {
    return NextResponse.json(
      { error: "レシート読み取りは未設定です（OPENAI_API_KEY を設定すると有効になります）" },
      { status: 501 },
    );
  }
  const { imageDataUrl } = (await req.json()) as { imageDataUrl?: string };
  if (!imageDataUrl) return NextResponse.json({ error: "画像がありません" }, { status: 400 });

  const receipt = await askVisionJson<Receipt>(
    imageDataUrl,
    "これはカードショップのレシート写真です。店名、購入日（YYYY-MM-DD）、合計金額、明細行を読み取り、" +
      '{"storeName":"...","purchaseDate":"YYYY-MM-DD","total":1234,"lines":[{"cardName":"...","modelNumber":"...","quantity":1,"unitPrice":500,"isCard":true}]}' +
      " のJSONだけで答えてください。スリーブ等のカード以外は isCard:false にしてください。読めない項目は空にしてください。",
  );

  const lines = await Promise.all(
    (receipt.lines ?? []).map(async (line) => {
      let candidates: CardCandidate[] = [];
      if (line.isCard !== false && line.cardName) {
        candidates = await fetchCardrush({ name: line.cardName, limit: 100 }).catch(() => []);
        if (line.modelNumber) {
          const target = normalizeText(line.modelNumber);
          candidates.sort((a, b) => {
            const am = normalizeText(a.modelNumber) === target ? 0 : 1;
            const bm = normalizeText(b.modelNumber) === target ? 0 : 1;
            return am - bm || b.price - a.price;
          });
        }
      }
      return { ...line, candidates: candidates.slice(0, 8) };
    }),
  );

  return NextResponse.json({
    storeName: receipt.storeName ?? "",
    purchaseDate: receipt.purchaseDate ?? "",
    total: receipt.total ?? null,
    lines,
  });
}
