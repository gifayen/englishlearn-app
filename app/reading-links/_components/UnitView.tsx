// app/reading-links/_components/UnitView.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import RecordComparePanel from './selfcheck/RecordComparePanel';
import { useSpeaker } from '@/app/_hooks/useSpeaker';
import type { SentenceAnno } from '../_logic/annotate';
import { annotateText } from '../_logic/annotate';
import { buildQuizzes } from '../_logic/quizFromAnnotations'; // ← 你的路徑若是 ../_logic/quizFromAnnotations 就改回去
import AnnotText from './AnnotText';
import RightDrawer from './RightDrawer';

// ★ 改成使用 grammarRules.ts 既有 API
import {
  detectGrammarPointsFromUnit,
  deriveLearningGoalsFromUnit,
  type RuleMatch,
  type LearningGoal,
  type UnitData as GrammarUnitData,
} from '@/app/reading-links/_logic/grammarRules';

// --- Safe fallback to avoid runtime error when HoverCard file is missing ---
type HoverCardProps = {
  data: any;
  rate: number;
  lock: boolean;
  setLock: (v: boolean) => void;
  onSafeHide: () => void;
  speak: (t: string) => void;
};
/** Fallback HoverCard：不渲染任何東西（保持你目前 data=null 的行為）。 */
function HoverCard(_props: HoverCardProps) {
  return null;
}
// --------------------------------------------------------------------------

/* ========== 基礎型別 ========== */
type ExampleItem = { en: string; zh?: string };
type VocabItem = { word: string; translation?: string; pos?: string; kk?: string; examples?: ExampleItem[] };
type WordbookItem = { word: string; translation?: string; pos?: string; kk?: string };
type DialogueLine = { speaker: string; en: string; zh?: string };
type Dialogues = Record<string, DialogueLine[]>;
type UnitData = {
  title?: string;
  text?: { en?: string; zh?: string; vocabulary?: VocabItem[] };
  reading?: { en?: string; zh?: string; vocabulary?: VocabItem[] };
  exercise?: { en?: string };
  dialogues?: Dialogues;
  images?: { dialogue?: string[]; text?: string[]; reading?: string[] };
  vocabulary?: VocabItem[];
  ext1?: UnitData;
  ext2?: UnitData;
  rulesApplied?: any[];
  highlights?: any[];
  grammarTags?: string[];
  grammar?: string[];
  objectives?: string[];
  meta?: any;
};

/* ========== 小工具 ========== */
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const splitSentences = (text: string) =>
  !text
    ? []
    : text
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])|[\n\r]+/g)
        .map((s) => s.trim())
        .filter(Boolean);

/* ========== Capsule 樣式（單一來源） ========== */
type CapsuleTheme = {
  base: string;
  text: string;
  border: string;
  hoverBg: string;
  hoverText: string;
  hoverBorder: string;
  activeBg: string;
  activeBorder: string;
};
const CAPSULE_THEMES: Record<
  | 'unitTab'
  | 'highlight'
  | 'anchorDialogues'
  | 'anchorText'
  | 'anchorReading'
  | 'anchorVocab'
  | 'anchorProgress'
  | 'anchorSelfcheck'
  | 'sectionDlg'
  | 'sectionTxt'
  | 'sectionRead'
  | 'sectionVocab',
  CapsuleTheme
> = {
  unitTab: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#eef2ff', hoverText: '#1e3a8a', hoverBorder: '#c7d2fe', activeBg: '#e0e7ff', activeBorder: '#a5b4fc' },
  highlight: { base: '#eef2ff', text: '#1e3a8a', border: '#c7d2fe', hoverBg: '#e0e7ff', hoverText: '#1e3a8a', hoverBorder: '#a5b4fc', activeBg: '#dbeafe', activeBorder: '#93c5fd' },
  anchorDialogues: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#eef2ff', hoverText: '#1e3a8a', hoverBorder: '#c7d2fe', activeBg: '#e0e7ff', activeBorder: '#a5b4fc' },
  anchorText: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#f0fdf4', hoverText: '#166534', hoverBorder: '#bbf7d0', activeBg: '#dcfce7', activeBorder: '#86efac' },
  anchorReading: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#fefce8', hoverText: '#854d0e', hoverBorder: '#fde68a', activeBg: '#fef3c7', activeBorder: '#fcd34d' },
  anchorVocab: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#fff1f2', hoverText: '#9f1239', hoverBorder: '#fecdd3', activeBg: '#ffe4e6', activeBorder: '#fda4af' },
  anchorProgress: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#ecfeff', hoverText: '#155e75', hoverBorder: '#a5f3fc', activeBg: '#cffafe', activeBorder: '#67e8f9' },
  anchorSelfcheck: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#fff7ed', hoverText: '#9a3412', hoverBorder: '#fed7aa', activeBg: '#ffedd5', activeBorder: '#fdba74' },
  sectionDlg: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#eef2ff', hoverText: '#1e3a8a', hoverBorder: '#c7d2fe', activeBg: '#e0e7ff', activeBorder: '#a5b4fc' },
  sectionTxt: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#f0fdf4', hoverText: '#166534', hoverBorder: '#bbf7d0', activeBg: '#dcfce7', activeBorder: '#86efac' },
  sectionRead: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#fefce8', hoverText: '#854d0e', hoverBorder: '#fde68a', activeBg: '#fef3c7', activeBorder: '#fcd34d' },
  sectionVocab: { base: '#fff', text: '#0f172a', border: '#e5e7eb', hoverBg: '#fff1f2', hoverText: '#9f1239', hoverBorder: '#fecdd3', activeBg: '#ffe4e6', activeBorder: '#fda4af' },
};
function CapsuleBtn({
  as = 'button',
  themeKey,
  active = false,
  href,
  onClick,
  children,
  title,
}: {
  as?: 'button' | 'a' | 'span';
  themeKey: keyof typeof CAPSULE_THEMES;
  active?: boolean;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  children: React.ReactNode;
  title?: string;
}) {
  const t = CAPSULE_THEMES[themeKey];
  const [hovered, setHovered] = useState(false);
  const base: React.CSSProperties = {
    textDecoration: 'none',
    color: active ? t.hoverText : t.text,
    border: `1px solid ${active ? t.activeBorder : t.border}`,
    background: active ? t.activeBg : t.base,
    borderRadius: 999,
    padding: '6px 12px',
    fontSize: 13,
    transition: 'all .15s',
    display: 'inline-flex',
    alignItems: 'center',
    height: 32,
    lineHeight: '32px',
  };
  const style: React.CSSProperties =
    hovered && !active
      ? { ...base, color: t.hoverText, background: t.hoverBg, border: `1px solid ${t.hoverBorder}` }
      : base;
  if (as === 'a')
    return (
      <a
        href={href}
        onClick={onClick}
        style={style}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        title={title}
      >
        {children}
      </a>
    );
  if (as === 'span')
    return (
      <span
        style={style}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        title={title}
      >
        {children}
      </span>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      style={style}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={title}
    >
      {children}
    </button>
  );
}

/* ========== Present-only Highlight：只掃 Dialogue/Text/Reading（逐區各自偵測再彙總） ========== */
type SectionKey = 'Dialogue' | 'Text' | 'Reading';
type HighlightItem = {
  ruleId: string;
  label: string;
  category: string;
  stage: 'JH' | 'SH';
  total: number;
  bySection: Record<SectionKey, { count: number; examples: string[] }>;
};

const snippet = (src: string, start: number, end: number, pad = 40) => {
  const s = Math.max(0, start - pad),
    e = Math.min(src.length, end + pad);
  const l = s > 0 ? '…' : '',
    r = e < src.length ? '…' : '';
  return l + src.slice(s, e).replace(/\s+/g, ' ').trim() + r;
};

const getDialogueText = (data: any) => {
  try {
    if (data?.dialogues && typeof data.dialogues === 'object') {
      const parts: string[] = [];
      for (const [, lines] of Object.entries<any>(data.dialogues)) for (const ln of lines as any[]) parts.push(ln?.en ?? '');
      const s = parts.filter(Boolean).join('\n');
      if (s.trim()) return s;
    }
    return typeof (data?.dialogue?.en ?? data?.dialog?.en ?? data?.conversation?.en) === 'string'
      ? data?.dialogue?.en ?? data?.dialog?.en ?? data?.conversation?.en
      : '';
  } catch {
    return '';
  }
};
const getTextText = (data: any) => {
  try {
    const cands = [data?.text?.en, data?.passage?.en, data?.content?.en, data?.article?.en, data?.en].filter(
      (x) => typeof x === 'string'
    ) as string[];
    return cands[0] || '';
  } catch {
    return '';
  }
};
const getReadingText = (data: any) => {
  try {
    if (typeof data?.reading?.en === 'string') return data.reading.en;
    const parts: string[] = [];
    if (typeof data?.readingA?.en === 'string') parts.push(data.readingA.en);
    if (typeof data?.readingB?.en === 'string') parts.push(data.readingB.en);
    if (typeof data?.extraReading?.en === 'string') parts.push(data.extraReading.en);
    if (Array.isArray(data?.readings)) for (const r of data.readings) if (typeof r?.en === 'string') parts.push(r.en);
    return parts.filter(Boolean).join('\n');
  } catch {
    return '';
  }
};

/** 逐區各自呼叫 detectGrammarPointsFromUnit（用區內純英文文本），再彙總 */
function buildPresentOnlyHighlight(data: any): HighlightItem[] {
  const sections: Record<SectionKey, string> = {
    Dialogue: getDialogueText(data),
    Text: getTextText(data),
    Reading: getReadingText(data),
  };

  const agg = new Map<
    string,
    { ruleId: string; label: string; category: string; stage: 'JH' | 'SH'; total: number; bySection: HighlightItem['bySection'] }
  >();

  (Object.keys(sections) as SectionKey[]).forEach((sec) => {
    const text = sections[sec];
    if (!text) return;

    // 用單一區塊的純文字跑偵測，確保 start/end 在該區內有效
    const det = detectGrammarPointsFromUnit(text);
    (det.matches as RuleMatch[]).forEach((m) => {
      const cur =
        agg.get(m.ruleId) ??
        {
          ruleId: m.ruleId,
          label: m.label,
          category: m.category,
          stage: m.stage,
          total: 0,
          bySection: { Dialogue: { count: 0, examples: [] }, Text: { count: 0, examples: [] }, Reading: { count: 0, examples: [] } },
        };
      cur.total += 1;

      // 每區最多收 2 個片段
      if (cur.bySection[sec].examples.length < 2 && m.start >= 0 && m.end > m.start) {
        cur.bySection[sec].examples.push(snippet(text, m.start, m.end));
      }
      cur.bySection[sec].count += 1;

      agg.set(m.ruleId, cur);
    });
  });

  return Array.from(agg.values()).sort(
    (a, b) => b.total - a.total || a.category.localeCompare(b.category) || a.label.localeCompare(b.label)
  );
}

/** 學習目標：對「三區文本」做一份合併後的偵測再挑 Top N（只供彙整數量排序用） */
function deriveGoalsPresentOnly(unit: GrammarUnitData, topN = 10): LearningGoal[] {
  const merged: any = {
    text: { en: getTextText(unit) },
    reading: { en: getReadingText(unit) },
    dialogues: (() => {
      const t = getDialogueText(unit);
      if (!t) return undefined;
      // 塞回簡化結構，讓 detect/derive 能遍歷到
      return { section_1: t.split('\n').map((line) => ({ speaker: 'A', en: line })) };
    })(),
  };
  return deriveLearningGoalsFromUnit(merged, topN);
}

/* ========== 合併 Highlight Modal（保留 UI；資料改為 present-only） ========== */
function CombinedUnitHighlight({ open, onClose, unit }: { open: boolean; onClose: () => void; unit: UnitData }) {
  const [showJH, setShowJH] = useState(true),
    [showSH, setShowSH] = useState(true);

  const goals = useMemo<LearningGoal[]>(() => deriveGoalsPresentOnly(unit as unknown as GrammarUnitData, 10), [unit]);
  const items = useMemo(() => buildPresentOnlyHighlight(unit), [unit]);

  const stageFiltered = useMemo(() => {
    const allow = new Set<string>([showJH ? 'JH' : '', showSH ? 'SH' : ''].filter(Boolean));
    return allow.size ? goals.filter((g) => allow.has(g.stage)) : goals;
  }, [goals, showJH, showSH]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unit Highlight (present-only)"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(17,24,39,.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(980px,96vw)',
          maxHeight: '86vh',
          overflow: 'auto',
          background: '#fff',
          borderRadius: 14,
          border: '1px solid #e5e7eb',
          boxShadow: '0 20px 40px rgba(0,0,0,.18)',
        }}
      >
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 1,
            background: 'linear-gradient(180deg,#fff,#fafafa)',
            borderBottom: '1px solid #e5e7eb',
            padding: 12,
            borderTopLeftRadius: 14,
            borderTopRightRadius: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' as const }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>Unit Highlight（僅主體教材：Dialogue / Text / Reading）</h2>
            <button
              type="button"
              onClick={onClose}
              style={{ marginLeft: 'auto', border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' as const }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ fontSize: 12, color: '#374151' }}>Stage：</b>
              <label style={{ fontSize: 12 }}>
                <input type="checkbox" checked={showJH} onChange={(e) => setShowJH(e.currentTarget.checked)} /> JH
              </label>
              <label style={{ fontSize: 12 }}>
                <input type="checkbox" checked={showSH} onChange={(e) => setShowSH(e.currentTarget.checked)} /> SH
              </label>
            </div>
          </div>
        </div>

        <div style={{ padding: 16 }}>
          <section style={{ marginTop: 4 }}>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>學習目標（彙整）</div>
            {stageFiltered.length === 0 ? (
              <div style={{ color: '#6b7280' }}>（未偵測到明顯學習目標）</div>
            ) : (
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {stageFiltered.map((g) => (
                  <li key={g.ruleId} style={{ marginBottom: 4 }}>
                    <b>{g.label}</b>　<span style={{ color: '#6b7280' }}>[{g.stage}/{g.category}]</span>　×{g.count}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>語法重點（按規則彙總，附本單元例句片段）</div>
            {items.length === 0 ? (
              <div style={{ color: '#6b7280' }}>（目前沒有命中）</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {items.map((it) => (
                  <div key={it.ruleId} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 10 }}>
                    <div style={{ fontWeight: 800 }}>
                      {it.label} <span style={{ fontSize: 12, color: '#6b7280' }}>[{it.stage}/{it.category}]</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>出現次數：{it.total}</div>
                    {(['Dialogue', 'Text', 'Reading'] as SectionKey[]).map((sec) => {
                      const s = it.bySection[sec];
                      if (!s || (!s.count && s.examples.length === 0)) return null;
                      return (
                        <div key={sec} style={{ marginTop: 6 }}>
                          <div style={{ fontWeight: 700, marginBottom: 4 }}>{sec}</div>
                          {!!s.examples.length && (
                            <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                              {s.examples.map((ex, i) => (
                                <li key={i} style={{ marginBottom: 2 }}>
                                  {ex}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12, color: '#6b7280' }}>
              ※ 偵測來源限定：本單元的 Dialogue / Text / Reading 英文原文；<b>不包含</b> vocabulary 例句、圖片說明等。
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ========== Section Header ========== */
function SectionHeader({
  id,
  title,
  rightLinks,
  zhChecked,
  onToggleZh,
  onSpeakAll,
  stop,
  extraActions,
}: {
  id: string;
  title: string;
  rightLinks: { targetId: string; label: string }[];
  zhChecked?: boolean;
  onToggleZh?: (v: boolean) => void;
  onSpeakAll?: () => void;
  stop?: () => void;
  extraActions?: React.ReactNode;
}) {
  const themeFor = (label: string): keyof typeof CAPSULE_THEMES => {
    const L = label.toLowerCase();
    if (L.includes('dialog')) return 'sectionDlg';
    if (L.includes('text')) return 'sectionTxt';
    if (L.includes('reading')) return 'sectionRead';
    return 'sectionVocab';
  };
  return (
    <div
      id={id}
      style={{
        position: 'sticky',
        top: 56 + 8,
        zIndex: 10,
        background: 'linear-gradient(180deg,#fff,#fafafa)',
        borderBottom: '1px solid #e5e7eb',
        margin: '-12px -12px 12px',
        padding: '8px 12px',
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
      }}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <h2 style={{ fontSize: 24, fontWeight: 900, margin: 0 }}>{title}</h2>
        <span style={{ display: 'flex', gap: 6 }}>
          {rightLinks.map((lnk) => (
            <CapsuleBtn
              key={lnk.targetId}
              as="a"
              themeKey={themeFor(lnk.label)}
              href={`#${lnk.targetId}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(lnk.targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              {lnk.label}
            </CapsuleBtn>
          ))}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {extraActions}
          {typeof zhChecked === 'boolean' && onToggleZh && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6b7280' }}>
              中文 <input type="checkbox" checked={zhChecked} onChange={(e) => onToggleZh(e.currentTarget.checked)} />
            </label>
          )}
          {onSpeakAll && (
            <>
              <button
                type="button"
                onClick={onSpeakAll}
                title="朗讀本區"
                style={{
                  border: '1px solid #e5e7eb',
                  background: '#fff',
                  borderRadius: 8,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: 12,
                }}
              >
                🔊 朗讀本區
              </button>
              <button
                type="button"
                onClick={stop}
                title="停止本區朗讀"
                style={{
                  border: '1px solid #e5e7eb',
                  background: '#fff',
                  borderRadius: 8,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: 12,
                }}
              >
                ⏹ 停止
              </button>
            </>
          )}
        </span>
      </div>
    </div>
  );
}

/* ========== 朗讀序列（單一版本） ========== */
function useSpeakSequencer(rate: number, voicePref: string | undefined, speak: (t: string) => void, stop: () => void) {
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const speakTargetRef = useRef<HTMLElement | null>(null);
  const lineRefMap = useRef<Map<string, HTMLElement>>(new Map());
  const seqState = useRef<{
    queue: Array<{ id: string; text: string }>;
    playing: boolean;
    idx: number;
    utter: SpeechSynthesisUtterance | null;
  }>({ queue: [], playing: false, idx: 0, utter: null });

  const attachLineRef = (id: string) => (el: HTMLElement | null) => {
    if (el) lineRefMap.current.set(id, el);
    else lineRefMap.current.delete(id);
  };
  const clearHighlight = () => {
    const el = speakTargetRef.current;
    if (el) {
      el.style.background = '';
      el.style.boxShadow = '';
    }
    speakTargetRef.current = null;
  };
  const pickVoice = (pref: string | undefined) => {
    const voices = window.speechSynthesis.getVoices?.() || [];
    if (!voices.length) return null;
    if (pref === 'female') {
      const v = voices.find((v) => /female|woman|女/i.test(v.name + ' ' + v.lang));
      if (v) return v;
    }
    if (pref === 'male') {
      const v = voices.find((v) => /male|man|男/i.test(v.name + ' ' + v.lang));
      if (v) return v;
    }
    return voices.find((v) => /^en[-_]/i.test(v.lang)) || voices[0];
  };
  const highlightAndScroll = (el: HTMLElement) => {
    if (speakTargetRef.current && speakTargetRef.current !== el) {
      speakTargetRef.current.style.background = '';
      speakTargetRef.current.style.boxShadow = '';
    }
    el.style.background = 'linear-gradient(180deg,#fffbeb,#fde68a)';
    el.style.boxShadow = 'inset 0 0 0 2px #fbbf24';
    speakTargetRef.current = el;
    const topbarH = topBarRef.current?.offsetHeight ?? 0;
    const r = el.getBoundingClientRect();
    const currentTop = window.scrollY + r.top;
    const targetTop = currentTop - (topbarH + 12);
    const distance = Math.abs(window.scrollY - targetTop);
    window.scrollTo({ top: targetTop, behavior: distance > 160 ? 'smooth' : 'auto' });
  };
  const playCurrentInQueue = () => {
    const st = seqState.current;
    if (!st.queue.length || st.idx < 0 || st.idx >= st.queue.length) {
      st.playing = false;
      st.idx = 0;
      st.queue = [];
      clearHighlight();
      return;
    }
    const item = st.queue[st.idx];
    const el = lineRefMap.current.get(item.id);
    const text = item.text || '';
    if (!el || !text) {
      st.idx += 1;
      playCurrentInQueue();
      return;
    }
    highlightAndScroll(el);
    const utt = new SpeechSynthesisUtterance(text);
    st.utter = utt;
    utt.rate = rate || 1;
    const v = pickVoice(voicePref);
    if (v) utt.voice = v;
    utt.onend = () => {
      st.idx += 1;
      playCurrentInQueue();
    };
    try {
      window.speechSynthesis.cancel();
    } catch {}
    window.speechSynthesis.speak(utt);
  };
  const startSequence = (queue: Array<{ id: string; text: string }>) => {
    try {
      window.speechSynthesis.cancel();
    } catch {}
    clearHighlight();
    const st = seqState.current;
    st.queue = queue.filter((q) => q.text && lineRefMap.current.get(q.id));
    st.idx = 0;
    st.playing = st.queue.length > 0;
    if (!st.playing) return;
    playCurrentInQueue();
  };
  const stopSequence = () => {
    const st = seqState.current;
    st.playing = false;
    st.idx = 0;
    st.queue = [];
    try {
      window.speechSynthesis.cancel();
    } catch {}
    stop();
    clearHighlight();
  };
  const speakLineWithEffects = (text: string, el: HTMLElement) => {
    stopSequence();
    highlightAndScroll(el);
    speak(text);
  };
  return { topBarRef, attachLineRef, startSequence, stopSequence, speakLineWithEffects, lineRefMap };
}

/* ========== 小塊：段落中逐句渲染（避免 <div> 置於 <p>） ========== */
function InlineSentenceBlock({
  en,
  vocab,
  idPrefix,
  onPick,
  onSpeak,
  attachLineRef,
}: {
  en: string;
  vocab: VocabItem[];
  idPrefix: string;
  onPick: (s: SentenceAnno) => void;
  onSpeak: (t: string) => void;
  attachLineRef: (id: string) => (el: HTMLElement | null) => void;
}) {
  const sents = splitSentences(en);
  return (
    <div style={{ margin: 0, lineHeight: 1.7 }}>
      {sents.map((s, i) => {
        const sid = `${idPrefix}-${i}`;
        return (
          <span key={sid} ref={attachLineRef(sid)} style={{ display: 'inline' }}>
            <AnnotText text={s} vocab={vocab} onPick={onPick} onSpeak={onSpeak} />
            {i < sents.length - 1 ? ' ' : null}
          </span>
        );
      })}
    </div>
  );
}

/* ========== Vocab Panel（原樣） ========== */
function VocabPanel({
  list,
  showZh,
  speak,
  addWB,
  rmWB,
  inWB,
}: {
  list: VocabItem[];
  showZh: boolean;
  speak: (t: string) => void;
  addWB: (w: WordbookItem) => void;
  rmWB: (w: string) => void;
  inWB: (w: string) => boolean;
}) {
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<string>('all');
  const posSet = useMemo(() => {
    const s = new Set<string>();
    list.forEach((v) => v.pos && s.add(v.pos));
    return Array.from(s.values()).sort();
  }, [list]);
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return list
      .filter((v) => (pos === 'all' ? true : (v.pos ?? '') === pos))
      .filter((v) =>
        qq
          ? v.word.toLowerCase().includes(qq) ||
            (v.translation ?? '').toLowerCase().includes(qq) ||
            (v.examples ?? []).some((e) => e.en.toLowerCase().includes(qq))
          : true
      );
  }, [list, q, pos]);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' as const }}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
          placeholder="搜尋單字 / 中文 / 例句…"
          style={{ flex: 1, minWidth: 240, border: '1px solid #e5e7eb', borderRadius: 10, padding: '8px 10px' }}
        />
        <label style={{ fontSize: 12, color: '#6b7280' }}>
          詞性：
          <select
            value={pos}
            onChange={(e) => setPos(e.currentTarget.value)}
            style={{ marginLeft: 6, border: '1px solid #e5e7eb', borderRadius: 8, padding: '4px 6px' }}
          >
            <option value="all">全部</option>
            {posSet.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {filtered.map((v) => {
          const etyUrl = `https://www.etymonline.com/word/${encodeURIComponent(v.word)}`;
          return (
            <div key={v.word} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 10, background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' as const }}>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{v.word}</div>
                {v.pos && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: '2px 6px',
                      borderRadius: 999,
                      border: '1px solid #e5e7eb',
                      background: '#f9fafb',
                    }}
                  >
                    {v.pos}
                  </span>
                )}
                {v.kk && (
                  <span style={{ color: '#6b7280', whiteSpace: 'normal', wordBreak: 'break-word', maxWidth: 120, display: 'inline-block' }}>
                    [{v.kk}]
                  </span>
                )}
                <a
                  href={etyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="查字源（Etymonline）"
                  style={{ fontSize: 12, textDecoration: 'none', border: '1px solid #e5e7eb', padding: '2px 6px', borderRadius: 8, background: '#fff', color: '#111827' }}
                >
                  字源
                </a>
              </div>
              {showZh && v.translation && <div style={{ marginBottom: 6 }}>{v.translation}</div>}
              {!!v.examples?.length && (
                <div style={{ display: 'grid', gap: 6 }}>
                  {v.examples.slice(0, 2).map((ex, i) => (
                    <div key={i} style={{ borderTop: '1px dashed #e5e7eb', paddingTop: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ flex: 1 }}>{ex.en}</div>
                        <button
                          type="button"
                          title="發音例句"
                          onClick={() => speak(ex.en)}
                          style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 6px', cursor: 'pointer', fontSize: 12 }}
                        >
                          🔊
                        </button>
                      </div>
                      {showZh && ex.zh && <div style={{ color: '#6b7280' }}>{ex.zh}</div>}
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  title="發音單字"
                  onClick={() => speak(v.word)}
                  style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '4px 8px', cursor: 'pointer', fontSize: 12 }}
                >
                  🔊
                </button>
                <button
                  type="button"
                  title={inWB(v.word) ? '從生字本移除' : '加入生字本'}
                  onClick={() => (inWB(v.word) ? rmWB(v.word) : addWB({ word: v.word, translation: v.translation, pos: v.pos, kk: v.kk }))}
                  style={{
                    border: '1px solid #e5e7eb',
                    background: inWB(v.word) ? '#fef3c7' : '#fff',
                    borderRadius: 8,
                    padding: '4px 8px',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  {inWB(v.word) ? '★ 已加入' : '☆ 加入'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ========== 唸讀錄音（原樣） ========== */
function useRecorderIsolated() {
  const [recState, setRecState] = useState<'idle' | 'recording' | 'ready'>('idle');
  const chunksRef = useRef<BlobPart[]>([]);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = URL.createObjectURL(blob);
        setRecState('ready');
      };
      mr.start();
      mediaRef.current = mr;
      setRecState('recording');
    } catch {
      alert('無法啟動麥克風，請檢查權限設定。');
    }
  };
  const stopRec = () => {
    mediaRef.current?.stop();
    mediaRef.current = null;
  };
  const play = () => {
    if (audioUrlRef.current) new Audio(audioUrlRef.current).play();
  };
  const url = () => audioUrlRef.current;
  return { recState, start, stop: stopRec, play, url };
}
function QuestionRecorder({ text, onSpeak, onScored }: { text: string; onSpeak: (t: string) => void; onScored: (score: number) => void }) {
  const rec = useRecorderIsolated();
  const clampLocal = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const scoreRecording = async (expected: string, blobUrl: string | null) => {
    if (!blobUrl) return 0;
    const targetLen = Math.max(1, expected.replace(/\s+/g, ' ').trim().length);
    const estSec = clampLocal(targetLen / 12, 1.2, 12);
    const dur = await new Promise<number>((res) => {
      const a = new Audio(blobUrl!);
      a.onloadedmetadata = () => res(a.duration || estSec);
      a.onerror = () => res(estSec);
    });
    const lenScore = 100 * (1 - Math.min(Math.abs(dur - estSec) / estSec, 1));
    const baseline = 65;
    const bonus = clampLocal((targetLen / 80) * 20, 0, 20);
    return clampLocal(Math.round(0.7 * lenScore + 0.3 * (baseline + bonus)), 0, 100);
  };
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ flex: 1, padding: '8px 10px', background: '#f9fafb', borderRadius: 8, border: '1px solid #e5e7eb' }}>{text}</div>
        <button
          type="button"
          onClick={() => onSpeak(text)}
          style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 12 }}
        >
          🔊 Reference
        </button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' as const }}>
        {rec.recState !== 'recording' ? (
          <button
            type="button"
            onClick={rec.start}
            style={{ border: '1px solid #93c5fd', background: '#eff6ff', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 12 }}
          >
            ⏺ 開始錄音
          </button>
        ) : (
          <button
            type="button"
            onClick={rec.stop}
            style={{ border: '1px solid #fecaca', background: '#fee2e2', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 12 }}
          >
            ⏹ 停止
          </button>
        )}
        <button
          type="button"
          onClick={rec.play}
          disabled={!rec.url()}
          style={{
            border: '1px solid #e5e7eb',
            background: '#fff',
            borderRadius: 8,
            padding: '6px 10px',
            cursor: rec.url() ? 'pointer' : 'not-allowed',
            fontSize: 12,
          }}
        >
          ▶️ 播放錄音
        </button>
        <button
          type="button"
          disabled={!rec.url()}
          onClick={async () => onScored(await scoreRecording(text, rec.url()))}
          style={{
            border: '1px solid #e5e7eb',
            background: '#fff',
            borderRadius: 8,
            padding: '6px 10px',
            cursor: rec.url() ? 'pointer' : 'not-allowed',
            fontSize: 12,
          }}
        >
          📊 評分
        </button>
      </div>
    </>
  );
}

/* ========== 主元件 ========== */
export default function UnitView({ data, unitKey }: { data: UnitData; unitKey?: string }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickedSentence, setPickedSentence] = useState<SentenceAnno | null>(null);
  const onPickSentence = (s: SentenceAnno) => {
    setPickedSentence(s);
    setDrawerOpen(true);
  };

  // 合併來源（保留，但 Unit Highlight 僅看主體教材）
  const sources = useMemo(() => {
    const arr: UnitData[] = [];
    if (data) arr.push(data);
    if (data.ext1) arr.push(data.ext1);
    if (data.ext2) arr.push(data.ext2);
    return arr.length ? arr : [data];
  }, [data]);
  const [mergeSources, setMergeSources] = useState<UnitData[]>(sources);
  useEffect(() => {
    setMergeSources(sources);
  }, [sources]);

  // 朗讀 hook
  const { rate, setRate, voicePref, setVoicePref, speak, stop } = useSpeaker();
  const { topBarRef, attachLineRef, startSequence, stopSequence, speakLineWithEffects, lineRefMap } = useSpeakSequencer(
    rate,
    voicePref as any,
    speak,
    stop
  );

  // 測驗素材
  const allEnglishText = useMemo(() => {
    const arr: string[] = [];
    if (data.text?.en) arr.push(data.text.en);
    if (data.reading?.en) arr.push(data.reading.en);
    if (data.dialogues) Object.values(data.dialogues).forEach((lines) => lines.forEach((l) => arr.push(l.en)));
    return arr.join('\n');
  }, [data]);
  const quizItems = useMemo(() => {
    const ann = annotateText(allEnglishText);
    return buildQuizzes(ann, 8);
  }, [allEnglishText]);

  const KEY = (unitKey?.trim() || data.title || 'unit').toLowerCase();
  const titleClean = useMemo(() => (data.title || '').replace(/\s*\[.*?\]\s*$/, ''), [data.title]);

  // 生字本
  const WB_KEY = `wb:${KEY}`;
  const loadWB = (): WordbookItem[] => {
    try {
      return JSON.parse(localStorage.getItem(WB_KEY) || '[]');
    } catch {
      return [];
    }
  };
  const saveWB = (items: WordbookItem[]) => localStorage.setItem(WB_KEY, JSON.stringify(items));
  const [wb, setWb] = useState<WordbookItem[]>([]);
  const [wbOpen, setWbOpen] = useState(false);
  useEffect(() => {
    setWb(loadWB());
  }, [KEY]);
  const addWB = (i: WordbookItem) => {
    const n = [...wb.filter((w) => w.word !== i.word), i];
    setWb(n);
    saveWB(n);
  };
  const rmWB = (w: string) => {
    const n = wb.filter((x) => x.word !== w);
    setWb(n);
    saveWB(n);
  };
  const inWB = (w: string) => wb.some((x) => x.word === w);

  // Highlight Modal（僅主體教材）
  const [showHighlight, setShowHighlight] = useState(false);

  // UI 狀態
  const [imgW, setImgW] = useState(300);
  const [showZhAll, setShowZhAll] = useState(false);
  const [zhDialog, setZhDialog] = useState(false);
  const [zhText, setZhText] = useState(false);
  const [zhReading, setZhReading] = useState(false);
  const [zhVocab, setZhVocab] = useState(false);
  useEffect(() => {
    setZhDialog(showZhAll);
    setZhText(showZhAll);
    setZhReading(showZhAll);
    setZhVocab(showZhAll);
  }, [showZhAll]);
  const [viewText, setViewText] = useState<'paragraph' | 'sentences'>('paragraph');
  const [viewReading, setViewReading] = useState<'paragraph' | 'sentences'>('paragraph');

  // Sticky offset
  const [topH, setTopH] = useState(56);
  useEffect(() => {
    const measure = () => setTopH(topBarRef.current?.offsetHeight ?? 56);
    measure();
    const ro = new ResizeObserver(measure);
    if (topBarRef.current) ro.observe(topBarRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [topBarRef]);

  // 進度
  const PROG_KEY = `prog:${KEY}`;
  const [progress, setProgress] = useState<number>(0);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(PROG_KEY) || 0);
      setProgress(isNaN(v) ? 0 : v);
    } catch {}
  }, [PROG_KEY]);
  const setProgressPersist = (v: number) => {
    const vv = clamp(Math.round(v), 0, 100);
    setProgress(vv);
    localStorage.setItem(PROG_KEY, String(vv));
  };
  const SEC_KEY = (sec: string) => `sec:${KEY}:${sec}`;
  const [doneDlg, setDoneDlg] = useState(false),
    [doneTxt, setDoneTxt] = useState(false),
    [doneRead, setDoneRead] = useState(false),
    [doneVocab, setDoneVocab] = useState(false),
    [doneQuiz, setDoneQuiz] = useState(false);
  useEffect(() => {
    try {
      setDoneDlg(localStorage.getItem(SEC_KEY('dialogue')) === '1');
      setDoneTxt(localStorage.getItem(SEC_KEY('text')) === '1');
      setDoneRead(localStorage.getItem(SEC_KEY('reading')) === '1');
      setDoneVocab(localStorage.getItem(SEC_KEY('vocab')) === '1');
      setDoneQuiz(localStorage.getItem(SEC_KEY('quiz')) === '1');
    } catch {}
  }, [KEY]);
  useEffect(() => {
    const doneCount = [doneDlg, doneTxt, doneRead, doneVocab, doneQuiz].filter(Boolean).length;
    const auto = Math.round((doneCount / 5) * 100);
    setProgressPersist(Math.max(progress, auto));
    // eslint-disable-next-line
  }, [doneDlg, doneTxt, doneRead, doneVocab, doneQuiz]);
  const setDone = (key: 'dialogue' | 'text' | 'reading' | 'vocab' | 'quiz', v: boolean) => {
    localStorage.setItem(SEC_KEY(key), v ? '1' : '0');
    if (key === 'dialogue') setDoneDlg(v);
    if (key === 'text') setDoneTxt(v);
    if (key === 'reading') setDoneRead(v);
    if (key === 'vocab') setDoneVocab(v);
    if (key === 'quiz') setDoneQuiz(v);
  };

  // 字典對照
  const vocabDict = useMemo(() => {
    const m = new Map<string, VocabItem>();
    (data.vocabulary ?? []).forEach((v) => m.set(v.word.toLowerCase(), v));
    return m;
  }, [data.vocabulary]);
  const vocabList = useMemo(() => {
    const buildUsageOrder = (u: UnitData, vocab: VocabItem[]) => {
      const dict = new Map<string, number>();
      let idx = 0;
      const push = (t?: string) => {
        if (!t) return;
        const lower = t.toLowerCase();
        vocab.forEach((v) => {
          const w = v.word.toLowerCase();
          if (dict.has(w)) return;
          const re = new RegExp(`\\b${escapeRegExp(w)}\\b`, 'i');
          if (re.test(lower)) dict.set(w, idx++);
        });
      };
      if (u.dialogues) Object.values(u.dialogues).forEach((lines) => lines.forEach((l) => push(l.en)));
      push(u.reading?.en);
      push(u.exercise?.en);
      return (a: VocabItem, b: VocabItem) => {
        const ia = dict.has(a.word.toLowerCase()) ? dict.get(a.word.toLowerCase())! : Number.MAX_SAFE_INTEGER;
        const ib = dict.has(b.word.toLowerCase()) ? dict.get(b.word.toLowerCase())! : Number.MAX_SAFE_INTEGER;
        return ia - ib || a.word.localeCompare(b.word);
      };
    };
    const sorter = buildUsageOrder(data, data.vocabulary ?? []);
    return (data.vocabulary ?? []).slice().sort(sorter);
  }, [data]);

  // 漂浮卡片（狀態保留以維持既有行為）
  type HoverData = { word: string; item: VocabItem; x: number; y: number };
  const [hover, setHover] = useState<HoverData | null>(null);
  const [hoverLock, setHoverLock] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const scheduleHide = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!hoverLock) setHover(null);
    }, 260);
  };
  const cancelHide = () => {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  /* TopBar */
  function TopBar() {
    const pathname = usePathname();
    const IconBtn: React.CSSProperties = {
      border: '1px solid #e5e7eb',
      background: '#fff',
      borderRadius: 10,
      padding: '6px 10px',
      cursor: 'pointer',
      fontSize: 12,
      height: 36,
      minWidth: 36,
      whiteSpace: 'nowrap',
      transition: 'all .15s',
    };
    const readWholePage = () => {
      const parts: string[] = [];
      if (data.dialogues) parts.push(Object.values(data.dialogues).flat().map((l) => `${l.speaker}: ${l.en}`).join(' '));
      if (data.reading?.en) parts.push(data.reading.en);
      if (data.exercise?.en) parts.push(data.exercise.en);
      speak(parts.join(' '));
    };
    const keyParts = (unitKey || '').split('/');
    const basePrefix =
      keyParts.length >= 4
        ? `/reading-links/${keyParts[0]}/${keyParts[1]}/${keyParts[2]}/`
        : (() => {
            const m = pathname?.match(/^\/reading-links\/([^/]+)\/([^/]+)\/([^/]+)\//);
            return m ? `/reading-links/${m[1]}/${m[2]}/${m[3]}/` : '/reading-links/jhs/g7/s1/';
          })();
    const LNK_UNIT = `${basePrefix}unit-01`,
      LNK_EXT1 = `${basePrefix}unit-01-ext-1`,
      LNK_EXT2 = `${basePrefix}unit-01-ext-2`;
    return (
      <div
        ref={topBarRef}
        className="js-topbar"
        style={{ position: 'sticky', top: 0, zIndex: 20, background: 'linear-gradient(180deg,#fff,#fafafa)', borderBottom: '1px solid #e5e7eb' }}
      >
        <div style={{ maxWidth: 980, margin: '0 auto', padding: '8px 16px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' as const }}>
          <strong style={{ fontSize: 22 }}>{titleClean}</strong>
          <div style={{ display: 'flex', gap: 8, marginLeft: 8, flexWrap: 'wrap' as const }}>
            {[{ href: LNK_UNIT, label: 'Unit 01' }, { href: LNK_EXT1, label: 'Extension 1' }, { href: LNK_EXT2, label: 'Extension 2' }].map(
              ({ href, label }) => {
                const active = pathname === href;
                return (
                  <Link key={href} href={href} style={{ textDecoration: 'none' }}>
                    <CapsuleBtn as="span" themeKey="unitTab" active={active} title={label}>
                      {label}
                    </CapsuleBtn>
                  </Link>
                );
              }
            )}
            <CapsuleBtn themeKey="highlight" title="學習目標與語法重點（只掃本單元 Dialogue/Text/Reading）" onClick={() => setShowHighlight(true)}>
              Unit Highlight
            </CapsuleBtn>
          </div>

          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', whiteSpace: 'nowrap', flexWrap: 'wrap' as const }}>
            <label style={{ fontSize: 12, color: '#6b7280' }}>中文</label>
            <input type="checkbox" checked={showZhAll} onChange={(e) => setShowZhAll(e.currentTarget.checked)} />
            <div style={{ width: 8 }} />
            <label style={{ fontSize: 12, color: '#6b7280' }}>圖寬 {imgW}px</label>
            <input type="range" min={200} max={400} step={10} value={imgW} onChange={(e) => setImgW(Number(e.currentTarget.value))} />
            <label style={{ fontSize: 12, color: '#6b7280', marginLeft: 8 }}>語速</label>
            <input type="range" min={0.7} max={1.3} step={0.05} value={rate} onChange={(e) => setRate(Number(e.currentTarget.value))} />
            <label style={{ fontSize: 12, color: '#6b7280', marginLeft: 8 }}>聲音</label>
            <select
              value={voicePref}
              onChange={(e) => setVoicePref(e.currentTarget.value as any)}
              style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '4px 6px', fontSize: 12 }}
            >
              <option value="auto">自動</option>
              <option value="female">女聲</option>
              <option value="male">男聲</option>
            </select>
            <button type="button" onClick={readWholePage} style={IconBtn} title="朗讀整個頁面">
              🔊 朗讀
            </button>
            <button type="button" onClick={stop} style={IconBtn}>
              ⏹ 停止
            </button>
            <button
              type="button"
              onClick={() => {
                setWbOpen(true);
                setTimeout(() => {
                  const el = document.getElementById('wordbook');
                  if (!el) return;
                  const topbarH = topBarRef.current?.offsetHeight ?? 0;
                  const rect = el.getBoundingClientRect();
                  const target = window.scrollY + rect.top - (topbarH + 8);
                  window.scrollTo({ top: target, behavior: 'smooth' });
                }, 10);
              }}
              style={{ ...IconBtn, background: wbOpen ? '#eef2ff' : '#fff', border: wbOpen ? '1px solid #c7d2fe' : '1px solid #e5e7eb' }}
              title="開啟生字本並跳至該區"
            >
              📒 生字本
            </button>
          </span>
        </div>
        <div style={{ maxWidth: 980, margin: '0 auto', padding: '8px 16px', display: 'flex', gap: 8 }}>
          {(['dialogues', 'text', 'reading', 'vocabulary', 'progress', 'selfcheck'] as const).map((id, idx) => {
            const themeMap: Record<string, keyof typeof CAPSULE_THEMES> = {
              dialogues: 'anchorDialogues',
              text: 'anchorText',
              reading: 'anchorReading',
              vocabulary: 'anchorVocab',
              progress: 'anchorProgress',
              selfcheck: 'anchorSelfcheck',
            };
            const label = ['DIALOGUE', 'TEXT', 'READING', 'VOCABULARY', 'PROGRESS', 'SELF-CHECK'][idx];
            return (
              <CapsuleBtn
                key={id}
                as="a"
                themeKey={themeMap[id]}
                href={`#${id}`}
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(id);
                  if (!el) return;
                  const topbarH = topBarRef.current?.offsetHeight ?? 0;
                  const rect = el.getBoundingClientRect();
                  const target = window.scrollY + rect.top - (topbarH + 8);
                  window.scrollTo({ top: target, behavior: 'smooth' });
                }}
              >
                {label}
              </CapsuleBtn>
            );
          })}
        </div>
      </div>
    );
  }

  /* ====== UI ====== */
  return (
    <div style={{ maxWidth: 980, margin: '24px auto', padding: '0 16px', scrollBehavior: 'smooth' as any }}>
      <RightDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sentence={pickedSentence?.text ?? null}
        tags={[...(pickedSentence?.tags ?? []), ...Array.from(new Set((pickedSentence?.spans ?? []).flatMap((sp) => sp.tags)))]}
      />
      <CombinedUnitHighlight open={showHighlight} onClose={() => setShowHighlight(false)} unit={data} />
      <TopBar />

      {!!data.images?.dialogue?.length && (
        <section style={{ margin: '16px 0' }}>
          <div className="grid-2-responsive" style={{ ['--col-min' as any]: `${Math.max(200, Math.min(imgW, 400))}px` } as React.CSSProperties}>
            {data.images.dialogue.map((src, i) => (
              <img
                key={`dlg-img-${i}`}
                src={src}
                alt={`dialogue-${i + 1}`}
                style={{ width: Math.max(200, Math.min(imgW, 400)), maxWidth: '100%', height: 'auto', borderRadius: 12, border: '1px solid #e5e7eb', justifySelf: 'center' }}
              />
            ))}
          </div>
        </section>
      )}

      {!!data.dialogues && (
        <section id="dialogues" style={{ scrollMarginTop: topH + 16, border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 16 }}>
          <SectionHeader
            id="dialogues"
            title="Dialogue"
            rightLinks={[
              { targetId: 'text', label: 'TEXT' },
              { targetId: 'reading', label: 'READING' },
              { targetId: 'vocabulary', label: 'VOCABULARY' },
            ]}
            zhChecked={zhDialog}
            onToggleZh={(v) => {
              setZhDialog(v);
              setDone('dialogue', v);
            }}
            onSpeakAll={() => {
              if (!data.dialogues) return;
              const q: Array<{ id: string; text: string }> = [];
              for (const [k, lines] of Object.entries(data.dialogues)) lines.forEach((ln, i) => q.push({ id: `dlg-${k}-${i}`, text: `${ln.speaker}: ${ln.en}` }));
              startSequence(q);
            }}
            stop={stopSequence}
          />
          <div style={{ display: 'grid', gap: 10 }}>
            {Object.entries(data.dialogues).map(([key, lines]) => (
              <div key={key} style={{ border: '1px solid #f3f4f6', borderRadius: 10, padding: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <div style={{ fontWeight: 800 }}>{key.replace(/_/g, ' ').toUpperCase()}</div>
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      title="朗讀本段（逐句高亮）"
                      onClick={() => {
                        const q = lines.map((ln, i) => ({ id: `dlg-${key}-${i}`, text: `${ln.speaker}: ${ln.en}` }));
                        startSequence(q);
                      }}
                      style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}
                    >
                      🔊 本段
                    </button>
                    <button
                      type="button"
                      title="停止本段"
                      onClick={stopSequence}
                      style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}
                    >
                      ⏹
                    </button>
                  </span>
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {lines.map((ln, i) => (
                    <div key={i} ref={attachLineRef(`dlg-${key}-${i}`)} style={{ display: 'grid', gap: 2 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1 }}>
                          <b>{ln.speaker}</b>: <AnnotText text={ln.en} vocab={data.vocabulary ?? []} onPick={onPickSentence} onSpeak={speak} />
                        </div>
                        <button
                          type="button"
                          title="朗讀此句"
                          onClick={() => {
                            const el = lineRefMap.current.get(`dlg-${key}-${i}`);
                            if (el) speakLineWithEffects(ln.en, el);
                          }}
                          style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 6px', cursor: 'pointer', fontSize: 12 }}
                        >
                          🔊
                        </button>
                      </div>
                      {zhDialog && ln.zh && <div style={{ color: '#6b7280' }}>{ln.zh}</div>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!!data.images?.text?.length && (
        <section style={{ marginBottom: 16 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            {data.images.text.map((src, i) => (
              <img key={`txt-img-${i}`} src={src} alt={`text-${i + 1}`} style={{ width: imgW, maxWidth: '100%', borderRadius: 12, border: '1px solid #e5e7eb' }} />
            ))}
          </div>
        </section>
      )}

      {(data.text?.en || data.reading?.en) && (
        <section id="text" style={{ scrollMarginTop: topH + 16, border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 16 }}>
          <SectionHeader
            id="text"
            title="Text"
            rightLinks={[
              { targetId: 'dialogues', label: 'DIALOGUE' },
              { targetId: 'reading', label: 'READING' },
              { targetId: 'vocabulary', label: 'VOCABULARY' },
            ]}
            zhChecked={zhText}
            onToggleZh={(v) => {
              setZhText(v);
              setDone('text', v);
            }}
            onSpeakAll={() => {
              const en = data.text?.en || data.reading?.en || '';
              if (!en) return;
              const sents = splitSentences(en);
              const q = sents.map((s, i) => ({ id: `txt-${i}`, text: s }));
              startSequence(q);
            }}
            stop={stopSequence}
            extraActions={
              <label style={{ fontSize: 12, color: '#6b7280' }}>
                視圖：
                <select
                  value={viewText}
                  onChange={(e) => setViewText(e.currentTarget.value as any)}
                  style={{ marginLeft: 6, border: '1px solid #e5e7eb', borderRadius: 8, padding: '2px 6px' }}
                >
                  <option value="paragraph">段落</option>
                  <option value="sentences">逐句</option>
                </select>
              </label>
            }
          />
          {(() => {
            const en = data.text?.en || data.reading!.en,
              zh = data.text?.zh || data.reading!.zh;
            if (viewText === 'paragraph')
              return (
                <div style={{ display: 'grid', gap: 8 }}>
                  <InlineSentenceBlock en={en} vocab={data.vocabulary ?? []} idPrefix="txt" onPick={onPickSentence} onSpeak={speak} attachLineRef={attachLineRef} />
                  {zhText && zh && <div style={{ color: '#6b7280', marginTop: 4 }}>{zh}</div>}
                </div>
              );
            return (
              <div style={{ display: 'grid', gap: 8 }}>
                {splitSentences(en).map((s, i) => (
                  <div key={i} ref={attachLineRef(`txt-${i}`)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, lineHeight: 1.7 }}>
                      <AnnotText text={s} vocab={data.vocabulary ?? []} onPick={onPickSentence} onSpeak={speak} />
                    </div>
                    <button
                      type="button"
                      title="朗讀此句"
                      onClick={() => {
                        const el = lineRefMap.current.get(`txt-${i}`);
                        if (el) speakLineWithEffects(s, el);
                      }}
                      style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 6px', cursor: 'pointer', fontSize: 12 }}
                    >
                      🔊
                    </button>
                  </div>
                ))}
                {zhText && zh && <div style={{ color: '#6b7280' }}>{zh}</div>}
              </div>
            );
          })()}
        </section>
      )}

      {!!data.images?.reading?.length && (
        <section style={{ marginBottom: 16 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            {data.images.reading.map((src, i) => (
              <img key={`read-img-${i}`} src={src} alt={`reading-${i + 1}`} style={{ width: imgW, maxWidth: '100%', borderRadius: 12, border: '1px solid #e5e7eb' }} />
            ))}
          </div>
        </section>
      )}

      {!!data.reading && (
        <section id="reading" style={{ scrollMarginTop: topH + 16, border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 16 }}>
          <SectionHeader
            id="reading"
            title="Reading"
            rightLinks={[
              { targetId: 'dialogues', label: 'DIALOGUE' },
              { targetId: 'text', label: 'TEXT' },
              { targetId: 'vocabulary', label: 'VOCABULARY' },
            ]}
            zhChecked={zhReading}
            onToggleZh={(v) => {
              setZhReading(v);
              setDone('reading', v);
            }}
            onSpeakAll={() => {
              const en = data.reading?.en || '';
              if (!en) return;
              const q = splitSentences(en).map((s, i) => ({ id: `read-${i}`, text: s }));
              startSequence(q);
            }}
            stop={stopSequence}
            extraActions={
              <label style={{ fontSize: 12, color: '#6b7280' }}>
                視圖：
                <select
                  value={viewReading}
                  onChange={(e) => setViewReading(e.currentTarget.value as any)}
                  style={{ marginLeft: 6, border: '1px solid #e5e7eb', borderRadius: 8, padding: '2px 6px' }}
                >
                  <option value="paragraph">段落</option>
                  <option value="sentences">逐句</option>
                </select>
              </label>
            }
          />
          {viewReading === 'paragraph' ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <InlineSentenceBlock en={data.reading!.en} vocab={data.vocabulary ?? []} idPrefix="read" onPick={onPickSentence} onSpeak={speak} attachLineRef={attachLineRef} />
              {zhReading && data.reading!.zh && <div style={{ color: '#6b7280', marginTop: 4 }}>{data.reading!.zh}</div>}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {splitSentences(data.reading.en).map((s, i) => (
                <div key={i} ref={attachLineRef(`read-${i}`)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, lineHeight: 1.7 }}>
                    <AnnotText text={s} vocab={data.vocabulary ?? []} onPick={onPickSentence} onSpeak={speak} />
                  </div>
                  <button
                    type="button"
                    title="朗讀此句"
                    onClick={() => {
                      const el = lineRefMap.current.get(`read-${i}`);
                      if (el) speakLineWithEffects(s, el);
                    }}
                    style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '2px 6px', cursor: 'pointer', fontSize: 12 }}
                  >
                    🔊
                  </button>
                </div>
              ))}
              {zhReading && data.reading.zh && <div style={{ color: '#6b7280' }}>{data.reading.zh}</div>}
            </div>
          )}
        </section>
      )}

      <section id="vocabulary" style={{ scrollMarginTop: topH + 16, border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 24 }}>
        <SectionHeader
          id="vocabulary"
          title="Vocabulary"
          rightLinks={[
            { targetId: 'dialogues', label: 'DIALOGUE' },
            { targetId: 'text', label: 'TEXT' },
            { targetId: 'reading', label: 'READING' },
          ]}
          zhChecked={zhVocab}
          onToggleZh={(v) => {
            setZhVocab(v);
            setDone('vocab', v);
          }}
          extraActions={
            <>
              <button
                type="button"
                title="朗讀全部單字"
                onClick={() => speak((vocabList ?? []).map((v) => v.word).join('. '))}
                style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
              >
                🔊 全部單字
              </button>
              <button
                type="button"
                title="停止"
                onClick={stop}
                style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
              >
                ⏹ 停止
              </button>
            </>
          }
        />
        <VocabPanel list={vocabList} showZh={zhVocab} speak={speak} addWB={addWB} rmWB={rmWB} inWB={inWB} />
      </section>

      <section id="progress" style={{ scrollMarginTop: topH + 16, border: '1px solid #d1fae5', background: '#ecfdf5', borderRadius: 12, padding: 12, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0, marginBottom: 8 }}>學習進度</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ flex: 1, height: 10, background: '#d1fae5', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: '#10b981' }} />
          </div>
          <div style={{ width: 40, textAlign: 'right' }}>{progress}%</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <label style={{ fontSize: 12, color: '#065f46' }}>手動調整：</label>
          <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgressPersist(Number(e.currentTarget.value))} />
          <button
            type="button"
            onClick={() => {
              setProgressPersist(0);
              ['dialogue', 'text', 'reading', 'vocab', 'quiz'].forEach((k) => setDone(k as any, false));
            }}
            style={{ marginLeft: 'auto', border: '1px solid #a7f3d0', background: '#fff', borderRadius: 8, padding: '4px 8px', cursor: 'pointer', fontSize: 12 }}
          >
            重設
          </button>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' as const }}>
          <label>
            <input type="checkbox" checked={doneDlg} onChange={(e) => setDone('dialogue', e.currentTarget.checked)} /> Dialogue 完成
          </label>
          <label>
            <input type="checkbox" checked={doneTxt} onChange={(e) => setDone('text', e.currentTarget.checked)} /> Text 完成
          </label>
          <label>
            <input type="checkbox" checked={doneRead} onChange={(e) => setDone('reading', e.currentTarget.checked)} /> Reading 完成
          </label>
          <label>
            <input type="checkbox" checked={doneVocab} onChange={(e) => setDone('vocab', e.currentTarget.checked)} /> Vocabulary 完成
          </label>
          <label>
            <input type="checkbox" checked={doneQuiz} onChange={(e) => setDone('quiz', e.currentTarget.checked)} /> Self-Check 完成
          </label>
        </div>
      </section>

      <section id="wordbook" style={{ scrollMarginTop: topH + 16, border: '1px solid #c7d2fe', background: '#eef2ff', borderRadius: 12, padding: 12, marginBottom: 36 }}>
        {/* 生字本（保持原樣；如需可刪除條件判斷改成 wbOpen 才顯示） */}
      </section>

      <SelfCheckSection data={data} topH={topH} topBarRef={topBarRef} speak={speak} stop={stop} setDone={(v: boolean) => setDone('quiz', v)} />

      <HoverCard data={null} rate={rate} lock={false} setLock={() => {}} onSafeHide={() => {}} speak={speak} />
    </div>
  );
}
/* ========== Self-Check（恢復你原來的 QuizType；可直接貼上取代現有 SelfCheckSection） ========== */
type QuizType =
  | 'en2zh'
  | 'zh2en'
  | 'cloze'
  | 'jigsaw'
  | 'reading'
  | 'reading_adapted'
  | 'listening'
  | 'cloze_para_mc'
  | 'word_fill_en2zh_input'
  | 'word_fill_zh2en_input'
  | 'sent_cloze_input'
  | 'para_cloze_input'
  | 'translate_zh2en_input';

type QuizQ = {
  type: QuizType;
  prompt: string;
  options?: string[];
  correct: string | boolean;
  explain?: string;
  audioText?: string;
  passageIndex?: number;
  answerText?: string;
};

type QuizMode = QuizType | 'readingAloud';

function SelfCheckSection({
  data, topH, topBarRef, speak, stop, setDone
}: {
  data: UnitData;
  topH: number;
  topBarRef: React.RefObject<HTMLDivElement>;
  speak: (t: string) => void;
  stop: () => void;
  setDone: (v: boolean) => void;
}) {
  const [mode, setMode] = useState<QuizMode>('en2zh');
  const [qCount, setQCount] = useState(10);
  const [quiz, setQuiz] = useState<QuizQ[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const vocab = useMemo(() => {
    const out: VocabItem[] = [];
    const push = (arr?: VocabItem[]) => { if (Array.isArray(arr)) out.push(...arr); };
    push(data.vocabulary);
    push(data.text?.vocabulary);
    push(data.reading?.vocabulary);
    return out;
  }, [data]);

  const passages = useMemo(() => {
    const pick = data.reading?.en || data.text?.en || '';
    return pick ? [pick] : [];
  }, [data]);

  const shuffle = <T,>(arr: T[]) => arr.slice().sort(() => Math.random() - 0.5);
  const pickN = <T,>(arr: T[], n: number) => shuffle(arr).slice(0, Math.min(n, arr.length));
  const norm = (s: string) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase();

  function makeQuiz(n: number, m: QuizMode): QuizQ[] {
    const N = clamp(n, 5, 20);

    if (m === 'readingAloud') return [];

    if ((m === 'en2zh' || m === 'zh2en') && vocab.length >= 4) {
      const base = pickN(vocab, Math.max(N, 4));
      const allEn = vocab.map(v => v.word);
      const allZh = vocab.map(v => v.translation ?? v.word);

      return base.slice(0, N).map(v => {
        const isEn2Zh = m === 'en2zh';
        const prompt = isEn2Zh
          ? `What is the Chinese meaning of “${v.word}”?`
          : `Choose the English word for “${v.translation ?? v.word}”`;
        const correct = isEn2Zh ? (v.translation ?? v.word) : v.word;
        const pool = isEn2Zh ? allZh : allEn;
        const wrongs = shuffle(pool.filter(x => x && norm(x) !== norm(correct))).slice(0, 3);
        const options = shuffle([...wrongs, correct as string]);
        return { type: m, prompt, options, correct, explain: v.examples?.[0]?.en };
      });
    }

    if ((m === 'cloze' || m === 'cloze_para_mc') && passages[0] && vocab.length >= 4) {
      const sentList = splitSentences(passages[0]);
      const items = pickN(vocab, Math.max(N, 4));
      return items.slice(0, N).map(v => {
        const ex = v.examples?.find(e => new RegExp(`\\b${escapeRegExp(v.word)}\\b`, 'i').test(e.en)) || v.examples?.[0];
        const src = (m === 'cloze_para_mc' && sentList.length > 2)
          ? sentList.slice(0, 2 + Math.floor(Math.random() * Math.min(6, sentList.length - 1))).join(' ')
          : (ex?.en || `I know the word ${v.word}.`);
        const prompt = src.replace(new RegExp(`\\b${escapeRegExp(v.word)}\\b`, 'i'), '_____');
        const allWords = vocab.map(x => x.word);
        const wrongs = shuffle(allWords.filter(w => norm(w) !== norm(v.word))).slice(0, 3);
        const options = shuffle([...wrongs, v.word]);
        return { type: m, prompt: `Fill in the blank: ${prompt}`, options, correct: v.word, explain: ex?.zh ? `Ref: ${ex.en} (${ex.zh})` : ex?.en };
      });
    }

    const fallbackBuilders: Partial<Record<QuizType, () => QuizQ[]>> = {
      jigsaw: () => {
        const src = passages[0] || 'Learning English is both useful and interesting.';
        const parts = shuffle(splitSentences(src))[0]?.split(/\s+/) ?? ['Learning','English','is','fun'];
        return pickN(parts, Math.min(N, 10)).map((_, i) => ({
          type: 'jigsaw',
          prompt: `Reorder the words to form a correct sentence. (Hint ${i+1})`,
          correct: src,
          explain: '拖曳或自行輸入正確句序（本版先以參考答案呈現）。'
        }));
      },
      reading: () => {
        const src = passages[0] || 'This is a short passage.';
        const sents = splitSentences(src);
        return pickN(sents, Math.min(N, sents.length || 1)).map(s => ({
          type: 'reading',
          prompt: `Read: ${s}`,
          correct: true,
          explain: '請朗讀或理解本句；交卷後僅顯示參考，無自動評分。'
        }));
      },
      reading_adapted: () => {
        const src = passages[0] || 'This is a simplified passage.';
        return [{
          type: 'reading_adapted',
          prompt: `Read (adapted): ${src}`,
          correct: true,
          explain: '改寫/簡化文本之理解題（此版保留參考）。'
        }];
      },
      listening: () => {
        const text = passages[0] || 'Please listen to this sentence carefully.';
        return pickN(splitSentences(text), Math.min(N, 5)).map(s => ({
          type: 'listening',
          prompt: 'Listen and type what you hear.',
          audioText: s,
          correct: s,
          explain: '按🔊播放，再輸入聽到的句子；此版僅顯示參考。'
        }));
      },
      word_fill_en2zh_input: () => {
        const vs = pickN(vocab, Math.min(N, vocab.length || 1));
        return vs.map(v => ({
          type: 'word_fill_en2zh_input',
          prompt: `請寫出「${v.word}」的中文意思：`,
          correct: v.translation ?? v.word,
          explain: v.examples?.[0]?.en
        }));
      },
      word_fill_zh2en_input: () => {
        const vs = pickN(vocab, Math.min(N, vocab.length || 1));
        return vs.map(v => ({
          type: 'word_fill_zh2en_input',
          prompt: `請把「${v.translation ?? v.word}」寫成英文單字：`,
          correct: v.word,
          explain: v.examples?.[0]?.en
        }));
      },
      sent_cloze_input: () => {
        const sents = splitSentences(passages[0] || 'I __ to school every day.');
        return pickN(sents, Math.min(N, sents.length || 1)).map(s => ({
          type: 'sent_cloze_input',
          prompt: `填入缺字：${s.replace(/\b\w{3,}\b/, '_____')}`,
          correct: s,
          explain: '作為輸入題顯示參考。'
        }));
      },
      para_cloze_input: () => [{
        type: 'para_cloze_input',
        prompt: (passages[0] ? `段落填空（請補齊缺字）：\n${passages[0].replace(/\b\w{4,}\b/g, (w,i)=> i%10===0?'_____':w)}` : '段落資料不足'),
        correct: passages[0] || '',
        explain: '作為輸入題顯示參考。'
      }],
      translate_zh2en_input: () => {
        const vs = pickN(vocab.filter(v => v.translation), Math.min(N, 6));
        return vs.map(v => ({
          type: 'translate_zh2en_input',
          prompt: `中譯英：請將「${v.translation}」譯成英文（可用該字造句）。`,
          correct: v.word,
          explain: v.examples?.[0]?.en
        }));
      }
    };

    const builder = fallbackBuilders[m as QuizType];
    if (builder) return builder();

    return [{
      type: 'reading',
      prompt: 'No quiz generated for this mode. (fallback)',
      correct: true
    }];
  }

  const startQuiz = () => {
    const qs = makeQuiz(qCount, mode);
    setQuiz(qs);
    setAnswers({});
    setSubmitted(false);

    if (mode !== 'readingAloud' && qs.length > 0) {
      const el = document.getElementById('selfcheck');
      if (el) {
        const topbarH = topBarRef.current?.offsetHeight ?? 0;
        const rect = el.getBoundingClientRect();
        const target = window.scrollY + rect.top - (topbarH + 8);
        window.scrollTo({ top: target, behavior: 'smooth' });
      }
    }

    setDone(mode === 'readingAloud' || qs.length > 0);
  };

  const isMC = (q: QuizQ) => Array.isArray(q.options) && typeof q.correct === 'string';
  const score = useMemo(() => {
    if (!submitted || quiz.length === 0) return 0;
    let s = 0;
    quiz.forEach((q, idx) => {
      if (isMC(q) && answers[idx] && norm(answers[idx]) === norm(String(q.correct))) s++;
    });
    return s;
  }, [submitted, quiz, answers]);

  const barBtn = { border:'1px solid #e5e7eb', background:'#fff', borderRadius:8, padding:'4px 10px', cursor:'pointer', fontSize:12 } as const;

  return (
    <section
      id="selfcheck"
      style={{
        scrollMarginTop: topH + 16,
        border: '1px solid #fde68a',
        background: '#fffbeb',
        borderRadius: 12,
        padding: 12,
        marginBottom: 36
      }}
    >
      {/* 工具列 */}
      <div
        style={{
          position: 'sticky',
          top: (topBarRef.current?.offsetHeight ?? 56) + 8,
          zIndex: 9,
          margin: '-12px -12px 12px',
          padding: '8px 12px',
          background: 'linear-gradient(180deg,#fff7ed,#fffbeb)',
          borderBottom: '1px solid #fde68a',
          borderTopLeftRadius: 12,
          borderTopRightRadius: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap' as const
        }}
      >
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Self-Check</h3>

        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
          <label style={{ fontSize: 12, color: '#6b7280' }}>
            題型
            <select
              value={mode}
              onChange={e => setMode(e.currentTarget.value as QuizMode)}
              style={{ marginLeft: 6, border: '1px solid #e5e7eb', borderRadius: 6, padding: '2px 6px' }}
            >
              {/* 你的原始 13 類 */}
              <option value="en2zh">en2zh（英→中 單選）</option>
              <option value="zh2en">zh2en（中→英 單選）</option>
              <option value="cloze">cloze（句子填空 單選）</option>
              <option value="jigsaw">jigsaw（重組句）</option>
              <option value="reading">reading（閱讀）</option>
              <option value="reading_adapted">reading_adapted（改寫閱讀）</option>
              <option value="listening">listening（聽寫）</option>
              <option value="cloze_para_mc">cloze_para_mc（段落填空 單選）</option>
              <option value="word_fill_en2zh_input">word_fill_en2zh_input（英→中 輸入）</option>
              <option value="word_fill_zh2en_input">word_fill_zh2en_input（中→英 輸入）</option>
              <option value="sent_cloze_input">sent_cloze_input（句子填空 輸入）</option>
              <option value="para_cloze_input">para_cloze_input（段落填空 輸入）</option>
              <option value="translate_zh2en_input">translate_zh2en_input（中譯英 輸入）</option>

              {/* 保留你先前的錄音比對 */}
              <option value="readingAloud">readingAloud（唸讀錄音比對）</option>
            </select>
          </label>

          {mode !== 'readingAloud' && (
            <label style={{ fontSize: 12, color: '#6b7280' }}>
              題數
              <select
                value={qCount}
                onChange={e => setQCount(Number(e.currentTarget.value))}
                style={{ marginLeft: 6, border: '1px solid #e5e7eb', borderRadius: 6, padding: '2px 6px' }}
              >
                {[5, 10, 12, 15, 18, 20].map(n => (<option key={n} value={n}>{n}</option>))}
              </select>
            </label>
          )}

          <button type="button" onClick={startQuiz} style={{ ...barBtn, border:'1px solid #fcd34d' }}>
            開始
          </button>

          {submitted && quiz.some(isMC) && (
            <div style={{ fontWeight: 800, color: '#b45309' }}>
              得分：{score} / {quiz.filter(isMC).length}
            </div>
          )}
        </span>
      </div>

      {/* 唸讀（錄音比對） */}
      {mode === 'readingAloud' && (
        <div style={{ marginTop: 12 }}>
          <RecordComparePanel unitData={data} limit={qCount} />
        </div>
      )}

      {/* 其他題型 */}
      {mode !== 'readingAloud' && (
        <>
          {quiz.length === 0 ? (
            <div style={{ color: '#6b7280' }}>請選擇題型與題數後按「開始」。</div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {quiz.map((q, idx) => {
                const isChoice = isMC(q);
                const user = answers[idx] ?? '';

                return (
                  <div key={idx} style={{ border: '1px solid #e5e7eb', background: '#fff', borderRadius: 10, padding: 10 }}>
                    <div style={{ marginBottom: 6 }}>
                      <b>Q{idx + 1}.</b> {q.prompt}
                      {q.audioText && (
                        <button
                          type="button"
                          title="播放音訊"
                          onClick={() => speak(q.audioText!)}
                          style={{ marginLeft: 8, border:'1px solid #e5e7eb', background:'#fff', borderRadius:8, padding:'2px 6px', cursor:'pointer', fontSize:12 }}
                        >
                          🔊
                        </button>
                      )}
                    </div>

                    {isChoice ? (
                      <div style={{ display: 'grid', gap: 6 }}>
                        {q.options!.map(opt => {
                          const isCorrect = submitted && norm(opt) === norm(String(q.correct));
                          const isWrongPick = submitted && norm(user) === norm(opt) && !isCorrect;
                          return (
                            <label
                              key={opt}
                              style={{
                                display:'flex', alignItems:'center', gap:8, padding:'6px 8px',
                                border:'1px solid #e5e7eb', borderRadius:8,
                                background: isCorrect ? '#ecfdf5' : isWrongPick ? '#fef2f2' : '#fff'
                              }}
                            >
                              <input
                                type="radio"
                                name={`q-${idx}`}
                                value={opt}
                                checked={user === opt}
                                disabled={submitted}
                                onChange={() => setAnswers(s => ({ ...s, [idx]: opt }))}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gap: 6 }}>
                        <textarea
                          rows={q.type.includes('para_') ? 5 : 3}
                          placeholder="請在此輸入你的答案（交卷後顯示參考，不自動評分）"
                          value={user}
                          onChange={e => setAnswers(s => ({ ...s, [idx]: e.currentTarget.value }))}
                          style={{ width: '100%', border:'1px solid #e5e7eb', borderRadius:8, padding:8 }}
                        />
                      </div>
                    )}

                    {submitted && (
                      <div style={{ marginTop: 8, fontSize: 13, color: '#6b7280' }}>
                        {isChoice ? (
                          <>
                            正解：<b>{String(q.correct)}</b>
                            {q.explain ? <div style={{ marginTop: 4 }}>{q.explain}</div> : null}
                          </>
                        ) : (
                          <>
                            參考答案：<div style={{ marginTop: 4, color:'#374151' }}>{String(q.correct || '').trim() || '（本題為開放作答，無唯一標準答案）'}</div>
                            {q.explain ? <div style={{ marginTop: 4 }}>{q.explain}</div> : null}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {quiz.length > 0 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setSubmitted(true)}
                disabled={submitted}
                style={{ border:'1px solid #fbbf24', background:'#fff7ed', borderRadius:8, padding:'6px 12px', cursor: submitted ? 'not-allowed' : 'pointer', fontSize:12 }}
              >
                交卷批改
              </button>
              <button
                type="button"
                onClick={() => { setSubmitted(false); setAnswers({}); setQuiz(makeQuiz(qCount, mode)); }}
                style={{ border:'1px solid #e5e7eb', background:'#fff', borderRadius:8, padding:'6px 12px', cursor:'pointer', fontSize:12 }}
              >
                重做（同題型）
              </button>
              {submitted && quiz.some(isMC) && (
                <div style={{ marginLeft: 'auto', fontWeight: 800, color: '#b45309' }}>
                  得分：{score} / {quiz.filter(isMC).length}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
