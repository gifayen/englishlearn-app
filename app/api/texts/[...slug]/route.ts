// app/api/texts/[...slug]/route.ts
import { NextResponse, NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import path from 'path';
import { promises as fs } from 'fs';

// 可選：如果你要用 Supabase 取使用者身分，這樣寫（否則整段可刪）
/*
import { createServerClient } from '@supabase/ssr';
*/

export async function GET(req: NextRequest, ctx: { params: { slug: string[] } }) {
  try {
    // ✅ Next.js 15：params 需要 await
    const { slug } = await ctx.params;

    if (!Array.isArray(slug) || slug.length !== 4) {
      return NextResponse.json({ error: 'invalid slug' }, { status: 400 });
    }
    const [level, grade, sem, unit] = slug;

    // ✅ Next.js 15：cookies 需要 await
    const cookieStore = await cookies();
    const _auth = cookieStore.get('sb-clmvhbacdzfbstwxingw-auth-token')?.value ?? null;

    // 若需要驗證身分再開啟（否則可移除）
    /*
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: () => cookieStore,
      }
    );
    const { data: { user } } = await supabase.auth.getUser();
    */

    // 讀取你的教材 JSON（依你專案實際路徑調整）
    const filePath = path.join(process.cwd(), 'data', 'texts', level, grade, sem, unit, 'unit.json');
    const raw = await fs.readFile(filePath, 'utf8');
    const json = JSON.parse(raw);

    return NextResponse.json(json, { status: 200 });
  } catch (err: any) {
    console.error('[GET /api/texts/[...slug]]', err);
    return NextResponse.json({ error: 'server error', message: String(err?.message ?? err) }, { status: 500 });
  }
}
