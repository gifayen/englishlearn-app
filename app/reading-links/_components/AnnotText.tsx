// app/reading-links/_components/AnnotText.tsx
'use client';

import React from 'react';
import ReactDOM from 'react-dom';
import { annotateText, resolveTags, type SentenceAnno } from '../_logic/annotate';

type VocabItem = {
  word: string;
  translation?: string;
  kk?: string | null;         // 音標
  pos?: string | null;        // 詞性
  etymology?: string | null;  // 字源（暫不顯示）
};

export default function AnnotText({
  text,
  vocab = [],
  onPick,                      // (sentence: SentenceAnno) => void
  onSpeak,                    // 父層傳入的發音函式
}: {
  text: string;
  vocab?: VocabItem[];
  onPick?: (s: SentenceAnno) => void;
  onSpeak?: (t: string) => void;
}) {
  // 句子級標註
  const annos = React.useMemo<SentenceAnno[]>(() => annotateText(text), [text]);

  // === 懸浮字卡狀態（可停留）===
  type HoverCard = { show: boolean; x: number; y: number; item: VocabItem | null };
  const [card, setCard] = React.useState<HoverCard>({ show: false, x: 0, y: 0, item: null });
  const hideTimer = React.useRef<number | null>(null);

  const scheduleHide = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setCard(c => ({ ...c, show: false })), 200);
  };
  const cancelHide = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
  };

  React.useEffect(() => {
    return () => { if (hideTimer.current) window.clearTimeout(hideTimer.current); };
  }, []);

  // client 才能拿到 viewport
  const [viewportW, setViewportW] = React.useState<number>(1024);
  React.useEffect(() => {
    const update = () => setViewportW(window.innerWidth || 1024);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  /** 乾淨化 kk：合併 // -> /、去掉首尾斜線（含空白）；保留原本的中括號樣式 */
  const cleanKK = React.useCallback((raw?: string | null) => {
    if (!raw) return '';
    let s = String(raw).trim();
    s = s.replace(/\/{2,}/g, '/');            // // -> /
    s = s.replace(/^\s*\/\s*|\s*\/\s*$/g, ''); // 去掉字首/字尾斜線
    return s.trim();
  }, []);

  // 建立單字比對的 RegExp（\bword\b）
  const vocabMatchers = React.useMemo(
    () =>
      vocab
        .filter(v => v.word && v.word.trim())
        .map(v => {
          const escaped = v.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return { item: v, re: new RegExp(`\\b${escaped}\\b`, 'gi') };
        }),
    [vocab]
  );

  // === 單句渲染（僅 inline span） ===
  function renderSentence(s: SentenceAnno, sIdx: number) {
    const sText = s.text;

    // 1) 語法 spans（相對於單句）
    const gSpans = (s.spans || []).map(sp => ({
      start: sp.start,
      end: sp.end,
      gramTags: sp.tags ?? [],
      vocab: null as VocabItem | null,
    }));

    // 2) 單字 spans
    const vSpans: { start: number; end: number; gramTags: string[]; vocab: VocabItem }[] = [];
    for (const m of vocabMatchers) {
      let match: RegExpExecArray | null;
      while ((match = m.re.exec(sText)) !== null) {
        const st = match.index;
        const ed = st + match[0].length;
        vSpans.push({ start: st, end: ed, gramTags: [], vocab: m.item });
      }
    }

    // 3) 收集切割點
    const boundaries = new Set<number>([0, sText.length]);
    for (const sp of gSpans) { boundaries.add(sp.start); boundaries.add(sp.end); }
    for (const sp of vSpans) { boundaries.add(sp.start); boundaries.add(sp.end); }
    const points = Array.from(boundaries).sort((a, b) => a - b);

    type Piece = {
      start: number;
      end: number;
      text: string;
      gramTags: string[];
      vocab: VocabItem | null;
    };
    const pieces: Piece[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (a === b) continue;
      const seg = sText.slice(a, b);

      const gCover = gSpans.filter(sp => sp.start < b && sp.end > a).flatMap(sp => sp.gramTags);
      const gramTags = Array.from(new Set(gCover));

      const vCover = vSpans.find(sp => sp.start < b && sp.end > a)?.vocab ?? null;

      pieces.push({ start: a, end: b, text: seg, gramTags, vocab: vCover });
    }

    // 4) 產生唯一 key
    const keyOf = (p: Piece) => `${sIdx}-${p.start}-${p.end}`;

    // 5) 樣式與事件（全部 inline span）
    const nodes = pieces.map(p => {
      const hasGrammar = p.gramTags.length > 0;
      const tagDefs = hasGrammar ? resolveTags(p.gramTags) : [];
      const tooltip = hasGrammar ? tagDefs.map(t => `${t.title} [${t.level}]`).join(' · ') : undefined;

      const style: React.CSSProperties = {
        textDecoration: hasGrammar ? 'underline' : undefined,
        textDecorationStyle: hasGrammar ? 'dotted' : undefined,
        borderBottom: p.vocab ? '2px dotted #64748b' : undefined,
        cursor: hasGrammar ? 'pointer' : p.vocab ? 'help' : 'text',
      };

      const onClick = hasGrammar ? () => onPick?.(s) : undefined;

      const onMouseEnter = (e: React.MouseEvent) => {
        cancelHide();
        if (p.vocab) {
          const rect = (e.target as HTMLElement).getBoundingClientRect();
          setCard({
            show: true,
            x: rect.left,
            y: rect.bottom + 8,
            item: p.vocab,
          });
        }
      };
      const onMouseLeave = () => {
        if (p.vocab) scheduleHide();
      };

      return (
        <span
          key={keyOf(p)}
          title={tooltip}
          style={style}
          onClick={onClick}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
        >
          {p.text}
        </span>
      );
    });

    return (
      <span key={`s-${sIdx}`}>
        {nodes}
        {' '}
      </span>
    );
  }

  // === 懸浮字卡：用 Portal 丟到 document.body，避免落在 <p> 之內 ===
  const hoverCardEl = React.useMemo(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.setAttribute('data-annot-text-card', '1');
    return el;
  }, []);

  React.useEffect(() => {
    if (!hoverCardEl || typeof document === 'undefined') return;
    document.body.appendChild(hoverCardEl);
    return () => {
      try { document.body.removeChild(hoverCardEl); } catch {}
    };
  }, [hoverCardEl]);

  const HoverCardPortal = (card.show && card.item && hoverCardEl)
    ? ReactDOM.createPortal(
        <div
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
          style={{
            position: 'fixed',
            left: Math.max(8, Math.min(card.x, viewportW - 320)),
            top: card.y,
            zIndex: 100,
            width: 300,
            background: '#fff',
            border: '1px solid #e5e7eb',
            borderRadius: 10,
            boxShadow: '0 12px 24px rgba(0,0,0,.12)',
            padding: 12,
          }}
          role="dialog"
          aria-label={`Definition of ${card.item.word}`}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
            <div style={{ fontWeight: 900, fontSize: 16 }}>{card.item.word}</div>

            {!!card.item.pos && (
              <span
                style={{
                  fontSize: 12,
                  padding: '2px 6px',
                  borderRadius: 999,
                  border: '1px solid #e5e7eb',
                  background: '#f9fafb',
                  color: '#374151',
                }}
              >
                {card.item.pos}
              </span>
            )}

            {!!card.item.kk && (
              <span
                style={{
                  color: '#334155',
                  whiteSpace: 'normal',
                  wordBreak: 'break-word',
                  maxWidth: 180,
                  display: 'inline-block',
                }}
              >
                {cleanKK(card.item.kk)}
              </span>
            )}
          </div>

          {!!card.item.translation && (
            <div style={{ marginTop: 6 }}>{card.item.translation}</div>
          )}

          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              onClick={() => {
                try {
                  if (onSpeak) {
                    onSpeak(card.item!.word);
                  } else {
                    const u = new SpeechSynthesisUtterance(card.item!.word);
                    u.lang = 'en-US';
                    window.speechSynthesis.cancel();
                    window.speechSynthesis.speak(u);
                  }
                } catch {}
              }}
              style={{
                border: '1px solid #e5e7eb',
                background: '#fff',
                borderRadius: 8,
                padding: '4px 8px',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              🔊 發音
            </button>
          </div>
        </div>,
        hoverCardEl
      )
    : null;

  return (
    <>
      {/* 逐句輸出（皆為 inline span） */}
      {annos.map((s, idx) => renderSentence(s, idx))}

      {/* 懸浮字卡（Portal 到 body，避開 <p>） */}
      {HoverCardPortal}
    </>
  );
}
