"use client";

import * as React from "react";
import type { UnitData } from "@/app/reading-links/_types/unit";

/** =============== 內嵌的暫時工具函式（可日後抽到 /_logic） =============== */
type LearningGoal = { id: string; title: string; items?: string[] };
type HighlightItem = { id: string | number; text: string; note?: string };

function deriveLearningGoalsFromUnit(data: UnitData, maxCount = 8): LearningGoal[] {
  if (!data) return [];
  const goals: LearningGoal[] = [];

  const raw: string[] = [
    ...(Array.isArray((data as any).goals) ? (data as any).goals : []),
    ...(Array.isArray((data as any).objectives) ? (data as any).objectives : []),
    ...(Array.isArray((data as any).meta?.learningGoals) ? (data as any).meta.learningGoals : []),
  ]
    .filter((s) => typeof s === "string")
    .map((s) => s.trim())
    .filter(Boolean);

  if (raw.length === 0 && Array.isArray((data as any).sections)) {
    try {
      const titles = (data as any).sections
        .map((s: any) => s?.title)
        .filter((t: any) => typeof t === "string")
        .slice(0, maxCount);
      for (let i = 0; i < titles.length; i++) {
        goals.push({ id: `sec-${i}`, title: titles[i] });
      }
      return goals.slice(0, maxCount);
    } catch {}
  }

  for (let i = 0; i < raw.length && goals.length < maxCount; i++) {
    goals.push({ id: `goal-${i + 1}`, title: raw[i] });
  }
  return goals.slice(0, maxCount);
}

function computePresentOnlyHighlight(data: UnitData): HighlightItem[] {
  if (!data) return [];

  const fromHighlights = Array.isArray((data as any).highlights)
    ? (data as any).highlights
        .filter((h: any) => h && (h.present === true || h.tag === "present"))
        .map((h: any, idx: number) => ({
          id: h.id ?? `h-${idx}`,
          text: String(h.text ?? h.content ?? "").trim(),
          note: typeof h.note === "string" ? h.note : undefined,
        }))
        .filter((x: any) => x.text)
    : [];

  if (fromHighlights.length > 0) return fromHighlights;

  const items: HighlightItem[] = [];
  if (Array.isArray((data as any).sections)) {
    (data as any).sections.forEach((sec: any, sIdx: number) => {
      const bucket =
        Array.isArray(sec?.paragraphs) ? sec.paragraphs :
        Array.isArray(sec?.lines) ? sec.lines : [];

      bucket.forEach((p: any, pIdx: number) => {
        const isPresent =
          p?.present === true || p?.tense === "present" || p?.tag === "present";
        const text = String(p?.text ?? p?.content ?? "").trim();
        if (isPresent && text) {
          items.push({
            id: `s${sIdx}-p${pIdx}`,
            text,
            note: typeof p?.note === "string" ? p.note : undefined,
          });
        }
      });
    });
  }
  return items;
}
/** ====================================================================== */

type Props = { open: boolean; onClose: () => void; data: UnitData };

export default function UnitHighlightModal({ open, onClose, data }: Props) {
  // ✅ 所有 hooks 置頂，確保呼叫順序固定（避免 Hooks 順序錯誤）
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const goals = React.useMemo(
    () => (open && mounted && data ? deriveLearningGoalsFromUnit(data, 8) : []),
    [open, mounted, data]
  );
  const items = React.useMemo(
    () => (open && mounted && data ? computePresentOnlyHighlight(data) : []),
    [open, mounted, data]
  );

  // 只在 open + mounted 才渲染 UI
  if (!open || !mounted) return null;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999]">
      {/* 黑色遮罩：擋掉整個頁面、只剩此框框 */}
      <div className="absolute inset-0 bg-black/70" onClick={onClose} aria-hidden="true" />

      {/* 中央唯一白框 */}
      <div className="absolute left-1/2 top-1/2 w-[min(960px,92vw)] max-h-[86vh] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
        {/* 標題列 */}
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Unit Highlight</h2>
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            關閉
          </button>
        </div>

        {/* 學習目標 */}
        {goals.length > 0 && (
          <section className="mb-6">
            <h3 className="mb-2 text-base font-medium">本單元學習目標</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
              {goals.map((g) => (
                <li key={g.id}>
                  <span className="font-medium">{g.title}</span>
                  {g.items && g.items.length > 0 && (
                    <ul className="mt-1 list-[circle] pl-5">
                      {g.items.map((s, i) => (
                        <li key={i} className="text-gray-600">
                          {s}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Present-only 重點 */}
        <section>
          <h3 className="mb-2 text-base font-medium">本課重點（Present-only）</h3>
          {items.length === 0 ? (
            <p className="text-sm text-gray-500">目前沒有可顯示的重點。</p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {items.map((it) => (
                <li key={it.id} className="p-3 text-sm">
                  <p className="leading-6">{it.text}</p>
                  {it.note && <p className="mt-1 text-gray-500">備註：{it.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
