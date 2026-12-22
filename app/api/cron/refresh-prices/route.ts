import { NextRequest, NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase-server";
import { refreshUserPrices } from "@/lib/refresh-prices";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Vercel Cron: 毎日 全ユーザーの価格を更新（vercel.json 参照） */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (secret && auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 501 });
  }
  const supabase = createServiceSupabase();
  const { data: rows } = await supabase.from("holdings").select("user_id");
  const userIds = [...new Set((rows ?? []).map((r) => r.user_id as string))];
  const results: Record<string, unknown> = {};
  for (const userId of userIds) {
    results[userId] = await refreshUserPrices(supabase, userId);
  }
  return NextResponse.json({ users: userIds.length, results });
}
