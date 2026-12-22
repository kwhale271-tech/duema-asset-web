import type { CardCandidate } from "./types";
import { packNameForModel } from "./packs";
import { normalizeText } from "./normalize";

const BASE = "https://cardrush.media/duel_masters/buying_prices";
export const CATEGORIES = ["最新弾", "通常弾", "初期系", "高額系", "サプライ", "未開封BOX"] as const;

type FetchOpts = {
  name?: string;
  modelNumber?: string;
  category?: string;
  limit?: number;
  page?: number;
};

function buildUrl(opts: FetchOpts): string {
  const params = new URLSearchParams();
  params.set("displayMode", "リスト");
  params.set("limit", String(opts.limit ?? 100));
  params.set("name", opts.name ?? "");
  params.set("rarity", "");
  params.set("model_number", opts.modelNumber ?? "");
  params.set("amount", "");
  params.set("page", String(opts.page ?? 1));
  params.set("sort[key]", "amount");
  params.set("sort[order]", "desc");
  params.append("associations[]", "ocha_product");
  params.append("to_json_option[except][]", "original_image_source");
  params.append("to_json_option[except][]", "created_at");
  params.append("to_json_option[include][ocha_product][only][]", "id");
  params.append("to_json_option[include][ocha_product][methods][]", "image_source");
  if (opts.category) {
    params.append("display_category[]", opts.category);
  } else {
    for (const c of ["最新弾", "通常弾", "初期系", "高額系"]) {
      params.append("display_category[]", c);
    }
  }
  params.append("is_hot[]", "true");
  params.append("is_hot[]", "false");
  return `${BASE}?${params.toString()}`;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function toCandidate(raw: {
  name: string;
  civilization?: string;
  modelNumber?: string;
  price: number;
  imageUrl?: string | null;
  category?: string;
}): CardCandidate {
  const modelNumber = (raw.modelNumber ?? "").trim();
  return {
    sourceId: `${normalizeText(raw.name)}|${normalizeText(modelNumber)}`,
    name: raw.name.trim(),
    modelNumber,
    civilization: (raw.civilization ?? "").trim(),
    category: raw.category ?? "",
    packName: packNameForModel(modelNumber),
    price: raw.price,
    imageUrl: raw.imageUrl ?? null,
  };
}

/** HTML内に埋め込まれたJSONから候補を取り出す（構造が変わっても拾えるよう緩く走査） */
function parseEmbeddedJson(html: string): CardCandidate[] {
  const out: CardCandidate[] = [];
  const seen = new Set<string>();
  // "name":"...","amount":123 のような断片を広く拾う
  const re = /"name"\s*:\s*"((?:[^"\\]|\\.)*)"[^{}]{0,600}?"amount"\s*:\s*"?([\d,]+)"?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      const name = JSON.parse(`"${m[1]}"`) as string;
      const price = parseInt(m[2].replace(/,/g, ""), 10);
      if (!name || Number.isNaN(price)) continue;
      const window = html.slice(Math.max(0, m.index - 400), m.index + 800);
      const model = window.match(/"model_number"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const civ = window.match(/"(?:civilization|element)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const img = window.match(/"image_source"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const cat = window.match(/"display_category"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const cand = toCandidate({
        name,
        price,
        modelNumber: model ? (JSON.parse(`"${model[1]}"`) as string) : "",
        civilization: civ ? (JSON.parse(`"${civ[1]}"`) as string) : "",
        imageUrl: img ? (JSON.parse(`"${img[1]}"`) as string) : null,
        category: cat ? (JSON.parse(`"${cat[1]}"`) as string) : "",
      });
      if (!seen.has(cand.sourceId)) {
        seen.add(cand.sourceId);
        out.push(cand);
      }
    } catch {
      // 壊れた断片は無視
    }
  }
  return out;
}

/** テーブル行から候補を取り出すフォールバック */
function parseTableRows(html: string): CardCandidate[] {
  const out: CardCandidate[] = [];
  const seen = new Set<string>();
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row: RegExpExecArray | null;
  while ((row = rowRe.exec(html)) !== null) {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) =>
      stripTags(c[1]),
    );
    if (cells.length < 3) continue;
    const priceCell = cells.find((c) => /¥[\d,]+/.test(c));
    if (!priceCell) continue;
    const price = parseInt(priceCell.replace(/[^\d]/g, ""), 10);
    const img = row[1].match(/<img[^>]+src="([^"]+)"/i);
    // 想定列: 画像 / カード名 / 文明 / 型番 / 買取価格（列数はサイト側で変わりうる）
    const texts = cells.filter((c) => c && !/¥[\d,]+/.test(c));
    if (texts.length === 0) continue;
    const name = texts.reduce((a, b) => (b.length > a.length ? b : a), "");
    const civ = texts.find((c) => ["光", "水", "闇", "火", "自然", "多", "無", "超次元"].includes(c)) ?? "";
    const model = texts.find((c) => c !== name && c !== civ && /[A-Za-z0-9]/.test(c)) ?? "";
    const cand = toCandidate({
      name,
      price,
      civilization: civ,
      modelNumber: model,
      imageUrl: img ? img[1] : null,
    });
    if (!seen.has(cand.sourceId)) {
      seen.add(cand.sourceId);
      out.push(cand);
    }
  }
  return out;
}

export async function fetchCardrush(opts: FetchOpts): Promise<CardCandidate[]> {
  const res = await fetch(buildUrl(opts), {
    headers: {
      "user-agent":
        "Mozilla/5.0 (compatible; DuemaAssetWeb/1.0; personal card collection tool)",
      accept: "text/html,application/xhtml+xml",
    },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`カードラッシュへの接続に失敗しました (${res.status})`);
  const html = await res.text();
  const fromJson = parseEmbeddedJson(html);
  const list = fromJson.length > 0 ? fromJson : parseTableRows(html);
  return list.sort((a, b) => b.price - a.price);
}

/** 型番っぽいトークンかどうか（英字と数字/記号を含む） */
export function looksLikeModelNumber(token: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9\-/]*$/.test(token) && /[A-Za-z]/.test(token) && /\d/.test(token);
}
