// app/auth/callback/route.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";

/**
 * OAuth Provider 會以 GET /auth/callback?code=...&next=... 回來
 * 這裡把 code 交換成 session（寫入 cookie），然後 302 導回 next（預設 /reading-links）
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/reading-links";

  if (code) {
    const supabase = createRouteHandlerClient({ cookies });
    // 交換 code -> session，會自動把 session 寫進 cookie
    await supabase.auth.exchangeCodeForSession(code);
  }

  // 一律導回目標頁
  return NextResponse.redirect(new URL(next, req.url));
}

/**
 * 極少數情況 provider 可能 POST 回來；為了保險起見，轉用 GET 邏輯處理
 * （如果你確定永遠不會 POST，可以刪掉這段）
 */
export async function POST(req: NextRequest) {
  return GET(req);
}

// 避免被靜態化
export const dynamic = "force-dynamic";
