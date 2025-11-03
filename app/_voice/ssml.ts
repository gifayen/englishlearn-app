// app/_voice/ssml.ts
// 產生「通用」SSML；之後若你要對接特定供應商（Amazon/Google/Azure/ElevenLabs）
// 可在這裡做供應商分支。現在先提供 Generic 版本。

import type { Emotion, VoicePref } from './engine';

export type SSMLBuildOptions = {
  text: string;
  emotion?: Emotion;     // cheerful/serious/...（雲端才會真的吃）
  ratePercent?: number;  // 例如 90 = 0.9x, 110 = 1.1x
  breaks?: Array<{ ms: number; after?: string }>;
  voicePref?: VoicePref; // 未使用，但保留欄位（之後可映射到特定 voice name）
  phonemes?: Record<string, string>; // 可用 IPA/phoneme 指定唸法： { "Tainan": "ˈtaɪˌnæn" }
};

// 非常保守的 escape
function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildSSML(opts: SSMLBuildOptions): string {
  const rate = Math.max(50, Math.min(200, Math.round((opts.ratePercent ?? 100))));
  let content = esc(opts.text);

  // 簡單把 breaks.after 指定的符號後面插 break
  if (opts.breaks?.length) {
    for (const b of opts.breaks) {
      if (b.after) {
        const re = new RegExp(`(${b.after.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')})`, 'g');
        content = content.replace(re, `$1<break time="${Math.max(50, Math.min(2000, b.ms))}ms"/>`);
      }
    }
  }

  // phoneme 指定（用最簡單的 IPA 例子；不同供應商標記有差異，之後可加分支）
  if (opts.phonemes) {
    for (const [word, ipa] of Object.entries(opts.phonemes)) {
      const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`, 'g');
      content = content.replace(re, `<phoneme alphabet="ipa" ph="${ipa}">${esc(word)}</phoneme>`);
    }
  }

  // emotion 先以通用 prosody + 細微強調代替（真實情緒要看供應商擴充）
  const pre =
    opts.emotion && opts.emotion !== 'neutral'
      ? `<emphasis level="${opts.emotion === 'cheerful' ? 'moderate' : 'reduced'}">`
      : '';
  const post = pre ? `</emphasis>` : '';

  const ssml = `<speak>
  <prosody rate="${rate}%">
    ${pre}${content}${post}
  </prosody>
</speak>`;

  return ssml;
}
