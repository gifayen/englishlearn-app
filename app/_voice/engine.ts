// app/_voice/engine.ts
// 統一的語音引擎介面：內建 TTS（Web Speech API）與雲端 TTS（可選）
// 不依賴任何外部套件；與既有 useSpeaker.ts 完全相容

export type Emotion =
  | 'neutral' | 'cheerful' | 'serious' | 'sad' | 'angry' | 'whisper';

export type VoicePref = {
  gender?: 'male' | 'female' | 'neutral';
  locale?: string;   // e.g. 'en-US', 'en-GB'
  name?: string;     // 指定特定 voice.name（若可用）
};

export type SpeakOptions = {
  rate?: number;     // 0.5 ~ 1.5（我們會夾在 0.5~1.8 之間再做映射）
  pitch?: number;    // 0.5 ~ 1.5
  volume?: number;   // 0 ~ 1
  voicePref?: VoicePref;
  emotion?: Emotion; // 雲端 TTS 才會用到；內建 TTS 忽略
};

function clamp(n: number, a: number, b: number) {
  return Math.min(b, Math.max(a, n));
}

/** 嘗試挑一個最符合偏好的內建 voice（與你之前版本一致，保持同步 API） */
export function bestAvailableBuiltinVoice(pref?: VoicePref): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return undefined;

  const norm = (s?: string) => (s || '').toLowerCase();

  // 1) name 完全匹配優先
  if (pref?.name) {
    const v = voices.find(v => norm(v.name) === norm(pref.name));
    if (v) return v;
  }

  // 2) 以 locale 篩
  const byLocale = pref?.locale ? voices.filter(v => norm(v.lang).startsWith(norm(pref.locale))) : voices.slice();

  // 3) 粗略性別偏好（最佳努力）
  const gender = norm(pref?.gender);
  const prefer = byLocale.find(v => {
    const name = norm(v.name);
    if (gender === 'female') return /(female|zira|jessa|aria|samantha|victoria)/i.test(name);
    if (gender === 'male')   return /(male|guy|benjamin|daniel|alex|george|arthur)/i.test(name);
    return false;
  });
  if (prefer) return prefer;

  // 4) 退回第一個
  return (byLocale[0] || voices[0]) || undefined;
}

/** 內建 TTS：Web Speech API */
export function speakWithBuiltin(text: string, opts: SpeakOptions = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    console.warn('[voice] Web Speech API not available; no-op.');
    return { stop: () => void 0 };
  }

  const u = new SpeechSynthesisUtterance(text);
  u.rate = clamp(opts.rate ?? 1, 0.5, 1.8);
  u.pitch = clamp(opts.pitch ?? 1, 0.5, 1.5);
  u.volume = clamp(opts.volume ?? 1, 0, 1);

  const voice = bestAvailableBuiltinVoice(opts.voicePref);
  if (voice) u.voice = voice;

  // 先停止任何現正播放，避免堆疊
  try { window.speechSynthesis.cancel(); } catch {}

  window.speechSynthesis.speak(u);

  return {
    stop: () => {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  };
}

/** 雲端 TTS（具防呆）：未啟用或未實作時會丟錯 → 交由 useSpeaker fallback 內建朗讀 */
export async function speakWithCloud(text: string, opts: SpeakOptions = {}) {
  // 🔐 以環境變數控制是否啟用雲端 TTS（預設關閉）
  const CLOUD_TTS_ENABLED = process.env.NEXT_PUBLIC_TTS_ENABLED === 'true';
  if (!CLOUD_TTS_ENABLED) {
    // 丟錯讓呼叫端（useSpeaker）走 fallback
    throw new Error('tts-disabled');
  }

  const payload = {
    text,
    emotion: opts.emotion ?? 'neutral',
    voicePref: opts.voicePref ?? {},
    rate: clamp(opts.rate ?? 1, 0.5, 1.5),
  };

  let res: Response;
  try {
    res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, audio/*' },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    // 網路層錯誤 → 交給 fallback
    throw new Error('tts-network-failed');
  }

  // 後端未實作 / 錯誤狀態 → 一律交給 fallback
  if (!res.ok) {
    // 常見：501 Not Implemented / 404 / 5xx
    throw new Error(`tts-http-${res.status}`);
  }

  // 支援兩種回傳格式：
  // 1) Content-Type: audio/*  → 直接播放 blob
  // 2) JSON { url }           → 以音訊網址播放
  const ctype = res.headers.get('Content-Type') || '';

  // 播放控制器（與既有 useSpeaker 相容：需回傳 { stop() }）
  let audio: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;

  if (ctype.startsWith('audio/')) {
    const blob = await res.blob();
    if (!blob || blob.size === 0) throw new Error('tts-empty-audio');

    objectUrl = URL.createObjectURL(blob);
    audio = new Audio(objectUrl);
    await audio.play();

  } else {
    // 嘗試 JSON 格式
    let data: any = null;
    try { data = await res.json(); } catch { /* ignore */ }
    const url: string | undefined = data?.url;
    if (!url) throw new Error('tts-invalid-response');
    audio = new Audio(url);
    await audio.play();
  }

  return {
    stop: () => {
      try {
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
        }
      } finally {
        if (objectUrl) {
          try { URL.revokeObjectURL(objectUrl); } catch {}
        }
      }
    }
  };
}
