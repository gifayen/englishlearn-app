// app/reading-links/_logic/annotate.ts
// 決定性（deterministic）的簡化版規則與標註器：不使用 Math.random / Date.now

// ❌ 這個檔不需要用到 grammarRules 的匯入，移除以減少 bundle
// import { RULES, type GrammarRule } from '../_logic/grammarRules';
// import { detectGrammarPointsFromUnit, deriveLearningGoalsFromUnit, type RuleMatch, type LearningGoal } from '../_logic/grammarRules';

export type GramTag =
  // 句型（給 resolveTags 對應）
  | 'sv' | 'svo' | 'svc' | 'svio'
  // 片段標籤
  | 'S' | 'V' | 'O' | 'C' | 'ADV'
  // 難度/等級
  | 'L1' | 'L2' | 'L3';

export type SpanAnno = {
  start: number;
  end: number;
  text: string;
  tags: GramTag[]; // 片段的語法標籤（可多個）
};

export type SentenceAnno = {
  text: string;
  tags: GramTag[]; // 句層級的句型/難度標籤
  spans: SpanAnno[];
};

// ====== 句型定義（供 UI 對應用） ======
export type RuleDef = {
  id: 'sv' | 'svo' | 'svc' | 'svio';  // 句型標籤
  title: string;
  level?: 'L1' | 'L2' | 'L3';
  description?: string;
  examples?: string[];
};

// 你可以擴充 examples / description
export const ruleDefs: RuleDef[] = [
  { id: 'sv',   title: 'S + V',             level: 'L1', examples: ['I run.'] },
  { id: 'svo',  title: 'S + V + O',         level: 'L1', examples: ['I like apples.'] },
  { id: 'svc',  title: 'S + V + C',         level: 'L2', examples: ['He is tall.'] },
  { id: 'svio', title: 'S + V + IO + DO',   level: 'L3', examples: ['She gave me a book.'] },
];

// 讓 UI 以「標籤陣列」查回定義（只對應句型標籤）
export function resolveTags(tags: readonly string[] | undefined | null): RuleDef[] {
  if (!tags?.length) return [];
  const set = new Set<string>(tags);
  return ruleDefs.filter(def => set.has(def.id));
}

// ====== 斷句（決定性、簡單版） ======
function splitSentencesDeterministic(text: string): string[] {
  const parts = text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : (text.trim() ? [text.trim()] : []);
}

// ====== 粗略判斷句型（決定性、啟發式） ======
function guessPatternTags(s: string): { sentTags: GramTag[]; spans: SpanAnno[] } {
  const text = s;
  const lower = text.toLowerCase();

  // 動詞/句型線索（簡化示例）
  const isCopula = /\b(is|am|are|was|were)\b/.test(lower);
  const hasVerb = isCopula || /\b(run|runs|like|likes|play|plays|see|sees|gave|give|gives|have|has)\b/.test(lower);
  const hasObjectCue = /\b(a|an|the|my|your|his|her)\s+\w+/.test(lower) || /\bme|you|him|her|them|us\b/.test(lower);

  const sentTags: GramTag[] = [];
  if (isCopula) {
    sentTags.push('svc', 'L2');
  } else if (/\b(give|gives|gave|send|sends|sent|show|shows|showed)\b/.test(lower) && /\b(to|for)\b/.test(lower)) {
    sentTags.push('svio', 'L3');
  } else if (/\b(like|likes|see|sees|play|plays|have|has)\b/.test(lower) && hasObjectCue) {
    sentTags.push('svo', 'L1');
  } else if (hasVerb) {
    sentTags.push('sv', 'L1');
  } else {
    sentTags.push('L1'); // 沒偵測到動詞：保守標 L1
  }

  const spans: SpanAnno[] = [];

  // 主語（第一個詞或常見代詞）
  const subjMatch = text.match(/\b(I|You|He|She|We|They|[A-Z][a-z]+)\b/);
  if (subjMatch) {
    spans.push({
      start: subjMatch.index!,
      end: subjMatch.index! + subjMatch[0].length,
      text: subjMatch[0],
      tags: ['S'],
    });
  }

  // 動詞
  const verbMatch = lower.match(/\b(is|am|are|was|were|run|runs|like|likes|play|plays|see|sees|gave|give|gives|have|has)\b/);
  if (verbMatch) {
    const raw = verbMatch[0];
    const idx = text.toLowerCase().indexOf(raw);
    spans.push({
      start: idx,
      end: idx + raw.length,
      text: text.slice(idx, idx + raw.length),
      tags: ['V'],
    });

    // 受詞/補語（動詞之後第一個名詞片段，極簡）
    const after = text.slice(idx + raw.length);
    const noun = after.match(/\b(a|an|the|my|your|his|her)\s+[A-Za-z]+|\b[A-Za-z]+\b/);
    if (noun) {
      const nStart = idx + raw.length + noun.index!;
      const nEnd = nStart + noun[0].length;
      spans.push({
        start: nStart,
        end: nEnd,
        text: text.slice(nStart, nEnd),
        tags: isCopula ? ['C'] : ['O'],
      });
    }
  }

  return { sentTags, spans };
}

// ====== 主函式：把一段文字標註成「句陣列」 ======
export function annotateText(text: string): SentenceAnno[] {
  const sentences = splitSentencesDeterministic(text);
  return sentences.map((s) => {
    const { sentTags, spans } = guessPatternTags(s);
    return { text: s, tags: sentTags, spans };
  });
}
