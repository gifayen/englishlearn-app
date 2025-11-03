// app/_hooks/useSpeaker.ts  （<— 用你現有的檔名與路徑覆蓋）
// 對外 API 不變： { rate, setRate, voicePref, setVoicePref, speak, stop }

import * as React from 'react';

// 依你的專案實際路徑調整這兩行相對路徑（若 useSpeaker 與 _voice 同在 app/ 下，通常是 ../_voice/*）
import { speakWithBuiltin, speakWithCloud, type VoicePref } from '../_voice/engine';
import { buildSSML } from '../_voice/ssml';

export type SpeakerState = {
  rate: number; // 0.6 ~ 1.4 建議
  voicePref: VoicePref;
};

export function useSpeaker(initial?: Partial<SpeakerState>) {
  const [rate, setRate] = React.useState<number>(initial?.rate ?? 1.0);
  const [voicePref, setVoicePref] = React.useState<VoicePref>(initial?.voicePref ?? {
    gender: 'neutral',
    locale: 'en-US',
  });

  // 目前播放控制器（可能是內建，也可能是雲端 audio）
  const stopperRef = React.useRef<{ stop: () => void } | null>(null);

  const stop = React.useCallback(() => {
    try { stopperRef.current?.stop(); } catch {}
    stopperRef.current = null;
  }, []);

  // 簡單決策：先嘗試雲端（若 /api/tts 不存在或失敗，就 fallback 到內建）
  // 你也可以在參數加一個 options 來強制 builtin/cloud；為了維持 API 相容，這裡先不公開。
  const speak = React.useCallback(async (text: string, emotion?: 'neutral' | 'cheerful' | 'serious') => {
    stop();

    // 這裡示範：把 text 轉成 SSML（未來你可以把 SSML 傳給雲端 TTS）
    // 現階段 /api/tts 可能還沒做，所以傳純文字就好；保留 SSML 結構給未來使用。
    const _ssml = buildSSML({
      text,
      emotion: emotion ?? 'neutral',
      ratePercent: Math.round(rate * 100),
      breaks: [{ ms: 250, after: ',' }, { ms: 400, after: ';' }],
      voicePref,
    });

    try {
      // 嘗試雲端
      const ctl = await speakWithCloud(text, { rate, voicePref, emotion });
      stopperRef.current = ctl;
    } catch {
      // Fallback 內建
      const ctl = speakWithBuiltin(text, { rate, voicePref });
      stopperRef.current = ctl;
    }
  }, [rate, voicePref, stop]);

  // 元件卸載時確保停止播放
  React.useEffect(() => stop, [stop]);

  return {
    rate,
    setRate,
    voicePref,
    setVoicePref,
    speak,
    stop,
  };
}
