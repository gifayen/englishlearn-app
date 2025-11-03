// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';

function normalizePath(p: string) {
  const low = p.toLowerCase();
  if (low === '/') return '/';
  return low.endsWith('/') ? low.slice(0, -1) : low;
}

// ✅ 公開 API 白名單（SSR/CSR 皆可取用）
function isPublicApi(pathname: string, method: string) {
  if (pathname.startsWith('/api/public/')) return true;
  if (pathname === '/api/testimonials' && method === 'GET') return true;
  if (pathname.startsWith('/api/testimonials/') && method === 'GET') return true;
  if (pathname === '/api/healthz') return true;
  if (pathname === '/api/auth/callback') return true;

  // ✅ 教材 JSON：前端頁面需要能直接取用（不進 middleware）
  if (pathname.startsWith('/api/texts/')) return true;

  return false;
}

export async function middleware(req: NextRequest) {
  const url = new URL(req.url);
  const pathname = normalizePath(url.pathname);

  // ✅ 放行公開 API（含 CORS 預檢）
  if (req.method === 'OPTIONS' || isPublicApi(pathname, req.method)) {
    return NextResponse.next();
  }

  // ✅ 放行公開頁面
  const publicRoutes = new Set<string>([
    '/',
    '/login',
    '/register',
    '/pricing',
    '/forgot-password',
    '/reset-password',
    '/gpt-demo',
    '/feedback',
    '/auth/callback',     // 舊路徑相容
    '/api/auth/callback', // API 版本
  ]);
  if (publicRoutes.has(pathname)) {
    return NextResponse.next();
  }

  // 其餘需要登入
  const res = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res });
  const { data: { session } } = await supabase.auth.getSession();

  // 已登入卻造訪登入/註冊/重設頁 → 導回 next 或預設頁
  const authPages = new Set<string>(['/login', '/register', '/forgot-password', '/reset-password']);
  if (session && authPages.has(pathname)) {
    const rawNext = url.searchParams.get('next') || '/essay-checker';
    const safeNext = rawNext.startsWith('/') ? rawNext : '/essay-checker';
    return NextResponse.redirect(new URL(safeNext, url.origin));
  }

  // 未登入 → 轉向登入頁
  if (!session) {
    const redirectUrl = new URL('/login', url.origin);
    redirectUrl.searchParams.set('next', url.pathname + url.search);
    return NextResponse.redirect(redirectUrl);
  }

  // 已登入 → 放行（攜帶已更新 Cookies）
  return res;
}

// ✅ matcher：排除靜態資產與 /api/texts/*（直接略過 middleware）
export const config = {
  matcher: [
    '/((?!api/texts/|_next/|.*\\.(?:ico|png|jpg|jpeg|svg|gif|webp|css|js|map)$).*)',
  ],
};
