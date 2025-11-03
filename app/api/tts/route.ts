// app/api/tts/route.ts
import { NextRequest, NextResponse } from 'next/server';

// 先強制動態，避免被快取
export const dynamic = 'force-dynamic';

/**
 * 最小可用版本：
 * - 目前沒有串任何外部 TTS，直接回 501 告知「尚未設定」。
 * - 前端 speakWithCloud 會捕捉失敗並自動 fallback 到瀏覽器內建語音。
 *
 * 未來你要接供應商（Azure/Google/AWS/ElevenLabs 等），就在這裡處理：
 *  1) 解析 body（text/rate/voicePref/emotion）
 *  2) 呼叫供應商 API 產生音訊 Buffer
 *  3) 回傳 audio/mpeg（或其他 audio/*）
 */
export async function POST(req: NextRequest) {
  try {
    const _payload = await req.json().catch(() => ({}));
    // 這裡可檢查 ENV 是否齊備，若齊備就走真實供應商；否則 501
    // 例如：
    // if (process.env.AZURE_TTS_KEY && process.env.AZURE_TTS_REGION) { ... 真正產音 ... }

    return NextResponse.json(
      { error: 'TTS provider not configured. Frontend will fallback to builtin speech.' },
      { status: 501 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: 'Bad request' },
      { status: 400 }
    );
  }
}
