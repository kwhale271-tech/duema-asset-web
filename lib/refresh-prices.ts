import { fetchCardrush } from "./cardrush";
import { normalizeText } from "./normalize";
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = {
  id: string;
  user_id: string;
  source_id: string;
  card_name: string;
  model_number: string | null;
  quantity: number;
  current_price: number;
};

/** 1ユーザー分の所持・購入予定の価格を引き直し、資産スナップショットを残す */
export async function refreshUserPrices(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ updated: number; failed: number; totalValue: number }> {
  const [{ data: holdings }, { data: planned }] = await Promise.all([
    supabase.from("holdings").select("*").eq("user_id", userId),
    supabase.from("planned_purchases").select("*").eq("user_id", userId),
  ]);
  const holdingRows = (holdings ?? []) as Row[];
  const plannedRows = (planned ?? []) as Row[];

  let updated = 0;
  let failed = 0;

  const lookup = async (row: Row): Promise<number | null> => {
    try {
      const query = row.model_number
        ? { modelNumber: row.model_number.split("/")[0], limit: 100 }
        : { name: row.card_name, limit: 100 };
      const cards = await fetchCardrush(query);
      const exact =
        cards.find((c) => c.sourceId === row.source_id) ??
        cards.find(
          (c) =>
            normalizeText(c.name) === normalizeText(row.card_name) &&
            normalizeText(c.modelNumber) === normalizeText(row.model_number ?? ""),
        );
      return exact ? exact.price : null;
    } catch {
      return null;
    }
  };

  for (const row of holdingRows) {
    const price = await lookup(row);
    if (price === null) {
      failed++;
      continue;
    }
    if (price !== row.current_price) {
      await supabase
        .from("holdings")
        .update({ current_price: price, updated_at: new Date().toISOString() })
        .eq("id", row.id);
      row.current_price = price;
    }
    await supabase.from("price_history").insert({
      user_id: userId,
      source_id: row.source_id,
      price,
    });
    updated++;
  }

  for (const row of plannedRows) {
    const price = await lookup(row);
    if (price === null) {
      failed++;
      continue;
    }
    if (price !== row.current_price) {
      await supabase
        .from("planned_purchases")
        .update({ current_price: price, updated_at: new Date().toISOString() })
        .eq("id", row.id);
    }
    updated++;
  }

  const totalValue = holdingRows.reduce((sum, r) => sum + r.current_price * r.quantity, 0);
  await supabase.from("portfolio_snapshots").insert({ user_id: userId, total_value: totalValue });
  return { updated, failed, totalValue };
}
