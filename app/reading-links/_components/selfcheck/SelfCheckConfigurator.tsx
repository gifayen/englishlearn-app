// app/reading-links/_components/selfcheck/SelfCheckConfigurator.tsx
"use client";

import React, { useMemo } from "react";

/** 五大類 */
export type SelfCheckCategory = "選擇" | "填空" | "書寫" | "聽寫" | "念讀";
/** 範圍（資料來源） */
export type SelfCheckScope = "全部" | "對話" | "課文" | "閱讀";

/** 題型定義（14 類） */
export type SelfCheckTypeId =
  // 選擇（5）
  | "single_choice"        // 單選題
  | "multiple_select"      // 複選題
  | "true_false"           // 是非題
  | "match_pairs"          // 配對題（A/B 欄）
  | "order_sequence"       // 順序題（重排）
  // 填空（4）
  | "cloze_single"         // 單一填空（句子一格）
  | "cloze_multi"          // 多格填空（句子/短文多格）
  | "word_bank_cloze"      // 單字庫填空（詞庫選填）
  | "grammar_fix"          // 文法改錯（找錯填正）
  // 書寫（3）
  | "short_answer"         // 短答（關鍵字/短句）
  | "rewrite_transform"    // 句型轉換/改寫
  | "translation_zh_en"    // 翻譯（中→英 或 英→中）
  // 聽寫（1）
  | "dictation_fill"       // 聽寫填空（聽音填字）
  // 念讀（1）
  | "read_aloud";          // 朗讀（錄音/即時評分）

/** 題型的中英文標籤與歸類 */
const QUESTION_TYPE_META: Record<
  SelfCheckTypeId,
  { label: string; category: SelfCheckCategory; hint?: string }
> = {
  // 選擇
  single_choice:     { label: "單選題",  category: "選擇", hint: "每題 1 個正解" },
  multiple_select:   { label: "複選題",  category: "選擇", hint: "每題 2+ 個正解" },
  true_false:        { label: "是非題",  category: "選擇" },
  match_pairs:       { label: "配對題（A/B 欄）", category: "選擇", hint: "字詞/定義/圖片 配對" },
  order_sequence:    { label: "順序題（重排）", category: "選擇", hint: "句序/步驟重排" },

  // 填空
  cloze_single:      { label: "單一填空", category: "填空" },
  cloze_multi:       { label: "多格填空", category: "填空", hint: "句子或短文多個空格" },
  word_bank_cloze:   { label: "詞庫填空（Word Bank）", category: "填空", hint: "提供選項再填入" },
  grammar_fix:       { label: "文法改錯", category: "填空", hint: "找出錯誤並填正確答案" },

  // 書寫
  short_answer:      { label: "短答題", category: "書寫", hint: "關鍵字或短句作答" },
  rewrite_transform: { label: "句型改寫", category: "書寫", hint: "如：合併句、被動改寫" },
  translation_zh_en: { label: "翻譯（中↔英）", category: "書寫" },

  // 聽寫
  dictation_fill:    { label: "聽寫填空", category: "聽寫", hint: "播放音檔→填字" },

  // 念讀
  read_aloud:        { label: "朗讀", category: "念讀", hint: "錄音並比對目標句" },
};

/** 各類別的可選題型清單（由上方 meta 自動彙整） */
const CATEGORY_TO_TYPES: Record<SelfCheckCategory, SelfCheckTypeId[]> = (() => {
  const map: Record<SelfCheckCategory, SelfCheckTypeId[]> = {
    選擇: [],
    填空: [],
    書寫: [],
    聽寫: [],
    念讀: [],
  };
  (Object.keys(QUESTION_TYPE_META) as SelfCheckTypeId[]).forEach((id) => {
    const cat = QUESTION_TYPE_META[id].category;
    map[cat].push(id);
  });
  return map;
})();

/** 匯出給外部的設定值 */
export type SelfCheckConfig = {
  category: SelfCheckCategory;
  type: SelfCheckTypeId;
  scope: SelfCheckScope;
};

/** 預設值：選擇→單選題，範圍→全部 */
const DEFAULT_CONFIG: SelfCheckConfig = {
  category: "選擇",
  type: "single_choice",
  scope: "全部",
};

type Props = {
  /** 受控值（可不傳，則使用內部 state） */
  value?: SelfCheckConfig;
  /** 回傳設定 */
  onChange?: (cfg: SelfCheckConfig) => void;
  /** 是否禁用 */
  disabled?: boolean;
  /** 顯示標題（預設顯示） */
  showHeader?: boolean;
};

/**
 * SelfCheckConfigurator
 * - 三個下拉：類別 → 題型（依類別動態） → 範圍
 * - 輕量無依賴，Tailwind 造型，可直接放進任何面板
 *
 * 使用方式：
 * <SelfCheckConfigurator value={cfg} onChange={setCfg} />
 */
export default function SelfCheckConfigurator({
  value,
  onChange,
  disabled,
  showHeader = true,
}: Props) {
  const cfg = value ?? DEFAULT_CONFIG;

  const typeOptions = useMemo<SelfCheckTypeId[]>(() => {
    return CATEGORY_TO_TYPES[cfg.category] ?? [];
  }, [cfg.category]);

  // 若目前 type 與類別不相容，回退到第一個
  const safeType =
    typeOptions.includes(cfg.type) ? cfg.type : typeOptions[0] ?? "single_choice";

  const emit = (patch: Partial<SelfCheckConfig>) => {
    const next: SelfCheckConfig = {
      ...cfg,
      ...patch,
    };
    // 類別改變時，自動重設題型到該類別的第一個
    if (patch.category) {
      const nextTypes = CATEGORY_TO_TYPES[patch.category];
      next.type = nextTypes?.[0] ?? next.type;
    }
    onChange?.(next);
  };

  return (
    <div className="w-full rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      {showHeader && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-800">SELF-CHECK 出題設定</h3>
          <span className="text-xs text-gray-500">共 5 類 14 題型</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* 類別 */}
        <div className="flex flex-col">
          <label className="mb-1 text-sm font-medium text-gray-700">題型類別</label>
          <select
            value={cfg.category}
            onChange={(e) => emit({ category: e.target.value as SelfCheckCategory })}
            disabled={disabled}
            className="h-10 rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-indigo-500"
          >
            {(["選擇", "填空", "書寫", "聽寫", "念讀"] as SelfCheckCategory[]).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            依此類別篩出對應題型（例如：選擇 → 單選/複選/配對/重排…）
          </p>
        </div>

        {/* 題型（依類別變動） */}
        <div className="flex flex-col">
          <label className="mb-1 text-sm font-medium text-gray-700">題型</label>
          <select
            value={safeType}
            onChange={(e) => emit({ type: e.target.value as SelfCheckTypeId })}
            disabled={disabled}
            className="h-10 rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-indigo-500"
          >
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_META[t].label}
              </option>
            ))}
          </select>
          <p className="mt-1 min-h-[1.25rem] text-xs text-gray-500">
            {QUESTION_TYPE_META[safeType]?.hint ?? ""}
          </p>
        </div>

        {/* 範圍 */}
        <div className="flex flex-col">
          <label className="mb-1 text-sm font-medium text-gray-700">出題範圍</label>
          <select
            value={cfg.scope}
            onChange={(e) => emit({ scope: e.target.value as SelfCheckScope })}
            disabled={disabled}
            className="h-10 rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-indigo-500"
          >
            {(["全部", "對話", "課文", "閱讀"] as SelfCheckScope[]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            指向你的三個檔源：對話／課文／閱讀；「全部」會綜合三者。
          </p>
        </div>
      </div>

      {/* 簡易預覽列 */}
      <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-white px-2 py-1 ring-1 ring-gray-200">
            類別：<b>{cfg.category}</b>
          </span>
          <span className="rounded-md bg-white px-2 py-1 ring-1 ring-gray-200">
            題型：<b>{QUESTION_TYPE_META[safeType].label}</b>
          </span>
          <span className="rounded-md bg-white px-2 py-1 ring-1 ring-gray-200">
            範圍：<b>{cfg.scope}</b>
          </span>
        </div>
      </div>
    </div>
  );
}
