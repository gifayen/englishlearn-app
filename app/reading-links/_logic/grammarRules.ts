// app/reading-links/_logic/grammarRules.ts
// 統一對外 API：
// - CATEGORIES / type Category / type Stage
// - detectGrammarPointsFromPresentSections(unit)
// - deriveLearningGoalsFromPresentSections(unit, topN)
// - classifyFiveSentencePatterns(unit | string)
// 兼容舊介面：detectGrammarPointsFromUnit / deriveLearningGoalsFromUnit

// ===== 1) 基本型別 =====
export type Stage = 'JH' | 'SH';

export type Category =
  | 'Tense'
  | 'Modal'
  | 'Voice'
  | 'RelativeClause'
  | 'NounClause'
  | 'AdverbClause'
  | 'Conditional'
  | 'Comparison'
  | 'Gerund/Infinitive'
  | 'Participle'
  | 'Inversion'
  | 'Subjunctive'
  | 'Article/Quantifier'
  | 'Preposition'
  | 'Linking/Patterns'
  | 'PhrasalVerb'
  | 'Other';

export const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'Tense', label: '時態' },
  { key: 'Modal', label: '情態' },
  { key: 'Voice', label: '被動' },
  { key: 'RelativeClause', label: '關係子句' },
  { key: 'NounClause', label: '名詞子句' },
  { key: 'AdverbClause', label: '副詞子句' },
  { key: 'Conditional', label: '條件句' },
  { key: 'Comparison', label: '比較' },
  { key: 'Gerund/Infinitive', label: 'V-ing/to VR' },
  { key: 'Participle', label: '分詞構句' },
  { key: 'Inversion', label: '倒裝' },
  { key: 'Subjunctive', label: '虛擬' },
  { key: 'Article/Quantifier', label: '冠詞/量詞' },
  { key: 'Preposition', label: '介系詞' },
  { key: 'Linking/Patterns', label: '句型' },
  { key: 'PhrasalVerb', label: '片語動詞' },
  { key: 'Other', label: '其他' },
];

export type UnitData = {
  dialogues?: Record<string, { speaker: string; en: string; zh?: string }[]>;
  text?: { en?: string; zh?: string; vocabulary?: any[] };
  reading?: { en?: string; zh?: string; vocabulary?: any[] };
};

export type RuleMatch = {
  ruleId: string;
  label: string;
  category: Category;
  stage: Stage;
  start: number;
  end: number;
  explanation?: string;
};

export type LearningGoal = {
  ruleId: string;
  label: string;
  category: Category;
  stage: Stage;
  count: number;
};

// ===== 2) 載入編譯後的規則 JSON（唯一來源） =====
// 檔案路徑：app/reading-links/_logic/grammar_rules_compiled.json
// @ts-ignore
import compiledJson from './grammar_rules_compiled.json';

export type CompiledGoal = {
  id: string;
  label: string;
  description?: string;
  category?: Category;
  stage?: Stage;
};

export type CompiledPoint = {
  rule_id: string;
  label: string;
  category?: Category;
  stage?: Stage;
  patterns?: string[];   // 經驗則比對樣式
  pattern?: string;      // 早期資料的單一 pattern 欄位
  explanation?: string;
  explain?: string;      // 早期欄位名稱相容
};

export type CompiledStage = {
  key: string;         // 例 "G7_1"
  label: string;       // 例 "國一上"
  stage: Stage;        // 'JH' | 'SH'
  goals: CompiledGoal[];
  grammar_points: CompiledPoint[];
};

type CompiledFile = {
  version: number;
  generatedAt: string;
  stages: CompiledStage[];
};

const RAW_DATA: CompiledFile =
  (compiledJson as CompiledFile) ?? { version: 1, generatedAt: '', stages: [] };

// 對外提供唯一的學段清單常數（保持只有一份）
export const ALL_STAGES: CompiledStage[] = Array.isArray(RAW_DATA?.stages) ? RAW_DATA.stages : [];

// 若未來擴到高中再補更精確邏輯；目前七～九年級都視為國中（JH）
export const STAGE_MAP_TO_SCHOOL = (_k: string): Stage => 'JH';

// 便利取用
export function getStage(key: string): CompiledStage | undefined {
  return ALL_STAGES.find((s) => s.key === key);
}

// ===== 3) 規則庫建置：把 patterns 轉為 regex =====
type NormRule = {
  ruleId: string;
  label: string;
  category: Category;
  stage: Stage;
  explanation?: string;
  regexes: RegExp[];
};

const SAFE = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 把半結構 pattern 轉為較寬鬆的 regex；若已含明顯 regex meta，直接使用
function compilePatternsToRegexes(patterns?: string[]): RegExp[] {
  if (!Array.isArray(patterns)) return [];
  const regs: RegExp[] = [];

  for (const raw of patterns) {
    const src = (raw ?? '').trim();
    if (!src) continue;

    // 若本身像是正則（含 meta），盡量直接採用
    const looksRegex = /[.*+?^${}()|[\]\\]/.test(src.replace(/\s/g, ''));
    if (looksRegex) {
      try {
        regs.push(new RegExp(src, 'i'));
        continue;
      } catch {
        // 落回寬鬆處理
      }
    }

    // 置換常見占位符
    let p = src;
    p = p.replace(/\bVpp\b/gi, '(?:\\w+ed|\\w+en|been|gone|done)');
    p = p.replace(/\bV-ed\b/gi, '\\w+ed');
    p = p.replace(/\bS\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bV\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bO\b/gi, '.+?');
    p = p.replace(/\bC\b/gi, '.+?');
    p = p.replace(/\bAdj\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bAdv\b/gi, '\\b\\w+\\b');

    // have/has → (have|has)
    p = p.replace(/\b([A-Za-z]+)\/([A-Za-z]+)\b/g, '($1|$2)');

    // A + B → A\s+B
    p = p.replace(/\s*\+\s*/g, '\\s+');

    // 暫存我們插入的片段，再做跳脫
    const keepers: string[] = [];
    let tmp = p.replace(/\((?:[^)]+)\)|\\s\+|\.\+\?|\\w\+\w*|\\b/g, (m) => {
      keepers.push(m);
      return `__K${keepers.length - 1}__`;
    });
    tmp = SAFE(tmp);
    tmp = tmp.replace(/__K(\d+)__/g, (_, i) => keepers[Number(i)]);

    try {
      regs.push(new RegExp(tmp, 'i'));
    } catch {
      // 再不行就做純文字包含
      regs.push(new RegExp(SAFE(src), 'i'));
    }
  }
  return regs;
}

// 建立 RULES（一次性）
const RULES: NormRule[] = (() => {
  const rules: NormRule[] = [];
  for (const st of ALL_STAGES) {
    const stageTag = (st.stage ?? STAGE_MAP_TO_SCHOOL(st.key)) as Stage;
    const items = Array.isArray(st.grammar_points) ? st.grammar_points : [];
    for (const gp of items) {
      const ruleId = gp.rule_id || `r_${st.key}_${gp.label ?? 'no_label'}`;
      const label = gp.label ?? 'Unnamed';
      const category = (gp.category ?? 'Other') as Category;
      const explanation = gp.explanation ?? gp.explain ?? undefined;
      const patt = gp.patterns ?? (gp.pattern ? [gp.pattern] : []);
      let regexes = compilePatternsToRegexes(patt);

      // 落回：用 label / explanation 粗比對
      if (!regexes.length) {
        const seed = [label, explanation].filter(Boolean).join(' ');
        if (seed.trim()) {
          try {
            regexes = [new RegExp(SAFE(seed), 'i')];
          } catch {
            /* ignore */
          }
        }
      }

      // 沒有任何可比對 regex 的規則就略過
      if (!regexes.length) continue;

      rules.push({ ruleId, label, category, stage: stageTag, explanation, regexes });
    }
  }
  return rules;
})();

// ===== 4) 主體教材抽取（Dialogue/Text/Reading） =====
const MAIN_KEYS = [
  'dialogue', 'dialogs', 'dialog', 'conversation',
  'text', 'passage',
  'reading', 'readings',
  'main',
];

function getDialogueText(u: UnitData): string {
  if (!u?.dialogues) return '';
  const parts: string[] = [];
  Object.values(u.dialogues).forEach((lines) => lines.forEach((l) => l?.en && parts.push(l.en)));
  return parts.join('\n').trim();
}
function getTextText(u: UnitData): string { return (u?.text?.en ?? '').trim(); }
function getReadingText(u: UnitData): string { return (u?.reading?.en ?? '').trim(); }

// 嘗試從「可能的結構」取出主體文字，容忍大小寫和不同命名
function pickMainTexts(unitData: any): string {
  const bucket: string[] = [];

  if (unitData?.presentSections && typeof unitData.presentSections === 'object') {
    for (const [k, v] of Object.entries(unitData.presentSections)) {
      const kk = k.toLowerCase();
      if (!MAIN_KEYS.some((m) => kk.includes(m))) continue;
      if (!v) continue;
      if (typeof (v as any).text === 'string') bucket.push((v as any).text);
      if (Array.isArray((v as any).texts)) bucket.push(...((v as any).texts as string[]));
      if (typeof (v as any).content === 'string') bucket.push((v as any).content);
    }
  }

  if (Array.isArray(unitData?.sections)) {
    for (const sec of unitData.sections) {
      const kk = (sec?.type ?? sec?.kind ?? '').toLowerCase();
      if (MAIN_KEYS.some((m) => kk.includes(m))) {
        if (typeof sec?.text === 'string') bucket.push(sec.text);
        if (Array.isArray(sec?.texts)) bucket.push(...sec.texts);
        if (typeof sec?.content === 'string') bucket.push(sec.content);
      }
    }
  }

  // 平鋪容錯
  for (const k of Object.keys(unitData ?? {})) {
    const kk = k.toLowerCase();
    if (MAIN_KEYS.some((m) => kk.includes(m))) {
      const v = (unitData as any)[k];
      if (typeof v === 'string') bucket.push(v);
      if (Array.isArray(v)) bucket.push(...(v.filter((x: any) => typeof x === 'string')));
      if (typeof v?.text === 'string') bucket.push(v.text);
      if (Array.isArray(v?.texts)) bucket.push(...v.texts);
    }
  }

  // 直接使用明確欄位（若提供 UnitData）
  if (typeof unitData === 'object') {
    const u = unitData as UnitData;
    const direct = [getDialogueText(u), getTextText(u), getReadingText(u)].filter(Boolean);
    bucket.push(...direct);
  }

  // 去重＋合併
  return Array.from(new Set(bucket.filter(Boolean))).join('\n');
}

// ===== 5) 規則偵測（只看主體教材） =====
export function detectGrammarPointsFromPresentSections(unit: UnitData | string): { matches: RuleMatch[] } {
  const text =
    typeof unit === 'string'
      ? unit
      : pickMainTexts(unit);

  const matches: RuleMatch[] = [];
  if (!text?.trim()) return { matches };

  for (const r of RULES) {
    if (!r.regexes?.length) continue;
    for (const rx of r.regexes) {
      rx.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(text))) {
        const start = Math.max(0, m.index);
        const end = Math.min(text.length, start + (m[0]?.length || 1));
        matches.push({
          ruleId: r.ruleId,
          label: r.label,
          category: r.category,
          stage: r.stage,
          start,
          end,
          explanation: r.explanation,
        });
        // 防止 0 長度卡死
        if (rx.lastIndex === m.index) rx.lastIndex++;
      }
    }
  }
  return { matches };
}

// ===== 6) 學習目標：由命中回推 Top-N（無命中才 fallback JSON 目標） =====
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function deriveLearningGoalsFromPresentSections(unit: UnitData, topN = 6): LearningGoal[] {
  const det = detectGrammarPointsFromPresentSections(unit).matches;

  if (det.length > 0) {
    const map = new Map<string, LearningGoal>();
    for (const m of det) {
      const cur = map.get(m.ruleId) ?? {
        ruleId: m.ruleId,
        label: m.label,
        category: m.category,
        stage: m.stage,
        count: 0,
      };
      cur.count += 1;
      map.set(m.ruleId, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category) || a.label.localeCompare(b.label))
      .slice(0, clamp(topN, 1, 20));
  }

  // 完全沒命中：以 JSON 內建 goals 為備援（count = 0）
  const fallback: LearningGoal[] = [];
  for (const st of ALL_STAGES) {
    const stageTag = (st.stage ?? STAGE_MAP_TO_SCHOOL(st.key)) as Stage;
    for (const g of st.goals ?? []) {
      fallback.push({
        ruleId: g.id ?? `${st.key}:${g.label}`,
        label: g.label,
        category: (g.category ?? 'Other') as Category,
        stage: (g.stage ?? stageTag) as Stage,
        count: 0,
      });
    }
  }
  return fallback.slice(0, clamp(topN, 1, 20));
}

// ===== 7) 五大句型（S/V/O/C/IO/DO）簡易偵測 =====
export type FivePatternCounts = {
  SV: number;       // S + V
  SVO: number;      // S + V + O
  SVIODO: number;   // S + V + IO + DO
  SVOC: number;     // S + V + O + C
  SVC: number;      // S + V + C
};

const LINKING_BE = /\b(am|is|are|was|were|be|been|being)\b/i;
const LINKING_VERBS = /\b(appear|seem|become|feel|look|sound|smell|taste|remain|stay|keep|grow|turn|prove|get)\b/i;
const PRON_OBJ = /\b(me|you|him|her|it|us|them)\b/i;
const COMMON_DT = /\b(a|an|the|this|that|these|those|my|your|his|her|its|our|their|some|any|no|each|every|few|little|many|much)\b/i;
const PREP_TO_FOR = /\b(to|for)\b/i;

function splitSentences(text: string) {
  return !text
    ? []
    : text
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])|[\n\r]+/g)
        .map((s) => s.trim())
        .filter(Boolean);
}

// 非嚴格句法分析；實務啟發式（針對教材文字）
function classifySentencePattern(sentence: string): keyof FivePatternCounts {
  const s = sentence.replace(/\s+/g, ' ').trim();
  if (!s) return 'SV';

  // 連綴句（SVC）
  if (LINKING_BE.test(s) || LINKING_VERBS.test(s)) {
    return 'SVC';
  }

  // SVIODO：及物 + 兩個名詞片語或 + to/for N
  if (/\b(give|send|show|buy|teach|tell|offer|lend|pay|write|make|bring)\b/i.test(s)) {
    if (PREP_TO_FOR.test(s) && /(?:to|for)\s+\w+/.test(s)) return 'SVIODO';
    if (PRON_OBJ.test(s) && /(?:\b[a-z]+\b\s+){1,3}\b[a-z]+\b/i.test(s)) return 'SVIODO';
  }

  // SVOC：make/keep/leave/find/consider/call/name/elect...
  if (/\b(make|keep|leave|find|consider|call|name|paint|elect|appoint|drive|turn)\b/i.test(s)) {
    if (/\b(make|find|consider|call|name|elect|appoint)\b\s+\w+(?:\s+\w+)?\s+\b(\w+ly|\w+ed|\w+en|\w+ful|\w+ous|\w+ive|\w+al|[A-Za-z]+)\b/i.test(s)) {
      return 'SVOC';
    }
  }

  // 一般及物（SVO）
  if (/\b\w+(?:s|ed|ing)?\b\s+(?:\b\w+\b\s+){0,2}(?:\b\w+\b)/i.test(s) && (PRON_OBJ.test(s) || COMMON_DT.test(s))) {
    return 'SVO';
  }

  return 'SV';
}

export function classifyFiveSentencePatterns(unitOrText: UnitData | string): FivePatternCounts {
  const text =
    typeof unitOrText === 'string'
      ? unitOrText
      : pickMainTexts(unitOrText);

  const sents = splitSentences(text);
  const out: FivePatternCounts = { SV: 0, SVO: 0, SVIODO: 0, SVOC: 0, SVC: 0 };
  sents.forEach((s) => {
    const k = classifySentencePattern(s);
    out[k] += 1;
  });
  return out;
}

// ===== 8) 健檢：快速檢視規則載入與可比對性 =====
export function sanityCheckGrammar(): void {
  const totalStages = ALL_STAGES.length;
  const totalRules = RULES.length;
  const rulesWithRegex = RULES.filter(r => r.regexes.length > 0).length;
  const sample = RULES.slice(0, 5).map(r => ({
    ruleId: r.ruleId,
    label: r.label,
    regexCount: r.regexes.length,
    exampleRegex: r.regexes[0]?.toString()
  }));
  // 在瀏覽器主控台：
  // > sanityCheckGrammar()
  console.table(sample);
  console.info(`[Grammar] stages=${totalStages}, rules=${totalRules}, usable=${rulesWithRegex}`);
}

// ===== 9) 舊版別名（保留相容性） =====
export const detectGrammarPointsFromUnit = detectGrammarPointsFromPresentSections;
export function deriveLearningGoalsFromUnit(unit: UnitData, topN = 10) {
  return deriveLearningGoalsFromPresentSections(unit, topN);
}
