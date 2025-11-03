'use client';

import React, { useMemo } from 'react';
import type { LearningGoal, RuleMatch, UnitData, FivePatternCounts } from '@/app/reading-links/_logic/grammarRules';
import {
  CATEGORIES,
  detectGrammarPointsFromPresentSections,
  deriveLearningGoalsFromPresentSections,
  classifyFiveSentencePatterns,
} from '@/app/reading-links/_logic/grammarRules';

type Props = {
  unitData: UnitData;
  topN?: number;
  className?: string;
};

function groupBy<T, K extends string | number | symbol>(arr: T[], key: (t: T) => K): Record<K, T[]> {
  return arr.reduce((acc, item) => {
    const k = key(item);
    (acc[k] ||= []).push(item);
    return acc;
  }, {} as Record<K, T[]>);
}

export default function CombinedUnitHighlight({ unitData, topN = 6, className }: Props) {
  // 僅掃「主體教材：Dialogue / Text / Reading」
  const det = useMemo(() => detectGrammarPointsFromPresentSections(unitData), [unitData]);
  const goals: LearningGoal[] = useMemo(
    () => deriveLearningGoalsFromPresentSections(unitData, topN),
    [unitData, topN]
  );

  // 五大句型（S/V/O/C）
  const five: FivePatternCounts = useMemo(() => classifyFiveSentencePatterns(unitData), [unitData]);

  // 視覺映射
  const categoryLabel = useMemo(
    () => Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label] as const)),
    []
  );

  const byCategory = useMemo(() => groupBy<RuleMatch, string>(det.matches, (m) => m.category), [det]);

  return (
    <aside className={className} aria-label="Unit highlights">
      {/* 五大句型＋階段要項（頂部摘要條） */}
      <div
        style={{
          display: 'grid',
          gap: 8,
          border: '1px solid #e5e7eb',
          borderRadius: 12,
          padding: 12,
          background: '#fff',
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>五大句型</span>
          <span style={{ fontSize: 12, color: '#6b7280' }}>（僅分析 Dialogue / Text / Reading）</span>
        </div>
        <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          <PatternPill label="S + V" count={five.SV} />
          <PatternPill label="S + V + O" count={five.SVO} />
          <PatternPill label="S + V + IO + DO" count={five.SVIODO} />
          <PatternPill label="S + V + O + C" count={five.SVOC} />
          <PatternPill label="S + V + C" count={five.SVC} />
        </div>
      </div>

      {/* 區塊標題：學習目標（彙整） */}
      <h2 style={{ fontSize: 18, fontWeight: 800, margin: '16px 0 8px' }}>學習目標（彙整）</h2>

      {/* Top-N 規則（僅主體教材統計） */}
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {goals.length === 0 && <li>（此單元的 Dialogue/Text/Reading 未偵測到規則命中）</li>}
        {goals.map((g) => (
          <li key={g.ruleId} style={{ margin: '4px 0' }}>
            <span style={{ fontWeight: 700 }}>{g.label}</span>
            <span style={{ marginLeft: 6, color: '#6b7280' }}>
              [{g.stage}/{g.category}] ×{g.count}
            </span>
          </li>
        ))}
      </ol>

      {/* 分隔線 */}
      <hr style={{ margin: '16px 0', border: 0, borderTop: '1px solid #e5e7eb' }} />

      <h3 style={{ fontSize: 16, fontWeight: 800, margin: '8px 0' }}>
        語法重點（套用 Stage 與 S/V/O/C 濾鏡）
      </h3>

      {/* 依分類列出（僅顯示有命中的分類） */}
      <div style={{ display: 'grid', gap: 8 }}>
        {Object.entries(byCategory).map(([cat, arr]) => {
          if (!arr?.length) return null;
          return (
            <section key={cat} aria-label={`Category ${cat}`} style={{}}>
              <header style={{ fontWeight: 700, marginBottom: 4 }}>
                {categoryLabel[cat as keyof typeof categoryLabel] ?? cat}
              </header>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {arr.slice(0, 10).map((m, idx) => (
                  <li key={`${m.ruleId}-${idx}`} style={{ lineHeight: 1.6 }}>
                    <span style={{ fontWeight: 600 }}>{m.label}</span>
                    <span style={{ marginLeft: 6, color: '#6b7280' }}>
                      [{m.stage}/{m.category}]
                    </span>
                    {m.explanation && (
                      <span style={{ marginLeft: 6, color: '#374151' }}>— {m.explanation}</span>
                    )}
                  </li>
                ))}
                {arr.length > 10 && (
                  <li style={{ color: '#6b7280' }}>… 其餘 {arr.length - 10} 筆略</li>
                )}
              </ul>
            </section>
          );
        })}
        {Object.keys(byCategory).length === 0 && (
          <div style={{ color: '#6b7280' }}>（無分類命中）</div>
        )}
      </div>

      {/* 尾註 */}
      <p style={{ marginTop: 12, color: '#6b7280', fontSize: 12 }}>
        ※ 統計僅來自此單元的 Dialogue / Text / Reading 英文原文，已排除單字表、例句、圖片說明等。
      </p>
    </aside>
  );
}

function PatternPill({ label, count }: { label: string; count: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        border: '1px solid #e5e7eb',
        borderRadius: 999,
        padding: '6px 10px',
        background: '#f9fafb',
      }}
      title={label}
    >
      <span style={{ fontWeight: 700 }}>{label}</span>
      <span
        style={{
          marginLeft: 'auto',
          minWidth: 28,
          height: 24,
          borderRadius: 999,
          border: '1px solid #e5e7eb',
          background: '#fff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
        }}
      >
        {count}
      </span>
    </div>
  );
}
