import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase-server";
import { refreshUserPrices } from "@/lib/refresh-prices";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** ログイン中ユーザーの手動価格更新 */
export async function POST() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const result = await refreshUserPrices(supabase, user.id);
  return NextResponse.json(result);
}
