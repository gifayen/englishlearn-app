'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeaker() {
  const [rate, setRate] = useState(1);
  const [voicePref, setVoicePref] = useState('auto'); // 'auto' | 'female' | 'male'
  const synthRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      synthRef.current = window.speechSynthesis;
      try {
        window.speechSynthesis.getVoices();
      } catch {}
    }
  }, []);

  const pickVoice = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const voices =
      (window.speechSynthesis &&
        window.speechSynthesis.getVoices &&
        window.speechSynthesis.getVoices()) || [];
    if (!voices.length) return null;

    if (voicePref === 'female') {
      const v = voices.find(v => /female|woman|女/i.test(v.name + ' ' + v.lang));
      if (v) return v;
    }
    if (voicePref === 'male') {
      const v = voices.find(v => /male|man|男/i.test(v.name + ' ' + v.lang));
      if (v) return v;
    }
    return voices.find(v => /^en[-_]/i.test(v.lang)) || voices[0];
  }, [voicePref]);

  const speak = useCallback(
    (text) => {
      if (!text || typeof window === 'undefined') return;
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.rate = rate || 1;
        const v = pickVoice();
        if (v) utt.voice = v;
        window.speechSynthesis.speak(utt);
      } catch {}
    },
    [rate, pickVoice]
  );

  const stop = useCallback(() => {
    try {
      synthRef.current && synthRef.current.cancel();
    } catch {}
  }, []);

  return { rate, setRate, voicePref, setVoicePref, speak, stop };
}
