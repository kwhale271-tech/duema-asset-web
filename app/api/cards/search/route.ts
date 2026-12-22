import { NextRequest, NextResponse } from "next/server";
import { fetchCardrush, looksLikeModelNumber } from "@/lib/cardrush";
import { findPack } from "@/lib/packs";
import { matchesAllTokens, normalizeText } from "@/lib/normalize";
import type { CardCandidate } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/cards/search?q=...&category=最新弾&civilization=火&minPrice=&maxPrice=&limit=8
 * - パック名なら収録カード一覧
 * - スペース区切りAND（名前・型番・パック名・文明に対して）
 * - 型番っぽいトークンは model_number 検索、英字表記ゆれ（PP-P → PP-「P」）対応
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim();
  const category = sp.get("category") ?? "";
  const civilization = sp.get("civilization") ?? "";
  const minPrice = sp.get("minPrice") ? Number(sp.get("minPrice")) : null;
  const maxPrice = sp.get("maxPrice") ? Number(sp.get("maxPrice")) : null;
  const limit = Math.min(Number(sp.get("limit") ?? 8) || 8, 200);

  if (normalizeText(q).length < 2 && !category) {
    return NextResponse.json({ cards: [], pack: null });
  }

  try {
    let cards: CardCandidate[] = [];
    let packName: string | null = null;

    const pack = findPack(q);
    if (pack) {
      packName = pack.name;
      const lists = await Promise.all(
        pack.codes.map((code) =>
          fetchCardrush({ modelNumber: code, category, limit: 100 }).catch(() => []),
        ),
      );
      cards = lists.flat().map((c) => ({ ...c, packName: c.packName || pack.name }));
    } else {
      const tokens = q.split(/\s+/).filter(Boolean);
      const modelToken = tokens.find(looksLikeModelNumber);
      const nameToken =
        tokens.filter((t) => t !== modelToken).sort((a, b) => b.length - a.length)[0] ?? "";
      if (modelToken) {
        cards = await fetchCardrush({ modelNumber: modelToken, category, limit: 100 });
        if (cards.length === 0) {
          // ハイフン等の表記ゆれ: 英字部分だけで引き直す
          const alpha = modelToken.replace(/[^A-Za-z]/g, "");
          if (alpha.length >= 2) {
            cards = await fetchCardrush({ name: alpha, category, limit: 100 });
          }
        }
      } else if (nameToken) {
        cards = await fetchCardrush({ name: nameToken, category, limit: 100 });
        if (cards.length === 0 && /[A-Za-z]/.test(nameToken)) {
          // PP-P → PP-「P」のような英字表記ゆれ: 英字部分だけで引き直す
          const alpha = nameToken.replace(/[^A-Za-z]/g, "");
          if (alpha.length >= 2 && alpha !== nameToken) {
            cards = await fetchCardrush({ name: alpha, category, limit: 100 });
          }
        }
      } else if (category) {
        cards = await fetchCardrush({ category, limit: 100 });
      }
      // AND絞り込み
      cards = cards.filter((c) =>
        matchesAllTokens([c.name, c.modelNumber, c.packName, c.civilization], q),
      );
    }

    if (civilization) cards = cards.filter((c) => c.civilization === civilization);
    if (minPrice !== null) cards = cards.filter((c) => c.price >= minPrice);
    if (maxPrice !== null) cards = cards.filter((c) => c.price <= maxPrice);

    const seen = new Set<string>();
    cards = cards.filter((c) => {
      if (seen.has(c.sourceId)) return false;
      seen.add(c.sourceId);
      return true;
    });
    cards.sort((a, b) => b.price - a.price);

    return NextResponse.json({ cards: cards.slice(0, limit), total: cards.length, pack: packName });
  } catch (e) {
    return NextResponse.json(
      { cards: [], total: 0, pack: null, error: e instanceof Error ? e.message : "検索に失敗しました" },
      { status: 502 },
    );
  }
}
